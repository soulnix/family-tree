import { Router } from 'express';
import { currentUser } from '../controllers/auth.controller.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { authenticate } from '../middleware/authenticate.js';
import { requireAdmin } from '../middleware/requireAdmin.js';
import { authRateLimit } from '../middleware/rateLimits.js';

const router = Router();
router.get('/me', authRateLimit, authenticate, requireAdmin, asyncHandler(currentUser));

export default router;
