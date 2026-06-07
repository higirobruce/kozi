import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { fileDeclaration, getDeclarationStatus } from './client';

// The client stubs whenever NODE_ENV=development OR RRA_API_KEY is absent.
// vitest.setup runs with node env; force the stub path explicitly here.
const ORIGINAL_KEY = process.env.RRA_API_KEY;

beforeEach(() => {
  delete process.env.RRA_API_KEY;
});
afterEach(() => {
  if (ORIGINAL_KEY === undefined) delete process.env.RRA_API_KEY;
  else process.env.RRA_API_KEY = ORIGINAL_KEY;
});

describe('RRA e-Tax mock — fileDeclaration', () => {
  it('returns a STUBBED acknowledgement for a VAT declaration', async () => {
    const res = await fileDeclaration({
      tin: '123456789',
      taxType: 'VAT',
      period: '2026-Q1',
      amountDeclared: 180_000,
    });
    expect(res.status).toBe('STUBBED');
    expect(res.channel).toBe('stub');
    expect(res.amountDeclared).toBe(180_000);
    expect(res.acknowledgementNo).toMatch(/^RRA-V-2026Q1-/);
    expect(res.declarationRef).toMatch(/^DCL/);
    expect(res.paymentReference).toMatch(/^PAY/);
    expect(() => new Date(res.filedAt)).not.toThrow();
  });

  it('encodes the tax-type code and embeds the TIN tail', async () => {
    const res = await fileDeclaration({
      tin: '999000111',
      taxType: 'INCOME_TAX',
      period: '2025',
      amountDeclared: 50_000,
    });
    expect(res.acknowledgementNo).toMatch(/^RRA-IT-2025-0111/);
    expect(res.paymentReference).toContain('0111');
  });

  it('issues distinct acknowledgements for repeat filings of the same period', async () => {
    const a = await fileDeclaration({ tin: '123456789', taxType: 'VAT', period: '2026-Q1', amountDeclared: 1 });
    await new Promise((r) => setTimeout(r, 2));
    const b = await fileDeclaration({ tin: '123456789', taxType: 'VAT', period: '2026-Q1', amountDeclared: 1 });
    expect(a.acknowledgementNo).not.toBe(b.acknowledgementNo);
  });

  it('throws on the live path when RRA_API_KEY is set but NODE_ENV is not development', async () => {
    const origEnv = process.env.NODE_ENV;
    process.env.RRA_API_KEY = 'live-key';
    // @ts-expect-error override readonly for the test
    process.env.NODE_ENV = 'production';
    try {
      await expect(
        fileDeclaration({ tin: '123456789', taxType: 'VAT', period: '2026-Q1', amountDeclared: 1 }),
      ).rejects.toThrow(/not implemented/);
    } finally {
      // @ts-expect-error restore
      process.env.NODE_ENV = origEnv;
    }
  });
});

describe('RRA e-Tax mock — getDeclarationStatus', () => {
  it('returns ACCEPTED for any acknowledgement in the stub', async () => {
    const res = await getDeclarationStatus({ tin: '123456789', acknowledgementNo: 'RRA-V-2026Q1-1234ABCDEF' });
    expect(res.status).toBe('ACCEPTED');
    expect(res.channel).toBe('stub');
    expect(res.acknowledgementNo).toBe('RRA-V-2026Q1-1234ABCDEF');
  });
});
