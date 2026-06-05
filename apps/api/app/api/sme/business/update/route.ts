import { NextResponse } from 'next/server';
import { z, ZodError } from 'zod';
import { prisma } from '@kozi/db';
import { getSession } from '@/lib/auth/session';
import { encryptField } from '@/lib/crypto';
import { fromZodError, notFound, unauthenticated } from '@/lib/api/respond';

const Body = z.object({
  name: z.string().min(2).max(120).optional(),
  sector: z
    .enum(['TRADE', 'SERVICE', 'AGRICULTURE', 'MANUFACTURING', 'HOSPITALITY', 'OTHER'])
    .optional(),
  rdbNumber: z.string().min(5).max(40).nullable().optional(),
  tinNumber: z.string().min(5).max(40).nullable().optional(),
  vatRegistered: z.boolean().optional(),
  districtCode: z.string().max(40).nullable().optional(),
  cooperativeMember: z.boolean().optional(),
  cooperativeName: z.string().max(120).nullable().optional(),
});

export async function PATCH(req: Request) {
  const session = await getSession();
  if (!session?.sub) return unauthenticated();

  let body: z.infer<typeof Body>;
  try {
    body = Body.parse(await req.json());
  } catch (err) {
    if (err instanceof ZodError) return fromZodError(err);
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  }

  const existing = await prisma.business.findUnique({ where: { userId: session.sub } });
  if (!existing) return notFound('BUSINESS_NOT_FOUND');

  const updated = await prisma.business.update({
    where: { id: existing.id },
    data: {
      ...(body.name !== undefined && { name: body.name }),
      ...(body.sector !== undefined && { sector: body.sector }),
      ...(body.rdbNumber !== undefined && {
        rdbNumber: body.rdbNumber === null ? null : encryptField(body.rdbNumber),
      }),
      ...(body.tinNumber !== undefined && {
        tinNumber: body.tinNumber === null ? null : encryptField(body.tinNumber),
      }),
      ...(body.vatRegistered !== undefined && { vatRegistered: body.vatRegistered }),
      ...(body.districtCode !== undefined && { districtCode: body.districtCode }),
      ...(body.cooperativeMember !== undefined && { cooperativeMember: body.cooperativeMember }),
      ...(body.cooperativeName !== undefined && { cooperativeName: body.cooperativeName }),
    },
  });

  return NextResponse.json({
    ok: true,
    business: {
      id: updated.id,
      name: updated.name,
      sector: updated.sector,
      vatRegistered: updated.vatRegistered,
      districtCode: updated.districtCode,
    },
  });
}
