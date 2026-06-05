import { NextResponse } from 'next/server';
import { z, ZodError } from 'zod';
import { Prisma, type InvoiceStatus, type PaymentMethod, prisma } from '@kozi/db';
import { getCallerContext } from '@/lib/sme/business-context';
import { fromZodError, notFound } from '@/lib/api/respond';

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

const PatchBody = z.object({
  customerName: z.string().min(1).max(120).optional(),
  customerPhone: z.string().max(40).nullable().optional(),
  dueAt: z.coerce.date().nullable().optional(),
  status: z.enum(['DRAFT', 'SENT', 'PAID', 'OVERDUE', 'CANCELLED']).optional(),
  // Required when transitioning to PAID; sets the auto-income txn's payment method.
  paymentMethod: z.enum(['MOMO', 'CASH', 'BANK', 'CHEQUE']).nullable().optional(),
});

const ALLOWED_TRANSITIONS: Record<InvoiceStatus, InvoiceStatus[]> = {
  DRAFT: ['SENT', 'CANCELLED'],
  SENT: ['PAID', 'OVERDUE', 'CANCELLED'],
  OVERDUE: ['PAID', 'CANCELLED'],
  PAID: [],
  CANCELLED: [],
};

const FIELDS_LOCKED_AFTER_DRAFT = ['customerName', 'customerPhone', 'dueAt'] as const;

export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  const caller = await getCallerContext();
  if (!caller.ok) return NextResponse.json({ error: caller.error }, { status: caller.status });

  let body: z.infer<typeof PatchBody>;
  try {
    body = PatchBody.parse(await req.json());
  } catch (err) {
    if (err instanceof ZodError) return fromZodError(err);
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  }

  const invoice = await prisma.invoice.findUnique({ where: { id: params.id } });
  if (!invoice || invoice.businessId !== caller.ctx.businessId) {
    return notFound('INVOICE_NOT_FOUND');
  }

  // Validate status transitions.
  if (body.status && body.status !== invoice.status) {
    const allowed = ALLOWED_TRANSITIONS[invoice.status];
    if (!allowed.includes(body.status)) {
      return NextResponse.json(
        {
          error: 'INVALID_TRANSITION',
          message: `Cannot move ${invoice.status} → ${body.status}.`,
          allowed,
        },
        { status: 409 },
      );
    }
  }

  // Customer / due-date edits are only allowed while DRAFT — once sent, the
  // invoice is a binding artefact and changing those fields would break trust.
  if (invoice.status !== 'DRAFT') {
    for (const f of FIELDS_LOCKED_AFTER_DRAFT) {
      if (body[f] !== undefined) {
        return NextResponse.json(
          { error: 'LOCKED_AFTER_DRAFT', field: f },
          { status: 409 },
        );
      }
    }
  }

  const isMarkingPaid = body.status === 'PAID' && invoice.status !== 'PAID';

  const data: Prisma.InvoiceUpdateInput = {
    ...(body.customerName !== undefined && { customerName: body.customerName }),
    ...(body.customerPhone !== undefined && { customerPhone: body.customerPhone }),
    ...(body.dueAt !== undefined && { dueAt: body.dueAt }),
    ...(body.status !== undefined && { status: body.status }),
    ...(isMarkingPaid && { paidAt: new Date() }),
  };

  // When marking paid, atomically (a) flip status, (b) write a matching
  // INBOUND business transaction so the P&L picks up the revenue.
  // We use the invoice number as txnRef so retries don't double-count.
  if (isMarkingPaid) {
    const paymentMethod: PaymentMethod = body.paymentMethod ?? 'CASH';
    const existing = await prisma.businessTransaction.findFirst({
      where: { businessId: invoice.businessId, txnRef: invoice.invoiceNumber, deletedAt: null },
      select: { id: true },
    });

    await prisma.$transaction([
      prisma.invoice.update({ where: { id: invoice.id }, data }),
      ...(existing
        ? []
        : [
            prisma.businessTransaction.create({
              data: {
                businessId: invoice.businessId,
                amount: invoice.total,
                direction: 'INBOUND',
                category: 'SALES_REVENUE',
                paymentMethod,
                description: `Payment received for ${invoice.invoiceNumber}`,
                counterparty: invoice.customerName,
                txnRef: invoice.invoiceNumber,
                occurredAt: new Date(),
              },
            }),
          ]),
      prisma.auditLog.create({
        data: {
          userId: caller.ctx.userId,
          action: 'INVOICE_MARKED_PAID',
          detail: {
            invoiceId: invoice.id,
            invoiceNumber: invoice.invoiceNumber,
            paymentMethod,
            duplicateTxnSkipped: Boolean(existing),
          },
        },
      }),
    ]);
  } else {
    await prisma.invoice.update({ where: { id: invoice.id }, data });
    if (body.status && body.status !== invoice.status) {
      await prisma.auditLog.create({
        data: {
          userId: caller.ctx.userId,
          action: 'INVOICE_STATUS_CHANGED',
          detail: {
            invoiceId: invoice.id,
            from: invoice.status,
            to: body.status,
          },
        },
      });
    }
  }

  const fresh = await prisma.invoice.findUnique({ where: { id: invoice.id } });
  if (!fresh) return notFound('INVOICE_NOT_FOUND');

  return NextResponse.json({
    ok: true,
    invoice: {
      id: fresh.id,
      invoiceNumber: fresh.invoiceNumber,
      customerName: fresh.customerName,
      customerPhone: fresh.customerPhone,
      items: fresh.items,
      subtotal: fresh.subtotal.toString(),
      vatAmount: fresh.vatAmount.toString(),
      total: fresh.total.toString(),
      status: fresh.status,
      issuedAt: fresh.issuedAt,
      dueAt: fresh.dueAt,
      paidAt: fresh.paidAt,
    },
  });
}

export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  const caller = await getCallerContext();
  if (!caller.ok) return NextResponse.json({ error: caller.error }, { status: caller.status });

  const invoice = await prisma.invoice.findUnique({ where: { id: params.id } });
  if (!invoice || invoice.businessId !== caller.ctx.businessId) {
    return notFound('INVOICE_NOT_FOUND');
  }

  if (invoice.status !== 'DRAFT') {
    return NextResponse.json(
      {
        error: 'CANNOT_DELETE_NON_DRAFT',
        message: 'Only draft invoices can be deleted. Cancel sent invoices instead.',
      },
      { status: 409 },
    );
  }

  await prisma.$transaction([
    prisma.invoice.delete({ where: { id: invoice.id } }),
    prisma.auditLog.create({
      data: {
        userId: caller.ctx.userId,
        action: 'INVOICE_DELETED',
        detail: { invoiceId: invoice.id, invoiceNumber: invoice.invoiceNumber },
      },
    }),
  ]);

  return NextResponse.json({ ok: true });
}
