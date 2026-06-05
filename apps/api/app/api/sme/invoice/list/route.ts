import { NextResponse } from 'next/server';
import { ZodError, z } from 'zod';
import { prisma } from '@kozi/db';
import { getCallerContext } from '@/lib/sme/business-context';
import { fromZodError } from '@/lib/api/respond';

const Query = z.object({
  status: z.enum(['DRAFT', 'SENT', 'PAID', 'OVERDUE', 'CANCELLED']).optional(),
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

  const items = await prisma.invoice.findMany({
    where: {
      businessId: caller.ctx.businessId,
      ...(q.status && { status: q.status }),
    },
    orderBy: [{ issuedAt: 'desc' }, { id: 'desc' }],
    take: q.limit + 1,
    ...(q.cursor && { cursor: { id: q.cursor }, skip: 1 }),
  });

  const hasMore = items.length > q.limit;
  const trimmed = hasMore ? items.slice(0, q.limit) : items;

  return NextResponse.json({
    ok: true,
    items: trimmed.map((i) => ({
      id: i.id,
      invoiceNumber: i.invoiceNumber,
      customerName: i.customerName,
      subtotal: i.subtotal.toString(),
      vatAmount: i.vatAmount.toString(),
      total: i.total.toString(),
      status: i.status,
      issuedAt: i.issuedAt,
      dueAt: i.dueAt,
    })),
    nextCursor: hasMore ? trimmed[trimmed.length - 1]?.id : null,
  });
}
