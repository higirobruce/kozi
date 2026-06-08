import { NextResponse } from 'next/server';
import { Prisma, prisma } from '@kozi/db';

// Queries the DB per request — must never be prerendered at build time.
export const dynamic = 'force-dynamic';

export async function GET() {
  const now = new Date();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const graceCutoff = new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000);

  const businesses = await prisma.business.findMany({
    orderBy: { createdAt: 'desc' },
    include: {
      user: { select: { id: true, phone: true, language: true, createdAt: true } },
      subscription: true,
    },
    take: 200,
  });

  const ids = businesses.map((b) => b.id);
  if (ids.length === 0) {
    return NextResponse.json({ ok: true, items: [] });
  }

  const [thisMonth, totals, lastTxns] = await Promise.all([
    prisma.businessTransaction.groupBy({
      by: ['businessId'],
      where: {
        businessId: { in: ids },
        deletedAt: null,
        occurredAt: { gte: monthStart },
      },
      _count: true,
      _sum: { amount: true },
    }),
    prisma.businessTransaction.groupBy({
      by: ['businessId', 'direction'],
      where: { businessId: { in: ids }, deletedAt: null },
      _sum: { amount: true },
      _count: true,
    }),
    // Per-business latest transaction timestamp — Prisma doesn't expose this
    // cleanly via groupBy, so fall back to a raw aggregate.
    prisma.$queryRaw<Array<{ businessId: string; lastAt: Date | null }>>(
      Prisma.sql`SELECT "businessId", MAX("occurredAt") AS "lastAt"
                 FROM "BusinessTransaction"
                 WHERE "businessId" IN (${Prisma.join(ids)}) AND "deletedAt" IS NULL
                 GROUP BY "businessId"`,
    ),
  ]);

  const monthIdx = new Map<string, { count: number; sum: number }>();
  for (const row of thisMonth) {
    monthIdx.set(row.businessId, {
      count: row._count,
      sum: Number(row._sum.amount ?? 0),
    });
  }

  const totalsIdx = new Map<
    string,
    { totalRevenue: number; totalExpenses: number; totalCount: number }
  >();
  for (const row of totals) {
    const cur = totalsIdx.get(row.businessId) ?? {
      totalRevenue: 0,
      totalExpenses: 0,
      totalCount: 0,
    };
    if (row.direction === 'INBOUND') cur.totalRevenue += Number(row._sum.amount ?? 0);
    else cur.totalExpenses += Number(row._sum.amount ?? 0);
    cur.totalCount += row._count;
    totalsIdx.set(row.businessId, cur);
  }

  const lastIdx = new Map<string, Date | null>();
  for (const row of lastTxns) lastIdx.set(row.businessId, row.lastAt);

  const items = businesses.map((b) => {
    const sub = b.subscription;
    let isPremium = false;
    let inGrace = false;
    if (sub?.tier === 'PREMIUM') {
      if (!sub.expiresAt || sub.expiresAt > now) {
        isPremium = true;
      } else if (sub.expiresAt > graceCutoff) {
        isPremium = true;
        inGrace = true;
      }
    }

    const month = monthIdx.get(b.id) ?? { count: 0, sum: 0 };
    const t = totalsIdx.get(b.id) ?? { totalRevenue: 0, totalExpenses: 0, totalCount: 0 };

    return {
      id: b.id,
      name: b.name,
      sector: b.sector,
      vatRegistered: b.vatRegistered,
      rdbRegistered: b.rdbNumber !== null,
      tinRegistered: b.tinNumber !== null,
      createdAt: b.createdAt,
      user: b.user,
      subscription: sub
        ? {
            tier: isPremium ? 'PREMIUM' : 'FREE',
            status: inGrace ? 'GRACE' : sub.status,
            expiresAt: sub.expiresAt,
            isPremium,
            inGrace,
          }
        : { tier: 'FREE', status: 'ACTIVE', expiresAt: null, isPremium: false, inGrace: false },
      transactionsThisMonth: month.count,
      revenueThisMonth: month.sum,
      totalTransactions: t.totalCount,
      totalRevenue: t.totalRevenue,
      totalExpenses: t.totalExpenses,
      lastActivityAt: lastIdx.get(b.id) ?? null,
    };
  });

  return NextResponse.json({ ok: true, items });
}
