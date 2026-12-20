import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { app } from '../src/app.js';
import { Deployment } from '../src/models/Deployment.js';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function createFailedDeploymentFixture() {
  const reg = await request(app).post('/api/auth/register').send({
    name: 'Incident Tester',
    email: 'incident@example.com',
    password: 'Password123!'
  });
  const token = reg.body.data.token;
  const userId = reg.body.data.user.id;

  const projectRes = await request(app)
    .post('/api/projects')
    .set('Authorization', `Bearer ${token}`)
    .send({
      name: 'incident-svc',
      repoUrl: 'https://github.com/acme/incident-svc'
    });
  const projectId = projectRes.body.data.id;

  // Insert a Failed deployment directly so this test isolates incident behavior from timers
  const deployment = await Deployment.create({
    project: projectId,
    triggeredBy: userId,
    environment: 'Production',
    status: 'Failed',
    branch: 'main',
    commitHash: 'abcdef123456',
    errorMessage: 'Health check returned 503',
    startedAt: new Date(Date.now() - 2000),
    completedAt: new Date(),
    durationMs: 2000
  });

  const incidentRes = await request(app)
    .post('/api/incidents')
    .set('Authorization', `Bearer ${token}`)
    .send({
      deploymentId: deployment._id.toString(),
      title: 'Prod 503 outage',
      severity: 'Critical'
    });

  expect(incidentRes.status).toBe(201);
  return { token, incidentId: incidentRes.body.data.id };
}

describe('incident resolvedAt regression tests', () => {
  it('preserves original resolvedAt on duplicate Resolved updates and clears on non-resolved status', async () => {
    const { token, incidentId } = await createFailedDeploymentFixture();

    // Open -> Resolved
    const firstResolve = await request(app)
      .patch(`/api/incidents/${incidentId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'Resolved', resolutionNotes: 'Rolled back release' });
    expect(firstResolve.status).toBe(200);
    const originalResolvedAt = firstResolve.body.data.resolvedAt;
    expect(originalResolvedAt).toBeTruthy();

    await sleep(30);

    // Duplicate Resolved update (status only) must preserve original resolvedAt
    const secondResolve = await request(app)
      .patch(`/api/incidents/${incidentId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'Resolved' });
    expect(secondResolve.status).toBe(200);
    expect(secondResolve.body.data.resolvedAt).toBe(originalResolvedAt);

    await sleep(30);

    // Duplicate Resolved update with updated resolutionNotes must preserve original resolvedAt
    const notesWithResolved = await request(app)
      .patch(`/api/incidents/${incidentId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'Resolved', resolutionNotes: 'Rolled back and added alert' });
    expect(notesWithResolved.status).toBe(200);
    expect(notesWithResolved.body.data.resolvedAt).toBe(originalResolvedAt);
    expect(notesWithResolved.body.data.resolutionNotes).toBe('Rolled back and added alert');

    // Updating notes without status field keeps resolvedAt intact
    const notesOnly = await request(app)
      .patch(`/api/incidents/${incidentId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ resolutionNotes: 'Post-mortem attached' });
    expect(notesOnly.status).toBe(200);
    expect(notesOnly.body.data.resolvedAt).toBe(originalResolvedAt);

    // Moving Resolved -> Investigating clears resolvedAt
    const backToInvestigating = await request(app)
      .patch(`/api/incidents/${incidentId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'Investigating' });
    expect(backToInvestigating.status).toBe(200);
    expect(backToInvestigating.body.data.resolvedAt).toBeNull();

    await sleep(30);

    // Resolving again after reopening sets a brand-new later resolvedAt
    const reResolved = await request(app)
      .patch(`/api/incidents/${incidentId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'Resolved' });
    expect(reResolved.status).toBe(200);
    expect(reResolved.body.data.resolvedAt).toBeTruthy();
    expect(new Date(reResolved.body.data.resolvedAt).getTime()).toBeGreaterThan(
      new Date(originalResolvedAt).getTime()
    );

    // Moving Resolved -> Open clears resolvedAt
    const reopened = await request(app)
      .patch(`/api/incidents/${incidentId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'Open' });
    expect(reopened.status).toBe(200);
    expect(reopened.body.data.resolvedAt).toBeNull();
  });
});
