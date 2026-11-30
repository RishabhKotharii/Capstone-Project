import { generateSchema, taskSchema, roadmapIdSchema, taskIdSchema } from './schema.js';
import * as service from './service.js';
const fail = (res, status, code, message) => res.status(status).json({ error: { code, message } });
export async function generate(req, res) {
  const p = generateSchema.safeParse(req.body);
  if (!p.success)
    return fail(
      res,
      400,
      'VALIDATION_ERROR',
      'Provide a target role, recruitment date, and 1–12 preparation hours per day',
    );
  const today = service.localDay(p.data.timezoneOffset);
  if (p.data.recruitmentDate <= today)
    return fail(res, 400, 'INVALID_DATE', 'Recruitment date must be in the future');
  if (service.daysBetween(today, p.data.recruitmentDate) > service.MAX_PLAN_DAYS)
    return fail(
      res,
      400,
      'INVALID_DATE',
      `Choose a recruitment date within ${service.MAX_PLAN_DAYS} days. For later dates, plan the final ${service.MAX_PLAN_DAYS} days.`,
    );
  res.status(201).json({ roadmap: await service.generate(req.user.sub, p.data) });
}
export async function getForJd(req, res) {
  if (!roadmapIdSchema.safeParse(req.params.jdId).success)
    return fail(res, 400, 'VALIDATION_ERROR', 'Invalid job description id');
  // No plan yet is a normal state, not an error: return null like the other for-jd routes.
  res.json({ roadmap: await service.getForJd(req.user.sub, req.params.jdId) });
}
export async function task(req, res) {
  if (
    !roadmapIdSchema.safeParse(req.params.id).success ||
    !taskIdSchema.safeParse(req.params.taskId).success
  )
    return fail(res, 400, 'VALIDATION_ERROR', 'Invalid roadmap or task id');
  const p = taskSchema.safeParse(req.body);
  if (!p.success) return fail(res, 400, 'VALIDATION_ERROR', 'Provide a boolean done value');
  const roadmap = await service.updateTask(
    req.user.sub,
    req.params.id,
    req.params.taskId,
    p.data.done,
  );
  if (!roadmap) return fail(res, 404, 'NOT_FOUND', 'Roadmap not found');
  res.json({ roadmap });
}
export async function recompute(req, res) {
  if (!roadmapIdSchema.safeParse(req.params.id).success)
    return fail(res, 400, 'VALIDATION_ERROR', 'Invalid roadmap id');
  const roadmap = await service.recompute(req.user.sub, req.params.id);
  if (!roadmap) return fail(res, 404, 'NOT_FOUND', 'Roadmap not found');
  res.json({ roadmap });
}
