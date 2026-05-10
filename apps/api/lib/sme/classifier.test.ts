import { describe, expect, it } from 'vitest';
import { defaultCategory, resolveCategory, suggestCategory } from './classifier';

describe('suggestCategory — income', () => {
  it('matches "Sale of bags" to SALES_REVENUE', () => {
    expect(suggestCategory('Sale of bags', 'INBOUND')).toBe('SALES_REVENUE');
  });

  it('matches "Consulting service fee" to SERVICE_REVENUE', () => {
    expect(suggestCategory('Consulting service fee', 'INBOUND')).toBe('SERVICE_REVENUE');
  });

  it('returns null for free text with no income keywords', () => {
    expect(suggestCategory('Hello world', 'INBOUND')).toBeNull();
  });
});

describe('suggestCategory — expense', () => {
  it('matches "Shop rent" to RENT', () => {
    expect(suggestCategory('Shop rent', 'OUTBOUND')).toBe('RENT');
  });

  it('matches "Bought new stock from supplier" to STOCK_PURCHASE', () => {
    expect(suggestCategory('Bought new stock from supplier', 'OUTBOUND')).toBe('STOCK_PURCHASE');
  });

  it('matches Kinyarwanda "ubukode bw\'inzu" to RENT', () => {
    expect(suggestCategory("ubukode bw'inzu", 'OUTBOUND')).toBe('RENT');
  });

  it('matches Kinyarwanda "imisoro ya VAT" to TAX_PAYMENT', () => {
    expect(suggestCategory('imisoro ya VAT', 'OUTBOUND')).toBe('TAX_PAYMENT');
  });

  it('returns null for free text with no expense keywords', () => {
    expect(suggestCategory('xyz', 'OUTBOUND')).toBeNull();
  });
});

describe('suggestCategory — direction-aware ambiguity', () => {
  it('"ibicuruzwa" → SALES_REVENUE for INBOUND', () => {
    expect(suggestCategory('ibicuruzwa', 'INBOUND')).toBe('SALES_REVENUE');
  });

  it('"ibicuruzwa" → STOCK_PURCHASE for OUTBOUND', () => {
    expect(suggestCategory('ibicuruzwa', 'OUTBOUND')).toBe('STOCK_PURCHASE');
  });
});

describe('resolveCategory', () => {
  it('honors an explicit override even if a keyword would match', () => {
    // "Shop rent" would normally hit RENT for OUTBOUND, but override wins.
    expect(resolveCategory('Shop rent', 'OUTBOUND', 'OTHER_EXPENSE')).toBe('OTHER_EXPENSE');
  });

  it('falls back to OTHER_INCOME when no keyword matches and direction is INBOUND', () => {
    expect(resolveCategory('zzz', 'INBOUND')).toBe('OTHER_INCOME');
  });

  it('falls back to OTHER_EXPENSE when no keyword matches and direction is OUTBOUND', () => {
    expect(resolveCategory(null, 'OUTBOUND')).toBe('OTHER_EXPENSE');
  });
});

describe('defaultCategory', () => {
  it('returns OTHER_INCOME for INBOUND', () => {
    expect(defaultCategory('INBOUND')).toBe('OTHER_INCOME');
  });
});
