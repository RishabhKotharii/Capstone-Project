import { z } from 'zod';
export const generateSchema = z.object({
  jdId: z.string().regex(/^[a-f\d]{24}$/i),
  // Calendar date in the student's timezone; a full ISO timestamp is accepted and truncated.
  recruitmentDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}/)
    .transform((s) => s.slice(0, 10)),
  hoursPerDay: z.coerce.number().min(1).max(12),
  // Minutes behind UTC, as returned by Date.prototype.getTimezoneOffset().
  timezoneOffset: z.coerce.number().int().min(-840).max(840).default(0),
});
export const taskSchema = z.object({ done: z.boolean() });
export const roadmapIdSchema = z.string().regex(/^[a-f\d]{24}$/i);
export const taskIdSchema = z.string().uuid();
