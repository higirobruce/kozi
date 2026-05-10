import { NextResponse } from 'next/server';
import { getCallerContext } from '@/lib/sme/business-context';
import { SUBSCRIPTION_CONSTANTS, getEffectiveSubscription } from '@/lib/sme/subscription';

export async function GET() {
  const caller = await getCallerContext();
  if (!caller.ok) return NextResponse.json({ error: caller.error }, { status: caller.status });

  const sub = await getEffectiveSubscription(caller.ctx.businessId);
  return NextResponse.json({
    ok: true,
    subscription: {
      tier: sub.tier,
      status: sub.status,
      isPremium: sub.isPremium,
      inGrace: sub.inGrace,
      expiresAt: sub.expiresAt,
      startedAt: sub.startedAt,
      transactionsThisMonth: sub.transactionsThisMonth,
      freeLimitRemaining: sub.freeLimitRemaining,
    },
    pricing: {
      monthlyPriceRwf: SUBSCRIPTION_CONSTANTS.MONTHLY_PRICE_RWF,
      freeMonthlyTransactionLimit: SUBSCRIPTION_CONSTANTS.FREE_TXN_LIMIT_PER_MONTH,
      gracePeriodDays: SUBSCRIPTION_CONSTANTS.GRACE_DAYS,
    },
  });
}
