import { prisma } from '@kozi/db';
import { getTaxStatus } from '@/lib/sme/tax';
import { createNotification } from '../store';

const ALERT_THRESHOLDS = [14, 7, 3, 1, 0]; // days before due

/**
 * Tax deadline warnings — runs daily at 09:00. For each business with an
 * upcoming tax, emit one notification when the days-until-due hits one of
 * 14 / 7 / 3 / 1 / 0. OVERDUE items always alert (force=true).
 */
export async function runTaxDeadlineWarnings(): Promise<{ created: number }> {
  const businesses = await prisma.business.findMany({
    select: { id: true, name: true, vatRegistered: true },
  });

  let created = 0;
  for (const b of businesses) {
    const items = await getTaxStatus(b);
    for (const item of items) {
      // Quarter-to-date items aren't filable yet — no deadline reminder for them.
      if (item.informational) continue;
      const isOverdue = item.daysUntilDue < 0;
      const isAlertDay = ALERT_THRESHOLDS.includes(item.daysUntilDue);
      if (!isOverdue && !isAlertDay) continue;

      const dueIso = item.dueDate.toISOString().slice(0, 10);
      const title = isOverdue
        ? `${item.type === 'VAT' ? 'VAT' : 'Income tax'} ${item.period} is OVERDUE`
        : item.daysUntilDue === 0
          ? `${item.type === 'VAT' ? 'VAT' : 'Income tax'} ${item.period} is due today`
          : `${item.type === 'VAT' ? 'VAT' : 'Income tax'} ${item.period} due in ${item.daysUntilDue} days`;
      const body = isOverdue
        ? `Was due ${dueIso}. Late filing usually triggers penalties — file via rra.gov.rw as soon as possible.`
        : `Due ${dueIso}. Estimate: ${item.estimatedAmount.toLocaleString('en-US')} RWF (estimate only — confirm with RRA).`;

      const note = await createNotification({
        businessId: b.id,
        kind: 'TAX_DEADLINE',
        title,
        body,
        payload: {
          taxType: item.type,
          period: item.period,
          dueDate: item.dueDate.toISOString(),
          daysUntilDue: item.daysUntilDue,
          status: item.status,
          estimatedAmount: item.estimatedAmount,
        },
        force: isOverdue, // overdue always goes through, regardless of weekly cap
      });
      if (note) created += 1;
    }
  }

  return { created };
}
