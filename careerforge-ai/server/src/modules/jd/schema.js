import { z } from 'zod';
export const createJdSchema = z
  .object({
    company: z.string().trim().max(160).optional().default(''),
    // Optional: when empty, the title is detected from the job description itself.
    roleTitle: z.string().trim().max(160).optional().default(''),
    text: z.string().trim().max(100000).optional(),
  })
  .refine((v) => Boolean(v.text), 'Provide JD text or upload a PDF/DOCX');
export const parsedJdSchema = z.object({
  roleSummary: z.string().default(''),
  mustHaveSkills: z.array(z.string()).default([]),
  niceToHaveSkills: z.array(z.string()).default([]),
  responsibilities: z.array(z.string()).default([]),
  keywords: z.array(z.string()).default([]),
  seniority: z.string().default('unspecified'),
});
const editSkills = z.array(z.string().trim().min(1).max(80)).max(40);
export const updateJdSchema = z
  .object({
    company: z.string().trim().max(160).optional(),
    roleTitle: z.string().trim().min(1).max(160).optional(),
    mustHaveSkills: editSkills.optional(),
    niceToHaveSkills: editSkills.optional(),
  })
  .refine((v) => Object.keys(v).length > 0, 'Provide at least one field to update');
