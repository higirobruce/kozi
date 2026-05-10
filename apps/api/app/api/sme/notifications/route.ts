import { NextResponse } from 'next/server';
import { getCallerContext } from '@/lib/sme/business-context';
import { listUnreadNotifications } from '@/lib/notifications/store';

export async function GET() {
  const caller = await getCallerContext();
  if (!caller.ok) return NextResponse.json({ error: caller.error }, { status: caller.status });
  const items = await listUnreadNotifications(caller.ctx.businessId);
  return NextResponse.json({ ok: true, items });
}
