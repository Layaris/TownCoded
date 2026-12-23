// Renders the static shop previews: one PNG per item sold in the shop, saved in apps/web/public/assets/anteprime-negozio-v1.
// Run again after a model changes or a new item is added:  node scripts/shop-thumbs.mjs [item ...]
// /assets/* is cached for a year: when you redraw an existing picture, bump its version in shopThumbs.ts.
import { mkdirSync } from 'node:fs';
import { cpus } from 'node:os';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createServer } from 'vite';
import { createRequire } from 'node:module';

// Playwright is a tool on the machine, not a project dependency.
const { chromium } = createRequire(import.meta.url)('playwright');

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'apps', 'web');
const out = join(root, 'public', 'assets', 'anteprime-negozio-v1');
mkdirSync(out, { recursive: true });

const server = await createServer({ root, logLevel: 'error', server: { port: 5199 } });
await server.listen();
const { ITEMS, HOME_FLOORS, HOME_ROOMS, MOUNT_KINDS } = await server.ssrLoadModule('@towncoded/shared');
const { shopThumbPath } = await server.ssrLoadModule('/src/shopThumbs.ts');
const wanted = process.argv.slice(2);
// The album of the stable: each mount as a cub and at its last look, and the eggs.
const stable = MOUNT_KINDS.flatMap((k) => [`${k}-cub`, `${k}-elder`, `egg_${k}`]).map((id) => ({ id }));
const ids = wanted.length ? [...ITEMS, ...HOME_FLOORS, ...HOME_ROOMS, ...stable].filter((i) => wanted.includes(i.id)) : [...ITEMS.filter((i) => i.price > 0), ...stable];

const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
// Several pages at once, without motion: nobody is caught with closed eyes.
const queue = [...ids];
await Promise.all(Array.from({ length: Math.min(ids.length, Math.max(1, cpus().length)) }, async () => {
  const page = await browser.newPage({ viewport: { width: 256, height: 256 }, reducedMotion: 'reduce' });
  for (let it = queue.shift(); it; it = queue.shift()) {
    await page.goto(`http://localhost:5199/thumbs.html?item=${it.id}`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => typeof window.fitThumb === 'function' && window.thumbReady?.() !== false);
    await page.waitForTimeout(800);
    await page.evaluate(() => window.fitThumb());
    await page.waitForTimeout(400);
    await page.locator('canvas').screenshot({ path: join(root, 'public', shopThumbPath(it.id).slice(1)), omitBackground: true });
    console.log('ok', it.id);
  }
}));
await browser.close();
await server.close();
