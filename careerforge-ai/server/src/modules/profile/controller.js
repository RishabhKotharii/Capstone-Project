import { profileUpdateSchema } from './schema.js';
import * as service from './service.js';
export async function get(req, res) {
  res.json({ profile: await service.getProfile(req.user.sub) });
}
export async function put(req, res) {
  const parsed = profileUpdateSchema.safeParse(req.body);
  if (!parsed.success)
    return res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid profile data',
        details: parsed.error.flatten(),
      },
    });
  res.json({ profile: await service.saveProfile(req.user.sub, parsed.data) });
}
