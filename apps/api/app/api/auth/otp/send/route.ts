import { NextResponse } from 'next/server';
import { z } from 'zod';
import { normalizeRwandaPhone } from '@/lib/auth/phone';
import { generateOTP, sendOTP, storeOTP } from '@/lib/auth/otp';
import { RATE_LIMITS, consumeRateLimit } from '@/lib/api/rate-limit';

const Body = z.object({
  phone: z.string().min(7, 'Phone is required'),
});

export async function POST(req: Request) {
  let parsed: z.infer<typeof Body>;
  try {
    parsed = Body.parse(await req.json());
  } catch {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  }

  let phone: string;
  try {
    phone = normalizeRwandaPhone(parsed.phone);
  } catch (err) {
    return NextResponse.json(
      { error: 'INVALID_PHONE', message: (err as Error).message },
      { status: 400 },
    );
  }

  const limit = await consumeRateLimit(RATE_LIMITS.OTP_SEND_PER_PHONE, phone);
  if (!limit.ok) return limit.response;

  const otp = generateOTP();
  await storeOTP(phone, otp);
  await sendOTP(phone, otp);

  // Beta: SMS delivery isn't wired up yet, so surface the OTP to the client so
  // testers can sign in. Turn this off later by setting BETA_SHOW_OTP=false
  // (e.g. once Africa's Talking is configured).
  const exposeOtp = process.env.BETA_SHOW_OTP !== 'false';

  return NextResponse.json({
    ok: true,
    phone,
    otp: exposeOtp ? otp : undefined,
    devHint:
      process.env.NODE_ENV === 'development' ? 'Use 123456 or check server logs.' : undefined,
  });
}
