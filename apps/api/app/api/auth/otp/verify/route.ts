import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@kozi/db';
import { normalizeRwandaPhone } from '@/lib/auth/phone';
import { verifyOTP } from '@/lib/auth/otp';
import { signSession } from '@/lib/auth/jwt';
import { setSessionCookie } from '@/lib/auth/session';

const Body = z.object({
  phone: z.string().min(7),
  code: z.string().regex(/^\d{6}$/, '6-digit code expected'),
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
  } catch {
    return NextResponse.json({ error: 'INVALID_PHONE' }, { status: 400 });
  }

  const result = await verifyOTP(phone, parsed.code);
  if (!result.ok) {
    return NextResponse.json({ error: result.reason.toUpperCase() }, { status: 401 });
  }

  const user = await prisma.user.upsert({
    where: { phone },
    update: {},
    create: { phone },
    include: { business: true },
  });

  const token = await signSession({ userId: user.id, phone: user.phone });
  setSessionCookie(token);

  return NextResponse.json({
    ok: true,
    user: { id: user.id, phone: user.phone, language: user.language },
    onboarded: Boolean(user.business),
  });
}
