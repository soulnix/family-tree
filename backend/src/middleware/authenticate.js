import { getFirebaseAuth } from '../config/firebase.js';
import { AppError } from './errorHandler.js';

async function authenticate(req, res, next) {
  const authorization = req.get('authorization') || '';
  const match = authorization.match(/^Bearer\s+(.+)$/i);
  if (!match) return next(new AppError(401, 'AUTH_REQUIRED', 'Authentication is required.'));

  try {
    req.user = await getFirebaseAuth().verifyIdToken(match[1], true);
    return next();
  } catch (error) {
    return next(new AppError(401, 'INVALID_TOKEN', 'The sign-in token is invalid or expired.'));
  }
}

export { authenticate };
