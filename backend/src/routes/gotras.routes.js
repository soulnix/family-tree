import { Router } from 'express';
import { create, get, list, remove } from '../controllers/gotras.controller.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { authenticate } from '../middleware/authenticate.js';
import { requireAdmin } from '../middleware/requireAdmin.js';
import { writeRateLimit } from '../middleware/rateLimits.js';

const router = Router();
router.get('/', asyncHandler(list));
router.get('/:id', asyncHandler(get));
router.post('/', writeRateLimit, authenticate, requireAdmin, asyncHandler(create));
router.delete('/:id', writeRateLimit, authenticate, requireAdmin, asyncHandler(remove));

export default router;
