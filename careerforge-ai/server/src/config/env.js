import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';
// Load server/.env (cwd) first, then the repo-root .env documented in the README.
// dotenv never overrides values that are already set.
dotenv.config();
dotenv.config({ path: fileURLToPath(new globalThis.URL('../../../.env', import.meta.url)) });

const DEV_JWT_SECRET = 'development-secret-change-me';
const optional = z
  .string()
  .trim()
  .optional()
  .transform((v) => v || undefined);
const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().default(4000),
    CLIENT_ORIGIN: z.string().default('http://localhost:5173'),
    MONGODB_URI: z.string().default('mongodb://localhost:27017/careerforge'),
    JWT_SECRET: z.string().min(16).default(DEV_JWT_SECRET),
    JWT_EXPIRES_IN: z.string().default('7d'),
    // AI is enabled only when both the key and the model id are configured.
    OPENROUTER_API_KEY: optional,
    OPENROUTER_MODEL: optional,
    OPENROUTER_BASE_URL: z.string().url().default('https://openrouter.ai/api/v1'),
    OPENROUTER_TIMEOUT_MS: z.coerce.number().int().min(5000).max(300000).default(60000),
    // Optional attribution headers OpenRouter shows on its dashboards.
    OPENROUTER_APP_URL: optional,
    OPENROUTER_APP_NAME: z.string().default('CareerForge AI'),
    NLP_SERVICE_URL: z.string().default('http://localhost:8000'),
  })
  .superRefine((v, ctx) => {
    if (
      v.NODE_ENV === 'production' &&
      (v.JWT_SECRET === DEV_JWT_SECRET || v.JWT_SECRET.length < 32)
    )
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['JWT_SECRET'],
        message: 'set a private random JWT_SECRET of at least 32 characters in production',
      });
  });

export function parseEnv(source) {
  const parsed = schema.safeParse(source);
  if (!parsed.success)
    throw new Error(
      `Invalid environment: ${parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`,
    );
  return parsed.data;
}
export const env = parseEnv(process.env);
