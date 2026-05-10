import { NextResponse } from 'next/server';
import { getCallerContext } from '@/lib/sme/business-context';
import { getLoanScoreForBusiness } from '@/lib/sme/loan';

export async function GET() {
  const caller = await getCallerContext();
  if (!caller.ok) return NextResponse.json({ error: caller.error }, { status: caller.status });
  const score = await getLoanScoreForBusiness(caller.ctx.businessId);
  return NextResponse.json({ ok: true, score });
}
