import { NextResponse } from 'next/server';
import { z, ZodError } from 'zod';
import { prisma } from '@kozi/db';
import { getSession } from '@/lib/auth/session';
import { fromZodError } from '@/lib/api/respond';

const Body = z.object({
  language: z.enum(['en', 'rw', 'fr']).optional(),
});

export async function PATCH(req: Request) {
  const session = await getSession();
  if (!session?.sub) return NextResponse.json({ error: 'UNAUTHENTICATED' }, { status: 401 });

  let body: z.infer<typeof Body>;
  try {
    body = Body.parse(await req.json());
  } catch (err) {
    if (err instanceof ZodError) return fromZodError(err);
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  }

  const updated = await prisma.user.update({
    where: { id: session.sub },
    data: {
      ...(body.language !== undefined && { language: body.language }),
    },
    select: { id: true, phone: true, language: true },
  });

  return NextResponse.json({ ok: true, user: updated });
}
