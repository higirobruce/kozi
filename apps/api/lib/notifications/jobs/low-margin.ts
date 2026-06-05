import { prisma } from '@kozi/db';
import { computePL } from '@/lib/sme/pl';
import { createNotification } from '../store';

const MARGIN_THRESHOLD = 10; // %

/**
 * Low margin alert — runs every evening at 20:00 Africa/Kigali.
 * Flags businesses whose current-month-to-date profit margin has dropped
 * below 10%. Skipped if the month has fewer than 5 transactions (too noisy).
 */
export async function runLowMarginAlert(): Promise<{ created: number }> {
  const now = new Date();
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth() + 1;
  const businesses = await prisma.business.findMany({ select: { id: true } });

  let created = 0;
  for (const b of businesses) {
    const pl = await computePL(b.id, year, month);
    if (pl.transactionCount < 5) continue;
    if (pl.totalRevenue === 0) continue;
    if (pl.profitMargin >= MARGIN_THRESHOLD) continue;

    const note = await createNotification({
      businessId: b.id,
      kind: 'LOW_MARGIN',
      title: `Profit margin is below ${MARGIN_THRESHOLD}%`,
      body: `Month-to-date margin is ${pl.profitMargin.toFixed(1)}% on ${pl.transactionCount} transactions. Review your biggest expense lines while there's still time to react.`,
      payload: {
        period: pl.period,
        margin: pl.profitMargin,
        revenue: pl.totalRevenue,
        expenses: pl.totalExpenses,
        netProfit: pl.netProfit,
      },
    });
    if (note) created += 1;
  }
  return { created };
}
