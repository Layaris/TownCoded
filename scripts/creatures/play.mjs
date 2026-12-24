// A film (or some pictures) of the monsters while they really fight, against players made of numbers, by the rules of the game.
//   node scripts/creatures/play.mjs out.mp4 foes=shark,jelly party=2 seed=5 from=0 seconds=8 fps=24 size=960x540
//   node scripts/creatures/play.mjs out.jpg foes=orochi moments=2,5.5,9 cols_out=3
// Everything else goes to foes-play.html. PORT reuses a running vite.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const [out, ...rest] = process.argv.slice(2);
const o = Object.fromEntries(rest.map((a) => a.split(/=(.*)/s)));
const [width, height] = (o.size ?? '960x540').split('x').map(Number);
let port = process.env.PORT, server;
if (!port) {
  const { createServer } = await import('vite');
  port = 5500 + Math.floor(Math.random() * 300);
  server = await createServer({ root: join(dirname(fileURLToPath(import.meta.url)), '../../apps/web'), logLevel: 'error', server: { port, hmr: false }, cacheDir: join(tmpdir(), `vite-${port}`) });
  await server.listen();
}
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width, height } });
page.setDefaultTimeout(180_000);
page.on('pageerror', (e) => console.log('page:', e.message.slice(0, 300)));
page.on('console', (m) => m.type() === 'error' && !/WebSocket|404|Failed to load/.test(m.text()) && console.log('console:', m.text().slice(0, 300)));
await page.addInitScript(() => localStorage.setItem('tc_quality', 'high'));
const own = ['size', 'from', 'seconds', 'fps', 'moments', 'cols_out'];
await page.goto(`http://localhost:${port}/foes-play.html?clock=stop&${new URLSearchParams(Object.fromEntries(Object.entries(o).filter(([k]) => !own.includes(k))))}`);
// The room and its people arrive while the clock stands still.
for (let i = 0; i < 300; i++) {
  await page.evaluate(() => window.draw?.(0.001));
  if (await page.evaluate(() => window.ready)) break;
  await page.waitForTimeout(150);
}
await page.waitForLoadState('networkidle').catch(() => {});
await page.waitForTimeout(800);
const film = out.endsWith('.mp4'), fps = Number(o.fps ?? 24), from = Number(o.from ?? 0);
const times = film ? Array.from({ length: Math.round(Number(o.seconds ?? 8) * fps) }, (_, i) => from + i / fps) : (o.moments ?? '2').split(',').map(Number);
const dir = mkdtempSync(join(tmpdir(), 'play-'));
let t = 0;
for (const [i, at] of times.entries()) {
  // Drawn or not, bodies need their small steps to get where they are going.
  const small = [];
  while (at - t > 0.06) small.push((t += 0.05));
  t = at;
  const picture = await page.evaluate(async ([list, s]) => {
    const canvas = document.querySelector('canvas'), gl = canvas.getContext('webgl2');
    // Steps in between are thought and not seen: a tiny picture costs nothing.
    if (list.length) gl.enable(gl.RASTERIZER_DISCARD);
    // Who enters is put in the scene by React, between a step and the next.
    const breath = () => new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); });
    for (const x of list) {
      window.draw(x);
      await breath();
      await breath();
    }
    if (list.length) gl.disable(gl.RASTERIZER_DISCARD);
    window.draw(s);
    return canvas.toDataURL('image/jpeg', 0.93);
  }, [small, at]);
  writeFileSync(join(dir, `${String(i).padStart(4, '0')}.jpg`), Buffer.from(picture.split(',')[1], 'base64'));
}
await browser.close();
await server?.close();
mkdirSync(dirname(resolve(out)), { recursive: true });
const cols = Number(o.cols_out ?? times.length), rows = Math.ceil(times.length / cols);
const r = spawnSync('ffmpeg', film
  ? ['-y', '-loglevel', 'error', '-framerate', String(fps), '-i', join(dir, '%04d.jpg'), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', '-movflags', '+faststart', out]
  : ['-y', '-loglevel', 'error', '-i', join(dir, '%04d.jpg'), '-vf', `tile=${cols}x${rows}`, '-frames:v', '1', '-q:v', '2', out]);
if (r.status) console.log(String(r.stderr));
rmSync(dir, { recursive: true });
process.exit(0);
