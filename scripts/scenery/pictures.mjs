// The photos of the vegetables: make harvest.py, then  node scripts/scenery/pictures.mjs <folder of make.py>
// The models are far too rich for the game: they are lent to the page of the thumbnails and taken away afterwards.
import { cpSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { assets, openBrowser, openThumbs, sideBySide } from '../catalogue/game.mjs';

const shelf = join(assets, 'towncoded-3d-v1'), lent = join(shelf, 'ortaggi');
const VERSION = '-v2'; // the same as in apps/web/src/albumPictures.ts
const W = 480, H = 368;
cpSync(join(process.argv[2], 'ortaggi'), lent, { recursive: true });
const { server, url } = await openThumbs();
const browser = await openBrowser();
try {
  const ids = readdirSync(lent).filter((f) => f.endsWith('.glb')).map((f) => f.slice(0, -4));
  await sideBySide(ids, 3, async (id) => {
    const page = await browser.newPage({ viewport: { width: W * 2, height: H * 2 }, reducedMotion: 'reduce' });
    await page.goto(`${url}thumbs.html?item=glb:ortaggi/${id}&from=0,0.18,1`);
    await page.waitForFunction(() => window.thumbReady?.(), null, { timeout: 60000 });
    await page.evaluate(() => window.fitThumb());
    await page.waitForTimeout(400);
    // Taken twice as large, made small in the browser: soft edges, and WebP without another tool.
    const data = await page.evaluate(([w, h]) => {
      const from = document.querySelector('canvas');
      const to = Object.assign(document.createElement('canvas'), { width: w, height: h });
      const pen = to.getContext('2d');
      pen.imageSmoothingQuality = 'high';
      pen.drawImage(from, 0, 0, w, h);
      return to.toDataURL('image/webp', 0.9);
    }, [W, H]);
    writeFileSync(join(shelf, 'immagini-album', `${id}${VERSION}.webp`), Buffer.from(data.split(',')[1], 'base64'));
    await page.close();
  });
} finally {
  rmSync(lent, { recursive: true });
  await browser.close();
  await server.close();
}
process.exit(0);
