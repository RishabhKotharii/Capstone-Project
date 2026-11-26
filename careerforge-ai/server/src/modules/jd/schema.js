import { z } from 'zod';
export const createJdSchema = z
  .object({
    company: z.string().trim().max(160).optional().default(''),
    roleTitle: z.string().trim().max(160).optional().default('Untitled role'),
    text: z.string().trim().max(100000).optional(),
  })
  .refine((v) => Boolean(v.text), 'Provide JD text or upload a PDF/DOCX');
export const parsedJdSchema = z.object({
  mustHaveSkills: z.array(z.string()).default([]),
  niceToHaveSkills: z.array(z.string()).default([]),
  responsibilities: z.array(z.string()).default([]),
  keywords: z.array(z.string()).default([]),
  seniority: z.string().default('unspecified'),
});
