import { Router } from 'express';
import { create, list, remove } from '../controllers/castes.controller.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { authenticate } from '../middleware/authenticate.js';
import { requireAdmin } from '../middleware/requireAdmin.js';
import { writeRateLimit } from '../middleware/rateLimits.js';

const router = Router();
router.get('/', asyncHandler(list));
router.post('/', writeRateLimit, authenticate, requireAdmin, asyncHandler(create));
router.delete('/:id', writeRateLimit, authenticate, requireAdmin, asyncHandler(remove));

export default router;
