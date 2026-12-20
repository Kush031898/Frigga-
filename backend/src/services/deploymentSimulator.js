import mongoose from 'mongoose';
import { Deployment } from '../models/Deployment.js';
import { DeploymentLog } from '../models/DeploymentLog.js';
import { env } from '../config/env.js';

const FAILURE_REASONS = [
  'Database migration timed out acquiring table lock on users_v2',
  'Missing required runtime environment variable: PAYMENT_WEBHOOK_SECRET',
  'Integration test suite failed: 2 assertions failed in auth.spec.js',
  'Health check endpoint /ready returned HTTP 503 after 30s',
  'Container image pull failed: manifest digest mismatch in registry'
];

// Registry of pending simulation timers keyed by deployment ID
const activeTimers = new Map();

function pickFailureReason() {
  return FAILURE_REASONS[Math.floor(Math.random() * FAILURE_REASONS.length)];
}

async function appendLog({ deploymentId, projectId, ownerId, level, stage, message }) {
  await DeploymentLog.create({
    deployment: deploymentId,
    project: projectId,
    owner: ownerId,
    level,
    stage,
    message,
    timestamp: new Date()
  });
}

function schedule(deploymentId, fn, delayMs) {
  const timer = setTimeout(async () => {
    try {
      await fn();
    } catch (err) {
      if (!env.isTest) {
        console.error(`[Simulator] Error advancing deployment ${deploymentId}:`, err.message);
      }
    }
  }, delayMs);

  // Never keep the Node process alive solely for simulation timers
  if (typeof timer.unref === 'function') timer.unref();

  const existing = activeTimers.get(deploymentId) || [];
  existing.push(timer);
  activeTimers.set(deploymentId, existing);
}

/**
 * Cancels any pending simulation timers for a specific deployment.
 */
export function cancelDeploymentSimulation(deploymentId) {
  const key = deploymentId.toString();
  const timers = activeTimers.get(key);
  if (timers) {
    for (const timer of timers) clearTimeout(timer);
    activeTimers.delete(key);
  }
}

/**
 * Cancels all pending simulation timers (used on graceful shutdown & test teardown).
 */
export function cancelAllSimulations() {
  for (const timers of activeTimers.values()) {
    for (const timer of timers) clearTimeout(timer);
  }
  activeTimers.clear();
}

/**
 * Starts a non-blocking, staged deployment lifecycle simulation:
 * Queued -> Running (build) -> test log -> Successful / Failed (deploy/verify).
 */
export function startDeploymentSimulation({
  deploymentId,
  projectId,
  ownerId,
  environment,
  branch,
  commitHash,
  simulationOutcome = 'auto'
}) {
  const key = deploymentId.toString();
  cancelDeploymentSimulation(key);

  const stepMs = env.simulationStepMs;
  const shouldSucceed =
    simulationOutcome === 'success'
      ? true
      : simulationOutcome === 'fail'
        ? false
        : Math.random() < 0.75;

  const shortSha = commitHash.slice(0, 7);

  // Step 1: Queued -> Running
  schedule(
    key,
    async () => {
      if (mongoose.connection.readyState !== 1) return;
      const startedAt = new Date();
      const updated = await Deployment.findOneAndUpdate(
        { _id: deploymentId, status: 'Queued' },
        { $set: { status: 'Running', startedAt } },
        { new: true }
      );
      if (!updated) return;

      await appendLog({
        deploymentId,
        projectId,
        ownerId,
        level: 'info',
        stage: 'build',
        message: `Starting build for ${branch}@${shortSha} targeting ${environment}`
      });
    },
    stepMs
  );

  // Step 2: Intermediate test / verification log
  schedule(
    key,
    async () => {
      if (mongoose.connection.readyState !== 1) return;
      const current = await Deployment.findById(deploymentId).select('status');
      if (!current || current.status !== 'Running') return;

      await appendLog({
        deploymentId,
        projectId,
        ownerId,
        level: shouldSucceed ? 'info' : 'warn',
        stage: 'test',
        message: shouldSucceed
          ? 'Build artifacts verified. Running automated checks...'
          : 'Build completed with warnings. Executing pre-deploy checks...'
      });
    },
    stepMs * 2
  );

  // Step 3: Atomic conditional transition to terminal state (Successful or Failed)
  schedule(
    key,
    async () => {
      try {
        if (mongoose.connection.readyState !== 1) return;

        const completedAt = new Date();
        const reason = shouldSucceed ? null : pickFailureReason();
        const nextStatus = shouldSucceed ? 'Successful' : 'Failed';

        const updated = await Deployment.findOneAndUpdate(
          { _id: deploymentId, status: 'Running' },
          [
            {
              $set: {
                status: nextStatus,
                errorMessage: reason,
                completedAt,
                durationMs: {
                  $max: [
                    0,
                    {
                      $subtract: [
                        completedAt,
                        { $ifNull: ['$startedAt', { $ifNull: ['$createdAt', completedAt] }] }
                      ]
                    }
                  ]
                }
              }
            }
          ],
          { new: true }
        );

        if (!updated) return;

        if (shouldSucceed) {
          await appendLog({
            deploymentId,
            projectId,
            ownerId,
            level: 'success',
            stage: 'verify',
            message: `Deployment succeeded in ${environment}. Health checks passed in ${(updated.durationMs / 1000).toFixed(1)}s.`
          });
        } else {
          await appendLog({
            deploymentId,
            projectId,
            ownerId,
            level: 'error',
            stage: 'deploy',
            message: `Deployment failed in ${environment}: ${reason}`
          });
        }
      } finally {
        activeTimers.delete(key);
      }
    },
    stepMs * 3
  );
}
