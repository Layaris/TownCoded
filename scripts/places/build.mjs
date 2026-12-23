// Sculpts the places and writes them for the game: node scripts/places/build.mjs [name ...]   (OUT=folder to write elsewhere)
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { glb, lighten as simplify, smooth, thinSprays, twoFaces } from './glb.mjs';
import { Model } from './kit.mjs';
import { MODELS } from './models.mjs';

const root = process.env.OUT ?? join(dirname(fileURLToPath(import.meta.url)), '../../apps/web/public/assets/towncoded-3d-v1');
const lighten = (piece, error, options) => piece.uv ? (error > 0.012 ? thinSprays(piece) : piece) : simplify(piece, error, options);
const count = (pieces) => pieces.reduce((s, p) => s + p.index.length / 3, 0);
const only = process.argv.slice(2);
for (const [file, { make, names, raw, error = 0.008, far = 0.032, twice, sloppy, mats, fine, ...options }] of Object.entries(MODELS)) {
  if (only.length && !only.some((o) => file.includes(o))) continue;
  const sculpted = (afar) => { const m = Object.assign(new Model(file), { mats, afar, fine }); make(m); return m; };
  const t = Date.now(), m = sculpted(false);
  const whole = m.finish({ names, ...options }), pieces = whole.map((p) => twoFaces(lighten(p, error, { paint: 0.6, facing: 0.3 })));
  // Seen from afar the same model with a third of the triangles: painted.ts swaps the two.
  // `twice`: leaves cannot be simplified, so the model is made again with fewer and larger ones (`m.afar`).
  const coarse = twice ? sculpted(true).finish({ names, ...options, rays: 60 }).map((p) => lighten(p, far, { paint: 0.3, facing: 0.06, sloppy }))
    : far && count(pieces) > (mats ? 500 : 1500) ? whole.map((p) => twoFaces(lighten(smooth(p), far, { paint: 0.5, facing: 0.06, sloppy: true }))) : null;
  const data = glb(file.split('/').at(-1), pieces, raw, coarse), path = join(root, `${file}.glb`);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, data);
  const lo = [9e9, 9e9, 9e9], hi = [-9e9, -9e9, -9e9];
  const full = m.parts.reduce((s, p) => s + p.index.length / 3, 0);
  for (const { at } of pieces) at.forEach((v, i) => { lo[i % 3] = Math.min(lo[i % 3], v); hi[i % 3] = Math.max(hi[i % 3], v); });
  console.log(`${file}: ${count(pieces)} triangles (${coarse ? count(coarse) : '-'} from afar) of ${full}, ${Math.round(data.length / 1024)} KB, [${lo.map((v) => v.toFixed(2))}]..[${hi.map((v) => v.toFixed(2))}], ${pieces.map((p) => p.name).join(' ')}, ${Date.now() - t} ms`);
}
