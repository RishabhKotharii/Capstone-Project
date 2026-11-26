export function notFound(_req, res) {
  res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Route not found' } });
}
export function errorHandler(err, _req, res, _next) {
  if ((err.status || 500) >= 500) console.error(err);
  const status = err.status || 500;
  res.status(status).json({
    error: {
      code: err.code || 'INTERNAL_ERROR',
      message: status === 500 ? 'Internal server error' : err.message,
      ...(err.details && typeof err.details === 'object' ? { details: err.details } : {}),
    },
  });
}
