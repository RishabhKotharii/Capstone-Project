import { Router } from 'express';
import { register, login } from './controller.js';
import { authRateLimit } from '../../middleware/authRateLimit.js';
export const authRoutes = Router();
authRoutes.post('/register', authRateLimit, register);
authRoutes.post('/login', authRateLimit, login);
