/**
 * RRA e-Tax — tax declaration filing (MOCK).
 *
 * The Rwanda Revenue Authority exposes declaration filing through its e-Tax
 * portal (and EBM 2.1 for VAT invoice signing). There is no public sandbox we
 * can hit from dev, so this module mocks the surface we'd integrate against:
 * submit a declaration, get an acknowledgement, fetch a payment reference, and
 * poll a declaration's status.
 *
 * Mirrors the `lib/payments/momo.ts` convention: in development (or when
 * `RRA_API_KEY` is absent) every call returns a `STUBBED` result with a
 * believable, deterministic acknowledgement so the rest of the flow — persisting
 * a `TaxRecord`, showing a receipt card — can be exercised end-to-end. Swap the
 * TODO blocks for real e-Tax calls when credentials exist.
 */

export type RraTaxType = 'VAT' | 'INCOME_TAX' | 'PAYE' | 'WITHHOLDING' | 'TURNOVER_TAX';

export type FileDeclarationArgs = {
  /** Taxpayer TIN (9 digits, decrypted from the Business record). */
  tin: string;
  taxType: RraTaxType;
  /** Declaration period, e.g. "2026-Q1" (VAT) or "2025" (annual income tax). */
  period: string;
  /** Amount declared as payable, in RWF. */
  amountDeclared: number;
};

export type FileDeclarationResult = {
  /** STUBBED in dev; ACCEPTED / REJECTED once the real e-Tax call is wired. */
  status: 'STUBBED' | 'ACCEPTED' | 'REJECTED';
  /** RRA acknowledgement number returned for a successful declaration. */
  acknowledgementNo: string;
  /** Internal declaration reference (used for status polling). */
  declarationRef: string;
  /** Payment reference the taxpayer quotes at the bank / on MoMo to settle. */
  paymentReference: string;
  amountDeclared: number;
  /** ISO timestamp the declaration was accepted. */
  filedAt: string;
  /** Where the filing went — always "stub" here. */
  channel: 'stub' | 'etax';
  message: string;
};

export type DeclarationStatusArgs = {
  tin: string;
  acknowledgementNo: string;
};

export type DeclarationStatusResult = {
  acknowledgementNo: string;
  status: 'RECEIVED' | 'ACCEPTED' | 'PAID' | 'REJECTED';
  channel: 'stub' | 'etax';
  message: string;
};

const TAX_TYPE_CODE: Record<RraTaxType, string> = {
  VAT: 'V',
  INCOME_TAX: 'IT',
  PAYE: 'P',
  WITHHOLDING: 'WH',
  TURNOVER_TAX: 'TT',
};

function isStubbed(): boolean {
  return process.env.NODE_ENV === 'development' || !process.env.RRA_API_KEY;
}

/**
 * Deterministic-ish reference built from the declaration identity plus a short
 * time component, so the same period filed twice still reads as a distinct
 * acknowledgement (RRA issues a new ack per submission).
 */
function makeRefs(args: FileDeclarationArgs): { acknowledgementNo: string; declarationRef: string; paymentReference: string } {
  const code = TAX_TYPE_CODE[args.taxType];
  const periodKey = args.period.replace(/[^0-9A-Za-z]/g, '');
  // 6-char base36 time slice — short, sortable, unique enough for a mock.
  const t = Date.now().toString(36).slice(-6).toUpperCase();
  const tinTail = args.tin.slice(-4);
  return {
    acknowledgementNo: `RRA-${code}-${periodKey}-${tinTail}${t}`,
    declarationRef: `DCL${t}${tinTail}`,
    paymentReference: `PAY${tinTail}${t}`,
  };
}

/** Submit a tax declaration to RRA e-Tax. */
export async function fileDeclaration(args: FileDeclarationArgs): Promise<FileDeclarationResult> {
  const refs = makeRefs(args);
  const filedAt = new Date().toISOString();

  if (isStubbed()) {
    console.info(
      `[DEV] RRA declaration stubbed: ${args.taxType} ${args.period} for TIN …${args.tin.slice(-4)} = ${args.amountDeclared} RWF (ack ${refs.acknowledgementNo})`,
    );
    return {
      status: 'STUBBED',
      ...refs,
      amountDeclared: args.amountDeclared,
      filedAt,
      channel: 'stub',
      message:
        'RRA e-Tax is mocked in this environment — no real declaration was filed. Use this acknowledgement to test the flow, then settle the real return on the RRA portal.',
    };
  }

  // TODO: real RRA e-Tax integration
  // 1. Obtain/refresh an access token (RRA_API_KEY + taxpayer credentials).
  // 2. POST the declaration form for {taxType, period} with the line items.
  //    VAT additionally requires EBM 2.1 invoice signatures for the period.
  // 3. Read the acknowledgement number + payment reference from the response.
  // 4. Map the e-Tax status to ACCEPTED / REJECTED.
  throw new Error('RRA e-Tax live filing not implemented — set NODE_ENV=development to use the mock.');
}

/** Poll the status of a previously filed declaration. */
export async function getDeclarationStatus(args: DeclarationStatusArgs): Promise<DeclarationStatusResult> {
  if (isStubbed()) {
    return {
      acknowledgementNo: args.acknowledgementNo,
      status: 'ACCEPTED',
      channel: 'stub',
      message: 'Mocked status — RRA e-Tax always returns ACCEPTED in this environment.',
    };
  }

  // TODO: real RRA e-Tax — GET the declaration by acknowledgement number and
  // map RECEIVED / ACCEPTED / PAID / REJECTED from the portal response.
  throw new Error('RRA e-Tax status lookup not implemented — set NODE_ENV=development to use the mock.');
}
