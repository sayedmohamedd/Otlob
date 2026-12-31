import { z } from 'zod';

const envSchema = z.object({
  DATABASE_URL: z.string().min(1),
  API_PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  // Signs the customer's session token. A real deployment sets this per
  // environment; the default keeps the repo runnable with no setup.
  SESSION_TOKEN_SECRET: z.string().min(16).default('dev-only-session-token-secret'),
  SESSION_TOKEN_TTL_SECONDS: z.coerce
    .number()
    .int()
    .min(60)
    .default(4 * 60 * 60),
  // The kitchen screen's device token. One shared secret this round; per-device
  // tokens issued by a manager are the next step (design 4.3).
  KDS_DEVICE_TOKEN: z.string().min(8).default('dev-kds-token'),
});

export type AppConfig = z.infer<typeof envSchema>;

/**
 * Reads configuration once, at boot, and refuses to start on a bad value rather
 * than failing on the first request that needs it.
 */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  try {
    process.loadEnvFile('.env');
  } catch {
    // No .env file: the environment is expected to be complete already.
  }

  const parsed = envSchema.safeParse(env);
  if (!parsed.success) {
    const missing = parsed.error.issues.map((issue) => issue.path.join('.')).join(', ');
    throw new Error(`Invalid configuration: ${missing}`);
  }
  return parsed.data;
}
