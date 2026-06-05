import { prisma } from '@kozi/db';
import { computePLFromTransactions } from './pl';
import { buildTaxStatus } from './tax';

export type LoanScoreInput = {
  monthlyRevenues: number[]; // up to 12, oldest → newest
  monthlyProfits: number[]; // same length and order
  monthsOfData: number;
  rdbRegistered: boolean;
  tinRegistered: boolean;
  hasOverdueTaxes: boolean;
};

export type LoanScoreBreakdown = {
  revenueStability: number;
  profitability: number;
  dataHistory: number;
  formalRegistration: number;
  taxCompliance: number;
};

export type LoanGap = {
  key:
    | 'DATA_HISTORY'
    | 'REVENUE_STABILITY'
    | 'PROFITABILITY'
    | 'RDB_NOT_REGISTERED'
    | 'TIN_NOT_REGISTERED'
    | 'TAXES_OVERDUE';
  label: string;
  pointsAvailable: number; // how much you can recover by closing this gap
};

export type LoanScore = {
  score: number; // 0-100
  breakdown: LoanScoreBreakdown;
  gaps: LoanGap[];
  recommendedLenders: string[];
};

const WEIGHTS = {
  revenueStability: 25,
  profitability: 25,
  dataHistory: 20,
  formalRegistration: 15,
  taxCompliance: 15,
} as const;

function clamp(n: number, lo = 0, hi = 100): number {
  return Math.max(lo, Math.min(hi, n));
}

function mean(arr: number[]): number {
  if (arr.length === 0) return 0;
  return arr.reduce((s, x) => s + x, 0) / arr.length;
}

function stddev(arr: number[]): number {
  if (arr.length < 2) return 0;
  const m = mean(arr);
  const variance = arr.reduce((s, x) => s + (x - m) ** 2, 0) / arr.length;
  return Math.sqrt(variance);
}

export function scoreRevenueStability(monthly: number[]): number {
  if (monthly.length < 3) return 0; // not enough history to judge
  const m = mean(monthly);
  if (m <= 0) return 0;
  const cov = stddev(monthly) / m; // coefficient of variation
  // CoV 0 → 100, CoV ≥ 1 → 0, linear in between.
  return clamp(Math.round((1 - Math.min(1, cov)) * 100));
}

export function scoreProfitability(monthlyProfits: number[], monthlyRevenues: number[]): number {
  if (monthlyProfits.length === 0) return 0;
  const margins = monthlyProfits.map((p, i) => {
    const r = monthlyRevenues[i] ?? 0;
    return r > 0 ? (p / r) * 100 : 0;
  });
  const avgMargin = mean(margins);
  if (avgMargin <= 0) return 0;
  if (avgMargin >= 20) return 100;
  // 0% → 0, 10% → 50, 20% → 100
  return clamp(Math.round(avgMargin * 5));
}

export function scoreDataHistory(monthsOfData: number): number {
  return clamp(Math.round((Math.min(monthsOfData, 12) / 12) * 100));
}

export function scoreFormalRegistration(rdb: boolean, tin: boolean): number {
  if (rdb && tin) return 100;
  if (rdb || tin) return 60;
  return 0;
}

export function scoreTaxCompliance(hasOverdue: boolean): number {
  return hasOverdue ? 0 : 100;
}

export function identifyGaps(
  breakdown: LoanScoreBreakdown,
  flags: Pick<LoanScoreInput, 'rdbRegistered' | 'tinRegistered' | 'hasOverdueTaxes' | 'monthsOfData'>,
): LoanGap[] {
  const gaps: LoanGap[] = [];
  const lossFromBucket = (raw: number, weight: number) => Math.round(((100 - raw) * weight) / 100);

  if (flags.hasOverdueTaxes) {
    gaps.push({
      key: 'TAXES_OVERDUE',
      label: 'Clear overdue tax filings with RRA',
      pointsAvailable: lossFromBucket(breakdown.taxCompliance, WEIGHTS.taxCompliance),
    });
  }
  if (!flags.rdbRegistered) {
    gaps.push({
      key: 'RDB_NOT_REGISTERED',
      label: 'Register the business with RDB (via Irembo)',
      // RDB contributes 60→100 of the formalRegistration bucket.
      pointsAvailable: Math.round(((100 - breakdown.formalRegistration) * WEIGHTS.formalRegistration) / 100),
    });
  }
  if (!flags.tinRegistered) {
    gaps.push({
      key: 'TIN_NOT_REGISTERED',
      label: 'Get a TIN from RRA and add it to your profile',
      pointsAvailable: Math.round(
        ((100 - breakdown.formalRegistration) * WEIGHTS.formalRegistration) / 100,
      ),
    });
  }
  if (flags.monthsOfData < 12) {
    gaps.push({
      key: 'DATA_HISTORY',
      label: `Record more months of transactions (${flags.monthsOfData}/12)`,
      pointsAvailable: lossFromBucket(breakdown.dataHistory, WEIGHTS.dataHistory),
    });
  }
  if (breakdown.profitability < 60) {
    gaps.push({
      key: 'PROFITABILITY',
      label: 'Improve profit margin (target 10%+)',
      pointsAvailable: lossFromBucket(breakdown.profitability, WEIGHTS.profitability),
    });
  }
  if (breakdown.revenueStability < 60) {
    gaps.push({
      key: 'REVENUE_STABILITY',
      label: 'Stabilise monthly revenue — reduce swings between months',
      pointsAvailable: lossFromBucket(breakdown.revenueStability, WEIGHTS.revenueStability),
    });
  }

  return gaps.sort((a, b) => b.pointsAvailable - a.pointsAvailable);
}

