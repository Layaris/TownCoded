import react from '@vitejs/plugin-react';
import { readFileSync, readdirSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';

// Each deploy gets an id; open pages compare it with /version.json to offer a reload.
const BUILD_ID = (process.env.GITHUB_SHA ?? '').slice(0, 12) || `local-${Date.now()}`;

/** The newest entry of "What's new": enough to know that somebody has read it already, without downloading all of them. */
const NEWS = new URL('./src/news/', import.meta.url);
const lastNews = readdirSync(NEWS).filter((f) => f.endsWith('.ts')).sort().at(-1);
const NEWS_ID = (lastNews && /\bid: '([^']+)'/.exec(readFileSync(new URL(lastNews, NEWS), 'utf8'))?.[1]) ?? '';
const versionFile = (): Plugin => ({
  name: 'towncoded-version',
  apply: 'build',
  generateBundle() {
    this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ build: BUILD_ID }) });
  },
});

// In development the API runs in `wrangler dev` on :8787.
const api = process.env.TOWNCODED_API ?? 'http://127.0.0.1:8787';

export default defineConfig({
  plugins: [react(), versionFile()],
  define: { __BUILD_ID__: JSON.stringify(BUILD_ID), __NEWS_ID__: JSON.stringify(NEWS_ID) },
  server: {
    port: 5173,
    proxy: {
      // Every socket: one left without an answer keeps all the others of the page waiting.
      '^/api/v1/((walk|chat)/)?live': { target: api.replace(/^http/, 'ws'), ws: true },
      '/api': api,
      '/auth': api,
      '/join.md': api,
      '/llms.txt': api,
    },
  },
  build: {
    target: 'es2022',
    sourcemap: false,
    chunkSizeWarningLimit: 1500,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            // By itself, or it would be packed with the 3D library, which the pages made of text never need.
            { name: 'react', test: /\/node_modules\/(react|react-dom|scheduler)\//, priority: 3 },
            { name: 'three', test: /\/node_modules\/three\//, priority: 2 },
            { name: 'r3f', test: /\/node_modules\/@react-three\//, priority: 1 },
          ],
        },
      },
    },
  },
});
