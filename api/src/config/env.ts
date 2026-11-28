import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(3000),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  MONGODB_URI: z.string().min(1, 'MONGODB_URI est requis'),
  JWT_ACCESS_SECRET: z.string().min(16, 'JWT_ACCESS_SECRET doit contenir au moins 16 caractères'),
  JWT_REFRESH_SECRET: z.string().min(16, 'JWT_REFRESH_SECRET doit contenir au moins 16 caractères'),
  QR_HMAC_SECRET: z.string().min(16, 'QR_HMAC_SECRET doit contenir au moins 16 caractères'),
  CORS_ORIGIN: z.string().default('*'),
  CUTOFF_TIME: z.string().regex(/^\d{2}:\d{2}$/, 'CUTOFF_TIME doit être au format HH:MM').default('10:00'),
  FIREBASE_SERVICE_ACCOUNT_PATH: z.string().optional(),
});

export type EnvConfig = z.infer<typeof envSchema>;

let cachedEnv: EnvConfig | null = null;

export function getEnv(): EnvConfig {
  if (cachedEnv) return cachedEnv;

  const parsed = envSchema.safeParse({
    PORT: process.env.PORT ?? 3000,
    NODE_ENV: process.env.NODE_ENV ?? 'development',
    MONGODB_URI: process.env.MONGODB_URI ?? (process.env.NODE_ENV === 'test' ? 'mongodb://127.0.0.1:27017/campuseats_test' : undefined),
    JWT_ACCESS_SECRET: process.env.JWT_ACCESS_SECRET ?? (process.env.NODE_ENV === 'test' ? 'test_access_secret_at_least_16_chars' : undefined),
    JWT_REFRESH_SECRET: process.env.JWT_REFRESH_SECRET ?? (process.env.NODE_ENV === 'test' ? 'test_refresh_secret_at_least_16_chars' : undefined),
    QR_HMAC_SECRET: process.env.QR_HMAC_SECRET ?? (process.env.NODE_ENV === 'test' ? 'test_qr_hmac_secret_at_least_16_chars' : undefined),
    CORS_ORIGIN: process.env.CORS_ORIGIN ?? '*',
    CUTOFF_TIME: process.env.CUTOFF_TIME ?? '10:00',
    FIREBASE_SERVICE_ACCOUNT_PATH: process.env.FIREBASE_SERVICE_ACCOUNT_PATH,
  });

  if (!parsed.success) {
    const details = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Configuration environnement invalide : ${details}`);
  }

  cachedEnv = parsed.data;
  return cachedEnv;
}
