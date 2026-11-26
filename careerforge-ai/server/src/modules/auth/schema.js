import { z } from 'zod';
export const registerSchema = z.object({
  email: z.string().email().max(254),
  password: z.string().min(8).max(128),
  name: z.string().trim().min(1).max(100),
});
export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1).max(128),
});
