import { describe, expect, it } from 'vitest';
import { decryptField, encryptField } from './crypto';

describe('field encryption', () => {
  it('round-trips a TIN-shaped string and emits unique ciphertexts each call', () => {
    const tin = '100123456';
    const a = encryptField(tin);
    const b = encryptField(tin);
    expect(a).not.toBe(b); // different IV per call
    expect(decryptField(a)).toBe(tin);
    expect(decryptField(b)).toBe(tin);
  });
});
