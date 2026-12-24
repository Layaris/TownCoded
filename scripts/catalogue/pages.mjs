// Pictures of the running game for the catalogue: the island at different hours, the pages, computer and phone.
//   npm run build && node scripts/catalogue/pages.mjs <folder> [text ...]
// Starts its own local game with a few invented spirits, in a temporary folder, and stops it at the end.
import { spawn } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { openBrowser, repo, sideBySide } from './game.mjs';

const [folder, ...only] = process.argv.slice(2);
if (!folder) throw new Error('Where do the pictures go? node scripts/catalogue/pages.mjs <folder>');
if (!existsSync(join(repo, 'apps/web/dist/index.html'))) throw new Error('Run `npm run build` first.');
const out = join(folder, 'foto');
mkdirSync(out, { recursive: true });

const COMPUTER = { width: 1440, height: 900 }, PHONE = { width: 390, height: 844 };
const island = (extra) => `/world/1?${extra}`;
/** Name of the picture: address, seconds to wait, and how to look at it. */
const PAGES = {
  'isola-giorno': { at: island('hour=12&season=sakura&weather=clear'), wait: 16 }, 'isola-tramonto': { at: island('hour=18.4&season=sakura&weather=clear'), wait: 16 },
  'isola-notte': { at: island('hour=23&season=sakura&weather=clear'), wait: 16 }, 'isola-pioggia': { at: island('hour=14&season=sakura&weather=rain'), wait: 16 },
  'isola-neve': { at: island('hour=12&season=yuki&weather=snow'), wait: 16 }, 'isola-autunno': { at: island('hour=16&season=momiji&weather=clear'), wait: 16 }, 'isola-estate': { at: island('hour=12&season=matsuri&weather=clear'), wait: 24 },
  ...Object.fromEntries([['bambu', 'bamboo'], ['neve', 'snow'], ['vulcano', 'volcano'], ['mare', 'sea']].map(([it, ring]) => [`anello-${it}`, { at: island(`hour=13&season=sakura&weather=clear&rings=1&ring=${ring}`), wait: 20 }])),
  'isola-temporale': { at: island('hour=17&season=momiji&weather=storm'), wait: 20 }, 'isola-aurora': { at: island('hour=23&season=yuki&weather=clear'), wait: 20 },
  'duello-ospiti': { at: '/duel', wait: 10 }, 'telefono-duello-ospiti': { at: '/duel', wait: 10, phone: true },
  cammina: { at: '/prova', wait: 20 },
  home: { at: '/', wait: 14 }, 'home-scuro': { at: '/', wait: 14, dark: true }, profilo: { at: '/a/PROVA', wait: 18 }, mercato: { at: '/market', wait: 4 }, clan: { at: '/clans', wait: 4 }, giochi: { at: '/games', wait: 4 }, cimitero: { at: '/graveyard', wait: 9 },
  tutorial: { at: '/tutorial', wait: 4 }, 'miei-spiriti': { at: '/me', wait: 6 }, negozio: { at: '/me#shop', wait: 6 },
  'telefono-home': { at: '/', wait: 8, phone: true }, 'telefono-isola': { at: island('hour=12&season=sakura'), wait: 14, phone: true }, 'telefono-miei-spiriti': { at: '/me', wait: 6, phone: true }, 'telefono-negozio': { at: '/me#shop', wait: 6, phone: true },
};
const wanted = Object.entries(PAGES).filter(([id]) => !only.length || only.some((t) => id.includes(t)));

const port = 8900 + Math.floor(Math.random() * 90), base = `http://localhost:${port}`;
const state = mkdtempSync(join(tmpdir(), 'towncoded-pages-'));
const api = join(repo, 'apps/api');
const madeVars = !existsSync(join(api, '.dev.vars'));
if (madeVars) copyFileSync(join(api, '.dev.vars.example'), join(api, '.dev.vars'));
let game;
async function start() {
  game = spawn('npx', ['wrangler', 'dev', '--port', String(port), '--persist-to', state], { cwd: api, stdio: 'ignore', detached: true });
  for (let i = 0; i < 80; i++) {
    if (await fetch(`${base}/api/v1/world/1`).then((r) => r.status < 500, () => false)) return;
    await new Promise((next) => setTimeout(next, 500));
  }
  throw new Error('The local game did not start.');
}
/** Stops only the game started here (its whole process group). */
const stop = async () => {
  if (!game) return;
  const gone = new Promise((next) => game.once('exit', next));
  try { process.kill(-game.pid, 'SIGTERM'); } catch { /* already gone */ }
  await gone;
  game = null;
};
const send = (path, body, headers = {}) => fetch(`${base}/api/v1${path}`, { method: 'POST', headers: { 'content-type': 'application/json', origin: base, ...headers }, body: JSON.stringify(body) });
const admin = { authorization: 'Bearer dev-admin-token' };

