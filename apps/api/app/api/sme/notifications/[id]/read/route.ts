import { NextResponse } from 'next/server';
import { getCallerContext } from '@/lib/sme/business-context';
import { markNotificationRead } from '@/lib/notifications/store';

export async function POST(_req: Request, { params }: { params: { id: string } }) {
  const caller = await getCallerContext();
  if (!caller.ok) return NextResponse.json({ error: caller.error }, { status: caller.status });
  const ok = await markNotificationRead({ id: params.id, businessId: caller.ctx.businessId });
  if (!ok) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
  return NextResponse.json({ ok: true });
}
