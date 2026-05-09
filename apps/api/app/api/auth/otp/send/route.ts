import { NextResponse } from 'next/server';
import { z } from 'zod';
import { normalizeRwandaPhone } from '@/lib/auth/phone';
import { generateOTP, sendOTP, storeOTP } from '@/lib/auth/otp';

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

  const otp = generateOTP();
  await storeOTP(phone, otp);
  await sendOTP(phone, otp);

  return NextResponse.json({
    ok: true,
    phone,
    devHint:
      process.env.NODE_ENV === 'development' ? 'Use 123456 or check server logs.' : undefined,
  });
}
