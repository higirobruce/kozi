// k6 load test for the SME chat endpoint.
//
// Usage (after k6 is installed and the dev server is running):
//   1. Authenticate one phone manually and paste the resulting `sme_session`
//      cookie into the COOKIE constant below (or set SME_COOKIE in env).
//   2. Run: k6 run scripts/load/chat.js
//
// What it does: simulates 20 concurrent users each sending a small mix of
// chat messages over 60 seconds, then ramps down. Baseline target is the
// plan's "20 concurrent users" smoke goal.
//
// CAUTION: every chat turn calls Claude. A 60-second run at 20 VUs will
// consume real API tokens. For a true throughput test, swap in a
// mock-mode env flag on the chat handler (TODO).

import http from 'k6/http';
import { check, sleep } from 'k6';

const BASE = __ENV.SME_BASE_URL || 'http://localhost:3001';
const COOKIE = __ENV.SME_COOKIE || ''; // sme_session=<jwt>

if (!COOKIE) {
  throw new Error('Set SME_COOKIE=sme_session=<jwt> before running this script');
}

export const options = {
  stages: [
    { duration: '15s', target: 20 }, // ramp up
    { duration: '60s', target: 20 }, // sustain
    { duration: '15s', target: 0 },  // ramp down
  ],
  thresholds: {
    http_req_failed: ['rate<0.05'],          // <5% errors
    http_req_duration: ['p(95)<10000'],       // 95% of requests under 10s (Claude is slow)
  },
};

const PROMPTS = [
  'What is my tax position?',
  'Show me last month\'s P&L',
  'Am I ready for a bank loan?',
  'I received 12,000 RWF from a customer in cash today',
  'Create an invoice for Acme Ltd — 1 service @ 50,000',
];

export default function run() {
  const message = PROMPTS[Math.floor(Math.random() * PROMPTS.length)];
  const res = http.post(
    `${BASE}/api/sme/chat`,
    JSON.stringify({ message }),
    {
      headers: {
        'Content-Type': 'application/json',
        Cookie: COOKIE,
      },
      timeout: '90s',
    },
  );

  check(res, {
    'status is 200': (r) => r.status === 200,
    'body has events': (r) => typeof r.body === 'string' && r.body.includes('"type":"done"'),
  });

  sleep(Math.random() * 2 + 1); // 1-3s think time
}
