// Pictures and short videos of the mounts, frame by frame (works without a graphics card).
//   node scripts/mounts/film.mjs <out.jpg|out.mp4> kind=fox_celestial act=run view=side from=1 to=3 fps=30 size=960x640 [cols=6]
// .jpg: a sheet with `cols` moments side by side (or one picture with cols=1). .mp4 needs ffmpeg. PORT reuses a running vite.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const [out, ...rest] = process.argv.slice(2);
const o = Object.fromEntries(rest.map((a) => a.split(/=(.*)/s)));
const [width, height] = (o.size ?? '960x640').split('x').map(Number);
const fps = Number(o.fps ?? 30), from = Number(o.from ?? 1.5), to = Number(o.to ?? 4), cols = Number(o.cols ?? 6), rows = Number(o.rows ?? 1);
const video = out.endsWith('.mp4');
let port = process.env.PORT, server;
if (!port) {
  const { createServer } = await import('vite');
  port = 5200 + Math.floor(Math.random() * 300);
  server = await createServer({ root: join(dirname(fileURLToPath(import.meta.url)), '../../apps/web'), logLevel: 'error', server: { port, hmr: false }, cacheDir: join(tmpdir(), `vite-${port}`) });
  await server.listen();
}
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width, height } });
page.on('pageerror', (e) => console.log('page:', e.message));
page.on('console', (m) => m.type() === 'error' && console.log('console:', m.text().slice(0, 300)));
const query = new URLSearchParams({ film: '1', ...Object.fromEntries(Object.entries(o).filter(([k]) => !['fps', 'from', 'to', 'size', 'cols', 'rows'].includes(k))) });
await page.goto(`http://localhost:${port}/mounts.html?${query}`);
const dir = mkdtempSync(join(tmpdir(), 'film-'));
// The first frames load the models; then the clock starts.
for (let i = 0; i < 150; i++) {
  await page.evaluate(() => window.frame?.(0));
  if (await page.evaluate(() => window.ready)) break;
  await page.waitForTimeout(100);
}
await page.waitForTimeout(300);
const step = 1 / fps;
const shots = video ? Math.round((to - from) * fps) : cols * rows;
let t = 0, n = 0;
const until = async (goal) => {
  // The simulation always runs at an even pace, whatever is saved.
  const list = [];
  while (t < goal - 1e-6) list.push((t += step));
  await page.evaluate((times) => times.forEach((s) => window.frame(s)), list);
};
for (let i = 0; i < shots; i++) {
  await until(video ? from + i * step : from + ((to - from) * i) / Math.max(1, shots - 1));
  // Read back in the same task that drew it: much quicker than a screenshot of the page.
  const picture = await page.evaluate((s) => (window.frame(s), document.querySelector('canvas').toDataURL('image/jpeg', 0.94)), t);
  writeFileSync(join(dir, `${String(n++).padStart(4, '0')}.jpg`), Buffer.from(picture.split(',')[1], 'base64'));
}
await browser.close();
await server?.close();
mkdirSync(dirname(out), { recursive: true });
const r = video
  ? spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(fps), '-i', join(dir, '%04d.jpg'), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', '-movflags', '+faststart', out])
  : spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', join(dir, '%04d.jpg'), '-vf', `tile=${cols}x${rows}`, '-frames:v', '1', '-q:v', '3', out]);
if (r.status) console.log(String(r.stderr));
rmSync(dir, { recursive: true });
process.exit(0);
