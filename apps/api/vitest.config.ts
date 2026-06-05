import { defineConfig } from 'vitest/config';
import path from 'node:path';

export default defineConfig({
  test: {
    environment: 'node',
    globals: false,
    include: ['lib/**/*.test.ts'],
    setupFiles: ['./vitest.setup.ts'],
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, '.'),
      '@kozi/db': path.resolve(__dirname, '../../packages/db/src/index.ts'),
      '@kozi/types': path.resolve(__dirname, '../../packages/types/src/index.ts'),
    },
  },
});
