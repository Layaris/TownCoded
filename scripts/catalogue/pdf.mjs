// Lays out the numbered PDF from the pictures already taken.
//   node scripts/catalogue/pdf.mjs <folder> <folder with the photos of the scenes> [--draft]
// Writes <folder>/towncoded-catalogo.pdf and elenco.json (number → what it is and where it lives, for who has to redo it).
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { assets, fileOf, openBrowser, openGame, repo, sideBySide } from './game.mjs';
import { dateOf } from './list.mjs';

const draft = process.argv.includes('--draft');
const [folder, scenes] = process.argv.slice(2).filter((a) => a !== '--draft').map((a) => resolve(a));
if (!folder || !scenes) throw new Error('node scripts/catalogue/pdf.mjs <folder> <folder of the scenes> [--draft]');
const { server, sections } = await openGame();
await server.close();

const missing = [], old = [];
const fileFor = (pic) => {
  const [kind, name] = [pic.slice(0, pic.indexOf(':')), pic.slice(pic.indexOf(':') + 1)];
  const file = kind === 'asset' ? join(assets, name) : kind === 'scene' ? join(scenes, name) : join(folder, 'foto', fileOf(pic));
  if (!existsSync(file)) return void missing.push(pic);
  return file;
};
/** Photos are taken a little before the work is merged. */
const SLACK = 3 * 3600_000;
/** When the code of what a photo shows changed last. */
const changed = (files) => Number(spawnSync('git', ['log', '-1', '--format=%ct', '--', ...files], { cwd: repo, encoding: 'utf8' }).stdout.trim() || 0) * 1000;

// Big photos would make a file too heavy to send: smaller copies, as JPEG when nothing shows through.
const small = join(folder, 'pdf-tmp');
mkdirSync(small, { recursive: true });
const browser = await openBrowser();
const page = await browser.newPage();
await page.goto(pathToFileURL(join(folder, 'foto')).href).catch(() => {});
const CARD = '0xf8f2e6';
const jobs = [];
/** Asks for a smaller copy, laid on the colour of the card, and says where it will be. */
function light(file, wide) {
  if (file.endsWith('.svg')) return file;
  const photo = /\.(jpe?g)$/.test(file) || /page-/.test(file);
  const to = join(small, `${jobs.length}.jpg`);
  const width = photo ? (wide ? 900 : 620) : 340;
  const paint = photo ? `scale='min(${width},iw)':-2` : `[0]scale='min(${width},iw)':-2,split[a][b];[a]drawbox=c=${CARD}:t=fill:replace=1[c];[c][b]overlay`;
  jobs.push(['-i', file, photo ? '-vf' : '-filter_complex', paint, '-q:v', '3', '-frames:v', '1', to]);
  return to;
}
const shrink = (args) => new Promise((next, stop) => spawn('ffmpeg', ['-y', '-loglevel', 'error', ...args], { stdio: 'inherit' }).on('exit', (code) => (code ? stop(new Error(`ffmpeg: ${args[1]}`)) : next())));

