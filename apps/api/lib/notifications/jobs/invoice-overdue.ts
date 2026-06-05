import { prisma } from '@kozi/db';
import { createNotification } from '../store';

/**
 * Auto-OVERDUE for sent invoices whose due date has passed. Runs daily
 * at 07:00 Africa/Kigali. DRAFTs are not flagged (they were never sent),
 * and PAID/CANCELLED are terminal.
 *
 * For each business that ends up with one or more overdue invoices, emit
 * a single LOW_MARGIN-style notification (kind reused — we don't have a
 * dedicated INVOICE_OVERDUE kind yet) summarising the count and total.
 */
export async function runInvoiceOverdueSweep(): Promise<{
  flagged: number;
  notified: number;
}> {
  const now = new Date();

  const candidates = await prisma.invoice.findMany({
    where: {
      status: 'SENT',
      dueAt: { lt: now },
    },
    select: { id: true, businessId: true, total: true },
  });

  if (candidates.length === 0) return { flagged: 0, notified: 0 };

  await prisma.invoice.updateMany({
    where: { id: { in: candidates.map((c) => c.id) } },
    data: { status: 'OVERDUE' },
  });

  // Aggregate per business so a single notification covers all freshly-overdue
  // invoices instead of spamming one per invoice.
  const perBusiness = new Map<string, { count: number; total: number }>();
  for (const c of candidates) {
    const cur = perBusiness.get(c.businessId) ?? { count: 0, total: 0 };
    cur.count += 1;
    cur.total += Number(c.total);
    perBusiness.set(c.businessId, cur);
  }

  let notified = 0;
  for (const [businessId, agg] of perBusiness.entries()) {
    const note = await createNotification({
      businessId,
      kind: 'LOW_MARGIN',
      title: `${agg.count} invoice${agg.count > 1 ? 's are' : ' is'} now overdue`,
      body: `Total ${Math.round(agg.total).toLocaleString('en-US')} RWF unpaid past the due date. Send a reminder, or mark as paid if it landed.`,
      payload: {
        kind: 'INVOICE_OVERDUE',
        count: agg.count,
        totalRwf: agg.total,
      },
      force: true,
    });
    if (note) notified += 1;
  }

  return { flagged: candidates.length, notified };
}
