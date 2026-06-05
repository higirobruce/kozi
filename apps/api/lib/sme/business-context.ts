import { prisma } from '@kozi/db';
import { getSession } from '@/lib/auth/session';

export type CallerContext = { userId: string; businessId: string };

export type CallerResult =
  | { ok: true; ctx: CallerContext }
  | { ok: false; status: 401 | 404; error: 'UNAUTHENTICATED' | 'BUSINESS_NOT_FOUND' };

/**
 * Resolves the caller's user + business in one shot. Returns a structured
 * failure rather than throwing so route handlers can return the right status.
 */
export async function getCallerContext(): Promise<CallerResult> {
  const session = await getSession();
  if (!session?.sub) return { ok: false, status: 401, error: 'UNAUTHENTICATED' };

  const business = await prisma.business.findUnique({
    where: { userId: session.sub },
    select: { id: true },
  });
  if (!business) return { ok: false, status: 404, error: 'BUSINESS_NOT_FOUND' };

  return { ok: true, ctx: { userId: session.sub, businessId: business.id } };
}
