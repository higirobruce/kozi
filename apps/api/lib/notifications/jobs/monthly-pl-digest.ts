import { Prisma, prisma } from '@kozi/db';
import { computePL } from '@/lib/sme/pl';
import { createNotification } from '../store';

const fmtRwf = (n: number) => `${Math.round(n).toLocaleString('en-US')} RWF`;

/**
 * Monthly P&L digest — runs on the 1st of each month at 08:00 Africa/Kigali.
 * Computes the previous month's P&L for every business and writes a
 * Notification (subject to the 2/week cap, which this job overrides only
 * if the prior month was a clear win or a clear loss).
 */
export async function runMonthlyPLDigest(): Promise<{ created: number; skipped: number }> {
  const now = new Date();
  const target = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
  const targetYear = target.getUTCFullYear();
  const targetMonth = target.getUTCMonth() + 1;

  const businesses = await prisma.business.findMany({ select: { id: true, name: true } });

  let created = 0;
  let skipped = 0;
  for (const b of businesses) {
    const pl = await computePL(b.id, targetYear, targetMonth);
    if (pl.transactionCount === 0) {
      skipped += 1;
      continue;
    }

    const period = `${targetYear}-${String(targetMonth).padStart(2, '0')}`;
    const profitLine = pl.netProfit >= 0 ? `Profit ${fmtRwf(pl.netProfit)}` : `Loss ${fmtRwf(Math.abs(pl.netProfit))}`;
    const force = Math.abs(pl.profitMargin) >= 30; // big wins or big losses always go through

    const note = await createNotification({
      businessId: b.id,
      kind: 'PL_DIGEST',
      title: `${period} P&L is ready`,
      body: `Revenue ${fmtRwf(pl.totalRevenue)} · Expenses ${fmtRwf(pl.totalExpenses)} · ${profitLine} (${pl.profitMargin.toFixed(1)}% margin) · ${pl.transactionCount} transactions.`,
      payload: {
        period,
        year: targetYear,
        month: targetMonth,
        plSummary: JSON.parse(JSON.stringify(pl)) as Prisma.InputJsonValue,
      },
      force,
    });
    if (note) created += 1;
    else skipped += 1;
  }

  return { created, skipped };
}
