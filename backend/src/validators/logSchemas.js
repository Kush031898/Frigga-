import { z } from 'zod';
import { DEPLOYMENT_STATUSES } from '../models/Deployment.js';
import { LOG_LEVELS } from '../models/DeploymentLog.js';
import { objectIdSchema, paginationQuerySchema } from './commonSchemas.js';

export const listLogsQuerySchema = z.object({
  projectId: objectIdSchema.optional(),
  deploymentId: objectIdSchema.optional(),
  status: z.enum(DEPLOYMENT_STATUSES).optional(),
  level: z.enum(LOG_LEVELS).optional(),
  ...paginationQuerySchema
});
