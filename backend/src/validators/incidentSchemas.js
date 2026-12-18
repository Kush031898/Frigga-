import { z } from 'zod';
import { INCIDENT_SEVERITIES, INCIDENT_STATUSES } from '../models/Incident.js';
import { objectIdSchema, paginationQuerySchema } from './commonSchemas.js';

export const createIncidentSchema = z.object({
  deploymentId: objectIdSchema,
  title: z.string().trim().min(3, 'Title must be at least 3 characters').max(150),
  description: z.string().trim().max(1000).optional().default(''),
  severity: z.enum(INCIDENT_SEVERITIES)
});

export const updateIncidentSchema = z
  .object({
    status: z.enum(INCIDENT_STATUSES).optional(),
    severity: z.enum(INCIDENT_SEVERITIES).optional(),
    resolutionNotes: z.string().trim().max(1000).optional()
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided for update'
  });

export const listIncidentsQuerySchema = z.object({
  projectId: objectIdSchema.optional(),
  deploymentId: objectIdSchema.optional(),
  status: z.enum(INCIDENT_STATUSES).optional(),
  severity: z.enum(INCIDENT_SEVERITIES).optional(),
  ...paginationQuerySchema
});

export const analyticsQuerySchema = z.object({
  days: z.coerce.number().int().min(1).max(90).default(14),
  projectId: objectIdSchema.optional()
});
