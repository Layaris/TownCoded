import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { cloudflareTest } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';

// The Worker serves the web build; tests only need a placeholder page when it has not been built.
const dist = new URL('../web/dist/', import.meta.url);
if (!existsSync(new URL('index.html', dist))) {
  mkdirSync(dist, { recursive: true });
  writeFileSync(new URL('index.html', dist), '<!doctype html><title>TownCoded</title><div id="root"></div>');
}

export default defineConfig({
  plugins: [
    cloudflareTest({
      wrangler: { configPath: './wrangler.jsonc' },
      miniflare: {
        bindings: { ADMIN_TOKEN: 'test-admin-token', PUBLIC_URL: 'https://towncoded.test', ADMIN_HANDLES: 'capitano' },
      },
    }),
  ],
  test: {
    include: ['test/worker/**/*.test.ts'],
  },
});
