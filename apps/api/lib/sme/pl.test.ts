import { describe, expect, it } from 'vitest';
import { computePLFromTransactions } from './pl';
import type { Direction, SMECategory } from '@kozi/db';

type T = {
  amount: number;
  direction: Direction;
  category: SMECategory;
  occurredAt: Date;
};

const t = (
  amount: number,
  direction: Direction,
  category: SMECategory,
  day: number,
): T => ({
  amount,
  direction,
  category,
  occurredAt: new Date(Date.UTC(2026, 3, day, 12, 0, 0)), // April 2026
});

describe('computePLFromTransactions', () => {
  it('computes a profitable month correctly', () => {
    const txns: T[] = [
      t(100_000, 'INBOUND', 'SALES_REVENUE', 2),
      t(50_000, 'INBOUND', 'SALES_REVENUE', 7),
      t(30_000, 'INBOUND', 'SERVICE_REVENUE', 14),
      t(40_000, 'OUTBOUND', 'STOCK_PURCHASE', 3),
      t(20_000, 'OUTBOUND', 'RENT', 1),
    ];
    const pl = computePLFromTransactions({
      businessId: 'b1',
      year: 2026,
      month: 4,
      transactions: txns,
    });
    expect(pl.totalRevenue).toBe(180_000);
    expect(pl.totalExpenses).toBe(60_000);
    expect(pl.netProfit).toBe(120_000);
    expect(pl.profitMargin).toBeCloseTo(66.67, 1);
    expect(pl.transactionCount).toBe(5);
    expect(pl.revenueByCategory[0]).toMatchObject({
      category: 'SALES_REVENUE',
      amount: 150_000,
    });
    // pct of revenue: 150/180 ≈ 83.33%
    expect(pl.revenueByCategory[0]!.pct).toBeCloseTo(83.33, 1);
  });

  it('computes a loss month with negative margin', () => {
    const txns: T[] = [
      t(40_000, 'INBOUND', 'SALES_REVENUE', 5),
      t(60_000, 'OUTBOUND', 'STOCK_PURCHASE', 6),
      t(20_000, 'OUTBOUND', 'RENT', 1),
    ];
    const pl = computePLFromTransactions({
      businessId: 'b1',
      year: 2026,
      month: 4,
      transactions: txns,
    });
    expect(pl.totalRevenue).toBe(40_000);
    expect(pl.totalExpenses).toBe(80_000);
    expect(pl.netProfit).toBe(-40_000);
    expect(pl.profitMargin).toBeCloseTo(-100, 1);
  });

  it('computes a breakeven month with 0 margin', () => {
    const txns: T[] = [
      t(50_000, 'INBOUND', 'SALES_REVENUE', 5),
      t(50_000, 'OUTBOUND', 'STOCK_PURCHASE', 6),
    ];
    const pl = computePLFromTransactions({
      businessId: 'b1',
      year: 2026,
      month: 4,
      transactions: txns,
    });
    expect(pl.netProfit).toBe(0);
    expect(pl.profitMargin).toBe(0);
  });

  it('excludes transactions outside the period', () => {
    const txns: T[] = [
      t(100_000, 'INBOUND', 'SALES_REVENUE', 5),
      // March 31 — outside April
      {
        amount: 999_999,
        direction: 'INBOUND',
        category: 'SALES_REVENUE',
        occurredAt: new Date(Date.UTC(2026, 2, 31, 12, 0, 0)),
      },
    ];
    const pl = computePLFromTransactions({
      businessId: 'b1',
      year: 2026,
      month: 4,
      transactions: txns,
    });
    expect(pl.totalRevenue).toBe(100_000);
    expect(pl.transactionCount).toBe(1);
  });

  it('produces a comparison block when previous-month transactions are supplied', () => {
    const cur: T[] = [t(120_000, 'INBOUND', 'SALES_REVENUE', 2)];
    const prev: T[] = [
      {
        amount: 100_000,
        direction: 'INBOUND',
        category: 'SALES_REVENUE',
        occurredAt: new Date(Date.UTC(2026, 2, 5, 12, 0, 0)),
      },
    ];
    const pl = computePLFromTransactions({
      businessId: 'b1',
      year: 2026,
      month: 4,
      transactions: cur,
      prevTransactions: prev,
    });
    expect(pl.comparison?.prevPeriod).toBe('2026-03');
    expect(pl.comparison?.revenueChange).toBeCloseTo(20, 1);
  });
});
