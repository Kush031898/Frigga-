import { z } from 'zod';

const httpUrlSchema = z
  .string()
  .trim()
  .url('Repository URL must be a valid URL')
  .refine(
    (url) => url.startsWith('https://') || url.startsWith('http://'),
    'Repository URL must start with http:// or https://'
  );

export const createProjectSchema = z.object({
  name: z.string().trim().min(2, 'Project name must be at least 2 characters').max(100),
  description: z.string().trim().max(500).optional().default(''),
  repoUrl: httpUrlSchema
});

export const updateProjectSchema = z
  .object({
    name: z.string().trim().min(2).max(100).optional(),
    description: z.string().trim().max(500).optional(),
    repoUrl: httpUrlSchema.optional()
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided for update'
  });
