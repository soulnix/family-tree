import { Router } from 'express';
import { create, get, list, reassignChildren, remove, search, update } from '../controllers/people.controller.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { authenticate } from '../middleware/authenticate.js';
import { requireAdmin } from '../middleware/requireAdmin.js';
import { writeRateLimit } from '../middleware/rateLimits.js';

const router = Router();
router.get('/search', asyncHandler(search));
function authorizeAllPeople(req, res, next) {
  if (req.query.all !== 'true') return next();
  return authenticate(req, res, error => {
    if (error) return next(error);
    return requireAdmin(req, res, next);
  });
}
router.get('/', authorizeAllPeople, asyncHandler(list));
router.get('/:id', asyncHandler(get));
router.post('/', writeRateLimit, authenticate, requireAdmin, asyncHandler(create));
router.post('/reassign-children', writeRateLimit, authenticate, requireAdmin, asyncHandler(reassignChildren));
router.put('/:id', writeRateLimit, authenticate, requireAdmin, asyncHandler(update));
router.delete('/:id', writeRateLimit, authenticate, requireAdmin, asyncHandler(remove));

export default router;