export function getRecommendedLenders(score: number, rdbRegistered: boolean): string[] {
  if (score >= 70 && rdbRegistered) return ['Bank of Kigali', 'BPR', 'Equity Bank'];
  if (score >= 55) return ['BPR', 'UNGUKA Bank', 'Umwalimu SACCO'];
  if (score >= 40) return ['Local SACCO', 'Umurenge SACCO'];
  return ['Build your profile for 2 more months before applying'];
}

export function computeLoanScore(input: LoanScoreInput): LoanScore {
  const breakdown: LoanScoreBreakdown = {
    revenueStability: scoreRevenueStability(input.monthlyRevenues),
    profitability: scoreProfitability(input.monthlyProfits, input.monthlyRevenues),
    dataHistory: scoreDataHistory(input.monthsOfData),
    formalRegistration: scoreFormalRegistration(input.rdbRegistered, input.tinRegistered),
    taxCompliance: scoreTaxCompliance(input.hasOverdueTaxes),
  };

  const total =
    (breakdown.revenueStability * WEIGHTS.revenueStability +
      breakdown.profitability * WEIGHTS.profitability +
      breakdown.dataHistory * WEIGHTS.dataHistory +
      breakdown.formalRegistration * WEIGHTS.formalRegistration +
      breakdown.taxCompliance * WEIGHTS.taxCompliance) /
    100;

  const score = Math.round(total);
  return {
    score,
    breakdown,
    gaps: identifyGaps(breakdown, {
      rdbRegistered: input.rdbRegistered,
      tinRegistered: input.tinRegistered,
      hasOverdueTaxes: input.hasOverdueTaxes,
      monthsOfData: input.monthsOfData,
    }),
    recommendedLenders: getRecommendedLenders(score, input.rdbRegistered),
  };
}

/** Builds the loan-score input by querying the last 12 months of transactions. */
export async function getLoanScoreForBusiness(businessId: string): Promise<LoanScore> {
  const business = await prisma.business.findUniqueOrThrow({
    where: { id: businessId },
    select: { id: true, rdbNumber: true, tinNumber: true, vatRegistered: true },
  });

  const now = new Date();
  const monthlyRevenues: number[] = [];
  const monthlyProfits: number[] = [];
  let monthsOfData = 0;

  for (let i = 11; i >= 0; i--) {
    const ref = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    const year = ref.getUTCFullYear();
    const month = ref.getUTCMonth() + 1;

    const start = new Date(Date.UTC(year, month - 1, 1));
    const end = new Date(Date.UTC(year, month, 0, 23, 59, 59, 999));

    const txns = await prisma.businessTransaction.findMany({
      where: { businessId, deletedAt: null, occurredAt: { gte: start, lte: end } },
      select: { amount: true, direction: true, category: true, occurredAt: true },
    });

    const pl = computePLFromTransactions({
      businessId,
      year,
      month,
      transactions: txns.map((t) => ({
        amount: Number(t.amount.toString()),
        direction: t.direction,
        category: t.category,
        occurredAt: t.occurredAt,
      })),
    });

    monthlyRevenues.push(pl.totalRevenue);
    monthlyProfits.push(pl.netProfit);
    if (txns.length > 0) monthsOfData += 1;
  }

  // Quick proxy for "has overdue taxes": income-tax bucket is OVERDUE.
  const taxStatus = buildTaxStatus({
    vatRegistered: business.vatRegistered,
    estimatedQuarterRevenue: 0,
    estimatedAnnualProfit: 0,
    now,
  });
  const hasOverdueTaxes = taxStatus.some((t) => t.status === 'OVERDUE');

  return computeLoanScore({
    monthlyRevenues,
    monthlyProfits,
    monthsOfData,
    rdbRegistered: business.rdbNumber !== null,
    tinRegistered: business.tinNumber !== null,
    hasOverdueTaxes,
  });
}
