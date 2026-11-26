import { Router } from 'express';
import { requireAuth } from '../../middleware/auth.js';
import { llmRateLimit } from '../../middleware/llmRateLimit.js';
import { get } from './controller.js';
export const dashboardRoutes = Router();
dashboardRoutes.use(requireAuth);
dashboardRoutes.get('/:jdId', llmRateLimit, get);
