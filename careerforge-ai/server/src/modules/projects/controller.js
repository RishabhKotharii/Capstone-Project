import { recommendSchema } from './schema.js';
import * as service from './service.js';
export async function recommend(req, res) {
  const p = recommendSchema.safeParse(req.body);
  if (!p.success)
    return res
      .status(400)
      .json({ error: { code: 'VALIDATION_ERROR', message: 'Provide a valid job description id' } });
  res.json({ recommendation: await service.recommend(req.user.sub, p.data.jdId) });
}
export async function latest(req, res) {
  res.json({ recommendation: await service.saved(req.user.sub, req.params.jdId) });
}
