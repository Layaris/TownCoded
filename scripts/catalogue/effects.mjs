// Photographs the special moves made by a player and the change of a full energy, from the page /effects.html (its clock is stopped).
//   node scripts/catalogue/effects.mjs <folder>
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { openBrowser, openThumbs } from './game.mjs';

const [folder] = process.argv.slice(2);
if (!folder) throw new Error('Where do the pictures go? node scripts/catalogue/effects.mjs <folder>');
mkdirSync(folder, { recursive: true });
/** name: [address, second of the picture] */
const SHOTS = {
  'idee-supermossa-sfera': ['move=orb.0.sun', 0.58], 'idee-supermossa-pioggia': ['move=rain.4.sun', 0.95], 'idee-supermossa-raggio': ['move=ray.2.sun', 0.68], 'idee-supermossa-onda': ['move=wave.2.sun', 0.62],
  'idee-trasformazione-1': ['changed=1&aura=aura_golden', 2], 'idee-trasformazione-2': ['changed=1&aura=aura_abyss', 2],
};
const { server, url } = await openThumbs('effects.html');
const browser = await openBrowser();
for (const [name, [query, second]] of Object.entries(SHOTS)) {
  const page = await browser.newPage({ viewport: { width: 960, height: 630 } });
  await page.goto(`${url}effects.html?${query}`);
  await page.waitForFunction(() => window.draw && (window.draw(0), window.set), null, { timeout: 90000, polling: 200 });
  // Files and shaders arrive after the first picture; then the instants one after the other, as the game would draw them.
  for (let i = 0; i < 10; i++) { await page.evaluate(() => window.draw(0)); await page.waitForTimeout(300); }
  await page.evaluate((end) => { for (let t = 0; t <= end; t += 1 / 40) window.draw(t); window.draw(end); }, second);
  await page.screenshot({ path: join(folder, `${name}.jpg`), type: 'jpeg', quality: 88 });
  await page.close();
}
await browser.close();
await server.close();
console.log(`${Object.keys(SHOTS).length} effects photographed`);
