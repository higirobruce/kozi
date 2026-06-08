import { type Business, prisma } from '@kozi/db';

export type TaxKind = 'VAT' | 'INCOME_TAX';

export type TaxItem = {
  type: TaxKind;
  period: string; // e.g. "2026-Q1" or "2025"
  dueDate: Date;
  daysUntilDue: number; // negative if overdue
  status: 'PENDING' | 'OVERDUE' | 'IN_PROGRESS';
  estimatedAmount: number; // RWF, rough estimate
  estimateLabel: string; // English caption that must accompany the figure
  /**
   * True for quarter-to-date items: VAT accruing on the current, still-open
   * quarter. These are shown for awareness only — not yet filable, and excluded
   * from filing flows and deadline reminders.
   */
  informational?: boolean;
};

export type Quarter = 'Q1' | 'Q2' | 'Q3' | 'Q4';

const VAT_RATE = 0.18;
const INCOME_TAX_RATE = 0.3;
const INCOME_TAX_THRESHOLD = 1_200_000; // RWF/year — exempt below

/**
 * Returns the VAT quarterly due-date for the *period being filed*.
 * - Q1 (Jan-Mar) → Apr 30 of same year
 * - Q2 (Apr-Jun) → Jul 31 of same year
 * - Q3 (Jul-Sep) → Oct 31 of same year
 * - Q4 (Oct-Dec) → Jan 31 of *next* year
 *
 * Dates are constructed in UTC to keep tests deterministic; production
 * presentation should convert to Africa/Kigali (UTC+2, no DST).
 */
export function vatDueDate(periodYear: number, quarter: Quarter): Date {
  switch (quarter) {
    case 'Q1':
      return new Date(Date.UTC(periodYear, 3, 30));
    case 'Q2':
      return new Date(Date.UTC(periodYear, 6, 31));
    case 'Q3':
      return new Date(Date.UTC(periodYear, 9, 31));
    case 'Q4':
      return new Date(Date.UTC(periodYear + 1, 0, 31));
  }
}

/** Income tax annual due date — March 31 of the year following the tax year. */
export function incomeTaxDueDate(taxYear: number): Date {
  return new Date(Date.UTC(taxYear + 1, 2, 31));
}

export function quarterOf(month: number): Quarter {
  if (month <= 3) return 'Q1';
  if (month <= 6) return 'Q2';
  if (month <= 9) return 'Q3';
  return 'Q4';
}

export function quarterMonths(q: Quarter): [number, number, number] {
  switch (q) {
    case 'Q1':
      return [1, 2, 3];
    case 'Q2':
      return [4, 5, 6];
    case 'Q3':
      return [7, 8, 9];
    case 'Q4':
      return [10, 11, 12];
  }
}

/**
 * Returns the VAT period the business should *currently* be preparing —
 * i.e. the most recent quarter that has finished but has not yet passed
 * its due date, or the current quarter if all prior ones are clear.
 */
export function nextVATPeriod(now: Date): { year: number; quarter: Quarter; due: Date } {
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth() + 1;
  const cur = quarterOf(m);
  const candidates: Array<{ year: number; quarter: Quarter; due: Date }> = [
    { year: y, quarter: 'Q1', due: vatDueDate(y, 'Q1') },
    { year: y, quarter: 'Q2', due: vatDueDate(y, 'Q2') },
    { year: y, quarter: 'Q3', due: vatDueDate(y, 'Q3') },
    { year: y, quarter: 'Q4', due: vatDueDate(y, 'Q4') },
    { year: y + 1, quarter: 'Q1', due: vatDueDate(y + 1, 'Q1') },
  ];
  // First candidate whose due date is on or after `now`.
  const next = candidates.find((c) => c.due >= now);
  return next ?? { year: y, quarter: cur, due: vatDueDate(y, cur) };
}

/** The quarter currently in progress (revenue still accruing into it). */
export function currentQuarter(now: Date): { year: number; quarter: Quarter; due: Date } {
  const y = now.getUTCFullYear();
  const q = quarterOf(now.getUTCMonth() + 1);
  return { year: y, quarter: q, due: vatDueDate(y, q) };
}

/**
 * The most recently *completed* quarter — the VAT return a business should be
 * filing now. Its due date may already have passed (→ OVERDUE).
 */
export function lastCompletedQuarter(now: Date): { year: number; quarter: Quarter; due: Date } {
  const y = now.getUTCFullYear();
  const cur = quarterOf(now.getUTCMonth() + 1);
  const order: Quarter[] = ['Q1', 'Q2', 'Q3', 'Q4'];
  const prev = order[(order.indexOf(cur) + 3) % 4]!;
  const prevYear = cur === 'Q1' ? y - 1 : y;
  return { year: prevYear, quarter: prev, due: vatDueDate(prevYear, prev) };
}

export function daysBetween(a: Date, b: Date): number {
  const ms = b.getTime() - a.getTime();
  return Math.floor(ms / (1000 * 60 * 60 * 24));
}

export type TaxStatusInput = {
  vatRegistered: boolean;
  estimatedQuarterRevenue: number; // RWF, last completed quarter
  estimatedAnnualProfit: number; // RWF, last completed year
  /** RWF revenue booked in the current, still-open quarter (drives the QTD estimate). */
  currentQuarterRevenue?: number;
  now?: Date;
};

