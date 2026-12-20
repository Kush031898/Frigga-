import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { app } from '../src/app.js';
import { env } from '../src/config/env.js';
import { Deployment } from '../src/models/Deployment.js';
import { DeploymentLog } from '../src/models/DeploymentLog.js';
import { Incident } from '../src/models/Incident.js';

let originalStepMs;
let nextEmail = 0;

beforeAll(() => {
  originalStepMs = env.simulationStepMs;
  env.simulationStepMs = 500;
});

afterAll(() => {
  env.simulationStepMs = originalStepMs;
});

async function createUserAndProject(name) {
  nextEmail += 1;
  const registration = await request(app)
    .post('/api/auth/register')
    .send({
      name,
      email: `deployment-api-${Date.now()}-${nextEmail}@example.com`,
      password: 'Password123!'
    });

  expect(registration.status).toBe(201);
  const token = registration.body.data.token;

  const projectResponse = await request(app)
    .post('/api/projects')
    .set('Authorization', `Bearer ${token}`)
    .send({
      name: `deployment-${nextEmail}`,
      repoUrl: `https://github.com/acme/deployment-${nextEmail}`
    });

  expect(projectResponse.status).toBe(201);
  return {
    token,
    userId: registration.body.data.user.id,
    projectId: projectResponse.body.data.id
  };
}

async function waitForFailedDeployment(token, deploymentId, timeoutMs = 8000) {
  const deadline = Date.now() + timeoutMs;
  let latestResponse;

  while (Date.now() < deadline) {
    latestResponse = await request(app)
      .get(`/api/deployments/${deploymentId}`)
      .set('Authorization', `Bearer ${token}`);

    if (latestResponse.status === 200 && latestResponse.body.data.status === 'Failed') {
      return latestResponse.body.data;
    }

    await new Promise((resolve) => setTimeout(resolve, 25));
  }

  throw new Error(
    `Deployment did not fail before timeout; last response: ${JSON.stringify(latestResponse?.body)}`
  );
}

async function createStoredDeployment({ projectId, ownerId, branch }) {
  return Deployment.create({
    project: projectId,
    triggeredBy: ownerId,
    environment: 'Staging',
    status: 'Failed',
    branch,
    commitHash: 'abcdef123456',
    errorMessage: 'Health check returned 503',
    startedAt: new Date(Date.now() - 2000),
    completedAt: new Date(),
    durationMs: 2000
  });
}

