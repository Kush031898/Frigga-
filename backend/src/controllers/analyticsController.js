import { asyncHandler } from '../middleware/asyncHandler.js';
import * as analyticsService from '../services/analyticsService.js';

export const summary = asyncHandler(async (req, res) => {
  const data = await analyticsService.getAnalyticsSummary(req.user.id, req.query);
  res.status(200).json({ success: true, data });
});
