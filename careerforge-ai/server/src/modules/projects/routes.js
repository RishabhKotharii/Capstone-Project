import { Router } from 'express';
import { requireAuth } from '../../middleware/auth.js';
import { llmRateLimit } from '../../middleware/llmRateLimit.js';
import { recommend } from './controller.js';
export const projectsRoutes = Router();
projectsRoutes.use(requireAuth);
projectsRoutes.post('/recommend', llmRateLimit, recommend);
