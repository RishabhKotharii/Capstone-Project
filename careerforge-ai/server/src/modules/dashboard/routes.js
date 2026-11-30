import { Router } from 'express';
import { requireAuth } from '../../middleware/auth.js';
import { get } from './controller.js';
export const dashboardRoutes = Router();
dashboardRoutes.use(requireAuth);
dashboardRoutes.get('/:jdId', get);
