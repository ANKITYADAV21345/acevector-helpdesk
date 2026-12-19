export class AppError extends Error {
  constructor(status, message, code = 'ERROR', details = undefined) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

export function notFoundHandler(req, _res, next) {
  next(new AppError(404, `Route not found: ${req.method} ${req.originalUrl}`, 'NOT_FOUND'));
}

export function errorHandler(err, _req, res, _next) {
  const status = err.status || (err.code === 'LIMIT_FILE_SIZE' ? 413 : 500);
  const code = err.code === 'LIMIT_FILE_SIZE' ? 'FILE_TOO_LARGE' : (err.code || 'INTERNAL_ERROR');
  const message =
    err.code === 'LIMIT_FILE_SIZE'
      ? 'Uploaded file exceeds the maximum allowed size.'
      : status >= 500
        ? 'An unexpected server error occurred.'
        : err.message;
  if (status >= 500) console.error('[api:error]', err);
  const payload = { error: { code, message } };
  if (err.details) payload.error.details = err.details;
  res.status(status).json(payload);
}
