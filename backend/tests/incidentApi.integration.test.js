import mongoose from 'mongoose';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { app } from '../src/app.js';
import { Deployment } from '../src/models/Deployment.js';
import { Incident } from '../src/models/Incident.js';

let nextEmail = 0;

async function createUserAndProject(name) {
  nextEmail += 1;
  const registration = await request(app)
    .post('/api/auth/register')
    .send({
      name,
      email: `incident-api-${Date.now()}-${nextEmail}@example.com`,
      password: 'Password123!'
    });

  expect(registration.status).toBe(201);
  const token = registration.body.data.token;
  const userId = registration.body.data.user.id;
  const projectName = `incident-${nextEmail}`;

  const projectResponse = await request(app)
    .post('/api/projects')
    .set('Authorization', `Bearer ${token}`)
    .send({
      name: projectName,
      repoUrl: `https://github.com/acme/${projectName}`
    });

  expect(projectResponse.status).toBe(201);
  return { token, userId, projectId: projectResponse.body.data.id, projectName };
}

async function createDeployment({ projectId, ownerId, status }) {
  return Deployment.create({
    project: projectId,
    triggeredBy: ownerId,
    environment: 'Production',
    status,
    branch: 'main',
    commitHash: 'abcdef123456',
    errorMessage: status === 'Failed' ? 'Health check returned 503' : null,
    startedAt: status === 'Queued' ? null : new Date(Date.now() - 2000),
    completedAt: ['Failed', 'Successful'].includes(status) ? new Date() : null,
    durationMs: ['Failed', 'Successful'].includes(status) ? 2000 : null
  });
}

describe('incident API integration', () => {
  it('creates, retrieves, and lists an incident for the owner’s failed deployment', async () => {
    const owner = await createUserAndProject('Incident API Owner');
    const deployment = await createDeployment({
      projectId: owner.projectId,
      ownerId: owner.userId,
      status: 'Failed'
    });

    const createResponse = await request(app)
      .post('/api/incidents')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({
        deploymentId: deployment._id.toString(),
        title: 'Production health check outage',
        description: 'Investigate the failed release.',
        severity: 'Critical'
      });

    expect(createResponse.status).toBe(201);
    expect(createResponse.body.success).toBe(true);
    expect(createResponse.body.data).toMatchObject({
      title: 'Production health check outage',
      description: 'Investigate the failed release.',
      severity: 'Critical',
      status: 'Open',
      project: { id: owner.projectId, name: owner.projectName },
      deployment: {
        id: deployment._id.toString(),
        status: 'Failed',
        environment: 'Production',
        errorMessage: 'Health check returned 503'
      }
    });
    expect(createResponse.body.data.reportedBy).toBe(owner.userId);
    const incidentId = createResponse.body.data.id;

    const getResponse = await request(app)
      .get(`/api/incidents/${incidentId}`)
      .set('Authorization', `Bearer ${owner.token}`);
    expect(getResponse.status).toBe(200);
    expect(getResponse.body.data.id).toBe(incidentId);
    expect(getResponse.body.data.deployment.id).toBe(deployment._id.toString());

    const listResponse = await request(app)
      .get('/api/incidents')
      .query({ deploymentId: deployment._id.toString(), status: 'Open' })
      .set('Authorization', `Bearer ${owner.token}`);
    expect(listResponse.status).toBe(200);
    expect(listResponse.body.data.map((incident) => incident.id)).toEqual([incidentId]);
    expect(listResponse.body.meta.total).toBe(1);

    const storedIncident = await Incident.findById(incidentId).lean();
    expect(storedIncident.status).toBe('Open');
    expect(storedIncident.reportedBy.toString()).toBe(owner.userId);
  });

  it('rejects invalid input, non-failed states, and deployments belonging to another user', async () => {
    const owner = await createUserAndProject('Incident API Owner');
    const otherUser = await createUserAndProject('Incident API Other User');
    const states = ['Queued', 'Running', 'Successful'];
    const stateDeployments = [];

    for (const status of states) {
      stateDeployments.push(
        await createDeployment({
          projectId: owner.projectId,
          ownerId: owner.userId,
          status
        })
      );
    }

    const otherUsersDeployment = await createDeployment({
      projectId: otherUser.projectId,
      ownerId: otherUser.userId,
      status: 'Failed'
    });
    const initialIncidentCount = await Incident.countDocuments();

    const invalidPayloadResponse = await request(app)
      .post('/api/incidents')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({
        deploymentId: stateDeployments[0]._id.toString(),
        title: 'x',
        severity: 'Urgent'
      });
    expect(invalidPayloadResponse.status).toBe(400);
    expect(invalidPayloadResponse.body.error.code).toBe('VALIDATION_ERROR');

    for (const deployment of stateDeployments) {
      const response = await request(app)
        .post('/api/incidents')
        .set('Authorization', `Bearer ${owner.token}`)
        .send({
          deploymentId: deployment._id.toString(),
          title: 'Invalid deployment state',
          severity: 'High'
        });

      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe('DEPLOYMENT_NOT_FAILED');
    }

    const missingDeploymentResponse = await request(app)
      .post('/api/incidents')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({
        deploymentId: new mongoose.Types.ObjectId().toString(),
        title: 'Missing deployment',
        severity: 'High'
      });
    expect(missingDeploymentResponse.status).toBe(404);
    expect(missingDeploymentResponse.body.error.code).toBe('DEPLOYMENT_NOT_FOUND');

    const otherOwnerResponse = await request(app)
      .post('/api/incidents')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({
        deploymentId: otherUsersDeployment._id.toString(),
        title: 'Foreign deployment',
        severity: 'High'
      });
    expect(otherOwnerResponse.status).toBe(404);
    expect(otherOwnerResponse.body.error.code).toBe('DEPLOYMENT_NOT_FOUND');
    expect(await Incident.countDocuments()).toBe(initialIncidentCount);
  });
});
