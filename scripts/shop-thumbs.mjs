// Renders the static shop previews: one PNG per item sold in the shop, saved in apps/web/public/assets/anteprime-negozio-v1.
// Run again after a model changes or a new item is added:  node scripts/shop-thumbs.mjs [item ...]
// /assets/* is cached for a year: when you redraw existing pictures, bump the folder version here and in ShopPanel.tsx.
import { mkdirSync } from 'node:fs';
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
const { ITEMS } = await server.ssrLoadModule('@towncoded/shared');
const wanted = process.argv.slice(2);
const items = ITEMS.filter((i) => (wanted.length ? wanted.includes(i.id) : i.price > 0));

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 256, height: 256 } });
for (const it of items) {
  await page.goto(`http://localhost:5199/thumbs.html?item=${it.id}`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => typeof window.fitThumb === 'function');
  await page.waitForTimeout(800);
  await page.evaluate(() => window.fitThumb());
  await page.waitForTimeout(400);
  await page.locator('canvas').screenshot({ path: join(out, `${it.id}.png`), omitBackground: true });
  console.log('ok', it.id);
}
await browser.close();
await server.close();
