import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@kozi/db';
import { getCallerContext } from '@/lib/sme/business-context';
import { getTaxStatus } from '@/lib/sme/tax';
import { TaxFilingError, fileTaxDeclaration } from '@/lib/sme/tax-filing';

const BodySchema = z.object({
  taxType: z.enum(['VAT', 'INCOME_TAX', 'PAYE', 'WITHHOLDING', 'TURNOVER_TAX']),
  // "2026-Q1" (VAT), "2025" (annual income tax), or "2026-04" (monthly)
  period: z.string().regex(/^\d{4}(-(Q[1-4]|\d{2}))?$/, 'period must be YYYY, YYYY-Qn, or YYYY-MM'),
  // Optional: if omitted, we file Kozi's own estimate for VAT / INCOME_TAX.
  amountDeclared: z.number().nonnegative().optional(),
});

const ERROR_STATUS: Record<TaxFilingError['code'], number> = {
  BUSINESS_NOT_FOUND: 404,
  TIN_REQUIRED: 422,
  UNSUPPORTED_PERIOD: 400,
};

export async function POST(req: Request) {
  const caller = await getCallerContext();
  if (!caller.ok) return NextResponse.json({ error: caller.error }, { status: caller.status });

  const parsed = BodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: 'INVALID_BODY', details: parsed.error.flatten() }, { status: 400 });
  }
  const { taxType, period } = parsed.data;

  // Resolve the amount: use the caller's figure, else fall back to Kozi's own
  // estimate for VAT / income tax. Other tax types must supply an amount.
  let amountDeclared = parsed.data.amountDeclared;
  if (amountDeclared === undefined) {
    if (taxType === 'VAT' || taxType === 'INCOME_TAX') {
      const business = await prisma.business.findUnique({
        where: { id: caller.ctx.businessId },
        select: { id: true, vatRegistered: true },
      });
      if (business) {
        const items = await getTaxStatus(business);
        amountDeclared = items.find((i) => i.type === taxType && !i.informational)?.estimatedAmount;
      }
    }
    if (amountDeclared === undefined) {
      return NextResponse.json(
        { error: 'AMOUNT_REQUIRED', message: `Provide amountDeclared for ${taxType}.` },
        { status: 400 },
      );
    }
  }

  try {
    const { filing, record } = await fileTaxDeclaration({
      businessId: caller.ctx.businessId,
      taxType,
      period,
      amountDeclared,
    });
    return NextResponse.json({ ok: true, filing, record });
  } catch (err) {
    if (err instanceof TaxFilingError) {
      return NextResponse.json({ error: err.code, message: err.message }, { status: ERROR_STATUS[err.code] });
    }
    throw err;
  }
}

/** Filing history for the caller's business (most recent first). */
export async function GET() {
  const caller = await getCallerContext();
  if (!caller.ok) return NextResponse.json({ error: caller.error }, { status: caller.status });

  const records = await prisma.taxRecord.findMany({
    where: { businessId: caller.ctx.businessId, status: 'FILED' },
    orderBy: { filedAt: 'desc' },
  });
  return NextResponse.json({ ok: true, records });
}
