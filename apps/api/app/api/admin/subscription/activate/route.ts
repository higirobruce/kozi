import { NextResponse } from 'next/server';
import { z, ZodError } from 'zod';
import { prisma } from '@kozi/db';
import { activatePremium } from '@/lib/sme/subscription';
import { fromZodError } from '@/lib/api/respond';

const Body = z.object({
  businessId: z.string().min(1),
  monthsPaid: z.number().int().min(1).max(24).default(1),
  paymentRef: z.string().max(120).optional(),
  paymentMethod: z.enum(['MOMO', 'CASH', 'BANK', 'CHEQUE']).optional(),
});

/**
 * Manual subscription activation — used during beta when paying users settle
 * informally (cash, bank transfer, MTN MoMo to a personal number) and the
 * automated flow isn't wired yet.
 *
 * Auth: a static `x-admin-key` header that must match `ADMIN_KEY` in env.
 * The endpoint is intentionally simple — there are no admin users yet, and
 * misusing this header has the same blast radius as DB access (which the
 * deployer already has).
 */
export async function POST(req: Request) {
  const adminKey = process.env.ADMIN_KEY;
  if (!adminKey) {
    return NextResponse.json({ error: 'ADMIN_KEY_NOT_CONFIGURED' }, { status: 503 });
  }
  const provided = req.headers.get('x-admin-key');
  if (provided !== adminKey) {
    return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });
  }

  let body: z.infer<typeof Body>;
  try {
    body = Body.parse(await req.json());
  } catch (err) {
    if (err instanceof ZodError) return fromZodError(err);
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  }

  const business = await prisma.business.findUnique({
    where: { id: body.businessId },
    select: { id: true, userId: true },
  });
  if (!business) return NextResponse.json({ error: 'BUSINESS_NOT_FOUND' }, { status: 404 });

  const updated = await activatePremium({
    businessId: business.id,
    paymentRef: body.paymentRef ?? null,
    paymentMethod: body.paymentMethod ?? null,
    monthsPaid: body.monthsPaid,
  });

  await prisma.auditLog.create({
    data: {
      userId: business.userId,
      action: 'SUBSCRIPTION_ACTIVATED_MANUALLY',
      detail: {
        businessId: business.id,
        monthsPaid: body.monthsPaid,
        paymentRef: body.paymentRef ?? null,
        paymentMethod: body.paymentMethod ?? null,
        expiresAt: updated.expiresAt?.toISOString() ?? null,
      },
    },
  });

  return NextResponse.json({
    ok: true,
    subscription: {
      tier: updated.tier,
      status: updated.status,
      isPremium: updated.isPremium,
      expiresAt: updated.expiresAt,
    },
  });
}
