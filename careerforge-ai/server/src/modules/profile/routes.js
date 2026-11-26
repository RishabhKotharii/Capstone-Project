import { Router } from 'express';
import { requireAuth } from '../../middleware/auth.js';
import { get, put } from './controller.js';
export const profileRoutes = Router();
profileRoutes.use(requireAuth);
profileRoutes.get('/', get);
profileRoutes.put('/', put);
