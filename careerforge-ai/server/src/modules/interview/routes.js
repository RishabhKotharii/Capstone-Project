import { Router } from 'express';
import multer from 'multer';
import { requireAuth } from '../../middleware/auth.js';
import { llmRateLimit } from '../../middleware/llmRateLimit.js';
import { validateObjectIdParam } from '../../middleware/validateObjectId.js';
import * as c from './controller.js';
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ok =
      file.mimetype.startsWith('audio/') || /\.(webm|wav|mp3|m4a|ogg)$/i.test(file.originalname);
    const err = ok
      ? null
      : Object.assign(new Error('Upload an audio recording'), {
          status: 400,
          code: 'UPLOAD_ERROR',
        });
    cb(err, ok);
  },
});
const parseAudio = (req, res, next) =>
  upload.single('audio')(req, res, (e) => {
    if (e) {
      e.status = e.status || 400;
      e.code = e.code || 'UPLOAD_ERROR';
      return next(e);
    }
    next();
  });
export const interviewRoutes = Router();
interviewRoutes.use(requireAuth);
interviewRoutes.post('/start', llmRateLimit, c.start);
interviewRoutes.post('/transcribe', llmRateLimit, parseAudio, c.transcribe);
interviewRoutes.get('/history', c.getHistory);
interviewRoutes.get('/:id/next', validateObjectIdParam('id'), c.next);
interviewRoutes.post('/:id/answer', validateObjectIdParam('id'), llmRateLimit, c.answer);
interviewRoutes.get('/:id/report', validateObjectIdParam('id'), c.getReport);
