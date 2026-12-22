// Photographs every model of the list on a clear background, one PNG each.
//   node scripts/catalogue/shoot.mjs <folder> [text ...]     only the pictures whose name contains one of the texts
import { mkdirSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { join } from 'node:path';
import { fileOf, openBrowser, openGame, openThumbs, sideBySide } from './game.mjs';

const [folder, ...only] = process.argv.slice(2);
if (!folder) throw new Error('Where do the pictures go? node scripts/catalogue/shoot.mjs <folder>');
const out = join(folder, 'foto');
mkdirSync(out, { recursive: true });
const game = await openGame();
const { sections, left } = game;
await game.server.close();
const thumbs = await openThumbs();
if (left.length) console.log(`GLB files nobody listed (add them to list.mjs):\n  ${left.join('\n  ')}`);

/** The picture without the empty border, on a square of 420 pixels. Null when it is empty. */
function trimmed() {
  const from = document.querySelector('canvas'), { width, height } = from;
  const copy = Object.assign(document.createElement('canvas'), { width, height });
  const pen = copy.getContext('2d', { willReadFrequently: true });
  pen.drawImage(from, 0, 0);
  const { data } = pen.getImageData(0, 0, width, height);
  let left = width, right = 0, top = height, bottom = 0;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (data[(y * width + x) * 4 + 3] > 10) {
    left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y);
  }
  if (right <= left) return null;
  const side = Math.max(right - left, bottom - top) * 1.06, k = 420 / side;
  const square = Object.assign(document.createElement('canvas'), { width: 420, height: 420 });
  const w = right - left, h = bottom - top;
  const brush = square.getContext('2d');
  brush.imageSmoothingQuality = 'high';
  brush.drawImage(copy, left, top, w, h, (420 - w * k) / 2, (420 - h * k) / 2, w * k, h * k);
  return square.toDataURL('image/png');
}

const pics = new Set(sections.flatMap((s) => s.entries).flatMap((e) => e.pics ?? []).filter((p) => !/^(page|asset|scene):/.test(p)));
const jobs = [...pics].filter((p) => !only.length || only.some((t) => p.includes(t)));
const browser = await openBrowser();
const failed = [], pages = [];
const started = Date.now();
await sideBySide(jobs, Math.max(2, Math.min(12, cpus().length * 2)), async (pic, worker) => {
  // Without motion a model is there at once, at its full size.
  const page = (pages[worker] ??= await browser.newPage({ viewport: { width: 640, height: 640 }, reducedMotion: 'reduce' }));
  let error = '';
  const note = (e) => (error ||= e.message);
  page.on('pageerror', note);
  try {
    const id = pic.replace(/^item:/, '');
    await page.goto(`${thumbs.url}thumbs.html?item=${encodeURIComponent(id)}`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.thumbReady?.(), null, { timeout: 30_000 });
    await page.evaluate(() => window.fitThumb());
    // Mounts and effects move their bones after the first frame.
    await page.waitForTimeout(350);
    await page.evaluate(() => window.fitThumb());
    await page.waitForTimeout(150);
    const cut = await page.evaluate(trimmed);
    if (!cut) throw new Error('nothing to see');
    writeFileSync(join(out, fileOf(pic)), Buffer.from(cut.split(',')[1], 'base64'));
  } catch (e) {
    error ||= e.message.split('\n')[0];
  }
  page.off('pageerror', note);
  if (error) failed.push(`${pic}: ${error}`);
});
await browser.close();
await thumbs.server.close();
console.log(`${jobs.length - failed.length} of ${jobs.length} pictures in ${Math.round((Date.now() - started) / 1000)} s`);
if (failed.length) console.log(`FAILED\n  ${failed.join('\n  ')}`);
process.exit(failed.length ? 1 : 0);
