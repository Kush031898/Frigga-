import { z } from 'zod';
import { DEPLOYMENT_ENVIRONMENTS, DEPLOYMENT_STATUSES } from '../models/Deployment.js';
import { objectIdSchema, paginationQuerySchema } from './commonSchemas.js';

export const createDeploymentSchema = z.object({
  projectId: objectIdSchema,
  environment: z.enum(DEPLOYMENT_ENVIRONMENTS),
  branch: z.string().trim().min(1, 'Branch name is required').max(100),
  commitHash: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-f0-9]{7,40}$/, 'Commit hash must be 7-40 hexadecimal characters'),
  commitMessage: z.string().trim().max(200).optional().default(''),
  details: z.string().trim().max(1000).optional().default(''),
  simulationOutcome: z.enum(['auto', 'success', 'fail']).optional().default('auto')
});

export const listDeploymentsQuerySchema = z.object({
  projectId: objectIdSchema.optional(),
  status: z.enum(DEPLOYMENT_STATUSES).optional(),
  environment: z.enum(DEPLOYMENT_ENVIRONMENTS).optional(),
  ...paginationQuerySchema
});
