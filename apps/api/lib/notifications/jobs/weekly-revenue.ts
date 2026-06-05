import { prisma } from '@kozi/db';
import { createNotification } from '../store';

const fmtRwf = (n: number) => `${Math.round(n).toLocaleString('en-US')} RWF`;

/**
 * Weekly revenue digest — runs every Monday at 08:00 Africa/Kigali.
 * Three-line summary of last week's revenue, expenses, and net (vs the
 * prior week). Skipped silently for businesses with no transactions.
 */
export async function runWeeklyRevenueDigest(): Promise<{ created: number }> {
  const now = new Date();
  const endOfLastWeek = new Date(now);
  endOfLastWeek.setUTCDate(endOfLastWeek.getUTCDate() - now.getUTCDay()); // Sunday
  endOfLastWeek.setUTCHours(23, 59, 59, 999);

  const startOfLastWeek = new Date(endOfLastWeek);
  startOfLastWeek.setUTCDate(startOfLastWeek.getUTCDate() - 6);
  startOfLastWeek.setUTCHours(0, 0, 0, 0);

  const startOfPriorWeek = new Date(startOfLastWeek);
  startOfPriorWeek.setUTCDate(startOfPriorWeek.getUTCDate() - 7);
  const endOfPriorWeek = new Date(startOfLastWeek);
  endOfPriorWeek.setUTCMilliseconds(endOfPriorWeek.getUTCMilliseconds() - 1);

  const businesses = await prisma.business.findMany({ select: { id: true } });
  let created = 0;

  for (const b of businesses) {
    const [last, prior] = await Promise.all([
      prisma.businessTransaction.groupBy({
        by: ['direction'],
        where: {
          businessId: b.id,
          deletedAt: null,
          occurredAt: { gte: startOfLastWeek, lte: endOfLastWeek },
        },
        _sum: { amount: true },
      }),
      prisma.businessTransaction.groupBy({
        by: ['direction'],
        where: {
          businessId: b.id,
          deletedAt: null,
          occurredAt: { gte: startOfPriorWeek, lte: endOfPriorWeek },
        },
        _sum: { amount: true },
      }),
    ]);
    const sumOf = (rows: typeof last, dir: 'INBOUND' | 'OUTBOUND') =>
      Number(rows.find((r) => r.direction === dir)?._sum.amount ?? 0);

    const lastRevenue = sumOf(last, 'INBOUND');
    const lastExpenses = sumOf(last, 'OUTBOUND');
    const lastNet = lastRevenue - lastExpenses;
    if (lastRevenue + lastExpenses === 0) continue; // skip silent businesses

    const priorRevenue = sumOf(prior, 'INBOUND');
    const trend =
      priorRevenue > 0
        ? `${lastRevenue >= priorRevenue ? '+' : ''}${(((lastRevenue - priorRevenue) / priorRevenue) * 100).toFixed(0)}% vs prior week`
        : 'first week of data';

    const note = await createNotification({
      businessId: b.id,
      kind: 'WEEKLY_REVENUE',
      title: 'Last week at a glance',
      body: `Revenue ${fmtRwf(lastRevenue)} · Expenses ${fmtRwf(lastExpenses)} · Net ${fmtRwf(lastNet)} (${trend}).`,
      payload: {
        startOfWeek: startOfLastWeek.toISOString(),
        endOfWeek: endOfLastWeek.toISOString(),
        revenue: lastRevenue,
        expenses: lastExpenses,
        net: lastNet,
        priorRevenue,
      },
    });
    if (note) created += 1;
  }

  return { created };
}
