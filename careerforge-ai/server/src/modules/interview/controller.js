import { startSchema, answerSchema } from './schema.js';
import * as service from './service.js';
const fail = (res, status, code, message) => res.status(status).json({ error: { code, message } });
export async function start(req, res) {
  const parsed = startSchema.safeParse(req.body);
  if (!parsed.success) return fail(res, 400, 'VALIDATION_ERROR', 'Invalid interview request');
  const session = await service.startSession(req.user.sub, parsed.data);
  res.status(201).json({
    sessionId: session.id,
    count: session.questions.length,
    status: session.status,
    ai: session.questionSource,
  });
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
const JD_ID = /^[a-f\d]{24}$/i;
export async function getHistory(req, res) {
  if (!JD_ID.test(req.query.jdId || ''))
    return fail(res, 400, 'VALIDATION_ERROR', 'Provide a valid jdId');
  res.json({ sessions: await service.history(req.user.sub, req.query.jdId) });
}
export async function getActive(req, res) {
  res.json({ session: await service.active(req.user.sub, req.params.jdId) });
}
export async function discard(req, res) {
  if (!(await service.discard(req.user.sub, req.params.id)))
    return fail(res, 404, 'NOT_FOUND', 'No active interview with that id');
  res.status(204).end();
}
