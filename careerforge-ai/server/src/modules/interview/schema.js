import { z } from 'zod';
export const startSchema = z.object({
  jdId: z.string().regex(/^[a-f\d]{24}$/i),
  count: z.coerce.number().int().min(1).max(15).default(5),
  difficulty: z.enum(['easy', 'medium', 'hard']).default('medium'),
});
export const answerSchema = z.object({
  questionId: z.string().regex(/^[a-f\d]{24}$/i),
  transcript: z.string().trim().min(1).max(12000),
  durationSec: z.coerce.number().min(0).max(3600).default(0),
});
