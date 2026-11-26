import { z } from 'zod';
export const generateSchema = z.object({
  jdId: z.string().regex(/^[a-f\d]{24}$/i),
  subject: z.enum(['OS', 'DBMS', 'OOPs', 'CN']),
  n: z.coerce.number().int().min(1).max(30).default(10),
});
export const submitSchema = z.object({
  answers: z
    .array(
      z.object({
        questionId: z.string().regex(/^[a-f\d]{24}$/i),
        chosen: z.number().int().min(0).max(3),
      }),
    )
    .min(1)
    .max(30),
});
const optionList = z.array(z.string().min(1).max(250)).length(4);
export const generatedQuestionsSchema = z.object({
  questions: z
    .array(
      z.object({
        topic: z.string().min(1).max(100),
        difficulty: z.enum(['easy', 'medium', 'hard']),
        text: z.string().min(10).max(500),
        options: optionList,
        answer: z.number().int().min(0).max(3),
        tags: z.array(z.string()).max(10),
      }),
    )
    .max(30),
});

export const statsQuerySchema = z.object({
  jdId: z
    .string()
    .regex(/^[a-f\d]{24}$/i)
    .optional(),
});
