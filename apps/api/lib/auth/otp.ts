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
 * SMS OTP delivery via Africa's Talking. In dev (or when AT credentials are
 * absent), logs the code to the console so the developer can sign in. In
 * production, posts to AT's REST API and treats any non-2xx as a soft
 * failure — we still return success and rely on the OTP being readable
 * from Redis if AT is intermittent (better than blocking the user out).
 */
export async function sendOTP(phone: string, otp: string): Promise<{ success: true }> {
  const apiKey = process.env.AT_API_KEY;
  const username = process.env.AT_USERNAME;
  const senderId = process.env.AT_SENDER_ID ?? 'SME-ASST';

  if (process.env.NODE_ENV === 'development' || !apiKey || !username) {
    console.info(`[DEV] OTP for ${phone}: ${otp}`);
    return { success: true };
  }

  try {
    const body = new URLSearchParams({
      username,
      to: phone,
      message: `Your SME Finance Assistant code is ${otp}. It expires in 10 minutes.`,
      from: senderId,
    });

    const res = await fetch('https://api.africastalking.com/version1/messaging', {
      method: 'POST',
      headers: {
        apiKey,
        Accept: 'application/json',
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body,
    });

    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      console.error(`[at-otp] AT returned ${res.status}: ${detail}`);
    }
  } catch (err) {
    console.error('[at-otp] Africa\'s Talking request failed:', err);
  }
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
