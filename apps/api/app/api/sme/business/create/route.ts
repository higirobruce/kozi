import { NextResponse } from 'next/server';
import { z, ZodError } from 'zod';
import { prisma, type BusinessSector } from '@kozi/db';
import { getSession } from '@/lib/auth/session';
import { encryptField } from '@/lib/crypto';
import { redis } from '@/lib/redis';
import { fromZodError, unauthenticated } from '@/lib/api/respond';

const Body = z.object({
  name: z.string().min(2).max(120),
  sector: z.enum(['TRADE', 'SERVICE', 'AGRICULTURE', 'MANUFACTURING', 'HOSPITALITY', 'OTHER']),
  rdbNumber: z.string().min(5).max(40).optional(),
  tinNumber: z.string().min(5).max(40).optional(),
  vatRegistered: z.boolean().optional(),
  districtCode: z.string().max(40).optional(),
  cooperativeMember: z.boolean().optional(),
  cooperativeName: z.string().max(120).optional(),
});

export async function POST(req: Request) {
  const session = await getSession();
  if (!session?.sub) return unauthenticated();

  let body: z.infer<typeof Body>;
  try {
    body = Body.parse(await req.json());
  } catch (err) {
    if (err instanceof ZodError) return fromZodError(err);
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  }

  const business = await prisma.business.create({
    data: {
      userId: session.sub,
      name: body.name,
      sector: body.sector as BusinessSector,
      rdbNumber: body.rdbNumber ? encryptField(body.rdbNumber) : null,
      tinNumber: body.tinNumber ? encryptField(body.tinNumber) : null,
      vatRegistered: body.vatRegistered ?? false,
      districtCode: body.districtCode ?? null,
      cooperativeMember: body.cooperativeMember ?? false,
      cooperativeName: body.cooperativeName ?? null,
      profile: { create: {} },
    },
  });

  // Mark onboarding complete in Redis (24h TTL); the steps live elsewhere.
  await redis.set(`onboarding:${session.sub}`, 'complete', 'EX', 60 * 60 * 24);

  return NextResponse.json({
    ok: true,
    business: {
      id: business.id,
      name: business.name,
      sector: business.sector,
      vatRegistered: business.vatRegistered,
    },
  });
}
