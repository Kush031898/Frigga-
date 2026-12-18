import { asyncHandler } from '../middleware/asyncHandler.js';
import * as deploymentService from '../services/deploymentService.js';

export const list = asyncHandler(async (req, res) => {
  const { items, meta } = await deploymentService.listDeployments(req.user.id, req.query);
  res.status(200).json({ success: true, data: items, meta });
});

export const create = asyncHandler(async (req, res) => {
  const deployment = await deploymentService.createDeployment(req.user.id, req.body);
  res.status(201).json({ success: true, data: deployment });
});

export const getById = asyncHandler(async (req, res) => {
  const deployment = await deploymentService.getDeploymentById(req.user.id, req.params.id);
  res.status(200).json({ success: true, data: deployment });
});

export const remove = asyncHandler(async (req, res) => {
  await deploymentService.deleteDeployment(req.user.id, req.params.id);
  res.status(204).send();
});
