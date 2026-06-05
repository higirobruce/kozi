/**
 * Dev helper: run one notification job manually (no BullMQ needed). Useful
 * for verifying job logic without booting the full worker.
 *
 * Usage: pnpm --filter @kozi/api exec tsx scripts/run-job-once.ts <job>
 *   where <job> is one of: monthly-pl-digest | tax-deadline | weekly-revenue | low-margin
 */
import * as fs from 'node:fs';
import * as path from 'node:path';

const envPath = path.resolve(__dirname, '..', '.env.local');
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, 'utf8').split('\n')) {
    const m = line.match(/^([A-Z0-9_]+)=(?:"([^"]*)"|'([^']*)'|(.*))$/);
    if (m && process.env[m[1]!] === undefined) {
      process.env[m[1]!] = m[2] ?? m[3] ?? m[4] ?? '';
    }
  }
}

const JOBS = {
  'monthly-pl-digest': () =>
    import('../lib/notifications/jobs/monthly-pl-digest').then((m) => m.runMonthlyPLDigest()),
  'tax-deadline': () =>
    import('../lib/notifications/jobs/tax-deadline').then((m) => m.runTaxDeadlineWarnings()),
  'weekly-revenue': () =>
    import('../lib/notifications/jobs/weekly-revenue').then((m) => m.runWeeklyRevenueDigest()),
  'low-margin': () =>
    import('../lib/notifications/jobs/low-margin').then((m) => m.runLowMarginAlert()),
  'invoice-overdue': () =>
    import('../lib/notifications/jobs/invoice-overdue').then((m) => m.runInvoiceOverdueSweep()),
};

async function main() {
  const jobName = process.argv[2] as keyof typeof JOBS;
  if (!jobName || !(jobName in JOBS)) {
    console.error(`Usage: tsx scripts/run-job-once.ts ${Object.keys(JOBS).join(' | ')}`);
    process.exit(1);
  }
  console.info(`[run-once] running ${jobName}…`);
  const result = await JOBS[jobName]!();
  console.info(`[run-once] ${jobName} ✓`, result);
  process.exit(0);
}

main().catch((err) => {
  console.error('[run-once] failed:', err);
  process.exit(1);
});
