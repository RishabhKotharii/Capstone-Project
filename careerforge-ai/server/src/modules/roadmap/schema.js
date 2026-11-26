import { z } from 'zod';
export const generateSchema = z.object({
  jdId: z.string().regex(/^[a-f\d]{24}$/i),
  recruitmentDate: z.coerce.date(),
  hoursPerDay: z.coerce.number().min(1).max(12),
});
export const taskSchema = z.object({ done: z.boolean() });
export const roadmapIdSchema = z.string().regex(/^[a-f\d]{24}$/i);
export const taskIdSchema = z.string().uuid();
