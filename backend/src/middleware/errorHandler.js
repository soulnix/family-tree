class AppError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function asyncHandler(handler) {
  return function wrapped(req, res, next) {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
}

function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);
  if (error && error.type === 'entity.too.large') {
    return res.status(413).json({ error: { code: 'BODY_TOO_LARGE', message: 'Request body is too large.' } });
  }
  if (error instanceof SyntaxError && error.status === 400 && Object.prototype.hasOwnProperty.call(error, 'body')) {
    return res.status(400).json({ error: { code: 'INVALID_JSON', message: 'Request body must be valid JSON.' } });
  }
  if (error && error.code === 'CORS_ORIGIN_DENIED') {
    return res.status(403).json({ error: { code: error.code, message: 'This origin is not allowed.' } });
  }
  if (error && error.code === '23503') {
    return res.status(409).json({ error: { code: 'RELATED_RECORD_EXISTS', message: 'The record is still referenced by related data.' } });
  }
  if (error && error.code === '23505') {
    return res.status(409).json({ error: { code: 'DUPLICATE_ID', message: 'A record with that ID already exists.' } });
  }
  if (error && error.code === '23514') {
    const code = String(error.message || '').includes('FATHER_CYCLE') ? 'FATHER_CYCLE' : 'INVALID_RELATIONSHIP';
    return res.status(400).json({ error: { code, message: 'The family relationship is invalid.' } });
  }
  if (error instanceof AppError) {
    return res.status(error.status).json({ error: { code: error.code, message: error.message } });
  }
  if (error && error.status === 429) {
    return res.status(429).json({ error: { code: 'RATE_LIMITED', message: 'Too many requests. Please try again later.' } });
  }

  console.error('Unhandled API error', {
    method: req.method,
    path: req.path,
    error: error && error.message,
  });
  return res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'An unexpected server error occurred.' } });
}

export { AppError, asyncHandler, errorHandler };
