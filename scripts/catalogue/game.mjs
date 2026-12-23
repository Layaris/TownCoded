// Shared by the scripts of the catalogue: the game's own code, a browser, and pages working side by side.
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, createServer, preview } from 'vite';
import { buildList, leftOut } from './list.mjs';

export const repo = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const web = join(repo, 'apps', 'web');
export const assets = join(web, 'public', 'assets');
const { chromium } = createRequire(import.meta.url)('playwright');

/** A development server with the code of the game, and the numbered list read from it. */
export async function openGame() {
  const port = 5500 + Math.floor(Math.random() * 400);
  const server = await createServer({ root: web, logLevel: 'error', server: { port, hmr: false, watch: null }, cacheDir: join(tmpdir(), 'towncoded-catalogue-vite'), optimizeDeps: { entries: ['thumbs.html'] } });
  await server.listen();
  const shared = await server.ssrLoadModule('@towncoded/shared');
  const { SPECIALS } = await server.ssrLoadModule('/src/three/fightStyles.ts');
  const { graphicAsset } = await server.ssrLoadModule('/src/three/graphics.ts');
  const sections = buildList({ ...shared, SPECIALS }, assets);
  const left = leftOut(sections, assets, graphicAsset);
  return { server, port, sections, left };
}

/** A development page (the thumbnails) as one bundle: it opens several times faster than module by module. */
export async function openThumbs(html = 'thumbs.html') {
  const outDir = join(tmpdir(), 'towncoded-catalogue-dist');
  await build({ root: web, logLevel: 'error', build: { outDir, emptyOutDir: true, rollupOptions: { input: join(web, html) } } });
  const server = await preview({ root: web, logLevel: 'error', build: { outDir }, preview: { port: 5900 + Math.floor(Math.random() * 90) } });
  return { server, url: server.resolvedUrls.local[0] };
}

export const openBrowser = () => chromium.launch({ executablePath: process.env.TC_CHROMIUM, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

/** Runs `work(job, worker)` over the jobs, `wide` at a time. */
export async function sideBySide(jobs, wide, work) {
  const queue = [...jobs];
  await Promise.all(Array.from({ length: Math.min(wide, queue.length) }, async (_, worker) => {
    while (queue.length) await work(queue.shift(), worker);
  }));
}

/** The name of the file of a picture: `item:kimono` → `item-kimono.png`. */
export const fileOf = (pic) => `${pic.replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/-+$/, '')}.png`;