const text = (s = '') => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const span = (e) => (e.wide ? 2 : e.pics.length > 1 && !e.pics.every((p) => /^(familiar|legend|asset|tank):/.test(p)) ? 2 : 1);
let body = '';
for (const s of sections) {
  body += `<section class="${s.sound ? 'sounds' : ''}"><h2>${text(s.title)}</h2>${s.about ? `<p class="about">${text(s.about)}</p>` : ''}`;
  if (s.sound) {
    for (const group of [...new Set(s.entries.map((e) => e.group))]) {
      body += `<div class="group"><h3>${text(group)}</h3>`;
      for (const e of s.entries.filter((x) => x.group === group)) body += `<div class="sound"><b>${e.n}</b><span>${text(e.it)}</span></div>`;
      body += '</div>';
    }
  } else {
    body += '<div class="grid">';
    for (const e of s.entries) {
      const files = [];
      for (const p of e.pics) {
        const file = fileFor(p);
        if (!file) continue;
        if (e.from && p.startsWith('scene:') && dateOf(file) + SLACK < changed(e.from)) old.push(`${e.n} ${e.it}: ${p.slice(6)}`);
        files.push([light(file, span(e) > 1 && e.pics.length === 1), /^(scene|page):/.test(p)]);
      }
      const shown = files.map(([f, photo]) => `<img class="${photo ? 'photo' : ''}" src="${pathToFileURL(f).href}">`).join('') || '<i>foto da fare</i>';
      body += `<figure class="w${span(e)}${e.pics[0].startsWith('page:') ? ' page' : ''}"><b>${e.n}</b><div class="pics n${files.length}">${shown}</div><figcaption>${text(e.it)}${e.note ? `<small>${text(e.note)}</small>` : ''}</figcaption></figure>`;
    }
    body += '</div>';
  }
  body += '</section>';
}
const total = sections.at(-1).entries.at(-1).n;
const index = sections.map((s) => `<li><span>${text(s.title)}</span><em>${s.entries[0].n}–${s.entries.at(-1).n}</em></li>`).join('');
const day = new Intl.DateTimeFormat('it-IT', { dateStyle: 'long' }).format(new Date());
const fonts = ['node_modules/@fontsource/m-plus-rounded-1c/files/m-plus-rounded-1c-latin-400-normal.woff2', 'node_modules/@fontsource/m-plus-rounded-1c/files/m-plus-rounded-1c-latin-700-normal.woff2'].map((f) => join(repo, f));
const html = `<!doctype html><html lang="it"><meta charset="utf-8"><title>TownCoded: catalogo della grafica</title><style>
${fonts.map((f, i) => `@font-face{font-family:R;font-weight:${i ? 700 : 400};src:url("${pathToFileURL(f).href}")}`).join('')}
@page{size:A4;margin:12mm 11mm 14mm}
*{box-sizing:border-box}body{margin:0;font:400 9pt/1.3 R,sans-serif;color:#2b2430;-webkit-print-color-adjust:exact}
.cover{break-after:page}.cover h1{font-size:27pt;line-height:1.1;margin:6mm 0 3mm;color:#b8322b}.cover p{font-size:11pt;max-width:165mm;margin:0 0 3mm}
.cover ol{list-style:none;padding:0;margin:7mm 0 0;columns:2;column-gap:10mm}.cover li{display:flex;justify-content:space-between;border-bottom:.3mm solid #e6dac4;padding:1.5mm 0;break-inside:avoid;font-size:10pt}.cover em{font-style:normal;font-weight:700}
.draft{background:#fff0b8;padding:3mm 4mm;border-radius:2mm}
h2{font-size:15pt;margin:0;padding-top:4mm;color:#b8322b;break-after:avoid}.about{margin:.5mm 0 0;color:#6b5f66;break-after:avoid}
.grid{display:grid;grid-template-columns:repeat(4,1fr);gap:3mm;margin-top:2.5mm}
figure{margin:0;position:relative;background:#f8f2e6;border-radius:2.5mm;padding:2mm;break-inside:avoid;display:flex;flex-direction:column}.w2{grid-column:span 2}
figure>b,.sound b{background:#b8322b;color:#fff;border-radius:5mm;min-width:8mm;text-align:center;padding:.4mm 1.8mm;font-size:10pt;line-height:1.3}figure>b{position:absolute;top:1.6mm;left:1.6mm;z-index:1}
.pics{display:flex;gap:1.5mm;height:37mm;align-items:center;justify-content:center}.pics img{flex:1 1 0;min-width:0;max-width:100%;height:100%;object-fit:contain}.pics .photo{object-fit:cover;border-radius:1.5mm}.w2 .n1 .photo{object-fit:contain}
.page .pics{height:56mm}.page .n1 .photo{object-fit:contain}.pics i{color:#a5979d}figcaption{text-align:center;font-weight:700;padding-top:1.2mm}small{display:block;font-weight:400;color:#6b5f66;font-size:7.5pt}
.group{break-inside:avoid;display:grid;grid-template-columns:repeat(3,1fr);gap:1.6mm 4mm;margin-bottom:3mm}h3{grid-column:1/-1;font-size:11pt;margin:2mm 0 0}.sound{display:flex;gap:2mm;align-items:center}
</style><div class="cover"><h1>TownCoded<br>Catalogo della grafica e dei suoni</h1><p>${total} voci, ${day}. Ogni cosa ha un numero: per scegliere cosa far rifare basta scrivere i numeri, per esempio «12, 45, da 80 a 90».</p>
${draft ? '<p class="draft">Prova di impaginazione: la grafica sta ancora cambiando e i numeri possono spostarsi.</p>' : ''}<ol>${index}</ol></div>${body}</html>`;
await sideBySide(jobs, 4, shrink);
const source = join(small, 'catalogo.html');
writeFileSync(source, html);
await page.goto(pathToFileURL(source).href, { waitUntil: 'load' });
await page.evaluate(() => document.fonts.ready);
const pdf = join(folder, 'towncoded-catalogo.pdf');
await page.pdf({ path: pdf, preferCSSPageSize: true, printBackground: true, displayHeaderFooter: true, headerTemplate: '<i></i>', footerTemplate: '<div style="width:100%;text-align:center;font:8px sans-serif;color:#888"><span class="pageNumber"></span></div>' });
await browser.close();
rmSync(small, { recursive: true });
writeFileSync(join(folder, 'elenco.json'), JSON.stringify(sections.flatMap((s) => s.entries.map(({ n, it, id, note, pics, file }) => ({ n, section: s.title, name: it, id, note: note || undefined, pics, file }))), null, 1));
console.log(`${total} entries → ${pdf}`);
if (missing.length) console.log(`MISSING ${missing.length}\n  ${missing.join('\n  ')}`);
if (old.length) console.log(`PHOTOS OLDER THAN THE CODE (take them again)\n  ${old.join('\n  ')}`);
process.exit(missing.length && !draft ? 1 : 0);
