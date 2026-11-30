import { Router } from 'express';
import { requireAuth } from '../../middleware/auth.js';
import { llmRateLimit } from '../../middleware/llmRateLimit.js';
import { analyze, latest } from './controller.js';
import { validateObjectIdParam } from '../../middleware/validateObjectId.js';
export const rolefitRoutes = Router();
rolefitRoutes.use(requireAuth);
rolefitRoutes.post('/analyze', llmRateLimit, analyze);
rolefitRoutes.get('/for-jd/:jdId', validateObjectIdParam('jdId'), latest);
