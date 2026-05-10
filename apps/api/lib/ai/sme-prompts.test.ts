import { describe, expect, it } from 'vitest';
import {
  buildLoanPackageUserMessage,
  buildPLNarrativeUserMessage,
  buildTaxGuidanceUserMessage,
} from './sme-prompts';
import type { PLReport } from '@/lib/sme/pl';
import type { TaxItem } from '@/lib/sme/tax';
import type { LoanScore } from '@/lib/sme/loan';

const samplePL: PLReport = {
  businessId: 'b1',
  period: '2026-04',
  year: 2026,
  month: 4,
  totalRevenue: 542_000,
  totalExpenses: 227_500,
  netProfit: 314_500,
  profitMargin: 58.03,
  revenueByCategory: [
    { category: 'SALES_REVENUE', amount: 505_000, pct: 93.17 },
    { category: 'SERVICE_REVENUE', amount: 25_000, pct: 4.61 },
  ],
  expensesByCategory: [
    { category: 'STOCK_PURCHASE', amount: 125_000, pct: 54.95 },
    { category: 'STAFF_WAGES', amount: 57_000, pct: 25.05 },
  ],
  transactionCount: 19,
  dataCompleteness: 86,
  comparison: { prevPeriod: '2026-03', revenueChange: 100, expenseChange: 712.5, profitChange: 1223.21 },
};

describe('buildPLNarrativeUserMessage', () => {
  it('embeds the input figures verbatim so Claude has them all', () => {
    const msg = buildPLNarrativeUserMessage(samplePL, 'en', 'Boutique Inka', 'TRADE');
    expect(msg).toContain('542,000 RWF');
    expect(msg).toContain('227,500 RWF');
    expect(msg).toContain('314,500 RWF');
    expect(msg).toContain('58.0%');
    expect(msg).toContain('Boutique Inka');
    expect(msg).toContain('TRADE');
  });

  it('changes the response-language directive when language switches', () => {
    expect(buildPLNarrativeUserMessage(samplePL, 'rw', 'X', 'TRADE')).toContain('Kinyarwanda');
    expect(buildPLNarrativeUserMessage(samplePL, 'fr', 'X', 'TRADE')).toContain('French');
  });

  it('flags low data completeness', () => {
    const sparse = { ...samplePL, dataCompleteness: 30 };
    const msg = buildPLNarrativeUserMessage(sparse, 'en', 'X', 'TRADE');
    expect(msg).toMatch(/30\/100/);
  });
});

describe('buildTaxGuidanceUserMessage', () => {
  it('lists each item with its due date and estimated amount', () => {
    const items: TaxItem[] = [
      {
        type: 'INCOME_TAX',
        period: '2025',
        dueDate: new Date('2026-03-31T00:00:00Z'),
        daysUntilDue: -41,
        status: 'OVERDUE',
        estimatedAmount: 240_000,
        estimateLabel: 'Estimate only',
      },
    ];
    const msg = buildTaxGuidanceUserMessage(items, 'en');
    expect(msg).toContain('INCOME_TAX');
    expect(msg).toContain('2026-03-31');
    expect(msg).toContain('41 days OVERDUE');
    expect(msg).toContain('240,000 RWF');
  });

  it('handles empty obligations gracefully', () => {
    const msg = buildTaxGuidanceUserMessage([], 'en');
    expect(msg).toMatch(/no upcoming/i);
  });
});

describe('buildLoanPackageUserMessage', () => {
  it('embeds gaps and average financials', () => {
    const score: LoanScore = {
      score: 72,
      breakdown: {
        revenueStability: 80,
        profitability: 70,
        dataHistory: 100,
        formalRegistration: 60,
        taxCompliance: 100,
      },
      gaps: [
        { key: 'TIN_NOT_REGISTERED', label: 'Get a TIN from RRA', pointsAvailable: 6 },
      ],
      recommendedLenders: ['BPR', 'UNGUKA Bank'],
    };
    const msg = buildLoanPackageUserMessage({
      businessName: 'Test Co',
      sector: 'TRADE',
      operatingSinceMonths: 12,
      rdbRegistered: true,
      tinRegistered: false,
      avgMonthlyRevenue: 500_000,
      avgMonthlyExpenses: 350_000,
      avgMonthlyProfit: 150_000,
      avgProfitMargin: 30,
      loanScore: score,
      loanAmount: 5_000_000,
      loanPurpose: 'Stock expansion',
      targetBank: 'BPR',
    });
    expect(msg).toContain('Test Co');
    expect(msg).toContain('500,000 RWF');
    expect(msg).toContain('72/100');
    expect(msg).toContain('Get a TIN from RRA');
    expect(msg).toContain('5,000,000 RWF');
    expect(msg).toContain('Stock expansion');
  });
});
