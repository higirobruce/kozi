import { NextResponse } from 'next/server';
import { getCallerContext } from '@/lib/sme/business-context';
import { deleteThread, getThreadMessages } from '@/lib/chat/threads';

export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const caller = await getCallerContext();
  if (!caller.ok) return NextResponse.json({ error: caller.error }, { status: caller.status });
  const result = await getThreadMessages({ id: params.id, businessId: caller.ctx.businessId });
  if (!result) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
  return NextResponse.json({
    ok: true,
    thread: result.thread,
    messages: result.messages.map((m) => ({
      id: m.id,
      role: m.role,
      text: m.text,
      cards: Array.isArray(m.cards) ? m.cards : null,
      usage: m.usage && typeof m.usage === 'object' && !Array.isArray(m.usage) ? m.usage : null,
      createdAt: m.createdAt,
    })),
  });
}

export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  const caller = await getCallerContext();
  if (!caller.ok) return NextResponse.json({ error: caller.error }, { status: caller.status });
  const ok = await deleteThread({ id: params.id, businessId: caller.ctx.businessId });
  if (!ok) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
  return NextResponse.json({ ok: true });
}
