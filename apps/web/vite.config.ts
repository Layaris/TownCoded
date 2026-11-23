import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// In development the API runs in `wrangler dev` on :8787.
const api = process.env.TOWNCODED_API ?? 'http://127.0.0.1:8787';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api/v1/live': { target: api.replace(/^http/, 'ws'), ws: true },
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
