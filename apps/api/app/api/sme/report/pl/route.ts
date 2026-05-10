import { NextResponse } from 'next/server';
import { ZodError, z } from 'zod';
import { getCallerContext } from '@/lib/sme/business-context';
import { computePL } from '@/lib/sme/pl';
import { fromZodError } from '@/lib/api/respond';

const Query = z.object({
  year: z.coerce.number().int().min(2020).max(2100),
  month: z.coerce.number().int().min(1).max(12),
});

export async function GET(req: Request) {
  const caller = await getCallerContext();
  if (!caller.ok) return NextResponse.json({ error: caller.error }, { status: caller.status });

  const url = new URL(req.url);
  let q: z.infer<typeof Query>;
  try {
    q = Query.parse({
      year: url.searchParams.get('year'),
      month: url.searchParams.get('month'),
    });
  } catch (err) {
    if (err instanceof ZodError) return fromZodError(err);
    return NextResponse.json({ error: 'INVALID_QUERY' }, { status: 400 });
  }

  const pl = await computePL(caller.ctx.businessId, q.year, q.month);
  return NextResponse.json({ ok: true, report: pl });
}
