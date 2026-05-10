import { Queue, type ConnectionOptions } from 'bullmq';

declare global {
  // eslint-disable-next-line no-var
  var __sme_notif_queue__: Queue | undefined;
}

export const NOTIFICATIONS_QUEUE = 'sme:notifications';

export type NotifJobName =
  | 'monthly-pl-digest'
  | 'tax-deadline-warning'
  | 'weekly-revenue-digest'
  | 'low-margin-alert'
  | 'invoice-overdue-sweep';

export type NotifJobData = Record<string, never>;

function buildConnection(): ConnectionOptions {
  const url = process.env.REDIS_URL;
  if (!url) throw new Error('REDIS_URL is not set');
  // BullMQ wants a parsed connection — accept a URL string as ioredis-style options.
  const u = new URL(url);
  return {
    host: u.hostname,
    port: Number(u.port || 6379),
    db: u.pathname?.length > 1 ? Number(u.pathname.slice(1)) : 0,
    password: u.password || undefined,
    username: u.username || undefined,
    maxRetriesPerRequest: null,
  };
}

export const notificationsQueue =
  globalThis.__sme_notif_queue__ ??
  (globalThis.__sme_notif_queue__ = new Queue<NotifJobData, void, NotifJobName>(
    NOTIFICATIONS_QUEUE,
    { connection: buildConnection() },
  ));

export const buildBullConnection = buildConnection;
