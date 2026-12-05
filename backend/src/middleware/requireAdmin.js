import { AppError } from './errorHandler.js';

function requireAdmin(req, res, next) {
  if (req.user && (req.user.admin === true || req.user.role === 'admin')) return next();
  return next(new AppError(403, 'ADMIN_REQUIRED', 'Administrator access is required.'));
}

export { requireAdmin };
