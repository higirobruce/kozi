import { describe, expect, it } from 'vitest';
import { computeTotals, formatInvoiceNumber, parseInvoiceNumber } from './invoice';

describe('computeTotals', () => {
  it('omits VAT when the business is not VAT-registered', () => {
    const r = computeTotals(
      [
        { description: 'Cement bag', qty: 2, unitPrice: 15_000 },
        { description: 'Delivery', qty: 1, unitPrice: 5_000 },
      ],
      false,
    );
    expect(r.subtotal).toBe(35_000);
    expect(r.vatAmount).toBe(0);
    expect(r.total).toBe(35_000);
    expect(r.vatRate).toBe(0);
    expect(r.items[0]?.total).toBe(30_000);
  });

  it('applies 18% VAT when the business is VAT-registered', () => {
    const r = computeTotals(
      [{ description: 'Cement bag', qty: 2, unitPrice: 15_000 }],
      true,
    );
    expect(r.subtotal).toBe(30_000);
    expect(r.vatAmount).toBe(5_400);
    expect(r.total).toBe(35_400);
    expect(r.vatRate).toBe(0.18);
  });

  it('rounds line totals and sums to two decimal places', () => {
    const r = computeTotals(
      [{ description: 'kg sugar', qty: 1.5, unitPrice: 1_333.33 }],
      false,
    );
    expect(r.subtotal).toBe(2_000); // 1.5 × 1333.33 = 1999.995, rounded
  });
});

describe('formatInvoiceNumber / parseInvoiceNumber', () => {
  it('formats INV-2026-0001', () => {
    expect(formatInvoiceNumber(2026, 1)).toBe('INV-2026-0001');
  });

  it('formats INV-2026-0047', () => {
    expect(formatInvoiceNumber(2026, 47)).toBe('INV-2026-0047');
  });

  it('round-trips through parse', () => {
    const num = formatInvoiceNumber(2026, 123);
    expect(parseInvoiceNumber(num)).toEqual({ year: 2026, seq: 123 });
  });

  it('returns null on malformed input', () => {
    expect(parseInvoiceNumber('INV-26-1')).toBeNull();
    expect(parseInvoiceNumber('not-an-invoice')).toBeNull();
  });
});