describe('deployment API lifecycle integration', () => {
  it('creates a deployment and returns its persisted failure lifecycle and logs', async () => {
    const { token, projectId } = await createUserAndProject('Deployment API Tester');
    const createResponse = await request(app)
      .post('/api/deployments')
      .set('Authorization', `Bearer ${token}`)
      .send({
        projectId,
        environment: 'Production',
        branch: 'release',
        commitHash: 'ABCDEF123456',
        commitMessage: 'release: exercise failure path',
        details: 'Integration test deployment',
        simulationOutcome: 'fail'
      });

    expect(createResponse.status).toBe(201);
    expect(createResponse.body.success).toBe(true);
    expect(createResponse.body.data).toMatchObject({
      project: expect.objectContaining({ id: projectId }),
      environment: 'Production',
      status: 'Queued',
      branch: 'release',
      commitHash: 'abcdef123456',
      commitMessage: 'release: exercise failure path',
      details: 'Integration test deployment'
    });
    expect(createResponse.body.data.id).toBeTruthy();

    const failedDeployment = await waitForFailedDeployment(
      token,
      createResponse.body.data.id
    );
    expect(failedDeployment).toMatchObject({
      id: createResponse.body.data.id,
      status: 'Failed',
      environment: 'Production',
      branch: 'release',
      commitHash: 'abcdef123456'
    });
    expect(failedDeployment.errorMessage).toEqual(expect.any(String));
    expect(failedDeployment.errorMessage.length).toBeGreaterThan(0);
    expect(failedDeployment.startedAt).toBeTruthy();
    expect(failedDeployment.completedAt).toBeTruthy();
    expect(failedDeployment.durationMs).toEqual(expect.any(Number));
    expect(failedDeployment.durationMs).toBeGreaterThanOrEqual(0);
    expect(failedDeployment.logs.map((log) => log.stage)).toEqual([
      'queue',
      'build',
      'test',
      'deploy'
    ]);
    expect(failedDeployment.logs.map((log) => log.level)).toEqual([
      'info',
      'info',
      'warn',
      'error'
    ]);
    expect(failedDeployment.logs[0].message).toContain('release@abcdef1');
    expect(failedDeployment.logs[3].message).toContain(failedDeployment.errorMessage);
    expect(failedDeployment.incidents).toEqual([]);

    const storedDeployment = await Deployment.findById(failedDeployment.id).lean();
    expect(storedDeployment.status).toBe('Failed');
    expect(await DeploymentLog.countDocuments({ deployment: storedDeployment._id })).toBe(4);
  });

  it('rejects invalid payloads and projects owned by another user without writing records', async () => {
    const owner = await createUserAndProject('Project Owner');
    const otherUser = await createUserAndProject('Other User');
    const initialDeploymentCount = await Deployment.countDocuments();
    const initialLogCount = await DeploymentLog.countDocuments();

    const invalidPayloadResponse = await request(app)
      .post('/api/deployments')
      .set('Authorization', `Bearer ${otherUser.token}`)
      .send({
        projectId: otherUser.projectId,
        environment: 'Production',
        branch: 'main',
        commitHash: 'not-a-commit',
        simulationOutcome: 'fail'
      });

    expect(invalidPayloadResponse.status).toBe(400);
    expect(invalidPayloadResponse.body.error.code).toBe('VALIDATION_ERROR');

    const foreignProjectResponse = await request(app)
      .post('/api/deployments')
      .set('Authorization', `Bearer ${otherUser.token}`)
      .send({
        projectId: owner.projectId,
        environment: 'Production',
        branch: 'main',
        commitHash: 'abcdef123456',
        simulationOutcome: 'fail'
      });

    expect(foreignProjectResponse.status).toBe(404);
    expect(foreignProjectResponse.body.error.code).toBe('PROJECT_NOT_FOUND');
    expect(await Deployment.countDocuments()).toBe(initialDeploymentCount);
    expect(await DeploymentLog.countDocuments()).toBe(initialLogCount);

    const missingProjectResponse = await request(app)
      .post('/api/deployments')
      .set('Authorization', `Bearer ${otherUser.token}`)
      .send({
        projectId: new mongoose.Types.ObjectId().toString(),
        environment: 'Production',
        branch: 'main',
        commitHash: 'abcdef123456',
        simulationOutcome: 'fail'
      });

    expect(missingProjectResponse.status).toBe(404);
    expect(missingProjectResponse.body.error.code).toBe('PROJECT_NOT_FOUND');
    expect(await Deployment.countDocuments()).toBe(initialDeploymentCount);
    expect(await DeploymentLog.countDocuments()).toBe(initialLogCount);
  });

  it('scopes list, detail, and delete to the owner and removes linked logs and incidents', async () => {
    const owner = await createUserAndProject('Deployment Cleanup Owner');
    const otherUser = await createUserAndProject('Deployment Cleanup Other User');
    const ownedDeployment = await createStoredDeployment({
      projectId: owner.projectId,
      ownerId: owner.userId,
      branch: 'owned'
    });
    const foreignDeployment = await createStoredDeployment({
      projectId: otherUser.projectId,
      ownerId: otherUser.userId,
      branch: 'foreign'
    });

    await DeploymentLog.create({
      deployment: ownedDeployment._id,
      project: owner.projectId,
      owner: owner.userId,
      level: 'error',
      stage: 'deploy',
      message: 'Deployment failed'
    });
    await Incident.create({
      deployment: ownedDeployment._id,
      project: owner.projectId,
      reportedBy: owner.userId,
      title: 'Deployment outage',
      severity: 'High',
      status: 'Open'
    });

    const ownerList = await request(app)
      .get('/api/deployments')
      .set('Authorization', `Bearer ${owner.token}`);
    expect(ownerList.status).toBe(200);
    expect(ownerList.body.data.map((deployment) => deployment.id)).toEqual([
      ownedDeployment._id.toString()
    ]);

    const otherList = await request(app)
      .get('/api/deployments')
      .set('Authorization', `Bearer ${otherUser.token}`);
    expect(otherList.status).toBe(200);
    expect(otherList.body.data.map((deployment) => deployment.id)).toEqual([
      foreignDeployment._id.toString()
    ]);

    const foreignDetail = await request(app)
      .get(`/api/deployments/${ownedDeployment._id}`)
      .set('Authorization', `Bearer ${otherUser.token}`);
    expect(foreignDetail.status).toBe(404);
    expect(foreignDetail.body.error.code).toBe('DEPLOYMENT_NOT_FOUND');

    const foreignDelete = await request(app)
      .delete(`/api/deployments/${ownedDeployment._id}`)
      .set('Authorization', `Bearer ${otherUser.token}`);
    expect(foreignDelete.status).toBe(404);
    expect(await Deployment.findById(ownedDeployment._id)).not.toBeNull();

    const deleteResponse = await request(app)
      .delete(`/api/deployments/${ownedDeployment._id}`)
      .set('Authorization', `Bearer ${owner.token}`);
    expect(deleteResponse.status).toBe(204);
    expect(await Deployment.findById(ownedDeployment._id)).toBeNull();
    expect(await DeploymentLog.countDocuments({ deployment: ownedDeployment._id })).toBe(0);
    expect(await Incident.countDocuments({ deployment: ownedDeployment._id })).toBe(0);
    expect(await Deployment.findById(foreignDeployment._id)).not.toBeNull();
  });

  it('cancels a pending simulation and leaves no deployment or logs after deletion', async () => {
    const originalStepMs = env.simulationStepMs;
    env.simulationStepMs = 1000;

    try {
      const { token, projectId } = await createUserAndProject('Pending Delete Tester');
      const createResponse = await request(app)
        .post('/api/deployments')
        .set('Authorization', `Bearer ${token}`)
        .send({
          projectId,
          environment: 'Staging',
          branch: 'main',
          commitHash: 'abcdef123456',
          simulationOutcome: 'fail'
        });

      expect(createResponse.status).toBe(201);
      const deploymentId = createResponse.body.data.id;

      const deleteResponse = await request(app)
        .delete(`/api/deployments/${deploymentId}`)
        .set('Authorization', `Bearer ${token}`);
      expect(deleteResponse.status).toBe(204);

      const deadline = Date.now() + env.simulationStepMs * 3 + 250;
      while (Date.now() < deadline) {
        expect(await Deployment.findById(deploymentId)).toBeNull();
        expect(await DeploymentLog.countDocuments({ deployment: deploymentId })).toBe(0);
        await new Promise((resolve) => setTimeout(resolve, 50));
      }

      expect(await Deployment.findById(deploymentId)).toBeNull();
      expect(await DeploymentLog.countDocuments({ deployment: deploymentId })).toBe(0);
    } finally {
      env.simulationStepMs = originalStepMs;
    }
  });
});
