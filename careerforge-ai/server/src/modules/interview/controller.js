import { env } from '../../config/env.js';
import { startSchema, answerSchema } from './schema.js';
import * as service from './service.js';
const fail = (res, status, code, message) => res.status(status).json({ error: { code, message } });
export async function start(req, res) {
  const parsed = startSchema.safeParse(req.body);
  if (!parsed.success) return fail(res, 400, 'VALIDATION_ERROR', 'Invalid interview request');
  const session = await service.startSession(req.user.sub, parsed.data);
  res
    .status(201)
    .json({ sessionId: session.id, count: session.questions.length, status: session.status });
}
export async function next(req, res) {
  const result = await service.nextQuestion(req.user.sub, req.params.id);
  if (!result) return fail(res, 404, 'NOT_FOUND', 'Interview session not found');
  res.json(result);
}
export async function answer(req, res) {
  const parsed = answerSchema.safeParse(req.body);
  if (!parsed.success)
    return fail(res, 400, 'VALIDATION_ERROR', 'Provide a question id, answer, and valid duration');
  res.json(await service.submitAnswer(req.user.sub, req.params.id, parsed.data));
}
export async function getReport(req, res) {
  const result = await service.report(req.user.sub, req.params.id);
  if (!result) return fail(res, 404, 'NOT_FOUND', 'Interview session not found');
  res.json(result);
}
export async function getHistory(req, res) {
  res.json({ sessions: await service.history(req.user.sub) });
}
export async function transcribe(req, res) {
  if (!req.file)
    return fail(res, 400, 'VALIDATION_ERROR', 'Attach an audio file in the audio field');
  if (!env.GROQ_API_KEY)
    return fail(
      res,
      503,
      'TRANSCRIPTION_UNAVAILABLE',
      'Speech transcription is not configured. You can submit a typed answer instead.',
    );
  try {
    const { default: Groq, toFile } = await import('groq-sdk');
    const client = new Groq({ apiKey: env.GROQ_API_KEY });
    const file = await toFile(req.file.buffer, req.file.originalname || 'answer.webm', {
      type: req.file.mimetype || 'audio/webm',
    });
    const result = await client.audio.transcriptions.create({
      file,
      model: env.GROQ_WHISPER_MODEL,
      response_format: 'json',
    });
    res.json({ transcript: result.text || '' });
  } catch (error) {
    if (error.status === 429)
      return fail(
        res,
        429,
        'FREE_QUOTA_REACHED',
        'The free transcription quota is temporarily unavailable. Please type your answer or try again later.',
      );
    return fail(
      res,
      502,
      'TRANSCRIPTION_FAILED',
      'Could not transcribe this recording. You can submit a typed answer instead.',
    );
  }
}
