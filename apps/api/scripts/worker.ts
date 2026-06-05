/**
 * SME notification worker.
 *
 * Run via `pnpm --filter @kozi/api worker` for local dev, or via PM2 in
 * production: `pm2 start "pnpm --filter @kozi/api worker" --name sme-worker`.
 *
 * Reads .env.local (Next.js does this implicitly when run via `next dev`,
 * but the worker is a plain tsx process — load env explicitly).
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

async function main() {
  const { registerSchedules, startWorker } = await import('../lib/notifications/worker');
  await registerSchedules();
  const worker = startWorker();
  console.info('[worker] sme-worker is running. Press Ctrl-C to exit.');

  const shutdown = async () => {
    console.info('[worker] shutting down…');
    await worker.close();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('[worker] fatal:', err);
  process.exit(1);
});
