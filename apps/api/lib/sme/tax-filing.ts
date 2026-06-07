import { Prisma, prisma } from '@kozi/db';
import { decryptField } from '@/lib/crypto';
import { vatDueDate, incomeTaxDueDate, type Quarter } from '@/lib/sme/tax';
import { fileDeclaration, type FileDeclarationResult, type RraTaxType } from '@/lib/rra/client';

/** Recoverable failures the caller maps to a status code (route) or a chat reply. */
export class TaxFilingError extends Error {
  constructor(
    public code: 'BUSINESS_NOT_FOUND' | 'TIN_REQUIRED' | 'UNSUPPORTED_PERIOD',
    message: string,
  ) {
    super(message);
    this.name = 'TaxFilingError';
  }
}

/** Derive the RRA due-date for a declaration period so the TaxRecord is complete. */
export function deriveDueDate(taxType: RraTaxType, period: string): Date | null {
  const qMatch = period.match(/^(\d{4})-(Q[1-4])$/);
  if (taxType === 'VAT' && qMatch) {
    return vatDueDate(Number(qMatch[1]), qMatch[2] as Quarter);
  }
  if (taxType === 'INCOME_TAX' && /^\d{4}$/.test(period)) {
    return incomeTaxDueDate(Number(period));
  }
  const mMatch = period.match(/^(\d{4})-(\d{2})$/);
  if (mMatch) {
    // Monthly declarations (PAYE / withholding / turnover) are due the 15th of the following month.
    const year = Number(mMatch[1]);
    const month = Number(mMatch[2]); // 1-12
    return new Date(Date.UTC(month === 12 ? year + 1 : year, month % 12, 15));
  }
  return null;
}

/**
 * File a tax declaration through the RRA e-Tax client (mocked) and persist it
 * as a `FILED` TaxRecord. Shared by the REST route and the chat confirm flow.
 */
export async function fileTaxDeclaration(args: {
  businessId: string;
  taxType: RraTaxType;
  period: string;
  amountDeclared: number;
}): Promise<{ filing: FileDeclarationResult; record: Awaited<ReturnType<typeof prisma.taxRecord.create>> }> {
  const business = await prisma.business.findUnique({
    where: { id: args.businessId },
    select: { id: true, tinNumber: true },
  });
  if (!business) throw new TaxFilingError('BUSINESS_NOT_FOUND', 'Business not found.');
  // A TIN is required to file — the real RRA portal authenticates the taxpayer by it.
  if (!business.tinNumber) throw new TaxFilingError('TIN_REQUIRED', 'Add your TIN before filing a return.');
  const tin = decryptField(business.tinNumber);

  const dueDate = deriveDueDate(args.taxType, args.period);
  if (!dueDate) {
    throw new TaxFilingError(
      'UNSUPPORTED_PERIOD',
      `Cannot derive a due date for ${args.taxType} period "${args.period}".`,
    );
  }

  const filing = await fileDeclaration({
    tin,
    taxType: args.taxType,
    period: args.period,
    amountDeclared: args.amountDeclared,
  });

  // Upsert on businessId + taxType + period (no DB unique constraint, so find-then-write).
  const existing = await prisma.taxRecord.findFirst({
    where: { businessId: business.id, taxType: args.taxType, period: args.period },
  });
  const note = `Filed via RRA e-Tax (${filing.channel}). Ack ${filing.acknowledgementNo}; payment ref ${filing.paymentReference}.`;
  const data = {
    status: 'FILED' as const,
    filedAt: new Date(filing.filedAt),
    estimatedAmount: new Prisma.Decimal(args.amountDeclared),
    dueDate,
    notes: note,
  };
  const record = existing
    ? await prisma.taxRecord.update({ where: { id: existing.id }, data })
    : await prisma.taxRecord.create({
        data: { businessId: business.id, taxType: args.taxType, period: args.period, ...data },
      });

  return { filing, record };
}
