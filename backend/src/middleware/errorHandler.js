import { env } from '../config/env.js';
import { AppError } from '../utils/AppError.js';

export function notFoundHandler(req, _res, next) {
  next(new AppError(`Route not found: ${req.method} ${req.originalUrl}`, 404, 'NOT_FOUND'));
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, _req, res, _next) {
  let statusCode = 500;
  let code = 'INTERNAL_ERROR';
  let message = 'An unexpected error occurred';
  let details;

  if (err instanceof AppError) {
    statusCode = err.statusCode;
    code = err.code;
    message = err.message;
    details = err.details;
  } else if (err.name === 'CastError') {
    statusCode = 400;
    code = 'INVALID_ID';
    message = `Invalid value for field "${err.path}"`;
  } else if (err.name === 'ValidationError') {
    statusCode = 400;
    code = 'VALIDATION_ERROR';
    message = 'Database validation failed';
    details = Object.values(err.errors).map((e) => ({
      field: e.path,
      message: e.message
    }));
  } else if (err.code === 11000) {
    const duplicateFields = Object.keys(err.keyPattern || err.keyValue || {});
    statusCode = 409;
    code = 'DUPLICATE_RESOURCE';
    message = duplicateFields.length
      ? `A record with this ${duplicateFields.join(', ')} already exists`
      : 'Resource already exists';
  } else if (err.name === 'SyntaxError' && err.status === 400 && 'body' in err) {
    statusCode = 400;
    code = 'INVALID_JSON';
    message = 'Malformed JSON payload';
  }

  if (statusCode >= 500 && !env.isTest) {
    console.error('[ERROR]', err);
  }

  const errorPayload = { code, message };
  if (details) errorPayload.details = details;
  if (!env.isProduction && !env.isTest && statusCode >= 500 && err.stack) {
    errorPayload.stack = err.stack;
  }

  return res.status(statusCode).json({
    success: false,
    error: errorPayload
  });
}
