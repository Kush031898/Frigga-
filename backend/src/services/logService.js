import { Deployment } from '../models/Deployment.js';
import { DeploymentLog } from '../models/DeploymentLog.js';
import { AppError } from '../utils/AppError.js';

export async function listLogs(ownerId, { projectId, deploymentId, status, level, page, limit }) {
  const filter = { owner: ownerId };
  if (projectId) filter.project = projectId;
  if (level) filter.level = level;

  if (deploymentId) {
    filter.deployment = deploymentId;
  }

  if (status) {
    const matchingDeployments = await Deployment.find({
      triggeredBy: ownerId,
      status,
      ...(projectId ? { project: projectId } : {})
    }).select('_id');

    const ids = matchingDeployments.map((d) => d._id);
    if (deploymentId) {
      const requestedMatches = ids.some((id) => id.toString() === deploymentId);
      if (!requestedMatches) {
        return {
          items: [],
          meta: { page, limit, total: 0, totalPages: 1 }
        };
      }
    } else {
      filter.deployment = { $in: ids };
    }
  }

  const skip = (page - 1) * limit;

  const [items, total] = await Promise.all([
    DeploymentLog.find(filter)
      .populate('project', 'name')
      .populate('deployment', 'status environment branch commitHash')
      .sort({ timestamp: -1 })
      .skip(skip)
      .limit(limit),
    DeploymentLog.countDocuments(filter)
  ]);

  return {
    items: items.map((l) => l.toJSON()),
    meta: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1
    }
  };
}

export async function getDeploymentLogs(ownerId, deploymentId) {
  const deployment = await Deployment.findOne({ _id: deploymentId, triggeredBy: ownerId }).select('_id');
  if (!deployment) {
    throw new AppError('Deployment not found', 404, 'DEPLOYMENT_NOT_FOUND');
  }

  const logs = await DeploymentLog.find({ deployment: deployment._id, owner: ownerId }).sort({
    timestamp: 1
  });
  return logs.map((l) => l.toJSON());
}
