import { z } from 'zod';
export const analyzeSchema = z.object({ jdId: z.string().regex(/^[a-f\d]{24}$/i) });
export const insightSchema = z.object({
  fitScore: z
    .number()
    .int()
    .min(0)
    .max(100)
    .describe('Your holistic 0-100 judgement of how ready this candidate is for this role today.'),
  summary: z.string().min(20).max(500).describe('Two or three sentences explaining the fit.'),
  interestAlignment: z.string().min(10).max(500),
  strengths: z.array(z.string().min(2).max(200)).max(5),
  risks: z.array(z.string().min(2).max(200)).max(5),
  careerScope: z.string().min(20).max(800),
  growth: z.array(z.string().min(3).max(200)).max(5),
});
