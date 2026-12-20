import mongoose from 'mongoose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { env } from '../src/config/env.js';
import { Deployment } from '../src/models/Deployment.js';
import { DeploymentLog } from '../src/models/DeploymentLog.js';
import { startDeploymentSimulation } from '../src/services/deploymentSimulator.js';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function createQueuedDeployment() {
  const ownerId = new mongoose.Types.ObjectId();
  const projectId = new mongoose.Types.ObjectId();
  const deployment = await Deployment.create({
    project: projectId,
    triggeredBy: ownerId,
    environment: 'Staging',
    status: 'Queued',
    branch: 'main',
    commitHash: 'abcdef123456'
  });
  return { deployment, ownerId, projectId };
}

describe('deploymentSimulator atomic final transition regression tests', () => {
  let originalStepMs;

  beforeAll(() => {
    originalStepMs = env.simulationStepMs;
    env.simulationStepMs = 40;
  });

  afterAll(() => {
    env.simulationStepMs = originalStepMs;
  });

  it('transitions Queued -> Running -> Successful atomically with durationMs and verify log', async () => {
    const { deployment, ownerId, projectId } = await createQueuedDeployment();

    startDeploymentSimulation({
      deploymentId: deployment._id,
      projectId,
      ownerId,
      environment: 'Staging',
      branch: 'main',
      commitHash: 'abcdef123456',
      simulationOutcome: 'success'
    });

    await sleep(220);

    const finalDoc = await Deployment.findById(deployment._id).lean();
    expect(finalDoc.status).toBe('Successful');
    expect(finalDoc.startedAt).toBeTruthy();
    expect(finalDoc.completedAt).toBeTruthy();
    expect(finalDoc.durationMs).toBeGreaterThanOrEqual(0);
    expect(finalDoc.errorMessage).toBeNull();

    const logs = await DeploymentLog.find({ deployment: deployment._id }).sort({ timestamp: 1 }).lean();
    expect(logs.map((l) => l.stage)).toEqual(['build', 'test', 'verify']);
    expect(logs[2].level).toBe('success');
  });

  it('transitions Queued -> Running -> Failed atomically with errorMessage and error log', async () => {
    const { deployment, ownerId, projectId } = await createQueuedDeployment();

    startDeploymentSimulation({
      deploymentId: deployment._id,
      projectId,
      ownerId,
      environment: 'Staging',
      branch: 'main',
      commitHash: 'abcdef123456',
      simulationOutcome: 'fail'
    });

    await sleep(220);

    const finalDoc = await Deployment.findById(deployment._id).lean();
    expect(finalDoc.status).toBe('Failed');
    expect(finalDoc.completedAt).toBeTruthy();
    expect(finalDoc.durationMs).toBeGreaterThanOrEqual(0);
    expect(typeof finalDoc.errorMessage).toBe('string');
    expect(finalDoc.errorMessage.length).toBeGreaterThan(0);

    const logs = await DeploymentLog.find({ deployment: deployment._id }).sort({ timestamp: 1 }).lean();
    expect(logs.map((l) => l.stage)).toEqual(['build', 'test', 'deploy']);
    expect(logs[2].level).toBe('error');
  });

  it('does not throw or create terminal logs when deployment is deleted while Running (without cancelling timers)', async () => {
    const { deployment, ownerId, projectId } = await createQueuedDeployment();
    const unhandled = [];
    const onUnhandled = (err) => unhandled.push(err);
    process.on('unhandledRejection', onUnhandled);

    try {
      startDeploymentSimulation({
        deploymentId: deployment._id,
        projectId,
        ownerId,
        environment: 'Staging',
        branch: 'main',
        commitHash: 'abcdef123456',
        simulationOutcome: 'success'
      });

      // Wait until Step 1 promotes deployment to Running (40ms)
      await sleep(60);
      const runningDoc = await Deployment.findById(deployment._id).lean();
      expect(runningDoc?.status).toBe('Running');

      // Simulate direct DB deletion without cancelling the in-memory timers
      await Deployment.deleteOne({ _id: deployment._id });
      const logsBeforeFinal = await DeploymentLog.countDocuments({
        deployment: deployment._id,
        stage: { $in: ['verify', 'deploy'] }
      });
      expect(logsBeforeFinal).toBe(0);

      // Wait well past Step 3 (120ms)
      await sleep(160);

      expect(unhandled).toHaveLength(0);
      expect(await Deployment.findById(deployment._id)).toBeNull();
      const terminalLogs = await DeploymentLog.countDocuments({
        deployment: deployment._id,
        stage: { $in: ['verify', 'deploy'] }
      });
      expect(terminalLogs).toBe(0);
    } finally {
      process.off('unhandledRejection', onUnhandled);
    }
  });

  it('skips final transition and terminal log if deployment left Running before Step 3 fires', async () => {
    const { deployment, ownerId, projectId } = await createQueuedDeployment();

    startDeploymentSimulation({
      deploymentId: deployment._id,
      projectId,
      ownerId,
      environment: 'Staging',
      branch: 'main',
      commitHash: 'abcdef123456',
      simulationOutcome: 'success'
    });

    await sleep(60);
    // Externally move out of Running before Step 3
    await Deployment.updateOne(
      { _id: deployment._id, status: 'Running' },
      { $set: { status: 'Failed', errorMessage: 'Externally aborted' } }
    );

    await sleep(160);

    const finalDoc = await Deployment.findById(deployment._id).lean();
    expect(finalDoc.status).toBe('Failed');
    expect(finalDoc.errorMessage).toBe('Externally aborted');

    const terminalLogs = await DeploymentLog.countDocuments({
      deployment: deployment._id,
      stage: { $in: ['verify', 'deploy'] }
    });
    expect(terminalLogs).toBe(0);
  });
});
