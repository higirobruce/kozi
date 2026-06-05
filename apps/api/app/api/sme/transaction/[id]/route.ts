import { NextResponse } from 'next/server';
import { prisma } from '@kozi/db';
import { getCallerContext } from '@/lib/sme/business-context';
import { notFound } from '@/lib/api/respond';

export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  const caller = await getCallerContext();
  if (!caller.ok) return NextResponse.json({ error: caller.error }, { status: caller.status });

  const txn = await prisma.businessTransaction.findUnique({ where: { id: params.id } });
  if (!txn || txn.businessId !== caller.ctx.businessId || txn.deletedAt) {
    return notFound('TRANSACTION_NOT_FOUND');
  }

  const [updated] = await prisma.$transaction([
    prisma.businessTransaction.update({
      where: { id: txn.id },
      data: { deletedAt: new Date() },
    }),
    prisma.auditLog.create({
      data: {
        userId: caller.ctx.userId,
        action: 'TRANSACTION_DELETED',
        detail: {
          transactionId: txn.id,
          amount: txn.amount.toString(),
          direction: txn.direction,
          category: txn.category,
        },
      },
    }),
  ]);

  return NextResponse.json({ ok: true, id: updated.id, deletedAt: updated.deletedAt });
}
