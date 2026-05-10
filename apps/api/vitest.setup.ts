// Deterministic env for unit tests — no real Redis or DB is touched here.
import * as fs from 'node:fs';
import * as path from 'node:path';

const env = process.env as Record<string, string | undefined>;

// Load .env.local from the app dir so live tests pick up ANTHROPIC_API_KEY.
const envPath = path.resolve(__dirname, '.env.local');
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, 'utf8').split('\n')) {
    const m = line.match(/^([A-Z0-9_]+)=(?:"([^"]*)"|'([^']*)'|(.*))$/);
    if (m && env[m[1]!] === undefined) {
      env[m[1]!] = m[2] ?? m[3] ?? m[4] ?? '';
    }
  }
}

env.NODE_ENV ??= 'test';
env.FIELD_ENCRYPTION_KEY ??=
  'b9639bc8d3a1b13e49a8977ff7333d528287f754029e080a64b2d956c49c37f6';
env.NEXTAUTH_SECRET ??= 'test-secret-not-used-in-prod';
