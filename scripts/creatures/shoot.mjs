// Pictures and films of the monsters, always in the same light and without a graphics card.
//   node scripts/creatures/shoot.mjs out.jpg foes=jelly,shark angle=.5 at=1 size=1600x800 [frames=6 step=.12 | moments=.5,1.2,2] [acts=idle:1,wind:.7,hit:.4]
// .jpg: one picture (or `frames` moments side by side). .mp4: `seconds` at `fps`. Everything else goes to foes.html. PORT reuses a running vite.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const [out, ...rest] = process.argv.slice(2);
const o = Object.fromEntries(rest.map((a) => a.split(/=(.*)/s)));
const [width, height] = (o.size ?? '1600x900').split('x').map(Number);
let port = process.env.PORT, server;
if (!port) {
  const { createServer } = await import('vite');
  port = 5500 + Math.floor(Math.random() * 300);
  server = await createServer({ root: join(dirname(fileURLToPath(import.meta.url)), '../../apps/web'), logLevel: 'error', server: { port, hmr: false }, cacheDir: join(tmpdir(), `vite-${port}`) });
  await server.listen();
}
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width, height } });
page.on('pageerror', (e) => console.log('page:', e.message));
page.on('console', (m) => m.type() === 'error' && console.log('console:', m.text().slice(0, 400)));
const own = ['moments', 'size', 'at', 'frames', 'step', 'seconds', 'fps', 'cols_out'];
await page.goto(`http://localhost:${port}/foes.html?${new URLSearchParams(Object.fromEntries(Object.entries(o).filter(([k]) => !own.includes(k))))}`);
for (let i = 0; i < 400; i++) {
  await page.evaluate(() => window.draw?.(0));
  if (await page.evaluate(() => window.set)) break;
  await page.waitForTimeout(100);
}
await page.waitForTimeout(400);
let t = 0;
const until = async (goal) => {
  const list = [];
  while (t < goal - 1e-6) list.push((t += 1 / 30));
  await page.evaluate((times) => times.forEach((s) => window.draw(s)), list);
};
const film = out.endsWith('.mp4'), fps = Number(o.fps ?? 30), at = Number(o.at ?? 0.5);
const moments = o.moments?.split(',').map(Number);
const frames = film ? Math.round(Number(o.seconds ?? 4) * fps) : Number(moments?.length ?? o.frames ?? 1), step = film ? 1 / fps : Number(o.step ?? 0.1);
const dir = mkdtempSync(join(tmpdir(), 'foes-'));
for (let i = 0; i < frames; i++) {
  await until(moments ? moments[i] : at + i * step);
  const picture = await page.evaluate((s) => (window.draw(s), document.querySelector('canvas').toDataURL('image/jpeg', 0.95)), t);
  writeFileSync(join(dir, `${String(i).padStart(4, '0')}.jpg`), Buffer.from(picture.split(',')[1], 'base64'));
}
await browser.close();
await server?.close();
mkdirSync(dirname(resolve(out)), { recursive: true });
const cols = Number(o.cols_out ?? frames), rows = Math.ceil(frames / cols);
const r = spawnSync('ffmpeg', film
  ? ['-y', '-loglevel', 'error', '-framerate', String(fps), '-i', join(dir, '%04d.jpg'), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '19', '-movflags', '+faststart', out]
  : ['-y', '-loglevel', 'error', '-i', join(dir, '%04d.jpg'), '-vf', `tile=${cols}x${rows}`, '-frames:v', '1', '-q:v', '2', out]);
if (r.status) console.log(String(r.stderr));
rmSync(dir, { recursive: true });
process.exit(0);
