// Deterministic env for unit tests — no real Redis or DB is touched here.
process.env.NODE_ENV ??= 'test';
process.env.FIELD_ENCRYPTION_KEY ??=
  'b9639bc8d3a1b13e49a8977ff7333d528287f754029e080a64b2d956c49c37f6';
process.env.NEXTAUTH_SECRET ??= 'test-secret-not-used-in-prod';
