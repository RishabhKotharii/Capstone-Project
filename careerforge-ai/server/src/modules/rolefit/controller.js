import { analyzeSchema } from './schema.js';
import * as service from './service.js';
export async function analyze(req, res) {
  const p = analyzeSchema.safeParse(req.body);
  if (!p.success)
    return res
      .status(400)
      .json({ error: { code: 'VALIDATION_ERROR', message: 'Provide a valid job description id' } });
  res.json({ analysis: await service.analyze(req.user.sub, p.data.jdId) });
}
