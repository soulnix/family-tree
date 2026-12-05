import { Router } from 'express';
import { list } from '../controllers/audit.controller.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { authenticate } from '../middleware/authenticate.js';
import { requireAdmin } from '../middleware/requireAdmin.js';

const router = Router();
router.get('/', authenticate, requireAdmin, asyncHandler(list));

export default router;
