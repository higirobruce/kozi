import { NextResponse } from 'next/server';
import { prisma } from '@kozi/db';

// Queries the DB per request — must never be prerendered at build time.
export const dynamic = 'force-dynamic';

/**
 * Pending upgrade requests = SUBSCRIPTION_UPGRADE_REQUESTED audit rows whose
 * user's current subscription is *not* premium. Once the admin activates the
 * user, the row drops out of this list automatically.
 */
export async function GET() {
  const now = new Date();
  const sinceDays = 60;
  const since = new Date(now.getTime() - sinceDays * 24 * 60 * 60 * 1000);

  const requests = await prisma.auditLog.findMany({
    where: {
      action: 'SUBSCRIPTION_UPGRADE_REQUESTED',
      createdAt: { gte: since },
    },
    orderBy: { createdAt: 'desc' },
    take: 200,
    include: {
      user: {
        select: {
          id: true,
          phone: true,
          business: {
            select: {
              id: true,
              name: true,
              sector: true,
              subscription: { select: { tier: true, status: true, expiresAt: true } },
            },
          },
        },
      },
    },
  });

  const items = requests
    .filter((r) => {
      const sub = r.user?.business?.subscription;
      // Filter out users who are already premium (request was honored).
      if (!sub) return true;
      if (sub.tier !== 'PREMIUM') return true;
      if (sub.expiresAt && sub.expiresAt < now) return true;
      return false;
    })
    .map((r) => ({
      id: r.id,
      requestedAt: r.createdAt,
      detail: r.detail,
      user: r.user
        ? {
            id: r.user.id,
            phone: r.user.phone,
            business: r.user.business
              ? {
                  id: r.user.business.id,
                  name: r.user.business.name,
                  sector: r.user.business.sector,
                  currentTier: r.user.business.subscription?.tier ?? 'FREE',
                }
              : null,
          }
        : null,
    }));

  return NextResponse.json({ ok: true, items });
}
