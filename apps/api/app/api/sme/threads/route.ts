import { NextResponse } from 'next/server';
import { z, ZodError } from 'zod';
import { getCallerContext } from '@/lib/sme/business-context';
import { createThread, listThreads } from '@/lib/chat/threads';
import { fromZodError } from '@/lib/api/respond';

export async function GET() {
  const caller = await getCallerContext();
  if (!caller.ok) return NextResponse.json({ error: caller.error }, { status: caller.status });
  const items = await listThreads(caller.ctx.businessId);
  return NextResponse.json({ ok: true, items });
}

const Body = z.object({ title: z.string().min(1).max(120).optional() });

export async function POST(req: Request) {
  const caller = await getCallerContext();
  if (!caller.ok) return NextResponse.json({ error: caller.error }, { status: caller.status });
  let body: z.infer<typeof Body> = {};
  if (req.headers.get('content-length') !== '0') {
    try {
      body = Body.parse(await req.json());
    } catch (err) {
      if (err instanceof ZodError) return fromZodError(err);
    }
  }
  const thread = await createThread({ businessId: caller.ctx.businessId, title: body.title });
  return NextResponse.json({ ok: true, thread }, { status: 201 });
}
