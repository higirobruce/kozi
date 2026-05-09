/**
 * Rwanda phone-number normalization.
 * Accepts: 0788XXXXXX, 250788XXXXXX, +250788XXXXXX, with spaces/hyphens.
 * Returns canonical E.164: +250788XXXXXX.
 *
 * Throws if the number is not a valid Rwandan mobile number
 * (MTN: 78/79, Airtel: 72/73).
 */
export function normalizeRwandaPhone(input: string): string {
  const digits = input.replace(/[^\d]/g, '');

  let national: string;
  if (digits.startsWith('250')) {
    national = digits.slice(3);
  } else if (digits.startsWith('0') && digits.length === 10) {
    national = digits.slice(1);
  } else if (digits.length === 9) {
    national = digits;
  } else {
    throw new Error('Invalid Rwandan phone number format');
  }

  if (national.length !== 9) {
    throw new Error('Invalid Rwandan phone number length');
  }

  const prefix = national.slice(0, 2);
  if (!['78', '79', '72', '73'].includes(prefix)) {
    throw new Error('Not a recognized Rwandan mobile prefix');
  }

  return `+250${national}`;
}
