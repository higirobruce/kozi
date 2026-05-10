import { NextResponse } from 'next/server';
import { prisma } from '@sme/db';
import { getCallerContext } from '@/lib/sme/business-context';
import { notFound } from '@/lib/api/respond';

export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const caller = await getCallerContext();
  if (!caller.ok) return NextResponse.json({ error: caller.error }, { status: caller.status });

  const invoice = await prisma.invoice.findUnique({ where: { id: params.id } });
  if (!invoice || invoice.businessId !== caller.ctx.businessId) {
    return notFound('INVOICE_NOT_FOUND');
  }

  return NextResponse.json({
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
      paidAt: invoice.paidAt,
    },
  });
}
