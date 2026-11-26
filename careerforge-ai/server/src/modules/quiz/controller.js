import { generateSchema, submitSchema, statsQuerySchema } from './schema.js';
import * as service from './service.js';
export async function generate(req, res) {
  const v = generateSchema.safeParse(req.body);
  if (!v.success)
    return res
      .status(400)
      .json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid quiz request' } });
  res.status(201).json(await service.generate(req.user.sub, v.data));
}
export async function submit(req, res) {
  const v = submitSchema.safeParse(req.body);
  if (!v.success)
    return res
      .status(400)
      .json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid quiz answers' } });
  res.json(await service.submit(req.user.sub, req.params.id, v.data.answers));
}
export async function stats(req, res) {
  const v = statsQuerySchema.safeParse(req.query);
  if (!v.success)
    return res
      .status(400)
      .json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid stats query' } });
  res.json(await service.stats(req.user.sub, v.data.jdId));
}
