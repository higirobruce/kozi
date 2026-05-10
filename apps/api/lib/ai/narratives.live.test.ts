import { describe, expect, it } from 'vitest';
import { generateInvoiceItems, generatePLNarrative } from './narratives';
import type { PLReport } from '@/lib/sme/pl';

const live = process.env.ANTHROPIC_API_KEY ? describe : describe.skip;

const profitablePL: PLReport = {
  businessId: 'live-b1',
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
    { category: 'OTHER_INCOME', amount: 12_000, pct: 2.21 },
  ],
  expensesByCategory: [
    { category: 'STOCK_PURCHASE', amount: 125_000, pct: 54.95 },
    { category: 'STAFF_WAGES', amount: 57_000, pct: 25.05 },
  ],
  transactionCount: 19,
  dataCompleteness: 86,
};

live('Claude live calls (gated on ANTHROPIC_API_KEY)', () => {
  it(
    'generatePLNarrative produces a non-empty English summary with the input figures',
    {
      timeout: 120_000,
    },
    async () => {
      const result = await generatePLNarrative({
        pl: profitablePL,
        language: 'en',
        businessName: 'Boutique Inka',
        sector: 'TRADE',
      });
      expect(result.text.length).toBeGreaterThan(80);
      // The narrative must reference at least the revenue or profit number we passed in.
      const containsRealNumbers =
        result.text.includes('542,000') ||
        result.text.includes('314,500') ||
        result.text.includes('58');
      expect(containsRealNumbers).toBe(true);
    },
  );

  it(
    'generateInvoiceItems parses a free-text description into structured items',
    { timeout: 120_000 },
    async () => {
      const r = await generateInvoiceItems('2 cement bags @ 15,000 RWF, 1 delivery 5,000');
      expect(r.parsed.items.length).toBeGreaterThanOrEqual(2);
      const cement = r.parsed.items.find((i) => /cement/i.test(i.description));
      expect(cement?.qty).toBe(2);
      expect(cement?.unitPrice).toBe(15_000);
    },
  );
});
