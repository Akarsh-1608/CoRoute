import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  MONGODB_URI: z.string().min(1).optional(),
  JWT_SECRET: z.string().min(16).optional(),
  NEXT_PUBLIC_APP_URL: z.string().url().default('http://localhost:3000'),
  GEMINI_API_KEY: z.string().optional(),
  GEMINI_MODEL: z.string().default('gemini-2.5-flash'),
  GOOGLE_MAPS_API_KEY: z.string().optional(),
  ALLOWED_COLLEGE_DOMAINS: z.string().optional().default(''),
  NEXT_PUBLIC_ENABLE_SOCKET_IO: z.string().default('false'),
  CRON_SECRET: z.string().optional(),
  NEXT_PUBLIC_DEMO_MODE: z.string().default('false'),
});

let cachedEnv = null;

/**
 * Parses and caches environment variables with safe defaults for build-time evaluation.
 * Runtime secrets (MONGODB_URI, JWT_SECRET) are strictly validated when accessed.
 */
export function getEnv() {
  if (cachedEnv && process.env.NODE_ENV !== 'test') {
    return cachedEnv;
  }

  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    console.error('Environment validation warning:', parsed.error.flatten().fieldErrors);
    cachedEnv = {
      NODE_ENV: process.env.NODE_ENV || 'development',
      MONGODB_URI: process.env.MONGODB_URI,
      JWT_SECRET: process.env.JWT_SECRET,
      NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000',
      GEMINI_API_KEY: process.env.GEMINI_API_KEY,
      GEMINI_MODEL: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
      GOOGLE_MAPS_API_KEY: process.env.GOOGLE_MAPS_API_KEY,
      ALLOWED_COLLEGE_DOMAINS: process.env.ALLOWED_COLLEGE_DOMAINS ?? '',
      NEXT_PUBLIC_ENABLE_SOCKET_IO: process.env.NEXT_PUBLIC_ENABLE_SOCKET_IO || 'false',
      CRON_SECRET: process.env.CRON_SECRET,
      NEXT_PUBLIC_DEMO_MODE: process.env.NEXT_PUBLIC_DEMO_MODE || 'false',
    };
    return cachedEnv;
  }

  cachedEnv = parsed.data;
  return cachedEnv;
}

/**
 * Returns the MongoDB URI or throws an explicit error when missing at runtime.
 */
export function getMongoUri() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error('MONGODB_URI environment variable is not configured.');
  }
  return uri;
}

/**
 * Returns the JWT secret bytes for jose, using a dev/test fallback ONLY outside production.
 */
export function getJwtSecretBytes() {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('JWT_SECRET environment variable must be set in production.');
    }
    return new TextEncoder().encode('coroute-local-dev-secret-change-in-production-32ch');
  }
  return new TextEncoder().encode(secret);
}

/**
 * Checks whether an email address is syntactically valid and matches
 * configured ALLOWED_COLLEGE_DOMAINS (if any).
 * When ALLOWED_COLLEGE_DOMAINS is empty or undefined, any valid email domain is allowed.
 */
export function isCollegeEmail(email) {
  const lowerEmail = String(email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(lowerEmail)) {
    return false;
  }

  const rawConfig =
    process.env.ALLOWED_COLLEGE_DOMAINS !== undefined
      ? process.env.ALLOWED_COLLEGE_DOMAINS
      : getEnv().ALLOWED_COLLEGE_DOMAINS || '';

  const rawDomains = String(rawConfig)
    .split(',')
    .map((d) => d.trim().toLowerCase())
    .filter(Boolean);

  if (rawDomains.length === 0) return true;

  const domainPart = lowerEmail.split('@')[1] || '';
  return rawDomains.some((allowed) => {
    const clean = allowed.startsWith('@') ? allowed.slice(1) : allowed;
    if (!clean) return false;
    if (clean.startsWith('.')) {
      return domainPart === clean.slice(1) || domainPart.endsWith(clean);
    }
    return domainPart === clean || domainPart.endsWith(`.${clean}`);
  });
}
