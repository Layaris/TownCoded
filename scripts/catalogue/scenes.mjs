// Photos of what happens only while playing (duels, abilities, games, masters, the pagoda), taken on the trial island: no server and no second player needed.
//   node scripts/catalogue/scenes.mjs <folder of the photos> [text ...]
// The page is served module by module: the script speaks to the same modules as the game, as if the server had said it.
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { openBrowser, openGame, sideBySide } from './game.mjs';
import { SCENES } from './scenarios.mjs';

const [folder, ...only] = process.argv.slice(2);
if (!folder) throw new Error('Where do the photos go? node scripts/catalogue/scenes.mjs <folder>');
if (!existsSync(folder)) mkdirSync(folder, { recursive: true });
const { server, port } = await openGame();
const jobs = Object.entries(SCENES).filter(([id]) => !only.length || only.some((t) => id.includes(t)));
const wide = Math.min(jobs.length, Number(process.env.WIDE ?? 3));
// A browser each: without a graphics card one browser draws all its pages on one core.
const browsers = await Promise.all(Array.from({ length: wide }, openBrowser));
const failed = [], started = Date.now();
await sideBySide(jobs, wide, async ([id, { at = '/prova', wait = 9, size = [900, 560], patch, cam, master, run, shots }], worker) => {
  const context = await browsers[worker].newContext({ viewport: { width: size[0], height: size[1] }, locale: 'it-IT' });
  await context.addInitScript(() => {
    localStorage.setItem('tc_lang', 'it');
    localStorage.setItem('tc_quality', 'high');
  });
  const page = await context.newPage();
  page.setDefaultTimeout(120_000);
  // A different island: snow on the ground, a ring, the statue of a champion.
  if (patch) await page.route('**/pages/trialWorld.ts*', async (route) => {
    const reply = await route.fetch();
    const body = (await reply.text()).replace('export function trialWorld(', 'function plainWorld(');
    await route.fulfill({ response: reply, body: `${body}\nexport function trialWorld(...all) { const world = plainWorld(...all); (${patch})(world); return world; }` });
  });
  // The hand on the camera (the page makes one at each drawing and keeps the first), and the master where he usually is not.
  await page.route('**/three/walkGround.ts*', async (route) => {
    const reply = await route.fetch();
    let body = (await reply.text()).replace('export const newSteering =', 'export const newSteering = (...all) => { const made = plainSteering(...all); (window.steers ??= []).push(made); return made; };\nconst plainSteering =');
    if (master) body = body.replace('export const hasMaster =', 'export const hasMaster = () => true;\nconst plainMaster =');
    await route.fulfill({ response: reply, body });
  });
  try {
    await page.goto(`http://localhost:${port}${at}`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('canvas');
    // Only the scene: no cards, buttons or bars.
    await page.addStyleTag({ content: '.world-canvas [class*=label],.walk-hud,.trial-card,.tour-card,.top-bar,header,nav,.chat-dock,.news-pop{visibility:hidden!important}*{transition:none!important}' });
    await page.waitForTimeout(wait * 1000);
    if (cam) await page.evaluate((view) => window.steers.forEach((s) => Object.assign(s, view, { looked: Infinity })), cam);
    if (run) await page.evaluate(run[0], run[1]);
    for (const [name, moment, pause = 3000] of shots) {
      if (moment) await page.evaluate(moment[0], moment[1]);
      else await page.waitForTimeout(pause);
      await page.screenshot({ path: join(folder, `${name}.jpg`), type: 'jpeg', quality: 90 });
    }
  } catch (e) {
    failed.push(`${id}: ${e.message.split('\n')[0]}`);
  }
  await context.close();
});
await Promise.all(browsers.map((b) => b.close()));
await server.close();
console.log(`${jobs.length - failed.length} of ${jobs.length} scenes in ${Math.round((Date.now() - started) / 1000)} s`);
if (failed.length) console.log(`FAILED\n  ${failed.join('\n  ')}`);
process.exit(failed.length ? 1 : 0);
