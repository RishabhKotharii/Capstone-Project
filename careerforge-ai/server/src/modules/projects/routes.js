import { Router } from 'express';
import { requireAuth } from '../../middleware/auth.js';
import { llmRateLimit } from '../../middleware/llmRateLimit.js';
import { recommend, latest } from './controller.js';
import { validateObjectIdParam } from '../../middleware/validateObjectId.js';
export const projectsRoutes = Router();
projectsRoutes.use(requireAuth);
projectsRoutes.post('/recommend', llmRateLimit, recommend);
projectsRoutes.get('/for-jd/:jdId', validateObjectIdParam('jdId'), latest);
