import { Router } from 'express';
import multer from 'multer';
import { requireAuth } from '../../middleware/auth.js';
import { validateObjectIdParam } from '../../middleware/validateObjectId.js';
import * as c from './controller.js';
export const resumeRoutes = Router();
resumeRoutes.use(requireAuth);
const pdfUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const isPdf = file.mimetype === 'application/pdf' || /\.pdf$/i.test(file.originalname);
    cb(
      isPdf
        ? null
        : Object.assign(new Error('Upload a PDF resume'), { status: 400, code: 'UPLOAD_ERROR' }),
      isPdf,
    );
  },
});
const parsePdf = (req, res, next) =>
  pdfUpload.single('file')(req, res, (error) => {
    if (error) {
      error.status = error.status || 400;
      error.code = error.code || 'UPLOAD_ERROR';
      return next(error);
    }
    next();
  });
resumeRoutes.post('/evaluate-upload', parsePdf, c.evaluateUploaded);
resumeRoutes.post('/generate', c.generate);
resumeRoutes.get('/:id/pdf', validateObjectIdParam('id'), c.pdf);
resumeRoutes.get('/for-jd/:jdId', validateObjectIdParam('jdId'), c.latest);
