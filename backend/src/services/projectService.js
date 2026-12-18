import mongoose from 'mongoose';
import { Project } from '../models/Project.js';
import { Deployment } from '../models/Deployment.js';
import { DeploymentLog } from '../models/DeploymentLog.js';
import { Incident } from '../models/Incident.js';
import { cancelDeploymentSimulation } from './deploymentSimulator.js';
import { AppError } from '../utils/AppError.js';

export async function listProjects(ownerId) {
  const ownerObjectId = new mongoose.Types.ObjectId(ownerId);

  const projects = await Project.find({ owner: ownerId }).sort({ createdAt: -1 }).lean();
  if (projects.length === 0) return [];

  const projectIds = projects.map((p) => p._id);

  const [deploymentStats, openIncidentCounts] = await Promise.all([
    Deployment.aggregate([
      { $match: { triggeredBy: ownerObjectId, project: { $in: projectIds } } },
      { $sort: { createdAt: -1 } },
      {
        $group: {
          _id: '$project',
          deploymentCount: { $sum: 1 },
          successfulCount: {
            $sum: { $cond: [{ $eq: ['$status', 'Successful'] }, 1, 0] }
          },
          failedCount: {
            $sum: { $cond: [{ $eq: ['$status', 'Failed'] }, 1, 0] }
          },
          lastStatus: { $first: '$status' },
          lastDeploymentAt: { $first: '$createdAt' }
        }
      }
    ]),
    Incident.aggregate([
      {
        $match: {
          reportedBy: ownerObjectId,
          project: { $in: projectIds },
          status: { $in: ['Open', 'Investigating'] }
        }
      },
      { $group: { _id: '$project', openIncidents: { $sum: 1 } } }
    ])
  ]);

  const statsMap = new Map(deploymentStats.map((s) => [s._id.toString(), s]));
  const incidentMap = new Map(openIncidentCounts.map((i) => [i._id.toString(), i.openIncidents]));

  return projects.map((p) => {
    const id = p._id.toString();
    const stat = statsMap.get(id);
    const completed = (stat?.successfulCount || 0) + (stat?.failedCount || 0);
    return {
      id,
      name: p.name,
      description: p.description,
      repoUrl: p.repoUrl,
      owner: p.owner.toString(),
      createdAt: p.createdAt,
      updatedAt: p.updatedAt,
      stats: {
        deploymentCount: stat?.deploymentCount || 0,
        successRate: completed > 0 ? Number(((stat.successfulCount / completed) * 100).toFixed(1)) : 0,
        lastStatus: stat?.lastStatus || null,
        lastDeploymentAt: stat?.lastDeploymentAt || null,
        openIncidents: incidentMap.get(id) || 0
      }
    };
  });
}

export async function createProject(ownerId, data) {
  const project = await Project.create({ ...data, owner: ownerId });
  return project.toJSON();
}

export async function getProjectById(ownerId, projectId) {
  const project = await Project.findOne({ _id: projectId, owner: ownerId });
  if (!project) {
    throw new AppError('Project not found', 404, 'PROJECT_NOT_FOUND');
  }
  return project.toJSON();
}

export async function updateProject(ownerId, projectId, updates) {
  const project = await Project.findOneAndUpdate(
    { _id: projectId, owner: ownerId },
    { $set: updates },
    { new: true, runValidators: true }
  );
  if (!project) {
    throw new AppError('Project not found', 404, 'PROJECT_NOT_FOUND');
  }
  return project.toJSON();
}

export async function deleteProject(ownerId, projectId) {
  const project = await Project.findOneAndDelete({ _id: projectId, owner: ownerId });
  if (!project) {
    throw new AppError('Project not found', 404, 'PROJECT_NOT_FOUND');
  }

  const deployments = await Deployment.find({ project: project._id, triggeredBy: ownerId }).select('_id');
  const deploymentIds = deployments.map((d) => d._id);

  for (const id of deploymentIds) {
    cancelDeploymentSimulation(id);
  }

  await Promise.all([
    DeploymentLog.deleteMany({ project: project._id, owner: ownerId }),
    Incident.deleteMany({ project: project._id, reportedBy: ownerId }),
    Deployment.deleteMany({ project: project._id, triggeredBy: ownerId })
  ]);
}
