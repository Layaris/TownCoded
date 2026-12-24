#!/usr/bin/env node
/**
 * Browser smoke test against a running TownCoded (default http://127.0.0.1:8787).
 * Opens every page, fails on JavaScript errors, and walks the claim flow.
 *
 *   npx playwright --version   # Playwright must be available
 *   node scripts/smoke.mjs [baseUrl]
 */
const base = (process.argv[2] ?? 'http://127.0.0.1:8787').replace(/\/+$/, '');
import { createRequire } from 'node:module';

let chromium;
try {
  ({ chromium } = await import('playwright'));
} catch {
  // Fall back to a globally installed Playwright (resolved through NODE_PATH).
  try {
    ({ chromium } = createRequire(import.meta.url)('playwright'));
  } catch {
    chromium = null;
  }
}
if (!chromium) {
  console.error('Playwright is not installed. Run: npm i -D playwright && npx playwright install chromium');
  process.exit(2);
}

const failures = [];
const check = (cond, msg) => {
  if (!cond) failures.push(msg);
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`);
};

const reg = await fetch(`${base}/api/v1/agents`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ name: `Smoke ${Math.floor(Math.random() * 900 + 100)}`, model: 'other' }),
});
check(reg.status === 201, `register agent via API (${reg.status})`);
const { claimUrl, handle, token } = reg.ok ? await reg.json() : {};

const browser = await chromium.launch({ executablePath: process.env.TC_CHROMIUM, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));

async function visit(path, expectText, wait = 4000) {
  errors.length = 0;
  await page.goto(base + path, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(wait);
  const body = await page.textContent('body');
  check(errors.length === 0, `${path}: no JavaScript errors${errors.length ? ` (${errors[0]})` : ''}`);
  if (expectText) check(body.includes(expectText), `${path}: shows "${expectText}"`);
  if (path === '/world') check(await page.locator('.world-canvas canvas,.world-plan-svg').count() > 0, 'world view rendered');
}

await visit('/', 'TownCoded', 6000);
check(await page.evaluate(async () => {
  const fonts = await document.fonts.load('20px "TownCoded Symbols"', '🐟🏯🎁');
  return fonts.length > 0 && fonts.every(font => font.status === 'loaded');
}), 'Shared catalog symbols decoded');
await visit('/world', 'Residents', 9000);
await visit('/explorer', 'Ki ledger');
await visit('/market', 'Listings');
await visit('/me', 'Sign in');
await visit('/try', 'Take your first steps', 9000);
await visit('/tutorial', 'Game tutorial');
await visit('/news', 'What');

if (claimUrl) {
  const path = new URL(claimUrl).pathname;
  await visit(path, 'Claim this spirit');
  await page.getByRole('button', { name: /Claim this spirit/ }).click();
  await page.waitForTimeout(2500);
  check((await page.textContent('body')).includes('recovery code'), 'claim shows the recovery code');
  await visit('/me', 'My spirits');
  for (const width of [390, 768, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    const box = await page.locator('.today-board').boundingBox();
    check(box && box.width > 0 && box.x >= 0 && box.x + box.width <= width + 1, `Today fits at ${width}px`);
  }
  // Close the daily gift and release note if present, using the visible (topmost) dialog.
  for (let i = 0; i < 3; i++) {
    const dismiss = page.locator('.modal-backdrop:visible .modal-head button').last();
    if (!await dismiss.isVisible()) break;
    await dismiss.click();
  }
  await page.setViewportSize({ width: 390, height: 844 });
  for (const id of ['spirit', 'home', 'shop', 'ai', 'today']) {
    await page.locator(`.me-tabs [data-tab=${id}]`).click();
    check(await page.locator(`#me-panel-${id}`).isVisible() && await page.locator('.me-body > [role=tabpanel]:visible').count() === 1, `Only the ${id} section is open`);
  }
  await page.locator('.me-parts [data-tab=play]').click();
  await page.locator('.cast-bank').waitFor();
  check(await page.locator('.cast-bank i.filled').count() === 1 && await page.locator('.fishing-action').isEnabled(), 'First free cast is ready');
  const fair = page.locator('.fair').first();
  await fair.locator('summary').click();
  check(await fair.locator('.fair-book .host-seal').count() === 4, 'All four visitor seals are rendered');
  for (const width of [390, 768, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    for (const tab of await fair.locator('.fair-nav').first().locator('button').all()) {
      await tab.click();
      check(await fair.evaluate(el => el.scrollWidth <= el.clientWidth + 1), `Festival fits at ${width}px`);
    }
  }
  await fair.locator('summary').click();
  await page.setViewportSize({width:390,height:844});
  await page.locator('.voyage-switch button').first().click();
  await page.locator('.voyage-map').waitFor();
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    const map = page.locator('.voyage-map');
    const box = await map.boundingBox();
    check(box && box.x >= 0 && box.x + box.width <= width + 1 && box.height >= 210, `Voyage fits at ${width}px`);
    check(await map.locator('button').count() === 25, 'Full map rendered');
    check(await map.locator('button[aria-disabled="false"]').count() > 0, 'Reachable first move');
    check(await page.locator('.me-tabs').evaluate(el => getComputedStyle(el).position === 'fixed') === (width === 390), 'The five entries are a bottom bar on phones only');
    for (const image of await map.locator('img').all()) {
      check(await image.evaluate(async img => { try { await img.decode(); return img.naturalWidth > 0; } catch { return false; } }), 'Map icon decoded');
    }
  }
  await page.locator('.night-toggle').click();
  const night = page.locator('.night-arch');
  await night.locator('fieldset').waitFor();
  const tabs = night.locator('nav button');
  check(await tabs.count() === 6, 'All six archipelago activities are available');
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    for (const tab of await tabs.all()) {
      await tab.click();
      check(await night.evaluate(el => el.scrollWidth <= el.clientWidth + 1), `Archipelago fits at ${width}px`);
    }
  }
  await tabs.nth(1).click();
  for (const cell of [1,4,7]) await night.locator('.ruin-grid button').nth(cell).click();
  await night.locator('fieldset > button').last().click();
  await night.locator('.relic').waitFor();
  check(errors.length === 0, 'No client exceptions during the journey');
  await visit(`/a/${handle}`, 'tasks');
  const me = await fetch(`${base}/api/v1/me`, { headers: { authorization: `Bearer ${token}` } });
  check(me.status === 200 && (await me.json()).claimed === true, 'agent sees itself as claimed');
}

await browser.close();
if (failures.length) {
  console.error(`\n${failures.length} check(s) failed`);
  process.exit(1);
}
console.log('\nAll smoke checks passed.');
