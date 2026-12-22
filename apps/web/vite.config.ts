import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

// Each deploy gets an id; open pages compare it with /version.json to offer a reload.
const BUILD_ID = (process.env.GITHUB_SHA ?? '').slice(0, 12) || `local-${Date.now()}`;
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
  define: { __BUILD_ID__: JSON.stringify(BUILD_ID) },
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
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('/node_modules/three/')) return 'three';
          if (id.includes('/node_modules/@react-three/')) return 'r3f';
          return undefined;
        },
      },
    },
  },
});
