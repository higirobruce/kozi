import { redis } from '@/lib/redis';

const OTP_TTL_SECONDS = 600; // 10 min
const DEV_OTP = '123456';

function key(phone: string) {
  return `otp:${phone}`;
}

function attemptKey(phone: string) {
  return `otp:attempts:${phone}`;
}

export function generateOTP(): string {
  return Math.floor(100_000 + Math.random() * 900_000).toString();
}

export async function storeOTP(phone: string, otp: string) {
  await redis.set(key(phone), otp, 'EX', OTP_TTL_SECONDS);
  await redis.del(attemptKey(phone));
}

/**
 * Dev stub for Africa's Talking — logs the OTP to the console.
 * Wire the real AT API here before beta deployment.
 */
export async function sendOTP(phone: string, otp: string): Promise<{ success: true }> {
  if (process.env.NODE_ENV === 'development') {
    console.info(`[DEV] OTP for ${phone}: ${otp}`);
    return { success: true };
  }
  // TODO: wire Africa's Talking SMS API
  console.info(`[STUB] Would send OTP ${otp} to ${phone}`);
  return { success: true };
}

export type VerifyResult =
  | { ok: true }
  | { ok: false; reason: 'invalid' | 'expired' | 'too-many-attempts' };

const MAX_ATTEMPTS = 5;

export async function verifyOTP(phone: string, code: string): Promise<VerifyResult> {
  // Dev-mode shortcut: accept 123456 for any phone.
  if (process.env.NODE_ENV === 'development' && code === DEV_OTP) {
    await redis.del(key(phone));
    await redis.del(attemptKey(phone));
    return { ok: true };
  }

  const attempts = await redis.incr(attemptKey(phone));
  if (attempts === 1) {
    await redis.expire(attemptKey(phone), OTP_TTL_SECONDS);
  }
  if (attempts > MAX_ATTEMPTS) {
    return { ok: false, reason: 'too-many-attempts' };
  }

  const stored = await redis.get(key(phone));
  if (!stored) return { ok: false, reason: 'expired' };
  if (stored !== code) return { ok: false, reason: 'invalid' };

  await redis.del(key(phone));
  await redis.del(attemptKey(phone));
  return { ok: true };
}
