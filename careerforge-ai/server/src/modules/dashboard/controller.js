import { dashboardParamsSchema } from './schema.js';
import { getDashboard } from './service.js';
export async function get(req, res) {
  const parsed = dashboardParamsSchema.safeParse(req.params);
  if (!parsed.success)
    return res
      .status(400)
      .json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid job description id' } });
  const dashboard = await getDashboard(req.user.sub, parsed.data.jdId);
  if (!dashboard)
    return res
      .status(404)
      .json({ error: { code: 'NOT_FOUND', message: 'Job description not found' } });
  return res.json(dashboard);
}
