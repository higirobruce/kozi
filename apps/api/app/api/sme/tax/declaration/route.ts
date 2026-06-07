import { NextResponse } from 'next/server';
import { prisma } from '@kozi/db';
import { getCallerContext } from '@/lib/sme/business-context';
import { decryptField } from '@/lib/crypto';
import { getDeclarationStatus } from '@/lib/rra/client';

/** Poll RRA e-Tax for a filed declaration's status. GET ?ack=RRA-... */
export async function GET(req: Request) {
  const caller = await getCallerContext();
  if (!caller.ok) return NextResponse.json({ error: caller.error }, { status: caller.status });

  const ack = new URL(req.url).searchParams.get('ack');
  if (!ack) return NextResponse.json({ error: 'ACK_REQUIRED' }, { status: 400 });

  const business = await prisma.business.findUnique({
    where: { id: caller.ctx.businessId },
    select: { tinNumber: true },
  });
  if (!business?.tinNumber) {
    return NextResponse.json({ error: 'TIN_REQUIRED' }, { status: 422 });
  }

  const status = await getDeclarationStatus({ tin: decryptField(business.tinNumber), acknowledgementNo: ack });
  return NextResponse.json({ ok: true, status });
}
