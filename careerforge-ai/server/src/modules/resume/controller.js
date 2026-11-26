import { evaluateUploadedResumeSchema, generateResumeSchema } from './schema.js';
import * as service from './service.js';
import { writeResumePdf } from '../../services/pdf/resumePdf.js';
export async function generate(req, res) {
  const v = generateResumeSchema.safeParse(req.body);
  if (!v.success)
    return res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid resume request',
        details: v.error.flatten(),
      },
    });
  res.status(201).json({ resume: await service.generate(req.user.sub, v.data.jdId) });
}
export async function get(req, res) {
  const resume = await service.getResume(req.user.sub, req.params.id);
  if (!resume)
    return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Resume not found' } });
  res.json({ resume });
}
export async function pdf(req, res) {
  const resume = await service.getResume(req.user.sub, req.params.id);
  if (!resume)
    return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Resume not found' } });
  writeResumePdf(resume, res);
}

export async function evaluateUploaded(req, res) {
  const parsed = evaluateUploadedResumeSchema.safeParse(req.body);
  if (!parsed.success)
    return res.status(400).json({
      error: { code: 'VALIDATION_ERROR', message: 'Provide a valid target job description.' },
    });
  if (!req.file)
    return res.status(400).json({
      error: { code: 'VALIDATION_ERROR', message: 'Choose a PDF resume to evaluate.' },
    });
  const { PDFParse } = await import('pdf-parse');
  let parser;
  let text;
  try {
    parser = new PDFParse({ data: new Uint8Array(req.file.buffer) });
    text = (await parser.getText()).text;
  } catch {
    const error = new Error('Could not read this PDF. Upload a valid, text-based PDF resume.');
    error.status = 400;
    error.code = 'DOCUMENT_PARSE_ERROR';
    throw error;
  } finally {
    if (parser) await parser.destroy().catch(() => {});
  }
  if (!text?.trim()) {
    const error = new Error(
      'This PDF has no extractable text. Scanned PDFs need OCR before upload.',
    );
    error.status = 400;
    error.code = 'EMPTY_DOCUMENT';
    throw error;
  }
  if (text.length > 100000) {
    const error = new Error(
      'This PDF contains too much text. Upload a resume under 100,000 extracted characters.',
    );
    error.status = 413;
    error.code = 'DOCUMENT_TOO_LARGE';
    throw error;
  }
  res.json({
    evaluation: await service.evaluateUploadedResume(req.user.sub, parsed.data.jdId, text),
  });
}
