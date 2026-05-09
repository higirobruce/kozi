import Redis from 'ioredis';

declare global {
  // eslint-disable-next-line no-var
  var __sme_redis__: Redis | undefined;
}

function buildRedis() {
  const url = process.env.REDIS_URL;
  if (!url) throw new Error('REDIS_URL is not set');
  return new Redis(url, {
    maxRetriesPerRequest: 3,
    lazyConnect: false,
  });
}

export const redis: Redis = globalThis.__sme_redis__ ?? buildRedis();

if (process.env.NODE_ENV !== 'production') {
  globalThis.__sme_redis__ = redis;
}
