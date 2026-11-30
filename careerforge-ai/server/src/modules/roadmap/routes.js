import { Router } from 'express';
import { requireAuth } from '../../middleware/auth.js';
import * as controller from './controller.js';
export const roadmapRoutes = Router();
roadmapRoutes.use(requireAuth);
roadmapRoutes.post('/generate', controller.generate);
roadmapRoutes.get('/for-jd/:jdId', controller.getForJd);
roadmapRoutes.patch('/:id/task/:taskId', controller.task);
roadmapRoutes.post('/:id/recompute', controller.recompute);
