import { z } from 'zod';
export const generateResumeSchema = z.object({
  jdId: z.string().regex(/^[a-f\d]{24}$/i, 'Invalid JD id'),
});
export const evaluateUploadedResumeSchema = z.object({
  jdId: z.string().regex(/^[a-f\d]{24}$/i, 'Invalid JD id'),
});
