import 'express-async-errors';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { env } from './config/env.js';
import { connectDB } from './config/db.js';
import { authRoutes } from './modules/auth/routes.js';
import { errorHandler, notFound } from './middleware/error.js';
import { profileRoutes } from './modules/profile/routes.js';
import { jdRoutes } from './modules/jd/routes.js';
import { resumeRoutes } from './modules/resume/routes.js';
import { interviewRoutes } from './modules/interview/routes.js';
import { quizRoutes } from './modules/quiz/routes.js';
import { roadmapRoutes } from './modules/roadmap/routes.js';
import { rolefitRoutes } from './modules/rolefit/routes.js';
import { projectsRoutes } from './modules/projects/routes.js';
import { dashboardRoutes } from './modules/dashboard/routes.js';
export const app = express();
app.set('trust proxy', 1);
app.use(helmet());
app.use(cors({ origin: env.CLIENT_ORIGIN }));
app.use(express.json({ limit: '1mb' }));
app.use(
  '/api/',
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 200,
    standardHeaders: true,
    legacyHeaders: false,
    skip: () => process.env.RATE_LIMIT_DISABLED === '1',
  }),
);
app.get('/health', (_req, res) => res.json({ status: 'ok', service: 'careerforge-api' }));
app.use('/api/auth', authRoutes);
app.use('/api/profile', profileRoutes);
app.use('/api/jd', jdRoutes);
app.use('/api/resume', resumeRoutes);
app.use('/api/interview', interviewRoutes);
app.use('/api/quiz', quizRoutes);
app.use('/api/roadmap', roadmapRoutes);
app.use('/api/rolefit', rolefitRoutes);
app.use('/api/projects', projectsRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use(notFound);
app.use(errorHandler);
if (process.env.NODE_ENV !== 'test') {
  connectDB()
    .then(() => app.listen(env.PORT, () => console.info(`API listening on ${env.PORT}`)))
    .catch((e) => {
      console.error('Startup failed', e);
      process.exit(1);
    });
}
