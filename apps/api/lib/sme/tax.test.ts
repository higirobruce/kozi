import { describe, expect, it } from 'vitest';
import {
  buildTaxStatus,
  incomeTaxDueDate,
  nextVATPeriod,
  vatDueDate,
} from './tax';

describe('VAT quarterly due dates for 2026', () => {
  it('Q1 → April 30 2026', () => {
    expect(vatDueDate(2026, 'Q1').toISOString().slice(0, 10)).toBe('2026-04-30');
  });
  it('Q2 → July 31 2026', () => {
    expect(vatDueDate(2026, 'Q2').toISOString().slice(0, 10)).toBe('2026-07-31');
  });
  it('Q3 → October 31 2026', () => {
    expect(vatDueDate(2026, 'Q3').toISOString().slice(0, 10)).toBe('2026-10-31');
  });
  it('Q4 → January 31 2027 (next year)', () => {
    expect(vatDueDate(2026, 'Q4').toISOString().slice(0, 10)).toBe('2027-01-31');
  });
});

describe('income tax annual due date', () => {
  it('tax year 2025 → March 31 2026', () => {
    expect(incomeTaxDueDate(2025).toISOString().slice(0, 10)).toBe('2026-03-31');
  });
});

describe('nextVATPeriod', () => {
  it('on May 10 2026, the next VAT due is Q2 2026 (Jul 31 2026)', () => {
    const next = nextVATPeriod(new Date('2026-05-10T00:00:00Z'));
    expect(next.quarter).toBe('Q2');
    expect(next.year).toBe(2026);
    expect(next.due.toISOString().slice(0, 10)).toBe('2026-07-31');
  });

  it('on Dec 1 2026, the next VAT due is Q4 2026 (Jan 31 2027)', () => {
    const next = nextVATPeriod(new Date('2026-12-01T00:00:00Z'));
    expect(next.quarter).toBe('Q4');
    expect(next.due.toISOString().slice(0, 10)).toBe('2027-01-31');
  });
});

describe('buildTaxStatus', () => {
  const now = new Date('2026-05-10T00:00:00Z');

  it('includes VAT entry only when business is VAT-registered', () => {
    const without = buildTaxStatus({
      vatRegistered: false,
      estimatedQuarterRevenue: 1_000_000,
      estimatedAnnualProfit: 0,
      now,
    });
    expect(without.find((i) => i.type === 'VAT')).toBeUndefined();

    const withVAT = buildTaxStatus({
      vatRegistered: true,
      estimatedQuarterRevenue: 1_000_000,
      estimatedAnnualProfit: 0,
      now,
    });
    expect(withVAT.find((i) => i.type === 'VAT')?.estimatedAmount).toBe(180_000); // 18%
  });

  it('income tax is taxed only on profit above the 1.2M RWF threshold', () => {
    const items = buildTaxStatus({
      vatRegistered: false,
      estimatedQuarterRevenue: 0,
      estimatedAnnualProfit: 2_000_000,
      now,
    });
    const it = items.find((i) => i.type === 'INCOME_TAX')!;
    // (2_000_000 - 1_200_000) * 0.3 = 240_000
    expect(it.estimatedAmount).toBe(240_000);
  });

  it('income tax estimate is 0 when profit ≤ threshold', () => {
    const items = buildTaxStatus({
      vatRegistered: false,
      estimatedQuarterRevenue: 0,
      estimatedAnnualProfit: 800_000,
      now,
    });
    expect(items.find((i) => i.type === 'INCOME_TAX')!.estimatedAmount).toBe(0);
  });

  it('marks income tax OVERDUE after Mar 31 of the year after the tax year', () => {
    // After Apr 1 2026, the 2025 income tax (due Mar 31 2026) is overdue.
    const items = buildTaxStatus({
      vatRegistered: false,
      estimatedQuarterRevenue: 0,
      estimatedAnnualProfit: 0,
      now: new Date('2026-04-15T00:00:00Z'),
    });
    expect(items.find((i) => i.type === 'INCOME_TAX')!.status).toBe('OVERDUE');
  });

  it('filable VAT item is the last completed quarter (Q1 on May 10 2026), not the open one', () => {
    const items = buildTaxStatus({
      vatRegistered: true,
      estimatedQuarterRevenue: 1_000_000,
      estimatedAnnualProfit: 0,
      now,
    });
    const filable = items.find((i) => i.type === 'VAT' && !i.informational)!;
    expect(filable.period).toBe('2026-Q1');
    expect(filable.dueDate.toISOString().slice(0, 10)).toBe('2026-04-30');
    expect(filable.status).toBe('OVERDUE'); // Apr 30 has passed by May 10
  });

  it('adds an informational quarter-to-date VAT item for the open quarter', () => {
    const items = buildTaxStatus({
      vatRegistered: true,
      estimatedQuarterRevenue: 0,
      estimatedAnnualProfit: 0,
      currentQuarterRevenue: 500_000_000, // current quarter (Q2) revenue so far
      now,
    });
    const qtd = items.find((i) => i.informational)!;
    expect(qtd).toBeDefined();
    expect(qtd.type).toBe('VAT');
    expect(qtd.period).toBe('2026-Q2'); // May 10 → Q2 is the open quarter
    expect(qtd.status).toBe('IN_PROGRESS');
    expect(qtd.estimatedAmount).toBe(90_000_000); // 18% of 500M
    expect(qtd.dueDate.toISOString().slice(0, 10)).toBe('2026-07-31');
    expect(qtd.estimateLabel.toLowerCase()).toContain('quarter-to-date');
  });

  it('omits the quarter-to-date item when the open quarter has no revenue', () => {
    const items = buildTaxStatus({
      vatRegistered: true,
      estimatedQuarterRevenue: 1_000_000,
      estimatedAnnualProfit: 0,
      currentQuarterRevenue: 0,
      now,
    });
    expect(items.some((i) => i.informational)).toBe(false);
  });

  it('omits the quarter-to-date item for non-VAT-registered businesses', () => {
    const items = buildTaxStatus({
      vatRegistered: false,
      estimatedQuarterRevenue: 0,
      estimatedAnnualProfit: 0,
      currentQuarterRevenue: 500_000_000,
      now,
    });
    expect(items.some((i) => i.informational)).toBe(false);
  });

  it('every VAT/income-tax item carries an estimateLabel', () => {
    const items = buildTaxStatus({
      vatRegistered: true,
      estimatedQuarterRevenue: 100_000,
      estimatedAnnualProfit: 5_000_000,
      now,
    });
    for (const i of items) {
      expect(i.estimateLabel.length).toBeGreaterThan(10);
      expect(i.estimateLabel.toLowerCase()).toContain('estimate');
    }
  });
});
