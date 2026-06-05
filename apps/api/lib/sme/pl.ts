import { type SMECategory, prisma } from '@kozi/db';

export type CategoryBreakdown = {
  category: SMECategory;
  amount: number;
  pct: number; // 0-100, share of its side (revenue or expenses)
};

export type PLReport = {
  businessId: string;
  period: string; // "2026-04"
  year: number;
  month: number;
  totalRevenue: number;
  totalExpenses: number;
  netProfit: number;
  profitMargin: number; // percentage, 0-100 (or negative on loss)
  revenueByCategory: CategoryBreakdown[];
  expensesByCategory: CategoryBreakdown[];
  transactionCount: number;
  dataCompleteness: number; // 0-100
  comparison?: {
    prevPeriod: string;
    revenueChange: number; // percentage delta
    expenseChange: number;
    profitChange: number;
  };
};

/**
 * The pure compute path works in plain numbers — Prisma's Decimal is only
 * relevant on the DB-fetch path, where the route converts before calling.
 */
export type Aggregable = {
  amount: number;
  direction: 'INBOUND' | 'OUTBOUND';
  category: SMECategory;
  occurredAt: Date;
};

function toNumber(v: unknown): number {
  if (typeof v === 'number') return v;
  if (v && typeof (v as { toString: () => string }).toString === 'function') {
    return Number((v as { toString: () => string }).toString());
  }
  return 0;
}

function startOfMonth(year: number, month: number): Date {
  return new Date(Date.UTC(year, month - 1, 1, 0, 0, 0, 0));
}

function endOfMonth(year: number, month: number): Date {
  return new Date(Date.UTC(year, month, 0, 23, 59, 59, 999));
}

function periodKey(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, '0')}`;
}

function countBusinessDays(start: Date, end: Date): number {
  let n = 0;
  const cur = new Date(start);
  while (cur <= end) {
    const d = cur.getUTCDay();
    if (d !== 0 && d !== 6) n += 1;
    cur.setUTCDate(cur.getUTCDate() + 1);
  }
  return n;
}

function pctChange(prev: number, cur: number): number {
  if (prev === 0) return cur === 0 ? 0 : 100;
  return ((cur - prev) / Math.abs(prev)) * 100;
}

function aggregate(
  txns: Aggregable[],
): {
  totalRevenue: number;
  totalExpenses: number;
  revenueByCategory: CategoryBreakdown[];
  expensesByCategory: CategoryBreakdown[];
} {
  const incomeByCat = new Map<SMECategory, number>();
  const expenseByCat = new Map<SMECategory, number>();
  let totalRevenue = 0;
  let totalExpenses = 0;

  for (const t of txns) {
    const amt = toNumber(t.amount);
    if (t.direction === 'INBOUND') {
      totalRevenue += amt;
      incomeByCat.set(t.category, (incomeByCat.get(t.category) ?? 0) + amt);
    } else {
      totalExpenses += amt;
      expenseByCat.set(t.category, (expenseByCat.get(t.category) ?? 0) + amt);
    }
  }

  const breakdown = (m: Map<SMECategory, number>, total: number): CategoryBreakdown[] =>
    [...m.entries()]
      .map(([category, amount]) => ({
        category,
        amount: round2(amount),
        pct: total > 0 ? round2((amount / total) * 100) : 0,
      }))
      .sort((a, b) => b.amount - a.amount);

  return {
    totalRevenue: round2(totalRevenue),
    totalExpenses: round2(totalExpenses),
    revenueByCategory: breakdown(incomeByCat, totalRevenue),
    expensesByCategory: breakdown(expenseByCat, totalExpenses),
  };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Pure P&L computation — does not touch the database. Useful for tests
 * and when the caller already has the transactions in memory.
 */
export function computePLFromTransactions(args: {
  businessId: string;
  year: number;
  month: number;
  transactions: Aggregable[];
  prevTransactions?: Aggregable[];
}): PLReport {
  const { businessId, year, month, transactions, prevTransactions } = args;
  const start = startOfMonth(year, month);
  const end = endOfMonth(year, month);
  const periodTxns = transactions.filter((t) => t.occurredAt >= start && t.occurredAt <= end);

  const agg = aggregate(periodTxns);
  const netProfit = round2(agg.totalRevenue - agg.totalExpenses);
  const profitMargin =
    agg.totalRevenue > 0 ? round2((netProfit / agg.totalRevenue) * 100) : 0;

  const businessDays = countBusinessDays(start, end);
  const activeDays = new Set(
    periodTxns.map((t) => t.occurredAt.toISOString().slice(0, 10)),
  ).size;
  const dataCompleteness = businessDays
    ? Math.min(100, Math.round((activeDays / businessDays) * 100))
    : 0;

  let comparison: PLReport['comparison'];
  if (prevTransactions) {
    const prevYear = month === 1 ? year - 1 : year;
    const prevMonth = month === 1 ? 12 : month - 1;
    const prevAgg = aggregate(prevTransactions);
    const prevProfit = round2(prevAgg.totalRevenue - prevAgg.totalExpenses);
    comparison = {
      prevPeriod: periodKey(prevYear, prevMonth),
      revenueChange: round2(pctChange(prevAgg.totalRevenue, agg.totalRevenue)),
      expenseChange: round2(pctChange(prevAgg.totalExpenses, agg.totalExpenses)),
      profitChange: round2(pctChange(prevProfit, netProfit)),
    };
  }

  return {
    businessId,
    period: periodKey(year, month),
    year,
    month,
    totalRevenue: agg.totalRevenue,
    totalExpenses: agg.totalExpenses,
    netProfit,
    profitMargin,
    revenueByCategory: agg.revenueByCategory,
    expensesByCategory: agg.expensesByCategory,
    transactionCount: periodTxns.length,
    dataCompleteness,
    ...(comparison && { comparison }),
  };
}

/** Fetches the period and the previous month, then computes the P&L. */
export async function computePL(
  businessId: string,
  year: number,
  month: number,
): Promise<PLReport> {
  const start = startOfMonth(year, month);
  const end = endOfMonth(year, month);

  const prevYear = month === 1 ? year - 1 : year;
  const prevMonth = month === 1 ? 12 : month - 1;
  const prevStart = startOfMonth(prevYear, prevMonth);
  const prevEnd = endOfMonth(prevYear, prevMonth);

  const [transactions, prevTransactions] = await Promise.all([
    prisma.businessTransaction.findMany({
      where: { businessId, deletedAt: null, occurredAt: { gte: start, lte: end } },
      select: { amount: true, direction: true, category: true, occurredAt: true },
    }),
    prisma.businessTransaction.findMany({
      where: { businessId, deletedAt: null, occurredAt: { gte: prevStart, lte: prevEnd } },
      select: { amount: true, direction: true, category: true, occurredAt: true },
    }),
  ]);

  return computePLFromTransactions({
    businessId,
    year,
    month,
    transactions: transactions.map((t) => ({
      amount: toNumber(t.amount),
      direction: t.direction,
      category: t.category,
      occurredAt: t.occurredAt,
    })),
    prevTransactions: prevTransactions.map((t) => ({
      amount: toNumber(t.amount),
      direction: t.direction,
      category: t.category,
      occurredAt: t.occurredAt,
    })),
  });
}
