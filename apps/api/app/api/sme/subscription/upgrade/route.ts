import { NextResponse } from 'next/server';
import { prisma } from '@kozi/db';
import { getCallerContext } from '@/lib/sme/business-context';
import { SUBSCRIPTION_CONSTANTS } from '@/lib/sme/subscription';
import { initiateSubscriptionPayment } from '@/lib/payments/momo';

export async function POST() {
  const caller = await getCallerContext();
  if (!caller.ok) return NextResponse.json({ error: caller.error }, { status: caller.status });

  const user = await prisma.user.findUnique({
    where: { id: caller.ctx.userId },
    select: { phone: true },
  });
  if (!user) return NextResponse.json({ error: 'USER_NOT_FOUND' }, { status: 404 });

  const result = await initiateSubscriptionPayment({
    phone: user.phone,
    amount: SUBSCRIPTION_CONSTANTS.MONTHLY_PRICE_RWF,
  });

  await prisma.auditLog.create({
    data: {
      userId: caller.ctx.userId,
      action: 'SUBSCRIPTION_UPGRADE_REQUESTED',
      detail: {
        referenceId: result.referenceId,
        status: result.status,
        amountRwf: result.monthlyPriceRwf,
      },
    },
  });

  return NextResponse.json({ ok: true, payment: result });
}
