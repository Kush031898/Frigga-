import { asyncHandler } from '../middleware/asyncHandler.js';
import * as logService from '../services/logService.js';

export const list = asyncHandler(async (req, res) => {
  const { items, meta } = await logService.listLogs(req.user.id, req.query);
  res.status(200).json({ success: true, data: items, meta });
});

export const getByDeployment = asyncHandler(async (req, res) => {
  const logs = await logService.getDeploymentLogs(req.user.id, req.params.id);
  res.status(200).json({ success: true, data: logs });
});
