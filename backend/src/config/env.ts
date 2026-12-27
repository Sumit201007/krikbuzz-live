import dotenv from 'dotenv';
import path from 'node:path';
import { z } from 'zod';

dotenv.config({ path: path.resolve(process.cwd(), '../.env') });
dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  INSTANCE_ID: z.string().default('backend-local'),
  CORS_ORIGIN: z.string().default('http://localhost:3000'),
  DATABASE_URL: z.string().default('postgresql://krikbuzz:krikbuzz_password@localhost:5432/krikbuzz_live?schema=public'),
  REDIS_URL: z.string().default('redis://localhost:6379'),
  ENABLE_REDIS: z
    .string()
    .default('true')
    .transform((v) => v.toLowerCase() !== 'false'),
  JWT_SECRET: z.string().min(8).default('krikbuzz-dev-secret-change-in-production-32chars'),
  JWT_EXPIRES_IN: z.string().default('7d'),
  DEMO_MATCH_ID: z.string().default('demo'),
  SIMULATOR_INTERVAL_MS: z.coerce.number().int().min(250).default(3000),
  INNINGS_BREAK_MS: z.coerce.number().int().min(1000).default(180_000),
  MATCH_BREAK_MS: z.coerce.number().int().min(1000).default(600_000),
  SIMULATOR_AUTO_START: z
    .string()
    .default('true')
    .transform((v) => v.toLowerCase() !== 'false'),
  AI_PROVIDER: z.enum(['gemini', 'groq', 'openrouter', 'bedrock', 'none']).default('gemini'),
  AI_FALLBACK_ORDER: z.string().default('gemini,groq,openrouter,bedrock'),
  GEMINI_API_KEY: z.string().optional(),
  GEMINI_MODEL: z.string().default('gemini-2.0-flash'),
  GROQ_API_KEY: z.string().optional(),
  GROQ_MODEL: z.string().default('llama-3.1-8b-instant'),
  OPENROUTER_API_KEY: z.string().optional(),
  OPENROUTER_MODEL: z.string().default('meta-llama/llama-3.1-8b-instruct:free'),
  AWS_REGION: z.string().default('us-east-1'),
  AWS_ACCESS_KEY_ID: z.string().optional(),
  AWS_SECRET_ACCESS_KEY: z.string().optional(),
  BEDROCK_MODEL_ID: z.string().default('anthropic.claude-3-haiku-20240307-v1:0'),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;
