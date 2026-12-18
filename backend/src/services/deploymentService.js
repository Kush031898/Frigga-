import { Deployment } from '../models/Deployment.js';
import { DeploymentLog } from '../models/DeploymentLog.js';
import { Incident } from '../models/Incident.js';
import { Project } from '../models/Project.js';
import {
  cancelDeploymentSimulation,
  startDeploymentSimulation
} from './deploymentSimulator.js';
import { AppError } from '../utils/AppError.js';

export async function listDeployments(ownerId, { projectId, status, environment, page, limit }) {
  const filter = { triggeredBy: ownerId };
  if (projectId) filter.project = projectId;
  if (status) filter.status = status;
  if (environment) filter.environment = environment;

  const skip = (page - 1) * limit;

  const [items, total] = await Promise.all([
    Deployment.find(filter)
      .populate('project', 'name repoUrl')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Deployment.countDocuments(filter)
  ]);

  return {
    items: items.map((d) => d.toJSON()),
    meta: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1
    }
  };
}

export async function createDeployment(ownerId, payload) {
  const { projectId, environment, branch, commitHash, commitMessage, details, simulationOutcome } =
    payload;

  const project = await Project.findOne({ _id: projectId, owner: ownerId });
  if (!project) {
    throw new AppError('Project not found', 404, 'PROJECT_NOT_FOUND');
  }

  const deployment = await Deployment.create({
    project: project._id,
    triggeredBy: ownerId,
    environment,
    status: 'Queued',
    branch,
    commitHash,
    commitMessage,
    details
  });

  await DeploymentLog.create({
    deployment: deployment._id,
    project: project._id,
    owner: ownerId,
    level: 'info',
    stage: 'queue',
    message: `Deployment queued for ${project.name} (${environment}) on branch ${branch}@${commitHash.slice(0, 7)}`,
    timestamp: new Date()
  });

  startDeploymentSimulation({
    deploymentId: deployment._id,
    projectId: project._id,
    ownerId,
    environment,
    branch,
    commitHash,
    simulationOutcome
  });

  await deployment.populate('project', 'name repoUrl');
  return deployment.toJSON();
}

export async function getDeploymentById(ownerId, deploymentId) {
  const deployment = await Deployment.findOne({
    _id: deploymentId,
    triggeredBy: ownerId
  }).populate('project', 'name repoUrl');

  if (!deployment) {
    throw new AppError('Deployment not found', 404, 'DEPLOYMENT_NOT_FOUND');
  }

  const [logs, incidents] = await Promise.all([
    DeploymentLog.find({ deployment: deployment._id, owner: ownerId }).sort({ timestamp: 1 }),
    Incident.find({ deployment: deployment._id, reportedBy: ownerId }).sort({ createdAt: -1 })
  ]);

  return {
    ...deployment.toJSON(),
    logs: logs.map((l) => l.toJSON()),
    incidents: incidents.map((i) => i.toJSON())
  };
}

export async function deleteDeployment(ownerId, deploymentId) {
  const deployment = await Deployment.findOneAndDelete({
    _id: deploymentId,
    triggeredBy: ownerId
  });

  if (!deployment) {
    throw new AppError('Deployment not found', 404, 'DEPLOYMENT_NOT_FOUND');
  }

  cancelDeploymentSimulation(deployment._id);

  await Promise.all([
    DeploymentLog.deleteMany({ deployment: deployment._id, owner: ownerId }),
    Incident.deleteMany({ deployment: deployment._id, reportedBy: ownerId })
  ]);
}
