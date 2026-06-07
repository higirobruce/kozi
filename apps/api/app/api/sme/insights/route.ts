import { NextResponse } from 'next/server';
import { prisma } from '@kozi/db';
import { getCallerContext } from '@/lib/sme/business-context';
import { computePL } from '@/lib/sme/pl';
import { getTaxStatus } from '@/lib/sme/tax';
import { getLoanScoreForBusiness } from '@/lib/sme/loan';
import { getEffectiveSubscription } from '@/lib/sme/subscription';

/**
 * Lightweight aggregate used by the in-app Insights panel. Pulls everything
 * the dock can show in one round-trip so the popover doesn't fan out a
 * bunch of separate fetches.
 */
export async function GET() {
  const caller = await getCallerContext();
  if (!caller.ok) return NextResponse.json({ error: caller.error }, { status: caller.status });

  const business = await prisma.business.findUnique({
    where: { id: caller.ctx.businessId },
    select: { id: true, vatRegistered: true, name: true, sector: true },
  });
  if (!business) return NextResponse.json({ error: 'BUSINESS_NOT_FOUND' }, { status: 404 });

  const now = new Date();
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth() + 1;

  const [subscription, pl, taxItems, loan] = await Promise.all([
    getEffectiveSubscription(business.id),
    computePL(business.id, year, month),
    getTaxStatus(business),
    getLoanScoreForBusiness(business.id),
  ]);

  // Quarter-to-date items are informational; surface the next real obligation.
  const nextTax = taxItems.find((i) => !i.informational) ?? null;

  return NextResponse.json({
    ok: true,
    business: { name: business.name, sector: business.sector },
    subscription: {
      tier: subscription.tier,
      status: subscription.status,
      isPremium: subscription.isPremium,
      transactionsThisMonth: subscription.transactionsThisMonth,
      freeLimitRemaining: subscription.freeLimitRemaining,
    },
    pl: {
      period: pl.period,
      totalRevenue: pl.totalRevenue,
      totalExpenses: pl.totalExpenses,
      netProfit: pl.netProfit,
      profitMargin: pl.profitMargin,
      transactionCount: pl.transactionCount,
      dataCompleteness: pl.dataCompleteness,
      profitChange: pl.comparison?.profitChange ?? null,
    },
    tax: nextTax
      ? {
          type: nextTax.type,
          period: nextTax.period,
          dueDate: nextTax.dueDate.toISOString(),
          daysUntilDue: nextTax.daysUntilDue,
          status: nextTax.status,
          estimatedAmount: nextTax.estimatedAmount,
        }
      : null,
    loan: {
      score: loan.score,
      recommendedLenders: loan.recommendedLenders,
      topGap: loan.gaps[0]?.label ?? null,
    },
  });
}
