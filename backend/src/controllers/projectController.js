import { asyncHandler } from '../middleware/asyncHandler.js';
import * as projectService from '../services/projectService.js';

export const list = asyncHandler(async (req, res) => {
  const projects = await projectService.listProjects(req.user.id);
  res.status(200).json({ success: true, data: projects });
});

export const create = asyncHandler(async (req, res) => {
  const project = await projectService.createProject(req.user.id, req.body);
  res.status(201).json({ success: true, data: project });
});

export const getById = asyncHandler(async (req, res) => {
  const project = await projectService.getProjectById(req.user.id, req.params.id);
  res.status(200).json({ success: true, data: project });
});

export const update = asyncHandler(async (req, res) => {
  const project = await projectService.updateProject(req.user.id, req.params.id, req.body);
  res.status(200).json({ success: true, data: project });
});

export const remove = asyncHandler(async (req, res) => {
  await projectService.deleteProject(req.user.id, req.params.id);
  res.status(204).send();
});
