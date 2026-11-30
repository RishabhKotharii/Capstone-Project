import { z } from 'zod';
export const generateSchema = z.object({
  jdId: z.string().regex(/^[a-f\d]{24}$/i),
  subject: z.enum(['OS', 'DBMS', 'OOPs', 'CN', 'ROLE']),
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
const optionList = z
  .array(z.string().trim().min(1).max(250))
  .length(4)
  .describe('Exactly four plausible options; only one is correct.');
export const generatedQuestionsSchema = z.object({
  questions: z
    .array(
      z.object({
        topic: z.string().min(1).max(100).describe('The specific skill or concept tested.'),
        difficulty: z.enum(['easy', 'medium', 'hard']),
        text: z.string().min(10).max(500),
        options: optionList,
        answer: z.number().int().min(0).max(3).describe('Zero-based index of the correct option.'),
        explanation: z
          .string()
          .min(15)
          .max(500)
          .describe('Why the correct option is right and the most tempting wrong option is wrong.'),
        tags: z.array(z.string().max(60)).max(6).describe('Skill names this question covers.'),
      }),
    )
    .min(1)
    .max(30),
});
export const verifyAnswersSchema = z.object({
  answers: z
    .array(
      z.object({
        number: z.number().int().min(1).max(40),
        answer: z.number().int().min(0).max(3),
      }),
    )
    .max(40),
});

export const statsQuerySchema = z.object({
  jdId: z
    .string()
    .regex(/^[a-f\d]{24}$/i)
    .optional(),
});
