import { z } from 'zod';
export const recommendSchema = z.object({ jdId: z.string().regex(/^[a-f\d]{24}$/i) });
export const projectsSchema = z.object({
  projects: z
    .array(
      z.object({
        title: z.string().min(5).max(100),
        summary: z.string().min(20).max(500),
        techStack: z.array(z.string().min(1).max(60)).min(1).max(8),
        features: z.array(z.string().min(3).max(180)).min(2).max(6),
        resumeBullet: z
          .string()
          .min(20)
          .max(300)
          .describe(
            'A template bullet to use only after the project is built; start with "Planned:".',
          ),
        skillsCovered: z
          .array(z.string().min(1).max(60))
          .min(1)
          .max(6)
          .describe("Which of the job's skills this project gives evidence for."),
        whyItHelps: z.string().min(20).max(300),
        estimatedWeeks: z.number().int().min(1).max(12),
        difficulty: z.enum(['beginner', 'intermediate', 'advanced']),
      }),
    )
    .min(3)
    .max(5),
});
