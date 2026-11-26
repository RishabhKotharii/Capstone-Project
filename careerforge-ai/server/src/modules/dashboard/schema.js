import { z } from 'zod';
export const dashboardParamsSchema = z.object({ jdId: z.string().regex(/^[a-f\d]{24}$/i) });
