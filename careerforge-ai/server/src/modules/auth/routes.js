import { Router } from 'express';
import { register, login, me, google } from './controller.js';
import { requireAuth } from '../../middleware/auth.js';
import { authRateLimit } from '../../middleware/authRateLimit.js';
export const authRoutes = Router();
authRoutes.post('/register', authRateLimit, register);
authRoutes.post('/login', authRateLimit, login);
authRoutes.post('/google', google);
authRoutes.get('/me', requireAuth, me);
