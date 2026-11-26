import { z } from 'zod';
export const analyzeSchema = z.object({ jdId: z.string().regex(/^[a-f\d]{24}$/i) });
export const insightSchema = z.object({
  interestAlignment: z.string().min(10).max(500),
  strengths: z.array(z.string().min(2).max(120)).max(5),
  risks: z.array(z.string().min(2).max(160)).max(5),
  careerScope: z.string().min(20).max(800),
  growth: z.array(z.string().min(3).max(180)).max(5),
});
