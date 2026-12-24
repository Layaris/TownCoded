// A walk around the trial island: the same places every time, seen as a player on foot sees them. For whoever looks for what is still ugly.
//   PORT=5333 node scripts/catalogue/tour.mjs <out.jpg> [query of the island, as "season=yuki&hour=22"] [x,z,yaw[,pitch,distance,y] ...]
// `yaw` is the side the camera stands on. PORT reuses a running vite; one browser, all the places one after the other on a contact sheet.
import { createServer } from 'vite';
import { writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openBrowser, web } from './game.mjs';

const [out, query = 'season=sakura&hour=11&weather=clear', ...own] = process.argv.slice(2);
if (!out) throw new Error('Where does the sheet go? node scripts/catalogue/tour.mjs out.jpg [query] [x,z,yaw ...]');
const SPOTS = own.length ? own.map((s) => s.split(',').map(Number)) : [[0, 9.5, 0], [6, 0, 1.6], [-6, 4, -1.2], [0, -7, 3.1], [11, 6, 0.9], [-11, -4, -1.9], [9, -11, 2.4], [-9, 12, -0.6], [16, 0, -1.6]];
const [w, h] = (process.env.SIZE ?? '800x500').split('x').map(Number), cols = Number(process.env.COLS ?? 3);
let port = process.env.PORT, server;
if (!port) {
  port = 5500 + Math.floor(Math.random() * 400);
  server = await createServer({ root: web, logLevel: 'error', server: { port, hmr: false, watch: null }, cacheDir: join(tmpdir(), 'towncoded-catalogue-vite') });
  await server.listen();
}
const browser = await openBrowser(), page = await browser.newPage({ viewport: { width: w, height: h }, locale: 'it-IT' });
page.setDefaultTimeout(120_000);
await page.addInitScript((q) => {
  localStorage.setItem('tc_lang', 'it');
  localStorage.setItem('tc_quality', q);
}, process.env.QUALITY ?? 'high');
await page.route('**/three/walkGround.ts*', async (route) => {
  const reply = await route.fetch();
  await route.fulfill({ response: reply, body: (await reply.text()).replace('export const newSteering =', 'export const newSteering = (...all) => { const made = plainSteering(...all); (window.steers ??= []).push(made); return made; };\nconst plainSteering =') });
});
await page.goto(`http://localhost:${port}/prova?${query}`, { waitUntil: 'domcontentloaded' });
await page.waitForSelector('canvas');
await page.addStyleTag({ content: '.world-canvas [class*=label],.walk-hud,.trial-card,.tour-card,.top-bar,header,nav,.chat-dock,.news-pop{visibility:hidden!important}*{transition:none!important}' });
// Everything has arrived, and has been drawn once.
await page.waitForTimeout(6000);
await page.waitForLoadState('networkidle', { timeout: 60_000 }).catch(() => {});
await page.waitForTimeout(Number(process.env.WAIT ?? 8) * 1000);
const shots = [];
for (const [x, z, yaw, pitch = 0.16, distance = 6, y] of SPOTS) {
  await page.evaluate(async ([x, z, yaw, pitch, distance, y]) => {
    const { walkers } = await import('/src/three/walkers.ts'), b = walkers.get('trial-you');
    Object.assign(b, { x, z, yaw: yaw + Math.PI, ...(y == null ? {} : { y, vy: 0 }) });
    window.steers.forEach((s) => Object.assign(s, { yaw, pitch, distance, looked: Infinity }));
  }, [x, z, yaw, pitch, distance, y]);
  await page.waitForTimeout(Number(process.env.PAUSE ?? 3500));
  shots.push((await page.screenshot({ type: 'jpeg', quality: 92 })).toString('base64'));
}
const sheet = await browser.newPage({ viewport: { width: w * cols, height: h * Math.ceil(shots.length / cols) } });
await sheet.setContent(`<body style="margin:0;display:grid;grid-template-columns:repeat(${cols},${w}px)">${shots.map((s) => `<img style="width:${w}px;height:${h}px" src="data:image/jpeg;base64,${s}">`).join('')}`);
await sheet.waitForTimeout(500);
writeFileSync(out, await sheet.screenshot({ type: 'jpeg', quality: 90 }));
await browser.close();
await server?.close();
process.exit(0);
