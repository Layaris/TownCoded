// The painted views of the pages (shore of the fishing, garden, island of the first page, card of today), photographed from the game:
//   node scripts/pictures.mjs [folder] [name ...]     without a folder it writes into apps/web/public/assets
// A picture that changes needs a new number in its name (VERSION), here and where it is shown: /assets/* is cached for a year.
// `isola-paesaggio` and `oggi-*` need the game running: GAME=http://localhost:8787 (npm run build && npm run dev).
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { openBrowser, openThumbs, repo } from './catalogue/game.mjs';

const VERSION = { 'isola-paesaggio': 4, 'oggi-sakura': 3, 'oggi-matsuri': 3, 'oggi-momiji': 3, 'oggi-yuki': 3 }, shelf = join(repo, 'apps/web/public/assets/towncoded-3d-v1');
const PICTURES = { 'riva-giorno': [1600, 740], 'riva-notte': [1600, 740], 'orto-1': [1400, 495], 'orto-2': [1400, 495], 'orto-3': [1400, 495], 'isola-paesaggio': [1300, 988],
  'oggi-sakura': [480, 700], 'oggi-matsuri': [480, 700], 'oggi-momiji': [480, 700], 'oggi-yuki': [480, 700] };
const [first, ...rest] = process.argv.slice(2), into = first && !(first in PICTURES) ? first : null, wanted = into ? rest : process.argv.slice(2);
const browser = await openBrowser(), { server, url } = await openThumbs();
for (const [name, [width, height]] of Object.entries(PICTURES)) {
  if (wanted.length && !wanted.includes(name)) continue;
  const island = name === 'isola-paesaggio', today = name.startsWith('oggi-') && name.slice(5);
  if ((island || today) && !process.env.GAME) { console.log('skipped', name, '(GAME is not set)'); continue; }
  const page = await browser.newPage(island ? { viewport: { width: 1440, height: 900 }, deviceScaleFactor: width / 573 } : { viewport: today ? { width: width + 40, height: height + 140 } : { width, height } });
  page.on('pageerror', (e) => console.error(name, e.message));
  // The great tree at dusk between the red gate and the pagoda: the camera is put there by hand, nobody else is in the picture.
  if (today) await page.addInitScript(() => {
    const seen = window.__THREE_DEVTOOLS__ = new EventTarget();
    seen.addEventListener('observe', ({ detail: r }) => {
      if (!r.render || !r.shadowMap) return;
      const render = r.render.bind(r);
      setTimeout(() => { r.render = (scene, camera) => { if (scene.isScene && camera.isPerspectiveCamera) { camera.position.set(10, 1.6, 13); camera.lookAt(0.6, 4.1, 0); camera.updateMatrixWorld(true); scene.traverse((o) => { if (o.isSkinnedMesh) o.visible = false; }); } r.__render(scene, camera); }; r.__render ??= render; });
    });
  });
  if (today) await page.goto(`${process.env.GAME}/world/1?hour=18.9&season=${today}&weather=${today === 'yuki' ? 'snow' : 'clear'}`);
  else await page.goto(island ? `${process.env.GAME}/?hour=11&season=sakura&weather=clear` : `${url}thumbs.html?item=picture:${name}`, { waitUntil: 'load' });
  if (island) await page.addStyleTag({ content: '.landing-window, .landing-window * { border-radius: 0 !important }' });
  if (today) await page.addStyleTag({ content: '*:not(html):not(body):not(#root):not(canvas):not(:has(canvas)){visibility:hidden!important}canvas{visibility:visible!important}' });
  // The homes come last: until then their blocky draft stands there.
  await page.waitForTimeout(today ? 110000 : island ? 45000 : 9000);
  // The picture of the page itself, whatever the canvas keeps of its last frame.
  const shot = (await (island ? page.screenshot({ clip: await page.locator('.landing-window').boundingBox(), timeout: 120000 }) : page.screenshot(today ? { clip: { x: 20, y: 90, width, height }, timeout: 120000 } : {}))).toString('base64');
  const data = await page.evaluate(async (png) => {
    const image = Object.assign(new Image(), { src: `data:image/png;base64,${png}` });
    await image.decode();
    const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height });
    canvas.getContext('2d').drawImage(image, 0, 0);
    return canvas.toDataURL('image/webp', 0.77);
  }, shot);
  const folder = into ?? join(shelf, island || today ? 'brand' : 'attivita');
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, `${name}-v${VERSION[name] ?? 2}.webp`), Buffer.from(data.split(',')[1], 'base64'));
  console.log('ok', name, Math.round(data.length * 0.75 / 1024), 'KB');
  await page.close();
}
await browser.close();
await server.close();
process.exit(0);
