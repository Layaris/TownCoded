// Looks for holes: triangles of a closed model that are turned the wrong way, so the game does not draw them. Each model is
// seen from three sides with its insides in magenta; the ones that show some are listed, the worst first, with a picture.
//   node scripts/catalogue/holes.mjs <folder> [text ...]     only the pictures whose name contains one of the texts
// What is open on purpose (a hat seen from below, a bag) shows a little magenta too: look at the pictures.
import { mkdirSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { join } from 'node:path';
import { fileOf, openBrowser, openGame, openThumbs, sideBySide } from './game.mjs';

const [folder, ...only] = process.argv.slice(2);
if (!folder) throw new Error('Where do the pictures go? node scripts/catalogue/holes.mjs <folder>');
mkdirSync(folder, { recursive: true });
const game = await openGame();
await game.server.close();
const thumbs = await openThumbs();
const SIDES = ['0.55,0.45,1', '-0.8,0.3,-1', '1,0.05,-0.2'];
/** Share of the drawn pixels that are magenta. */
function magenta() {
  const from = document.querySelector('canvas'), { width, height } = from;
  const pen = Object.assign(document.createElement('canvas'), { width, height }).getContext('2d', { willReadFrequently: true });
  pen.drawImage(from, 0, 0);
  const { data } = pen.getImageData(0, 0, width, height);
  let all = 0, bad = 0;
  for (let i = 0; i < data.length; i += 4) if (data[i + 3] > 200) { all++; if (data[i] > 245 && data[i + 1] < 12 && data[i + 2] > 245) bad++; }
  return all ? bad / all : 0;
}
const names = [...new Set(game.sections.flatMap((s) => s.entries).flatMap((e) => e.pics ?? []).filter((p) => !/^(page|asset|scene):/.test(p)))].filter((p) => !only.length || only.some((t) => p.includes(t)));
const jobs = names.flatMap((pic) => SIDES.map((from, side) => ({ pic, from, side })));
const browser = await openBrowser();
const pages = [], found = [], failed = [];
await sideBySide(jobs, Math.max(2, Math.min(12, cpus().length * 2)), async ({ pic, from, side }, worker) => {
  const page = (pages[worker] ??= await browser.newPage({ viewport: { width: 420, height: 420 }, reducedMotion: 'reduce' }));
  try {
    await page.goto(`${thumbs.url}thumbs.html?item=${encodeURIComponent(pic.replace(/^item:/, ''))}&from=${from}`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.thumbReady?.(), null, { timeout: 30_000 });
    await page.evaluate(() => { window.showHoles(); window.fitThumb(); });
    await page.waitForTimeout(400);
    const share = await page.evaluate(magenta);
    if (share < 0.0015) return;
    found.push([share, pic, side]);
    await page.screenshot({ path: join(folder, `${fileOf(pic).slice(0, -4)}-${side}.png`) });
  } catch (e) { failed.push(`${pic}: ${e.message.split('\n')[0]}`); }
});
await browser.close();
await thumbs.server.close();
found.sort((a, b) => b[0] - a[0]);
writeFileSync(join(folder, 'holes.txt'), found.map(([share, pic, side]) => `${(share * 100).toFixed(2)}% ${pic} ${side}`).join('\n'));
console.log(`${found.length} views with holes out of ${jobs.length}`);
if (failed.length) console.log(`FAILED\n  ${failed.join('\n  ')}`);
process.exit(0);
