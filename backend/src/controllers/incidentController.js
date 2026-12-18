import { asyncHandler } from '../middleware/asyncHandler.js';
import * as incidentService from '../services/incidentService.js';

export const list = asyncHandler(async (req, res) => {
  const { items, meta } = await incidentService.listIncidents(req.user.id, req.query);
  res.status(200).json({ success: true, data: items, meta });
});

export const create = asyncHandler(async (req, res) => {
  const incident = await incidentService.createIncident(req.user.id, req.body);
  res.status(201).json({ success: true, data: incident });
});

export const getById = asyncHandler(async (req, res) => {
  const incident = await incidentService.getIncidentById(req.user.id, req.params.id);
  res.status(200).json({ success: true, data: incident });
});

export const update = asyncHandler(async (req, res) => {
  const incident = await incidentService.updateIncident(req.user.id, req.params.id, req.body);
  res.status(200).json({ success: true, data: incident });
});
