import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/engine/**/*.test.ts'],
    environment: 'node',
    // Allow an explicit local budget on CPU-limited runners. Keep the CI default.
    testTimeout: Number(process.env.TC_ENGINE_TIMEOUT_MS) || 5000,
  },
});
