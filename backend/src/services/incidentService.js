import { Incident } from '../models/Incident.js';
import { Deployment } from '../models/Deployment.js';
import { AppError } from '../utils/AppError.js';

export async function listIncidents(ownerId, { projectId, deploymentId, status, severity, page, limit }) {
  const filter = { reportedBy: ownerId };
  if (projectId) filter.project = projectId;
  if (deploymentId) filter.deployment = deploymentId;
  if (status) filter.status = status;
  if (severity) filter.severity = severity;

  const skip = (page - 1) * limit;

  const [items, total] = await Promise.all([
    Incident.find(filter)
      .populate('project', 'name')
      .populate('deployment', 'status environment branch commitHash errorMessage')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Incident.countDocuments(filter)
  ]);

  return {
    items: items.map((i) => i.toJSON()),
    meta: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1
    }
  };
}

export async function createIncident(ownerId, { deploymentId, title, description, severity }) {
  const deployment = await Deployment.findOne({ _id: deploymentId, triggeredBy: ownerId });
  if (!deployment) {
    throw new AppError('Deployment not found', 404, 'DEPLOYMENT_NOT_FOUND');
  }

  if (deployment.status !== 'Failed') {
    throw new AppError(
      'Incidents can only be created for Failed deployments',
      400,
      'DEPLOYMENT_NOT_FAILED'
    );
  }

  const incident = await Incident.create({
    deployment: deployment._id,
    project: deployment.project,
    reportedBy: ownerId,
    title,
    description,
    severity,
    status: 'Open'
  });

  await incident.populate([
    { path: 'project', select: 'name' },
    { path: 'deployment', select: 'status environment branch commitHash errorMessage' }
  ]);

  return incident.toJSON();
}

export async function getIncidentById(ownerId, incidentId) {
  const incident = await Incident.findOne({ _id: incidentId, reportedBy: ownerId })
    .populate('project', 'name')
    .populate('deployment', 'status environment branch commitHash errorMessage');

  if (!incident) {
    throw new AppError('Incident not found', 404, 'INCIDENT_NOT_FOUND');
  }
  return incident.toJSON();
}

export async function updateIncident(ownerId, incidentId, updates) {
  const incident = await Incident.findOne({ _id: incidentId, reportedBy: ownerId });
  if (!incident) {
    throw new AppError('Incident not found', 404, 'INCIDENT_NOT_FOUND');
  }

  if (updates.severity !== undefined) incident.severity = updates.severity;
  if (updates.resolutionNotes !== undefined) incident.resolutionNotes = updates.resolutionNotes;
  if (updates.status !== undefined) {
    incident.status = updates.status;
    incident.resolvedAt =
      updates.status === 'Resolved' ? incident.resolvedAt || new Date() : null;
  }

  await incident.save();
  await incident.populate([
    { path: 'project', select: 'name' },
    { path: 'deployment', select: 'status environment branch commitHash errorMessage' }
  ]);

  return incident.toJSON();
}
