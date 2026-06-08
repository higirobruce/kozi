import { NextResponse } from 'next/server';
import { prisma } from '@kozi/db';

// Queries the DB per request — must never be prerendered at build time.
export const dynamic = 'force-dynamic';

export async function GET() {
  const now = new Date();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const graceCutoff = new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000);

  const [
    totalBusinesses,
    totalUsers,
    subs,
    txnsThisMonth,
    revenueThisMonth,
    invoicesThisMonth,
    upgradesPending,
    recentSignups,
  ] = await Promise.all([
    prisma.business.count(),
    prisma.user.count(),
    prisma.subscription.findMany({
      select: { tier: true, status: true, expiresAt: true },
    }),
    prisma.businessTransaction.count({
      where: { deletedAt: null, occurredAt: { gte: monthStart } },
    }),
    prisma.businessTransaction.aggregate({
      where: { deletedAt: null, direction: 'INBOUND', occurredAt: { gte: monthStart } },
      _sum: { amount: true },
    }),
    prisma.invoice.count({
      where: { issuedAt: { gte: monthStart } },
    }),
    prisma.auditLog.count({
      where: {
        action: 'SUBSCRIPTION_UPGRADE_REQUESTED',
        createdAt: { gte: sevenDaysAgo },
      },
    }),
    prisma.user.count({ where: { createdAt: { gte: sevenDaysAgo } } }),
  ]);

  // Compute effective tier (PREMIUM with future expiry → PREMIUM, in grace
  // window → GRACE, past grace → EXPIRED). Anyone without a Subscription row
  // is implicitly FREE.
  let premium = 0;
  let grace = 0;
  let expired = 0;
  let cancelled = 0;
  for (const s of subs) {
    if (s.status === 'CANCELLED') {
      cancelled += 1;
      continue;
    }
    if (s.tier !== 'PREMIUM') continue;
    if (!s.expiresAt) {
      premium += 1;
      continue;
    }
    if (s.expiresAt > now) premium += 1;
    else if (s.expiresAt > graceCutoff) grace += 1;
    else expired += 1;
  }
  const free = totalBusinesses - (premium + grace);

  return NextResponse.json({
    ok: true,
    metrics: {
      totalBusinesses,
      totalUsers,
      bySubscription: { FREE: Math.max(0, free), PREMIUM: premium, GRACE: grace, EXPIRED: expired, CANCELLED: cancelled },
      transactionsThisMonth: txnsThisMonth,
      revenueThisMonth: Number(revenueThisMonth._sum.amount ?? 0),
      invoicesThisMonth,
      upgradesPendingLast7d: upgradesPending,
      recentSignups7d: recentSignups,
    },
  });
}
