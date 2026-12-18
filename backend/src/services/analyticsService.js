import mongoose from 'mongoose';
import { Deployment, DEPLOYMENT_ENVIRONMENTS } from '../models/Deployment.js';
import { Incident } from '../models/Incident.js';

function formatDateKey(date) {
  return date.toISOString().slice(0, 10);
}

/**
 * Generates an unbroken list of YYYY-MM-DD keys ending today so trend charts
 * display zero-count days cleanly instead of skipping dates.
 */
function buildDateRange(days) {
  const keys = [];
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);

  for (let i = days - 1; i >= 0; i -= 1) {
    const d = new Date(today);
    d.setUTCDate(today.getUTCDate() - i);
    keys.push(formatDateKey(d));
  }
  return keys;
}

export async function getAnalyticsSummary(ownerId, { days = 14, projectId }) {
  const ownerObjectId = new mongoose.Types.ObjectId(ownerId);
  const match = { triggeredBy: ownerObjectId };
  const incidentMatch = { reportedBy: ownerObjectId, status: { $in: ['Open', 'Investigating'] } };

  if (projectId) {
    const projectObjectId = new mongoose.Types.ObjectId(projectId);
    match.project = projectObjectId;
    incidentMatch.project = projectObjectId;
  }

  const startDate = new Date();
  startDate.setUTCHours(0, 0, 0, 0);
  startDate.setUTCDate(startDate.getUTCDate() - (days - 1));

  const [facetResults, openIncidents, recentActivity] = await Promise.all([
    Deployment.aggregate([
      { $match: match },
      {
        $facet: {
          totals: [
            {
              $group: {
                _id: null,
                total: { $sum: 1 },
                queued: { $sum: { $cond: [{ $eq: ['$status', 'Queued'] }, 1, 0] } },
                running: { $sum: { $cond: [{ $eq: ['$status', 'Running'] }, 1, 0] } },
                successful: { $sum: { $cond: [{ $eq: ['$status', 'Successful'] }, 1, 0] } },
                failed: { $sum: { $cond: [{ $eq: ['$status', 'Failed'] }, 1, 0] } },
                avgDurationMs: { $avg: '$durationMs' }
              }
            }
          ],
          trends: [
            { $match: { createdAt: { $gte: startDate } } },
            {
              $group: {
                _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
                total: { $sum: 1 },
                successful: { $sum: { $cond: [{ $eq: ['$status', 'Successful'] }, 1, 0] } },
                failed: { $sum: { $cond: [{ $eq: ['$status', 'Failed'] }, 1, 0] } }
              }
            },
            { $sort: { _id: 1 } }
          ],
          byEnvironment: [
            {
              $group: {
                _id: '$environment',
                total: { $sum: 1 },
                successful: { $sum: { $cond: [{ $eq: ['$status', 'Successful'] }, 1, 0] } },
                failed: { $sum: { $cond: [{ $eq: ['$status', 'Failed'] }, 1, 0] } }
              }
            }
          ]
        }
      }
    ]),
    Incident.countDocuments(incidentMatch),
    Deployment.find(match).populate('project', 'name').sort({ createdAt: -1 }).limit(8)
  ]);

  const raw = facetResults[0] || { totals: [], trends: [], byEnvironment: [] };
  const t = raw.totals[0] || {
    total: 0,
    queued: 0,
    running: 0,
    successful: 0,
    failed: 0,
    avgDurationMs: null
  };

  const completed = t.successful + t.failed;
  const successRate = completed > 0 ? Number(((t.successful / completed) * 100).toFixed(1)) : 0;

  const trendMap = new Map(raw.trends.map((item) => [item._id, item]));
  const trends = buildDateRange(days).map((date) => {
    const entry = trendMap.get(date);
    return {
      date,
      total: entry?.total || 0,
      successful: entry?.successful || 0,
      failed: entry?.failed || 0
    };
  });

  const envMap = new Map(raw.byEnvironment.map((item) => [item._id, item]));
  const byEnvironment = DEPLOYMENT_ENVIRONMENTS.map((environment) => {
    const entry = envMap.get(environment);
    return {
      environment,
      total: entry?.total || 0,
      successful: entry?.successful || 0,
      failed: entry?.failed || 0
    };
  });

  return {
    totals: {
      total: t.total,
      queued: t.queued,
      running: t.running,
      successful: t.successful,
      failed: t.failed,
      successRate,
      avgDurationMs: t.avgDurationMs !== null ? Math.round(t.avgDurationMs) : null,
      openIncidents
    },
    trends,
    byEnvironment,
    recentActivity: recentActivity.map((d) => d.toJSON())
  };
}
