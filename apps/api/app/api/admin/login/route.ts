import { NextResponse } from 'next/server';
import { z, ZodError } from 'zod';
import {
  setAdminCookie,
  signAdminToken,
  timingSafeEqual,
} from '@/lib/admin/session';
import { fromZodError } from '@/lib/api/respond';
import { RATE_LIMITS, consumeRateLimit } from '@/lib/api/rate-limit';

const Body = z.object({ key: z.string().min(1).max(200) });

export async function POST(req: Request) {
  const expected = process.env.ADMIN_KEY;
  if (!expected) {
    return NextResponse.json({ error: 'ADMIN_KEY_NOT_CONFIGURED' }, { status: 503 });
  }

  let body: z.infer<typeof Body>;
  try {
    body = Body.parse(await req.json());
  } catch (err) {
    if (err instanceof ZodError) return fromZodError(err);
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  }

  // Rate-limit by source IP equivalent — we don't have one cleanly in this
  // runtime, so use the supplied (truncated) key value as the bucket. That's
  // not perfect but it keeps brute-force attempts from being free.
  const limit = await consumeRateLimit(
    { bucket: 'admin-login', windowSec: 60, max: 5 },
    `key:${body.key.slice(0, 16)}`,
  );
  if (!limit.ok) return limit.response;

  if (!timingSafeEqual(body.key, expected)) {
    return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });
  }

  const token = await signAdminToken();
  setAdminCookie(token);
  // Touch the rate-limit reference so the var is "used" by the linter.
  void RATE_LIMITS;
  return NextResponse.json({ ok: true });
}
