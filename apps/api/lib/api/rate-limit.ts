import { NextResponse } from 'next/server';
import { redis } from '@/lib/redis';

export type RateLimitConfig = {
  /** Logical bucket name — included in the Redis key. */
  bucket: string;
  /** Window length in seconds. */
  windowSec: number;
  /** Max requests per window. */
  max: number;
};

export type RateLimitResult =
  | { ok: true; remaining: number }
  | { ok: false; retryAfterSec: number; response: Response };

function key(bucket: string, identity: string): string {
  return `ratelimit:${bucket}:${identity}`;
}

/**
 * Fixed-window counter via Redis INCR + EXPIRE (set on first hit). Cheap,
 * correct enough for abuse-prevention; can switch to a sliding window if
 * we ever see real burst-shaped traffic.
 *
 * `identity` is whatever we're rate-limiting on — a userId, a phone
 * number, an IP. We never key on a value users can spoof without auth
 * (e.g. a header).
 */
export async function consumeRateLimit(
  config: RateLimitConfig,
  identity: string,
): Promise<RateLimitResult> {
  const k = key(config.bucket, identity);
  const count = await redis.incr(k);
  if (count === 1) {
    await redis.expire(k, config.windowSec);
  }
  if (count > config.max) {
    const ttl = await redis.ttl(k);
    const retryAfter = Math.max(1, ttl);
    return {
      ok: false,
      retryAfterSec: retryAfter,
      response: NextResponse.json(
        { error: 'RATE_LIMITED', retryAfterSec: retryAfter, bucket: config.bucket },
        {
          status: 429,
          headers: { 'Retry-After': String(retryAfter) },
        },
      ),
    };
  }
  return { ok: true, remaining: Math.max(0, config.max - count) };
}

export const RATE_LIMITS = {
  CHAT_PER_USER: { bucket: 'chat', windowSec: 60, max: 60 } as const,
  OTP_SEND_PER_PHONE: { bucket: 'otp', windowSec: 60, max: 5 } as const,
};
