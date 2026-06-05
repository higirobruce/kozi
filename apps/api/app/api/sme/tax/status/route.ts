import { NextResponse } from 'next/server';
import { prisma } from '@kozi/db';
import { getCallerContext } from '@/lib/sme/business-context';
import { getTaxStatus } from '@/lib/sme/tax';

export async function GET() {
  const caller = await getCallerContext();
  if (!caller.ok) return NextResponse.json({ error: caller.error }, { status: caller.status });

  const business = await prisma.business.findUnique({
    where: { id: caller.ctx.businessId },
    select: { id: true, vatRegistered: true },
  });
  if (!business) return NextResponse.json({ error: 'BUSINESS_NOT_FOUND' }, { status: 404 });

  const items = await getTaxStatus(business);
  return NextResponse.json({ ok: true, items });
}
