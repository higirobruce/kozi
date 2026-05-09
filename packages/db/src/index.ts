import { PrismaClient } from '@prisma/client';

declare global {
  // eslint-disable-next-line no-var
  var __sme_prisma__: PrismaClient | undefined;
}

export const prisma =
  globalThis.__sme_prisma__ ??
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  });

if (process.env.NODE_ENV !== 'production') {
  globalThis.__sme_prisma__ = prisma;
}

export * from '@prisma/client';
