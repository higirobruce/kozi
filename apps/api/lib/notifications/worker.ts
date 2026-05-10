import { Worker } from 'bullmq';
import {
  NOTIFICATIONS_QUEUE,
  type NotifJobData,
  type NotifJobName,
  buildBullConnection,
  notificationsQueue,
} from './queue';
import { runMonthlyPLDigest } from './jobs/monthly-pl-digest';
import { runTaxDeadlineWarnings } from './jobs/tax-deadline';
import { runWeeklyRevenueDigest } from './jobs/weekly-revenue';
import { runLowMarginAlert } from './jobs/low-margin';
import { runInvoiceOverdueSweep } from './jobs/invoice-overdue';

const TZ = process.env.TZ ?? 'Africa/Kigali';

/**
 * Cron schedules — all in Africa/Kigali time. BullMQ's `repeat.tz` accepts
 * IANA names; we keep TZ overridable in case a deployment runs in UTC.
 */
const CRON_SCHEDULES: Array<{ name: NotifJobName; pattern: string }> = [
  { name: 'monthly-pl-digest', pattern: '0 8 1 * *' }, // 1st of month, 08:00
  { name: 'tax-deadline-warning', pattern: '0 9 * * *' }, // daily 09:00
  { name: 'weekly-revenue-digest', pattern: '0 8 * * 1' }, // Monday 08:00
  { name: 'low-margin-alert', pattern: '0 20 * * *' }, // daily 20:00
  { name: 'invoice-overdue-sweep', pattern: '0 7 * * *' }, // daily 07:00
];

export async function registerSchedules(): Promise<void> {
  for (const { name, pattern } of CRON_SCHEDULES) {
    await notificationsQueue.add(
      name,
      {} as NotifJobData,
      {
        repeat: { pattern, tz: TZ },
        jobId: `cron:${name}`, // dedupe — re-registering doesn't create duplicate cron entries
        removeOnComplete: 200,
        removeOnFail: 200,
      },
    );
  }
}

export function startWorker(): Worker<NotifJobData, void, NotifJobName> {
  const worker = new Worker<NotifJobData, void, NotifJobName>(
    NOTIFICATIONS_QUEUE,
    async (job) => {
      const start = Date.now();
      let result: unknown;
      switch (job.name) {
        case 'monthly-pl-digest':
          result = await runMonthlyPLDigest();
          break;
        case 'tax-deadline-warning':
          result = await runTaxDeadlineWarnings();
          break;
        case 'weekly-revenue-digest':
          result = await runWeeklyRevenueDigest();
          break;
        case 'low-margin-alert':
          result = await runLowMarginAlert();
          break;
        case 'invoice-overdue-sweep':
          result = await runInvoiceOverdueSweep();
          break;
        default:
          throw new Error(`Unknown job ${job.name}`);
      }
      const ms = Date.now() - start;
      console.info(`[worker] ${job.name} completed in ${ms}ms`, result);
    },
    {
      connection: buildBullConnection(),
      concurrency: 1,
    },
  );

  worker.on('failed', (job, err) => {
    console.error(`[worker] ${job?.name ?? 'unknown'} failed:`, err);
  });

  return worker;
}
