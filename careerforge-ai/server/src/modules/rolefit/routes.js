import { Router } from 'express';
import { requireAuth } from '../../middleware/auth.js';
import { llmRateLimit } from '../../middleware/llmRateLimit.js';
import { analyze } from './controller.js';
export const rolefitRoutes = Router();
rolefitRoutes.use(requireAuth);
rolefitRoutes.post('/analyze', llmRateLimit, analyze);
