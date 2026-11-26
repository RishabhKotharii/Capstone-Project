import { z } from 'zod';
const idSchema = z.string().regex(/^[a-f\d]{24}$/i);
export function validateObjectIdParam(...names) {
  return (req, res, next) => {
    if (names.some((name) => !idSchema.safeParse(req.params[name]).success))
      return res
        .status(400)
        .json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid resource id' } });
    next();
  };
}