/** Pure builder — accepts already-aggregated inputs so it's easy to test. */
export function buildTaxStatus(input: TaxStatusInput): TaxItem[] {
  const now = input.now ?? new Date();
  const items: TaxItem[] = [];

  if (input.vatRegistered) {
    // Filable VAT: the last completed quarter, using that quarter's revenue.
    const completed = lastCompletedQuarter(now);
    const days = daysBetween(now, completed.due);
    items.push({
      type: 'VAT',
      period: `${completed.year}-${completed.quarter}`,
      dueDate: completed.due,
      daysUntilDue: days,
      status: days < 0 ? 'OVERDUE' : 'PENDING',
      estimatedAmount: Math.round(input.estimatedQuarterRevenue * VAT_RATE),
      estimateLabel: 'Estimate only — final amount = output tax minus input tax. Confirm with RRA.',
    });

    // Quarter-to-date (informational): VAT accruing on the current, still-open
    // quarter so the user sees it building before the quarter closes.
    if (input.currentQuarterRevenue && input.currentQuarterRevenue > 0) {
      const open = currentQuarter(now);
      const dueIso = open.due.toISOString().slice(0, 10);
      items.push({
        type: 'VAT',
        period: `${open.year}-${open.quarter}`,
        dueDate: open.due,
        daysUntilDue: daysBetween(now, open.due),
        status: 'IN_PROGRESS',
        estimatedAmount: Math.round(input.currentQuarterRevenue * VAT_RATE),
        estimateLabel: `Quarter-to-date — VAT accruing on this quarter's sales so far. Not yet filable; ${open.quarter} closes before the ${dueIso} deadline. Final = output minus input VAT.`,
        informational: true,
      });
    }
  }

  // Income tax: file by Mar 31 of the year following the tax year.
  // The "current" obligation is the previous calendar year's tax.
  const taxYear = now.getUTCFullYear() - 1;
  const itDue = incomeTaxDueDate(taxYear);
  const taxableProfit = Math.max(0, input.estimatedAnnualProfit - INCOME_TAX_THRESHOLD);
  const itDays = daysBetween(now, itDue);
  items.push({
    type: 'INCOME_TAX',
    period: String(taxYear),
    dueDate: itDue,
    daysUntilDue: itDays,
    status: itDays < 0 ? 'OVERDUE' : 'PENDING',
    estimatedAmount: Math.round(taxableProfit * INCOME_TAX_RATE),
    estimateLabel: `Estimate only — 30% of profit above ${INCOME_TAX_THRESHOLD.toLocaleString()} RWF. Confirm with RRA or your accountant.`,
  });

  return items.sort((a, b) => a.daysUntilDue - b.daysUntilDue);
}

async function lastQuarterRevenue(businessId: string, now: Date): Promise<number> {
  const month = now.getUTCMonth() + 1;
  const curQ = quarterOf(month);
  const order: Quarter[] = ['Q1', 'Q2', 'Q3', 'Q4'];
  const idx = order.indexOf(curQ);
  const prevQ = order[(idx + 3) % 4]!;
  const prevYear = curQ === 'Q1' ? now.getUTCFullYear() - 1 : now.getUTCFullYear();
  const months = quarterMonths(prevQ);
  const start = new Date(Date.UTC(prevYear, months[0] - 1, 1));
  const end = new Date(Date.UTC(prevYear, months[2], 0, 23, 59, 59, 999));

  const result = await prisma.businessTransaction.aggregate({
    where: {
      businessId,
      direction: 'INBOUND',
      deletedAt: null,
      occurredAt: { gte: start, lte: end },
    },
    _sum: { amount: true },
  });
  return result._sum.amount ? Number(result._sum.amount.toString()) : 0;
}

/** Revenue booked in the current, still-open quarter, from its first day up to now. */
async function currentQuarterRevenueToDate(businessId: string, now: Date): Promise<number> {
  const months = quarterMonths(quarterOf(now.getUTCMonth() + 1));
  const start = new Date(Date.UTC(now.getUTCFullYear(), months[0] - 1, 1));
  const result = await prisma.businessTransaction.aggregate({
    where: {
      businessId,
      direction: 'INBOUND',
      deletedAt: null,
      occurredAt: { gte: start, lte: now },
    },
    _sum: { amount: true },
  });
  return result._sum.amount ? Number(result._sum.amount.toString()) : 0;
}

async function lastYearProfit(businessId: string, now: Date): Promise<number> {
  const taxYear = now.getUTCFullYear() - 1;
  const start = new Date(Date.UTC(taxYear, 0, 1));
  const end = new Date(Date.UTC(taxYear, 11, 31, 23, 59, 59, 999));
  const txns = await prisma.businessTransaction.findMany({
    where: { businessId, deletedAt: null, occurredAt: { gte: start, lte: end } },
    select: { amount: true, direction: true },
  });
  let income = 0;
  let expense = 0;
  for (const t of txns) {
    const amt = Number(t.amount.toString());
    if (t.direction === 'INBOUND') income += amt;
    else expense += amt;
  }
  return income - expense;
}

export async function getTaxStatus(business: Pick<Business, 'id' | 'vatRegistered'>) {
  const now = new Date();
  const [estimatedQuarterRevenue, estimatedAnnualProfit, currentQuarterRevenue] = await Promise.all([
    business.vatRegistered ? lastQuarterRevenue(business.id, now) : Promise.resolve(0),
    lastYearProfit(business.id, now),
    business.vatRegistered ? currentQuarterRevenueToDate(business.id, now) : Promise.resolve(0),
  ]);
  return buildTaxStatus({
    vatRegistered: business.vatRegistered,
    estimatedQuarterRevenue,
    estimatedAnnualProfit,
    currentQuarterRevenue,
    now,
  });
}
