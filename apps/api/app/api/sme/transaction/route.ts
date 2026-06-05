import { NextResponse } from 'next/server';
import { ZodError, z } from 'zod';
import { Prisma, prisma } from '@kozi/db';
import { getCallerContext } from '@/lib/sme/business-context';
import { resolveCategory } from '@/lib/sme/classifier';
import { checkPremiumGate } from '@/lib/sme/subscription';
import { fromZodError } from '@/lib/api/respond';

const SME_CATEGORIES = [
  'SALES_REVENUE',
  'SERVICE_REVENUE',
  'RENTAL_INCOME',
  'LOAN_RECEIVED',
  'GRANT_RECEIVED',
  'OTHER_INCOME',
  'STOCK_PURCHASE',
  'RAW_MATERIALS',
  'RENT',
  'UTILITIES',
  'STAFF_WAGES',
  'TRANSPORT',
  'MARKETING',
  'EQUIPMENT',
  'LOAN_REPAYMENT',
  'TAX_PAYMENT',
  'MOBILE_MONEY_FEES',
  'OTHER_EXPENSE',
] as const;

const Body = z.object({
  amount: z.coerce.number().positive('amount must be > 0').max(999_999_999.99),
  currency: z.string().length(3).default('RWF'),
  direction: z.enum(['INBOUND', 'OUTBOUND']),
  category: z.enum(SME_CATEGORIES).optional(),
  paymentMethod: z.enum(['MOMO', 'CASH', 'BANK', 'CHEQUE']),
  provider: z.enum(['MTN', 'AIRTEL']).optional(),
  description: z.string().max(500).optional(),
  counterparty: z.string().max(120).optional(),
  txnRef: z.string().max(80).optional(),
  receiptRef: z.string().max(40).optional(),
  occurredAt: z.coerce.date().optional(),
});

export async function POST(req: Request) {
  const caller = await getCallerContext();
  if (!caller.ok) return NextResponse.json({ error: caller.error }, { status: caller.status });

  let body: z.infer<typeof Body>;
  try {
    body = Body.parse(await req.json());
  } catch (err) {
    if (err instanceof ZodError) return fromZodError(err);
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  }

  const gate = await checkPremiumGate({
    businessId: caller.ctx.businessId,
    gate: 'TRANSACTION_LIMIT',
  });
  if (!gate.ok) return gate.response;

  if (body.paymentMethod !== 'MOMO' && body.provider) {
    return NextResponse.json(
      { error: 'INVALID_BODY', detail: { provider: ['only valid when paymentMethod is MOMO'] } },
      { status: 400 },
    );
  }

  if (body.txnRef) {
    const existing = await prisma.businessTransaction.findFirst({
      where: { businessId: caller.ctx.businessId, txnRef: body.txnRef, deletedAt: null },
      select: { id: true },
    });
    if (existing) {
      return NextResponse.json(
        { error: 'DUPLICATE_TXN_REF', existingId: existing.id },
        { status: 409 },
      );
    }
  }

  const category = resolveCategory(body.description, body.direction, body.category);
  const occurredAt = body.occurredAt ?? new Date();

  const txn = await prisma.businessTransaction.create({
    data: {
      businessId: caller.ctx.businessId,
      amount: new Prisma.Decimal(body.amount),
      currency: body.currency,
      direction: body.direction,
      category,
      paymentMethod: body.paymentMethod,
      provider: body.provider ?? null,
      description: body.description ?? null,
      counterparty: body.counterparty ?? null,
      txnRef: body.txnRef ?? null,
      receiptRef: body.receiptRef ?? null,
      occurredAt,
    },
  });

  return NextResponse.json(
    {
      ok: true,
      transaction: {
        id: txn.id,
        amount: txn.amount.toString(),
        currency: txn.currency,
        direction: txn.direction,
        category: txn.category,
        paymentMethod: txn.paymentMethod,
        provider: txn.provider,
        description: txn.description,
        counterparty: txn.counterparty,
        txnRef: txn.txnRef,
        receiptRef: txn.receiptRef,
        occurredAt: txn.occurredAt,
        autoCategorized: !body.category,
      },
    },
    { status: 201 },
  );
}
