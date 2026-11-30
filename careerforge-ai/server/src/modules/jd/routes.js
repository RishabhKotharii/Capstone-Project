import { Router } from 'express';
import multer from 'multer';
import { requireAuth } from '../../middleware/auth.js';
import { llmRateLimit } from '../../middleware/llmRateLimit.js';
import { validateObjectIdParam } from '../../middleware/validateObjectId.js';
import * as c from './controller.js';
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ok =
      [
        'application/pdf',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      ].includes(file.mimetype) || /\.(pdf|docx)$/i.test(file.originalname);
    const err = ok
      ? null
      : Object.assign(new Error('Upload a PDF or DOCX file'), {
          status: 400,
          code: 'UPLOAD_ERROR',
        });
    cb(err, ok);
  },
});
const parseUpload = (req, res, next) =>
  upload.single('file')(req, res, (err) => {
    if (err) {
      err.status = err.status || 400;
      err.code = err.code || 'UPLOAD_ERROR';
      return next(err);
    }
    next();
  });
export const jdRoutes = Router();
jdRoutes.use(requireAuth);
jdRoutes.post('/', llmRateLimit, parseUpload, c.create);
jdRoutes.get('/', c.list);
jdRoutes.get('/:id', validateObjectIdParam('id'), c.detail);
jdRoutes.patch('/:id', validateObjectIdParam('id'), c.update);
jdRoutes.post('/:id/reanalyze', validateObjectIdParam('id'), llmRateLimit, c.reanalyze);
jdRoutes.delete('/:id', validateObjectIdParam('id'), c.remove);
