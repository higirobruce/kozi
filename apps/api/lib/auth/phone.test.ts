import { describe, expect, it } from 'vitest';
import { normalizeRwandaPhone } from './phone';

describe('normalizeRwandaPhone', () => {
  it('normalizes 0788XXXXXX to +250788XXXXXX', () => {
    expect(normalizeRwandaPhone('0788123456')).toBe('+250788123456');
  });

  it('keeps an already-normalized +250 number unchanged', () => {
    expect(normalizeRwandaPhone('+250788123456')).toBe('+250788123456');
  });

  it('accepts a 9-digit national number with no leading zero', () => {
    expect(normalizeRwandaPhone('788123456')).toBe('+250788123456');
  });

  it('strips spaces and hyphens', () => {
    expect(normalizeRwandaPhone('+250 788-123-456')).toBe('+250788123456');
  });

  it('throws on an unknown mobile prefix (88 is neither MTN nor Airtel)', () => {
    expect(() => normalizeRwandaPhone('0888123456')).toThrow();
  });
});
