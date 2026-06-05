import { Prisma, type NotificationKind, prisma } from '@kozi/db';

const ONE_WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const PER_WEEK_CAP = 2;

/**
 * Persist a notification, but skip if the business has already received the
 * weekly cap of proactive messages — keeps the agent quiet enough to be welcome.
 *
 * Returns the created Notification row, or null if the cap was hit. Pass
 * `force: true` to bypass the cap (e.g. for an OVERDUE tax warning).
 */
export async function createNotification(args: {
  businessId: string;
  kind: NotificationKind;
  title: string;
  body: string;
  payload?: Prisma.InputJsonValue;
  force?: boolean;
}) {
  if (!args.force) {
    const since = new Date(Date.now() - ONE_WEEK_MS);
    const recent = await prisma.notification.count({
      where: { businessId: args.businessId, createdAt: { gte: since } },
    });
    if (recent >= PER_WEEK_CAP) {
      return null;
    }
  }
  return await prisma.notification.create({
    data: {
      businessId: args.businessId,
      kind: args.kind,
      title: args.title,
      body: args.body,
      payload: args.payload ?? Prisma.JsonNull,
    },
  });
}

export async function listUnreadNotifications(businessId: string) {
  return prisma.notification.findMany({
    where: { businessId, readAt: null },
    orderBy: { createdAt: 'desc' },
    take: 20,
  });
}

export async function markNotificationRead(args: { id: string; businessId: string }) {
  const result = await prisma.notification.updateMany({
    where: { id: args.id, businessId: args.businessId, readAt: null },
    data: { readAt: new Date() },
  });
  return result.count > 0;
}
