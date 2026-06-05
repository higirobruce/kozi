import { NextResponse } from 'next/server';
import { ZodError, z } from 'zod';
import { type Prisma, prisma } from '@kozi/db';
import { getCallerContext } from '@/lib/sme/business-context';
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

const Query = z.object({
  direction: z.enum(['INBOUND', 'OUTBOUND']).optional(),
  category: z.enum(SME_CATEGORIES).optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export async function GET(req: Request) {
  const caller = await getCallerContext();
  if (!caller.ok) return NextResponse.json({ error: caller.error }, { status: caller.status });

  const url = new URL(req.url);
  let q: z.infer<typeof Query>;
  try {
    q = Query.parse(Object.fromEntries(url.searchParams));
  } catch (err) {
    if (err instanceof ZodError) return fromZodError(err);
    return NextResponse.json({ error: 'INVALID_QUERY' }, { status: 400 });
  }

  const where: Prisma.BusinessTransactionWhereInput = {
    businessId: caller.ctx.businessId,
    deletedAt: null,
    ...(q.direction && { direction: q.direction }),
    ...(q.category && { category: q.category }),
    ...((q.from || q.to) && {
      occurredAt: {
        ...(q.from && { gte: q.from }),
        ...(q.to && { lte: q.to }),
      },
    }),
  };

  const items = await prisma.businessTransaction.findMany({
    where,
    orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
    take: q.limit + 1,
    ...(q.cursor && { cursor: { id: q.cursor }, skip: 1 }),
  });

  const hasMore = items.length > q.limit;
  const trimmed = hasMore ? items.slice(0, q.limit) : items;

  return NextResponse.json({
    ok: true,
    items: trimmed.map((t) => ({
      id: t.id,
      amount: t.amount.toString(),
      currency: t.currency,
      direction: t.direction,
      category: t.category,
      paymentMethod: t.paymentMethod,
      provider: t.provider,
      description: t.description,
      counterparty: t.counterparty,
      txnRef: t.txnRef,
      receiptRef: t.receiptRef,
      occurredAt: t.occurredAt,
    })),
    nextCursor: hasMore ? trimmed[trimmed.length - 1]?.id : null,
  });
}
