/**
 * Wraps an async Express handler so rejected promises are forwarded to next(err).
 */
export function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}