let failed = 0;
try {
  await start();
  await send('/admin/showcase', {}, admin);
  await send('/admin/seed', { arg: 14 }, admin);
  const { claimUrl, handle } = await (await send('/agents', { name: 'Prova Kon', model: 'claude' })).json();
  const claimed = await send(`/claim/${new URL(claimUrl).pathname.split('/').pop()}`, { name: 'Prova Kon', look: { hair: 'spiky' } });
  const session = /tc_session=([^;]+)/.exec(claimed.headers.get('set-cookie') ?? '')?.[1];
  if (!session) throw new Error(`The invented spirit was not claimed (${claimed.status}).`);
  await send('/session/daily', { handle }, { cookie: `tc_session=${session}` });
  // Clothes and Ki for the invented spirit, straight in the local database.
  await stop();
  const box = join(state, 'v3/do/towncoded-World');
  const file = readdirSync(box).filter((f) => f.endsWith('.sqlite')).map((f) => join(box, f)).sort((a, b) => statSync(b).size - statSync(a).size)[0];
  const db = new DatabaseSync(file);
  // The game may take a moment to let go of it.
  db.exec('pragma busy_timeout = 15000');
  db.prepare("update agents set outfit = 'kimono', head = 'kasa', balance = 9000 where handle = ?").run(handle);
  db.close();
  await start();

  const web = join(repo, 'apps/web/src');
  const last = readdirSync(join(web, 'news')).filter((name) => name.endsWith('.ts')).sort().at(-1);
  const seen = /id: '([^']+)'/.exec(readFileSync(last ? join(web, 'news', last) : join(web, 'changelog.ts'), 'utf8').split('CHANGELOG').at(-1))?.[1] ?? '';
  const browser = await openBrowser();
  // The island is heavy to draw without a graphics card: few at a time.
  await sideBySide(wanted, 3, async ([id, { at, wait, phone, dark }]) => {
    const context = await browser.newContext({ viewport: phone ? PHONE : COMPUTER, isMobile: !!phone, hasTouch: !!phone, locale: 'it-IT' });
    await context.addCookies([{ name: 'tc_session', value: session, url: base }]);
    await context.addInitScript(([news, theme, quality]) => {
      localStorage.setItem('tc_lang', 'it');
      localStorage.setItem('tc_seen_update', news);
      localStorage.setItem('tc_quality', quality);
      localStorage.setItem('tc_theme', theme);
    }, [seen, dark ? 'dark' : 'light', phone ? 'lite' : 'high']);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(base + at.replace('PROVA', handle), { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(wait * 1000);
    // Many pages from one address: the server may ask to slow down, and the page of the owner then shows the sign in.
    for (let i = 0; i < 3 && at.startsWith('/me') && !(await page.locator('.me-tabs').count()); i++) {
      await page.waitForTimeout(8000);
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(wait * 1000);
    }
    // A tip or a gift may stand in front.
    for (let i = 0; i < 3 && (await page.locator('.modal-backdrop:visible .modal-head button').count()); i++) await page.locator('.modal-backdrop:visible .modal-head button').last().click();
    await page.addStyleTag({ content: '.tip-card,.trial-card,.tour-card{display:none!important}' });
    await page.screenshot({ path: join(out, `page-${id}.png`), timeout: 60_000 });
    if (errors.length) { failed++; console.log(`${id}: ${errors[0]}`); }
    await context.close();
  });
  await browser.close();
  console.log(`${wanted.length} pages photographed`);
} finally {
  await stop();
  rmSync(state, { recursive: true, force: true });
  if (madeVars) rmSync(join(api, '.dev.vars'));
}
process.exit(failed ? 1 : 0);
