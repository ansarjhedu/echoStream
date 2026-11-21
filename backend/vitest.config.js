import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    fileParallelism: false,
    hookTimeout: 600000,
    testTimeout: 30000,
    setupFiles: ['./tests/setup.js'],
  },
});
