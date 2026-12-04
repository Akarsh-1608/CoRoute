import { AppError } from './apiResponse.js';

const buckets = globalThis.__corouteRateLimit || new Map();
globalThis.__corouteRateLimit = buckets;

/**
 * Extracts best-effort client IP from Next.js request headers.
 */
export function getClientIp(request) {
  const forwarded = request?.headers?.get?.('x-forwarded-for');
  if (forwarded) {
    return forwarded.split(',')[0].trim();
  }
  return request?.headers?.get?.('x-real-ip') || '127.0.0.1';
}

/**
 * Sliding-window rate limiter. Throws AppError(429) if limit is exceeded.
 */
export function enforceRateLimit(request, { key = 'default', limit = 60, windowMs = 60_000 } = {}) {
  if (process.env.NODE_ENV === 'test') {
    return { remaining: limit };
  }

  const ip = getClientIp(request);
  const bucketKey = `${key}:${ip}`;
  const now = Date.now();
  const windowStart = now - windowMs;

  const existing = buckets.get(bucketKey) || [];
  const valid = existing.filter((ts) => ts > windowStart);

  if (valid.length >= limit) {
    throw new AppError('Too many requests. Please wait a moment and try again.', 429, 'RATE_LIMITED');
  }

  valid.push(now);
  buckets.set(bucketKey, valid);

  // Periodic lightweight cleanup to prevent unbounded memory growth
  if (buckets.size > 5000) {
    for (const [k, timestamps] of buckets.entries()) {
      if (timestamps.length === 0 || timestamps[timestamps.length - 1] <= windowStart) {
        buckets.delete(k);
      }
    }
  }

  return { remaining: Math.max(0, limit - valid.length) };
}
