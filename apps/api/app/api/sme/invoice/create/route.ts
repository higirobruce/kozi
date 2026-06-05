import { NextResponse } from 'next/server';
import { ZodError, z } from 'zod';
import { prisma } from '@kozi/db';
import { getCallerContext } from '@/lib/sme/business-context';
import { createInvoice } from '@/lib/sme/invoice';
import { checkPremiumGate } from '@/lib/sme/subscription';
import { fromZodError } from '@/lib/api/respond';

const Body = z.object({
  customerName: z.string().min(1).max(120),
  customerPhone: z.string().max(40).optional(),
  items: z
    .array(
      z.object({
        description: z.string().min(1).max(200),
        qty: z.number().positive(),
        unitPrice: z.number().nonnegative(),
      }),
    )
    .min(1, 'at least one item required')
    .max(50),
  dueAt: z.coerce.date().optional(),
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
    gate: 'INVOICE_LIMIT',
  });
  if (!gate.ok) return gate.response;

  const business = await prisma.business.findUnique({
    where: { id: caller.ctx.businessId },
    select: { vatRegistered: true },
  });
  if (!business) return NextResponse.json({ error: 'BUSINESS_NOT_FOUND' }, { status: 404 });

  const invoice = await createInvoice({
    businessId: caller.ctx.businessId,
    vatRegistered: business.vatRegistered,
    customerName: body.customerName,
    customerPhone: body.customerPhone ?? null,
    items: body.items,
    dueAt: body.dueAt ?? null,
  });

  return NextResponse.json(
    {
      ok: true,
      invoice: {
        id: invoice.id,
        invoiceNumber: invoice.invoiceNumber,
        customerName: invoice.customerName,
        customerPhone: invoice.customerPhone,
        items: invoice.items,
        subtotal: invoice.subtotal.toString(),
        vatAmount: invoice.vatAmount.toString(),
        total: invoice.total.toString(),
        status: invoice.status,
        issuedAt: invoice.issuedAt,
        dueAt: invoice.dueAt,
      },
    },
    { status: 201 },
  );
}
