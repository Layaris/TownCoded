#!/usr/bin/env node
/**
 * How heavy the island is to draw: draw calls and triangles of one frame, on a computer (high quality) and on a phone (lite).
 *
 *   node scripts/island-weight.mjs [url]      default http://localhost:8787/world/1?hour=12 (fill the island first, see docs/OGGETTI-LEGGERI.md)
 *
 * It fails above the budget, so run it after adding things to the island.
 */
import { createRequire } from 'node:module';

const url = process.argv[2] ?? 'http://localhost:8787/world/1?hour=12';
const BUDGET = { desktop: 1200, phone: 600 };
let chromium;
try {
  ({ chromium } = await import('playwright'));
} catch {
  ({ chromium } = createRequire(import.meta.url)('playwright'));
}

const browser = await chromium.launch({
  executablePath: process.env.TC_CHROMIUM,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});

async function weigh(device) {
  const phone = device === 'phone';
  const context = await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1440, height: 900 }, hasTouch: phone, isMobile: phone });
  await context.addInitScript((quality) => {
    localStorage.setItem('tc_quality', quality);
    // three.js tells its developer tools about every renderer it creates.
    window.__renderers = [];
    window.__THREE_DEVTOOLS__ = new EventTarget();
    window.__THREE_DEVTOOLS__.addEventListener('observe', (event) => event.detail.isWebGLRenderer && window.__renderers.push(event.detail));
  }, phone ? 'lite' : 'high');
  const page = await context.newPage();
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(18_000);
  // The heaviest of a few frames: shadows are not drawn in every one.
  const frame = await page.evaluate(async () => {
    const renderer = window.__renderers.at(-1);
    let most = { calls: 0, triangles: 0 };
    for (let i = 0; renderer && i < 12; i++) {
      await new Promise((next) => requestAnimationFrame(next));
      const { calls, triangles } = renderer.info.render;
      if (calls > most.calls) most = { calls, triangles };
    }
    return { ...most, geometries: renderer?.info.memory.geometries ?? 0 };
  });
  await context.close();
  const ok = frame.calls > 0 && frame.calls <= BUDGET[device];
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${device}: ${frame.calls} draw calls (budget ${BUDGET[device]}), ${frame.triangles} triangles, ${frame.geometries} geometries`);
  return ok;
}

const results = await Promise.all(['desktop', 'phone'].map(weigh));
await browser.close();
process.exit(results.every(Boolean) ? 0 : 1);
