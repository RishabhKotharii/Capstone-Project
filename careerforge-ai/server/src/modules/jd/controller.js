import mammoth from 'mammoth';
import { PDFParse } from 'pdf-parse';
import { createJdSchema, updateJdSchema } from './schema.js';
import * as service from './service.js';
function bad(message, code = 'VALIDATION_ERROR', status = 400) {
  const e = new Error(message);
  e.code = code;
  e.status = status;
  return e;
}
export async function create(req, res) {
  let text = req.body.text || '';
  if (req.file) {
    if (
      req.file.mimetype === 'application/pdf' ||
      req.file.originalname.toLowerCase().endsWith('.pdf')
    ) {
      const parser = new PDFParse({ data: new Uint8Array(req.file.buffer) });
      try {
        text = (await parser.getText()).text;
      } catch {
        throw bad(
          'Could not read this PDF. Upload a valid text-based PDF.',
          'DOCUMENT_PARSE_ERROR',
        );
      } finally {
        await parser.destroy();
      }
    } else if (
      req.file.originalname.toLowerCase().endsWith('.docx') ||
      req.file.mimetype ===
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    )
      text = (await mammoth.extractRawText({ buffer: req.file.buffer })).value;
    else throw bad('Upload a PDF or DOCX file');
  }
  const valid = createJdSchema.safeParse({ ...req.body, text });
  if (!valid.success) throw bad(valid.error.issues[0]?.message || 'Invalid job description');
  if (!text.trim()) throw bad('The uploaded document contains no readable text');
  const jd = await service.createJd(req.user.sub, {
    company: valid.data.company,
    roleTitle: valid.data.roleTitle,
    rawText: text.trim(),
  });
  res.status(201).json({ jd });
}
export async function list(req, res) {
  res.json({ jds: await service.listJds(req.user.sub) });
}
export async function detail(req, res) {
  const jd = await service.getJd(req.user.sub, req.params.id);
  if (!jd) throw bad('Job description not found', 'NOT_FOUND', 404);
  res.json({ jd });
}
export async function update(req, res) {
  const valid = updateJdSchema.safeParse(req.body);
  if (!valid.success) throw bad(valid.error.issues[0]?.message || 'Invalid job description update');
  const jd = await service.updateJd(req.user.sub, req.params.id, valid.data);
  if (!jd) throw bad('Job description not found', 'NOT_FOUND', 404);
  res.json({ jd });
}
export async function reanalyze(req, res) {
  const jd = await service.reanalyzeJd(req.user.sub, req.params.id);
  if (!jd) throw bad('Job description not found', 'NOT_FOUND', 404);
  res.json({ jd });
}
export async function remove(req, res) {
  if (!(await service.deleteJd(req.user.sub, req.params.id)))
    throw bad('Job description not found', 'NOT_FOUND', 404);
  res.status(204).end();
}
