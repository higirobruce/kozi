import { NextResponse } from 'next/server';
import { z, ZodError } from 'zod';
import { type Prisma, prisma } from '@kozi/db';
import { fromZodError } from '@/lib/api/respond';

const Query = z.object({
  action: z.string().min(1).max(80).optional(),
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});

export async function GET(req: Request) {
  const url = new URL(req.url);
  let q: z.infer<typeof Query>;
  try {
    q = Query.parse(Object.fromEntries(url.searchParams));
  } catch (err) {
    if (err instanceof ZodError) return fromZodError(err);
    return NextResponse.json({ error: 'INVALID_QUERY' }, { status: 400 });
  }

  const where: Prisma.AuditLogWhereInput = {
    ...(q.action && { action: q.action }),
  };

  const items = await prisma.auditLog.findMany({
    where,
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: q.limit + 1,
    ...(q.cursor && { cursor: { id: q.cursor }, skip: 1 }),
    include: {
      user: { select: { id: true, phone: true } },
    },
  });

  const hasMore = items.length > q.limit;
  const trimmed = hasMore ? items.slice(0, q.limit) : items;

  // Surface the distinct action values so the UI can build its filter pills
  // without a second query roundtrip on every page load.
  const distinct = await prisma.auditLog.findMany({
    distinct: ['action'],
    select: { action: true },
    orderBy: { action: 'asc' },
    take: 50,
  });

  return NextResponse.json({
    ok: true,
    items: trimmed.map((row) => ({
      id: row.id,
      action: row.action,
      detail: row.detail,
      createdAt: row.createdAt,
      user: row.user,
    })),
    nextCursor: hasMore ? trimmed[trimmed.length - 1]?.id : null,
    actions: distinct.map((d) => d.action),
  });
}
