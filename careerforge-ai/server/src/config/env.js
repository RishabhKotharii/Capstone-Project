import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';
// Load server/.env (cwd) first, then the repo-root .env documented in the README.
// dotenv never overrides values that are already set.
dotenv.config();
dotenv.config({ path: fileURLToPath(new globalThis.URL('../../../.env', import.meta.url)) });
const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(4000),
  CLIENT_ORIGIN: z.string().default('http://localhost:5173'),
  MONGODB_URI: z.string().default('mongodb://localhost:27017/careerforge'),
  JWT_SECRET: z.string().min(16).default('development-secret-change-me'),
  JWT_EXPIRES_IN: z.string().default('7d'),
  LLM_PROVIDER: z.enum(['gemini', 'groq', 'ollama', 'mock']).default('mock'),
  GEMINI_API_KEY: z.string().optional(),
  GEMINI_MODEL: z.string().default('gemini-2.0-flash'),
  GROQ_API_KEY: z.string().optional(),
  GROQ_MODEL: z.string().default('llama-3.3-70b-versatile'),
  GROQ_WHISPER_MODEL: z.string().default('whisper-large-v3-turbo'),
  OLLAMA_BASE_URL: z.string().default('http://localhost:11434'),
  OLLAMA_MODEL: z.string().default('llama3.2'),
  NLP_SERVICE_URL: z.string().default('http://localhost:8000'),
  ATLAS_VECTOR_INDEX: z.string().optional(),
});
const parsed = schema.safeParse(process.env);
if (!parsed.success) throw new Error(`Invalid environment: ${parsed.error.message}`);
export const env = parsed.data;
