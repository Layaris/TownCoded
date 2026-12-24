import react from '@vitejs/plugin-react';
import { readFileSync, readdirSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { gzip } from 'node:zlib';
import sharp from 'sharp';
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

/**
 * What Cloudflare sends as it is, lighter. Near every model a packed copy (`x.glbz`, two fifths less: see `unpacked` in src/mended.ts), near
 * every PNG a WebP (five times less: see src/light.ts). The files of the repository stay as they were made.
 */
const lighten = (): Plugin => {
  let out = 'dist';
  return {
    name: 'towncoded-lighten',
    apply: 'build',
    configResolved(config) {
      out = config.build.outDir;
    },
    async closeBundle() {
      const root = new URL(`./${out}/assets/`, import.meta.url), pack = promisify(gzip);
      const files = readdirSync(root, { recursive: true, encoding: 'utf8' }).filter((f) => /\.(glb|png)$/.test(f));
      const next = async (): Promise<void> => {
        const file = files.pop();
        if (!file) return;
        const from = fileURLToPath(new URL(file, root));
        if (file.endsWith('.glb')) await writeFile(`${from}z`, await pack(await readFile(from), { level: 9 }));
        else await sharp(from).webp({ quality: 88, alphaQuality: 95 }).toFile(from.replace(/png$/, 'webp'));
        return next();
      };
      await Promise.all([1, 2, 3, 4].map(next));
    },
  };
};

// In development the API runs in `wrangler dev` on :8787.
const api = process.env.TOWNCODED_API ?? 'http://127.0.0.1:8787';

export default defineConfig({
  plugins: [react(), versionFile(), lighten()],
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
