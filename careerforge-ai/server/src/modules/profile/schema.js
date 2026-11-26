import { z } from 'zod';
const strings = z.array(z.string().trim().max(500)).max(100).default([]);
export const profileSchema = z.object({
  personal: z
    .object({
      name: z.string().trim().max(100).default(''),
      email: z.string().trim().email().or(z.literal('')).default(''),
      phone: z.string().trim().max(40).default(''),
      location: z.string().trim().max(120).default(''),
      summary: z.string().trim().max(2000).default(''),
      linkedin: z.string().trim().max(300).default(''),
      github: z.string().trim().max(300).default(''),
      website: z.string().trim().max(300).default(''),
    })
    .default({}),
  education: z
    .array(
      z.object({
        school: z.string().max(200).default(''),
        degree: z.string().max(120).default(''),
        field: z.string().max(120).default(''),
        startDate: z.string().max(30).default(''),
        endDate: z.string().max(30).default(''),
        grade: z.string().max(40).default(''),
      }),
    )
    .max(20)
    .default([]),
  skills: z.object({ technical: strings, soft: strings }).default({}),
  projects: z
    .array(
      z.object({
        title: z.string().max(160).default(''),
        description: z.string().max(2000).default(''),
        techStack: strings,
        link: z.string().max(300).default(''),
      }),
    )
    .max(50)
    .default([]),
  achievements: strings,
  experience: z
    .array(
      z.object({
        company: z.string().max(160).default(''),
        title: z.string().max(160).default(''),
        description: z.string().max(2000).default(''),
        startDate: z.string().max(30).default(''),
        endDate: z.string().max(30).default(''),
      }),
    )
    .max(50)
    .default([]),
  interests: strings,
  hobbies: strings,
});
export const profileUpdateSchema = profileSchema;
