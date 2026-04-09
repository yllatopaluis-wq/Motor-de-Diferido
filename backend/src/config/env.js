import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  PORT: z.coerce.number().default(4000),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL: z.string().min(1),
  FRONTEND_URL: z.string().default('http://localhost:5173'),
  CRON_SCHEDULE: z.string().default('0 23 * * *'),
  TIMEZONE: z.string().default('America/Lima'),
  SAP_BASE_URL: z.string().url(),
  SAP_TIMEOUT_MS: z.coerce.number().default(10000),
  SAP_MOCK_MODE: z
    .string()
    .default('true')
    .transform((value) => value === 'true'),
  SAP_MOCK_FAILURE_PREFIX: z.string().default('ERR'),
  AUTH_SECRET: z.string().min(16),
  AUTH_TOKEN_TTL_MINUTES: z.coerce.number().default(480),
  AUTH_USERS_JSON: z.string().min(1)
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error(JSON.stringify({
    level: 'error',
    message: 'Invalid environment variables',
    issues: parsed.error.flatten()
  }));
  process.exit(1);
}

export const env = parsed.data;
