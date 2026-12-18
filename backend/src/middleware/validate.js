import { AppError } from '../utils/AppError.js';

/**
 * Validates req.body, req.query, and/or req.params against Zod schemas.
 * Replaces validated sections with parsed output so unknown fields are stripped.
 */
export function validate(schemas) {
  return (req, _res, next) => {
    const details = [];

    for (const target of ['params', 'query', 'body']) {
      const schema = schemas[target];
      if (!schema) continue;

      const result = schema.safeParse(req[target]);
      if (!result.success) {
        for (const issue of result.error.issues) {
          details.push({
            location: target,
            field: issue.path.join('.') || target,
            message: issue.message
          });
        }
      } else {
        req[target] = result.data;
      }
    }

    if (details.length > 0) {
      return next(new AppError('Request validation failed', 400, 'VALIDATION_ERROR', details));
    }

    return next();
  };
}
