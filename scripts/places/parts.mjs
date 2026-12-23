// What Japanese buildings are made of: tiled roofs, posts on their stones, paper walls, lanterns, ropes, leaves.
import * as THREE from 'three';
import { TAU, V, ball, beam, box, clamp, crease, cylinder, geometry, lathe, lerp, noise, rgb, rock, rope, sheet, smoothstep, tube } from './kit.mjs';

export const C = {
  green: '#588a75', navy: '#59659a', red: '#b05c4c', slate: '#56636e', plum: '#94506a', teal: '#2f6f6a',
  wood: '#a8673c', dark: '#5e3626', pale: '#cf9c62', board: '#b97c4b', plaster: '#eadbbd', vermilion: '#cb5136', ink: '#33262a', gold: '#e3b04c',
  stone: '#a9aba0', stone2: '#8f938c', straw: '#dcbf82', paper: '#f6dfae', cream: '#f4e8cf', moss: '#7a9a4a', white: '#f3efe4', iron: '#4a4a50', bamboo: '#b7b45e',
};
const c1 = rgb('#fff'), c2 = rgb('#fff');

/** The streaks of the wood, along the longest side of the piece. */
export const grain = (axis = 'x', k = 1) => (p, _n, c) => {
  const [a, b, d] = axis === 'x' ? [p.x, p.y, p.z] : axis === 'y' ? [p.y, p.x, p.z] : [p.z, p.x, p.y];
  c.multiplyScalar(1 - 0.17 * k * noise(a * 3.1, b * 34 + 9, d * 34));
};
/** Moss where the stone looks up. */
export const mossy = (amount = 0.6, color = C.moss) => (p, n, c) => c.lerp(c2.set(color), clamp(smoothstep(n.y, 0.35, 0.9) * smoothstep(noise(p.x * 6, p.y * 6, p.z * 6), 0.42, 0.7) * amount * 1.4, 0, 1));

// --- tiled roofs -------------------------------------------------------------------------------------------------------------
/** The bend of a slope: steep at the ridge, almost flat at the eave. */
const sag = (v, bend) => 1 - (1 - v) * (1 + bend * v) ;
/**
 * One slope of tiles: channels and round covers, each row lying on the one below. `place(x, v)`: x along the eave, v from the ridge (0) to the eave (1).
 * `hip(x)`: where the column starts, for slopes cut by another one.
 */
function tiles(m, place, wide, { cols, rows, color, hip = () => 0, lip = 0.013, ends = true, mat = 'roof', vary = 0.13 }) {
  const pitch = (wide * 2) / cols, r = pitch * 0.24, cut = [[-0.24, 0], [-0.17, 0.72], [0, 1], [0.17, 0.72], [0.24, 0], [0.5, -0.16]], base = rgb(color);
  const position = [], paint = [], index = [], at = V(), a = V(), b = V(), n = V(), random = m.random;
  const span = (x, v) => { a.set(...place(x, v)); return a; };
  const count = cols * cut.length + 1, tint = Array.from({ length: (cols + 1) * rows }, () => 1 + (random() - 0.5) * 2 * vary), stain = Array.from({ length: (cols + 1) * rows }, () => random());
  let line = 0;
  for (let i = 0; i < rows; i++) for (const t of [0, 1]) {
    for (let j = 0; j < count; j++) {
      const c = Math.floor(j / cut.length), [u, h] = cut[j % cut.length], x = clamp(-wide + (c + 0.5 + u) * pitch - pitch * 0.26 * 0, -wide, wide), top = hip(x);
      const v = Math.max((i + t) / rows, top);
      at.copy(span(x, v));
      const e = 0.01, du = V(...place(x + e, v)).sub(V(...place(x - e, v))), dv = V(...place(x, v + e)).sub(V(...place(x, v - e)));
      n.crossVectors(dv, du).normalize();
      if (n.y < 0) n.negate();
      at.addScaledVector(n, h * r + t * lip);
      position.push(at.x, at.y, at.z);
      const k = c * rows + i, shade = (t ? 1.06 : 0.62) * (h > 0.5 ? 1.10 : h > 0 ? 0.98 : h < 0 ? 0.80 : 0.72) * tint[k];
      c1.copy(base).multiplyScalar(shade);
      if (stain[k] > 0.9) c1.lerp(c2.set('#c8c4a4'), 0.10);
      paint.push(c1.r, c1.g, c1.b);
      if (line && j) { const q = line * count + j, p = q - count; index.push(p - 1, q - 1, p, p, q - 1, q); }
    }
    line++;
  }
  const g = geometry(position, null, index, paint), up = g.attributes.normal;
  // All slopes look up.
  for (let i = 0, s = 0; i < up.count; i += 7) { s += up.getY(i); if (i + 7 >= up.count && s < 0) { const idx = g.index.array; for (let k = 0; k < idx.length; k += 3) [idx[k + 1], idx[k + 2]] = [idx[k + 2], idx[k + 1]]; for (let k = 0; k < up.count; k++) up.setXYZ(k, -up.getX(k), -up.getY(k), -up.getZ(k)); } }
  m.put(g, '#ffffff', { mat, vary: 0, dirt: 0 });
  if (!ends) return;
  for (let c = 0; c < cols; c++) {
    const x = -wide + (c + 0.5) * pitch, p = V(...place(x, 1)), out = p.clone().sub(V(...place(x, 0.94))).normalize(), up1 = V(0, 1, 0);
    const turn = new THREE.Matrix4().lookAt(out, V(), up1).setPosition(p.clone().addScaledVector(up1, r * 0.12 + lip));
    m.put(eaveFace(r).applyMatrix4(turn), color, { mat, dirt: 0, keep: true });
  }
}
/** The round face at the end of a row of tiles: a rim, a hollow, a boss in the middle. No back: it is against the tile. */
function eaveFace(r) {
  const position = [], paint = [], index = [], n = 8;
  for (const [k, z, shade] of [[1.1, -0.25, 0.62], [1.14, 0.25, 1.1], [0.62, 0.16, 0.62], [0, 0.42, 1.65]]) for (let i = 0; i < (k ? n : 1); i++) {
    const a = (i + 0.5) / n * Math.PI * 2;
    position.push(Math.cos(a) * r * k, Math.sin(a) * r * k, z * r); paint.push(shade, shade, shade);
  }
  for (let j = 0; j < 2; j++) for (let i = 0; i < n; i++) { const a = j * n + i, b = j * n + (i + 1) % n; index.push(a, b, b + n, a, b + n, a + n); }
  for (let i = 0; i < n; i++) index.push(n * 2 + i, n * 2 + (i + 1) % n, n * 3);
  return geometry(position, null, index, paint);
}
/** The wood under a slope, and its rafters. */
function under(m, place, wide, { hip = () => 0, thick = 0.035, rafters, color = C.dark, size = 0.032, from = 0.35, cols = 8 }) {
  // A thin roof bends less than its board, cut in few pieces: a little lower, or the wood shows between the tiles.
  const drop = thick * 0.7 + Math.max(0, 0.03 - thick) * 0.7;
  const below = (flip) => sheet(thick < 0.02 ? 7 : 4, cols, (u, v) => { const x = lerp(-wide, wide, v), [a, b, c] = place(x, Math.max(u, hip(x))); return [a, b - drop, c]; }, null, flip), first = below(false);
  m.put(first.attributes.normal.getY(cols >> 1) > 0 ? below(true) : first, color, { vary: 0 });
  // The board at the end of the rafters.
  const edge = Array.from({ length: 9 }, (_, i) => { const [a, b, c] = place(lerp(-wide, wide, i / 8), 0.985); return [a, b - thick * 0.55, c]; });
  m.put(beam(edge, thick * 0.9, thick * 1.1, { n: 10 }), C.wood);
  for (let i = 0; i < rafters; i++) {
    const x = lerp(-wide, wide, (i + 0.5) / rafters), s = Math.max(from, hip(x) + 0.03);
    if (s > 0.9) continue;
    const line = [s, (s + 0.95) / 2, 0.95].map((v) => { const [a, b, c] = place(x, v); return [a, b - thick - size * 0.55, c]; });
    m.put(beam(line, size, size, { n: 2 }), C.wood, { vary: 0.12 });
  }
}
/** The ridge: courses of flat tiles, a line of plaster, round tiles on top, and the ogre tile at each end. */
export function ridge(m, line, { high = 0.09, wide = 0.075, color, ends = [1, 1], n = 10, plaster = true, mat = 'roof' }) {
  const lift = (h) => line.map(([x, y, z]) => [x, y + h, z]);
  m.put(beam(lift(high * -0.02), wide * 1.12, high * 0.8, { n }), rgb(color).multiplyScalar(0.72), { mat, dirt: 0 });
  if (plaster) m.put(beam(lift(high * 0.42), wide * 0.86, high * 0.16, { n }), C.cream, { mat, dirt: 0 });
  m.put(beam(lift(high * 0.58), wide * 0.98, high * 0.2, { n }), color, { mat, dirt: 0 });
  m.put(tube(lift(high * 0.78), wide * 0.36, { n, sides: 8 }), rgb(color).multiplyScalar(1.12), { mat, dirt: 0 });
  [[0, 1], [line.length - 1, line.length - 2]].forEach(([e, f], i) => {
    if (!ends[i]) return;
    const p = V(...line[e]), out = p.clone().sub(V(...line[f])).setY(0).normalize(), a = Math.atan2(out.x, out.z), k = high / 0.09 * ends[i];
    m.at([p.x + out.x * 0.012 * k, p.y, p.z + out.z * 0.012 * k], a, () => ogre(m, color, k, mat));
  });
}
/** The ogre tile, seen as a shield with shoulders, two horns and a boss. */
function ogre(m, color, k, mat) {
  const shape = new THREE.Shape();
  shape.moveTo(-0.062 * k, -0.055 * k);
  shape.quadraticCurveTo(-0.095 * k, -0.02 * k, -0.058 * k, 0.02 * k);
  shape.quadraticCurveTo(-0.055 * k, 0.085 * k, 0, 0.105 * k);
  shape.quadraticCurveTo(0.055 * k, 0.085 * k, 0.058 * k, 0.02 * k);
  shape.quadraticCurveTo(0.095 * k, -0.02 * k, 0.062 * k, -0.055 * k);
  shape.closePath();
  m.put(crease(new THREE.ExtrudeGeometry(shape, { depth: 0.022 * k, bevelEnabled: true, bevelSize: 0.007 * k, bevelThickness: 0.007 * k, bevelSegments: 1, curveSegments: 5 })), rgb(color).multiplyScalar(0.92), { mat, dirt: 0 });
  m.put(ball(0.026 * k, [1, 1, 0.6], 9).translate(0, 0.022 * k, 0.032 * k), rgb(color).multiplyScalar(1.4), { mat, dirt: 0 });
  for (const s of [-1, 1]) m.put(tube([[s * 0.022 * k, 0.085 * k, 0.012 * k], [s * 0.045 * k, 0.115 * k, 0.018 * k], [s * 0.048 * k, 0.15 * k, 0.03 * k]], (t) => 0.012 * k * (1 - t * 0.75), { n: 5, sides: 6 }), color, { mat, dirt: 0 });
}
/**
 * Two slopes. `w` half width along the ridge, `d` half depth, `top` and `eave` heights. `back`: depth of the slope behind, when different.
 * Same place as before: the ridge runs along x.
 */
export function gable(m, { w, d, top, eave, z = 0, color, cols, rows = 7, bend = 0.55, lift = 0.05, rafters = 12, high = 0.09, back = d, backEave = eave, ends = 1, wing = 0, mat = 'roof', thick = 0.035, boards = C.dark, plaster = true }) {
  const slope = (side) => (x, v) => {
    const e = Math.min(1.02, Math.abs(x) / w), low = side > 0 ? eave : backEave, deep = side > 0 ? d : back;
    return [x * (1 + wing * v), lerp(top, low, sag(v, -bend)) + lift * e ** 3 * (0.35 + 0.65 * v), z + side * deep * v];
  };
  for (const side of [1, -1]) {
    tiles(m, slope(side), w, { cols, rows, color, mat });
    under(m, slope(side), w * 0.985, { rafters, thick });
  }
  // The boards that close the ends, with their pendant, and a round tile running down the edge.
  for (const s of [-1, 1]) {
    for (const side of [1, -1]) {
      const run = (dy, dx, from = 0, to = 0.99) => Array.from({ length: 6 }, (_, i) => { const [a, b, c] = slope(side)(s * w, lerp(from, to, i / 5)); return [a + s * dx, b + dy, c]; });
      m.put(beam(run(-thick - 0.012, -0.012), 0.022, 0.058 + thick * 0.4, { n: 7 }), boards);
      m.put(beam(run(-0.004, 0.0), 0.044, 0.02, { n: 7 }), rgb(color).multiplyScalar(0.7), { mat, dirt: 0 });
      m.put(tube(run(0.017, -0.004), 0.021, { n: 8, sides: 7 }), rgb(color).multiplyScalar(1.05), { mat, dirt: 0 });
    }
    m.at([s * (w - 0.002), top + lift * 0.35 - thick - 0.05, z], s * Math.PI / 2, () => {
      const drop = new THREE.Shape();
      drop.moveTo(-0.035, 0.03); drop.quadraticCurveTo(-0.055, -0.02, -0.02, -0.035); drop.lineTo(0, -0.075); drop.lineTo(0.02, -0.035); drop.quadraticCurveTo(0.055, -0.02, 0.035, 0.03); drop.closePath();
      m.put(crease(new THREE.ExtrudeGeometry(drop, { depth: 0.014, bevelEnabled: false, curveSegments: 4 })), boards);
      m.put(ball(0.011, [1, 1, 0.5], 7).translate(0, -0.008, 0.016), C.gold, { mat: 'brass' });
    });
  }
  const crown = Array.from({ length: 9 }, (_, i) => { const x = lerp(-w, w, i / 8); return [x, top + 0.012 + lift * (Math.abs(x) / w) ** 3 * 0.35, z]; });
  ridge(m, crown, { high, wide: high * 0.85, color, ends: [ends, ends], n: 12, plaster, mat });
}
/** Four slopes that end on a smaller rectangle: [half width, half depth] above and below. */
export function hip(m, { up, down, top, eave, color, pitch = 0.14, rows = 5, bend = 0.5, lift = 0.12, rafters = 9, high = 0.07, mat = 'roof', thick = 0.035, size = 0.03, from = 0.3 }) {
  for (let q = 0; q < 4; q++) {
    const [a, b] = q % 2 ? [1, 0] : [0, 1], wide = down[a], deep = down[b], short = up[a], near = up[b];
    const place = (x, v) => {
      const e = Math.min(1.05, Math.abs(x) / Math.max(0.05, lerp(short, wide, v)));
      return [x, lerp(top, eave, sag(v, -bend)) + lift * e ** 4 * v * v, lerp(near, deep, v)];
    };
    const start = (x) => clamp((Math.abs(x) - short) / Math.max(1e-4, wide - short), 0, 0.999);
    m.at([0, 0, 0], q * Math.PI / 2, () => {
      tiles(m, place, wide, { cols: Math.max(4, Math.round((wide * 2) / pitch)), rows, color, hip: start, mat });
      under(m, place, wide * 0.99, { rafters, thick, hip: start, size, from, cols: 12 });
      // The ridge that goes down to the corner.
      const line = Array.from({ length: 6 }, (_, i) => { const v = lerp(0, 0.965, i / 5); return [lerp(short, wide, v), place(lerp(short, wide, v), v)[1] + 0.008, lerp(near, deep, v)]; });
      ridge(m, line, { high, wide: high * 0.9, color, ends: [0, 0.8], n: 7, plaster: false, mat });
    });
  }
}

// --- wood --------------------------------------------------------------------------------------------------------------------
/** A post on its stone, with iron at the foot. */
export function post(m, [x, y, z], h, w, { color = C.dark, base = true, round = false, foot = true, cap = false } = {}) {
  if (base) m.put(box(w * 1.9, w * 0.7, w * 1.9, { b: w * 0.22 }).translate(x, y, z), C.stone);
  const s = base ? w * 0.68 : 0;
  m.put((round ? cylinder(w / 2, w * 0.47, h - s, 14) : box(w, h - s, w, { b: w * 0.13 })).translate(x, y + s, z), color, { paint: grain('y'), mat: round ? 'lacquer' : 'matte' });
  if (foot) m.put(round ? cylinder(w * 0.56, w * 0.56, w * 1.1, 14).translate(x, y + s, z) : box(w * 1.14, w * 0.8, w * 1.14).translate(x, y + s, z), round ? C.ink : C.iron, { mat: round ? 'lacquer' : 'iron' });
  if (cap) m.put(box(w * 1.24, w * 0.34, w * 1.24, { b: w * 0.1 }).translate(x, y + h - w * 0.1, z), C.gold, { mat: 'brass' });
}
/** A round-headed bolt and its plate where two beams meet. */
export const nail = (m, p, r = 0.012, turn = 0) => m.put(ball(r, [1, 1, 0.55], 8).rotateY(turn).translate(...p), C.gold, { mat: 'brass' });
/** Boards side by side, each a little different. */
export function planks(m, x0, x1, z0, z1, y, { across = 0.12, thick = 0.03, color = C.board, along = 'x', n } = {}) {
  const deep = along === 'x' ? z1 - z0 : x1 - x0, count = Math.max(1, Math.round(deep / across)), w = deep / count, r = m.random;
  for (let i = 0; i < count; i++) {
    const p = (along === 'x' ? z0 : x0) + (i + 0.5) * w, dy = (r() - 0.5) * thick * 0.16, slack = r() * 0.012;
    const g = along === 'x' ? beam([[x0 + slack, y - thick / 2 + dy, p], [x1 - slack * 0.6, y - thick / 2 + dy, p]], w - 0.007, thick, { b: 0.006, n }) : beam([[p, y - thick / 2 + dy, z0 + slack], [p, y - thick / 2 + dy, z1 - slack * 0.6]], w - 0.007, thick, { b: 0.006, n });
    m.put(g, color, { vary: 0.14, paint: grain(along) });
  }
}
/** Cut stones around a floor, and what is inside. */
export function footing(m, w, d, h, { size = 0.26, color = C.stone, x = 0, z = 0, b = 0.018 } = {}) {
  const r = m.random;
  const row = (ax, az, bx, bz) => {
    const long = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(long / size)), turn = Math.atan2(-(bz - az), bx - ax);
    let k = 0;
    const cuts = Array.from({ length: n }, () => 0.75 + r() * 0.5), sum = cuts.reduce((s, c) => s + c, 0);
    for (const c of cuts) {
      const l = (c / sum) * long, t = (k + l / 2) / long;
      m.put(box(l - 0.008, h * (0.97 + r() * 0.03), size * 0.75, { b }).rotateY(turn).translate(x + lerp(ax, bx, t), 0, z + lerp(az, bz, t)), color, { vary: 0.11, paint: mossy(0.35) });
      k += l;
    }
  };
  const e = size * 0.375;
  row(-w / 2, d / 2 - e, w / 2, d / 2 - e);
  row(-w / 2, -d / 2 + e, w / 2, -d / 2 + e);
  row(-w / 2 + e, -d / 2 + size * 0.75, -w / 2 + e, d / 2 - size * 0.75);
  row(w / 2 - e, -d / 2 + size * 0.75, w / 2 - e, d / 2 - size * 0.75);
  m.put(box(w - size * 1.2, h * 0.9, d - size * 1.2).translate(x, 0, z), C.stone2);
}
/** Paper on its lattice, facing +z, standing on (0,0,0). `lit`: the name of the material of the paper. */
export function shoji(m, w, h, { cols = 3, rows = 4, color = C.dark, lit = 'lamp', paper = C.paper, wood = 0.022, skirt = 0, back = true } = {}) {
  for (const s of [-1, 1]) m.put(box(wood * 1.5, h, wood * 1.4).translate(s * (w / 2 - wood * 0.75), 0, 0), color, { paint: grain('y') });
  for (const y of [0, h - wood * 1.5]) m.put(box(w - wood * 3, wood * 1.5, wood * 1.3).translate(0, y, 0), color, { paint: grain('x') });
  const x0 = w / 2 - wood * 1.5, y0 = wood * 1.5 + skirt, y1 = h - wood * 1.5;
  if (skirt) { m.put(box(w - wood * 3, skirt - 0.004, wood * 0.7).translate(0, wood * 1.5, 0), C.wood, { paint: grain('x') }); m.put(box(w - wood * 3, wood, wood * 1.2).translate(0, y0 - wood / 2, 0), color); }
  for (let i = 1; i < cols; i++) m.put(box(wood * 0.5, y1 - y0, wood * 0.55, { b: 0.002, n: 1 }).translate(lerp(-x0, x0, i / cols), y0, wood * 0.2), color);
  for (let i = 1; i < rows; i++) m.put(box(x0 * 2, wood * 0.5, wood * 0.5, { b: 0.002, n: 1 }).translate(0, lerp(y0, y1, i / rows) - wood * 0.25, wood * 0.24), color);
  const pane = sheet(rows, cols, (u, v) => [lerp(-x0, x0, v), lerp(y0, y1, u), 0], (u, v) => c1.setScalar(0.93 + 0.07 * Math.sin(u * 9 + v * 7)));
  if (pane.attributes.normal.getZ(0) < 0) pane.scale(1, 1, -1), pane.index.array.reverse();
  m.put(pane, paper, { mat: lit, dirt: 0, ao: 0.5 });
  if (back) m.put(box(w - wood * 2, h - wood * 2, 0.008, { b: 0.001, n: 1 }).translate(0, wood, -wood * 0.5), C.pale);
}
/** A wall of plaster between beams, facing +z and -z. */
export function wall(m, w, h, { thick = 0.045, color = C.plaster, skirt = 0.2, frame = C.dark, inside = true } = {}) {
  m.put(sheet(5, Math.max(2, Math.round(w / 0.16)), (u, v) => [lerp(-w / 2, w / 2, v), lerp(0, h, u), thick / 2], null, true), color, { vary: 0.02 });
  if (inside) m.put(sheet(5, Math.max(2, Math.round(w / 0.16)), (u, v) => [lerp(w / 2, -w / 2, v), lerp(0, h, u), -thick / 2], null, true), color, { vary: 0.02 });
  for (const s of [-1, 1]) m.put(box(0.02, h, thick * 0.98, { n: 1 }).translate(s * (w / 2 - 0.01), 0, 0), color, { vary: 0.02 });
  if (!skirt) return;
  const n = Math.max(2, Math.round(w / 0.1));
  for (let i = 0; i < n; i++) for (const s of inside ? [-1, 1] : [1]) {
    // A board: its face and two rounded edges, nothing behind.
    const x = lerp(-w / 2, w / 2, (i + 0.5) / n), half = w / n / 2 - 0.002, edge = [[-half, 0.006], [-half + 0.004, 0.014], [half - 0.004, 0.014], [half, 0.006]];
    m.put(sheet(1, 3, (u, v) => { const [dx, dz] = edge[Math.round(v * 3)]; return [x + s * dx, u * skirt, s * (thick / 2 + dz)]; }, null, true), C.wood, { vary: 0.13, paint: grain('y') });
  }
  for (const s of inside ? [-1, 1] : [1]) m.put(box(w, 0.024, 0.03).translate(0, skirt, s * (thick / 2 + 0.007)), frame);
}

// --- lanterns and cloth --------------------------------------------------------------------------------------------------------
/** The round paper lantern with its ribs, hanging from (0,0,0): `h` is the paper alone. */
export function chochin(m, r, h, { mat = 'lamp', paper = '#f3c98c', band = '#c9493a', ribs = 9, sides = 16, cord = 0.05, mark = true, long = 0.5 } = {}) {
  const top = -cord - r * 0.28, shape = (t) => r * (0.60 + 0.40 * Math.sin(Math.PI * clamp(t, 0, 1)) ** long);
  m.put(tube([[0, 0, 0], [0, -cord * 0.5, 0], [0, -cord - 0.01, 0]], Math.max(0.0045, r * 0.05), { n: 3, sides: 5 }), C.ink);
  const profile = [];
  for (let i = 0; i <= ribs * 2; i++) { const t = i / (ribs * 2); profile.push([shape(t) * (i % 2 ? 1.0 : 0.945), top - h + t * h]); }
  const body = lathe(profile, sides, { hard: 0 });
  m.put(body, '#ffffff', { mat, vary: 0.03, dirt: 0, ao: 0.6, paint: (p, _n, c) => {
    const t = (p.y - top + h) / h, valley = Math.abs(((t * ribs) % 1) - 0.5) * 2;
    c.multiply(c2.set(t < 0.17 || t > 0.83 ? band : paper)).multiplyScalar(0.80 + 0.20 * (1 - valley) + 0.12 * Math.sin(Math.PI * t));
  } });
  for (const [y, k] of [[top - h - r * 0.14, 1], [top - r * 0.04, 1]]) m.put(lathe([[0, 0], [r * 0.56, 0], [r * 0.62, r * 0.05], [r * 0.62, r * 0.14], [r * 0.56, r * 0.19], [0, r * 0.19]], sides).translate(0, y, 0), C.ink, { mat: 'lacquer' });
  m.put(new THREE.TorusGeometry(r * 0.62, r * 0.045, 5, sides).rotateX(Math.PI / 2).translate(0, top + r * 0.05, 0), C.gold, { mat: 'brass' });
  // A crest painted on the paper: five petals.
  if (mark) flower(m, r * 0.42, { y: top - h / 2, z: r * 0.985, color: band, mat });
  m.put(tube([[0, top - h - r * 0.1, 0], [0, top - h - r * 0.5, 0]], (t) => r * (0.06 + t * 0.1), { n: 3, sides: 6 }), band);
}
/** Five flat petals and a heart, facing +z. */
export function flower(m, r, { x = 0, y = 0, z = 0, color = C.cream, heart = C.gold, mat = 'matte', deep = 0.25 } = {}) {
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU + Math.PI / 2;
    m.put(ball(r * 0.40, [1, 1, deep], 9).translate(x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55, z), color, { mat, dirt: 0, ao: 0.5 });
  }
  m.put(ball(r * 0.24, [1, 1, deep * 1.7], 8).translate(x, y, z), heart, { mat: mat === 'lamp' ? mat : 'brass', dirt: 0 });
}
/** The stone lantern with its six-sided roof, `h` high. */
export function toro(m, h, { mat = 'lamp', moss = 0.7, color = C.stone } = {}) {
  // Six sides with worn corners: the wave of a hexagon, softened.
  const q = m.afar ? 0.5 : 1, k = h / 0.6, turn = TAU / 6, hexa = (soft) => (a) => lerp(Math.cos(turn / 2) / Math.cos((((a + turn / 2) % turn) + turn) % turn - turn / 2), 1, soft) * 1.02;
  const scale = (profile) => profile.map(([r, y]) => [r * k, y * k]), put = (g, c = color, more) => m.put(g, c, { paint: mossy(moss), vary: 0.08, ...more });
  const six = (profile, soft = 0.12, hard = 0.42) => lathe(scale(profile), m.afar ? 6 : 18, { hard, wave: m.afar ? undefined : hexa(soft) });
  put(six([[0, 0], [0.150, 0], [0.158, 0.008], [0.158, 0.032], [0.150, 0.041], [0.122, 0.044], [0, 0.044]]));
  // Petals of a lotus fold down over the foot, and up under the lamp.
  const petals = (y, r, up) => { if (m.afar) return; for (let i = 0; i < 6; i++) { const a = (i + 0.5) * turn; put(ball(0.040 * k, [1.15, 0.42, 0.80], 7).rotateX(up * 0.5).translate(0, 0, r * k).rotateY(a).translate(0, y * k, 0)); } };
  put(lathe(scale([[0.122, 0.04], [0.112, 0.062], [0.080, 0.078], [0.062, 0.082]]), 14 * q, { hard: 0 })); petals(0.056, 0.092, 1);
  put(lathe(scale([[0.066, 0.076], [0.054, 0.092], [0.049, 0.130], [0.047, 0.160], [0.060, 0.167], [0.065, 0.177], [0.060, 0.187], [0.047, 0.193], [0.049, 0.235], [0.056, 0.268], [0.070, 0.284]]), 12 * q, { hard: 0.7 }));
  put(lathe(scale([[0.066, 0.280], [0.088, 0.290], [0.112, 0.310]]), 14 * q, { hard: 0 })); petals(0.302, 0.084, -1);
  put(six([[0, 0.306], [0.118, 0.308], [0.134, 0.316], [0.134, 0.338], [0.126, 0.345], [0, 0.345]]));
  m.put(six([[0, 0.345], [0.068, 0.345], [0.068, 0.435], [0, 0.435]], 0, 0.3), '#ffd9a0', { mat, dirt: 0, ao: 0.3 });
  for (let i = 0; i < 6; i++) {
    const a = i * turn, b = a + turn / 2;
    put(box(0.020 * k, 0.094 * k, 0.020 * k, 0.004 * k).rotateY(a).translate(Math.sin(a) * 0.080 * k, 0.343 * k, Math.cos(a) * 0.080 * k));
    if (m.afar) continue;
    // A cross of stone in each window.
    for (const [w, t, y] of [[0.007, 0.084, 0.346], [0.060, 0.007, 0.385]]) put(box(w * k, t * k, 0.008 * k, 0.001).translate(0, y * k, 0.066 * k).rotateY(b));
  }
  // The roof: it falls steep, then opens and turns up at the corners, where the ridges end in a curl.
  const roof = lathe(scale([[0, 0.430], [0.110, 0.428], [0.176, 0.424], [0.184, 0.432], [0.184, 0.446], [0.172, 0.452], [0.138, 0.462], [0.104, 0.479], [0.074, 0.501], [0.052, 0.522], [0.040, 0.532], [0, 0.534]]), m.afar ? 6 : 24, { hard: 0.5, wave: m.afar ? undefined : hexa(0.04) });
  const p = roof.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), r = Math.hypot(x, z) / k, c = Math.max(0, Math.cos(Math.atan2(x, z) * 6)); p.setY(i, p.getY(i) + 0.022 * k * c * c * smoothstep(r, 0.10, 0.19)); }
  put(roof);
  for (let i = 0; i < 6; i++) { const a = i * turn, at = (r, y) => [Math.sin(a) * r * k, y * k, Math.cos(a) * r * k]; put(tube([at(0.050, 0.528), at(0.102, 0.490), at(0.162, 0.472), at(0.192, 0.480), at(0.197, 0.498), at(0.183, 0.503)], (t) => (0.0085 + 0.005 * t) * k, { n: 7 * q | 0, sides: m.afar ? 3 : 5 })); }
  put(lathe(scale([[0.034, 0.526], [0.047, 0.537], [0.044, 0.547], [0.030, 0.553], [0.041, 0.566], [0.040, 0.580], [0.026, 0.600], [0.009, 0.616], [0, 0.624]]), 12 * q, { hard: 0.6 }));
}
/** Cloth hung from a line, open in strips, facing +z: the top edge is on y = 0. */
export function noren(m, w, h, { strips = 4, color = '#b8433a', sign, wave = 0.018 } = {}) {
  const n = w / strips;
  for (let i = 0; i < strips; i++) {
    const x0 = -w / 2 + i * n, s = m.random() * 9, k = 0.94 + m.random() * 0.12;
    m.put(sheet(7, 6, (u, v) => [x0 + n * (0.02 + v * 0.96), -h * k * u, Math.sin(v * 7 + s) * wave * (0.3 + u) + u * u * 0.03]), color, { mat: 'leaf', vary: 0.05, dirt: 0, paint: (p, _n, c) => { if (p.y < -h * k * 0.87) c.multiplyScalar(0.72); if (p.y > -h * 0.09) c.multiplyScalar(0.8); } });
  }
  m.put(tube([[-w / 2 - 0.03, 0, 0], [0, 0, 0], [w / 2 + 0.03, 0, 0]], 0.012, { n: 4, sides: 7 }), C.bamboo);
  if (sign) sign(m);
}
/** The straw rope of the shrines between two points, with paper streamers. */
export function shimenawa(m, a, b, { drop = 0.12, thick = 0.05, papers = 4, tassels = 3 } = {}) {
  const at = (t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t) - drop * 4 * t * (1 - t), lerp(a[2], b[2], t)];
  const line = Array.from({ length: 7 }, (_, i) => at(i / 6));
  m.put(rope(line, thick, Math.hypot(b[0] - a[0], b[2] - a[2]) / thick / 2.2, { n: 34, sides: 5, strands: 3 }), C.straw, { vary: 0.1 });
  for (let i = 0; i < papers; i++) streamer(m, at((i + 1) / (papers + 1)), thick * 2.7);
  for (let i = 0; i < tassels; i++) {
    const [x, y, z] = at((i + 0.5) / tassels);
    m.put(lathe([[0, -thick * 2.6], [thick * 0.42, -thick * 2.6], [thick * 0.30, -thick * 1.2], [thick * 0.14, -thick * 0.4], [0, -thick * 0.3]], 7, { hard: 0.8 }).translate(x, y, z), C.straw);
  }
}
/** Folded white paper, zigzag. */
export function streamer(m, [x, y, z], h) {
  const w = h * 0.30;
  for (let i = 0; i < 3; i++) m.put(sheet(1, 1, (u, v) => [x + (i % 2 ? -1 : 1) * w * 0.28 + (v - 0.5) * w * 1.15, y - h * (i * 0.29 + u * 0.40) - (v - 0.5) * h * 0.13 * (i % 2 ? -1 : 1), z + 0.004 + i * 0.006 + u * 0.008]), C.white, { mat: 'leaf', vary: 0.02, dirt: 0 });
}

// --- plants, pots and goods -------------------------------------------------------------------------------------------------------
/**
 * Leaves on the skin of a cushion: small squares bent around it, each with a spray from the picture of `leafAtlas.ts`
 * (`tile` is its place there, as in `TILES` of scripts/scenery/kit.py). Same light and paint as `sprays()` of the scenery.
 */
export function sprays(m, [x, y, z], r, { squash, count, size, tile, tone, below = 0.3, lean = 0.4, bend = 0.26 }) {
  const position = [], normal = [], paint = [], index = [], uvs = [], d = V(), out = V(), face = V(), up = V(), side = V(), q = V(), n = V(), rnd = () => m.random() - 0.5;
  for (let i = 0; i < count; i++) {
    const h = 1 - ((i + 0.5) / count) * (2 - below * 2), a = i * 2.399963 + m.random() * 0.6, s = Math.sqrt(1 - h * h), k = 0.82 + m.random() * 0.16;
    d.set(Math.cos(a) * s * squash[0], h * squash[1], Math.sin(a) * s * squash[2]).multiplyScalar(r * k);
    out.set(Math.cos(a) * s / squash[0], h / squash[1], Math.sin(a) * s / squash[2]).normalize();
    face.set(out.x + rnd() * lean * 2, out.y + rnd() * lean * 2, out.z + rnd() * lean * 2).normalize();
    up.set(rnd(), rnd(), rnd()); up.addScaledVector(face, -up.dot(face)).normalize(); side.crossVectors(up, face);
    const e = position.length / 3, half = size * (0.8 + m.random() * 0.42) / 2, mirror = m.random() < 0.5, light = rnd() * 0.16;
    for (const [u, v] of [[0, 0], [0.5, 0], [1, 0], [0, 1], [0.5, 1], [1, 1]]) {
      const X = (u - 0.5) * 2, Y = (0.5 - v) * 2, Z = u === 0.5 ? 0 : -bend;
      q.copy(d).addScaledVector(side, X * half).addScaledVector(up, Y * half).addScaledVector(face, Z * half);
      n.set(q.x / squash[0], q.y / squash[1], q.z / squash[2]).normalize();
      tone(n.y * 0.9 + light, c1); paint.push(c1.r, c1.g, c1.b);
      n.y += 0.25; n.normalize(); normal.push(n.x, n.y, n.z);
      position.push(x + q.x, y + q.y, z + q.z);
      uvs.push((tile % 4 + 0.01 + (mirror ? 1 - u : u) * 0.98) / 4, (Math.floor(tile / 4) + 0.01 + v * 0.98) / 2);
    }
    index.push(e, e + 3, e + 1, e + 1, e + 3, e + 4, e + 1, e + 4, e + 2, e + 2, e + 4, e + 5);
  }
  const g = new THREE.BufferGeometry();
  for (const [name, list, wide] of [['position', position, 3], ['normal', normal, 3], ['color', paint, 3], ['uv', uvs, 2]]) g.setAttribute(name, new THREE.Float32BufferAttribute(list, wide));
  g.setIndex(index);
  m.put(g, '#ffffff', { mat: 'fronds', vary: 0, dirt: 0, ao: 0.4 });
}
/** A cushion of needles or leaves: a dark heart and many tufts looking out. */
export function foliage(m, [x, y, z], r, { squash = [1, 0.5, 1], tufts = 90, color = '#3f7d50', tip = '#9cbf5f', long = 0.24, sharp = 0.16, mat = 'green', below = 0.25, tile = 5, cards = 34, spray = 0.95 } = {}) {
  // What is poured with many others or dyed by its owner has one solid paint: there the leaves are little spikes.
  const leafy = !m.mats;
  const seed = m.random() * 50, lump = (d) => 0.86 + 0.28 * noise(d.x * 2.2 + seed, d.y * 2.2, d.z * 2.2);
  const g = new THREE.IcosahedronGeometry(1, 2), p = g.attributes.position, d = V();
  for (let i = 0; i < p.count; i++) { d.fromBufferAttribute(p, i); d.multiplyScalar(lump(d) * r * (leafy ? 0.80 : 0.93)); p.setXYZ(i, d.x * squash[0], d.y * squash[1], d.z * squash[2]); }
  const skin = crease(g, 3).translate(x, y, z), low = rgb(color).multiplyScalar(0.62), high = rgb(tip);
  const tone = (h, c) => c.copy(low).lerp(c2.set(color), smoothstep(h, -0.7, 0.05)).lerp(high, smoothstep(h, 0.05, 1.05) * 0.62);
  m.put(skin, '#ffffff', { mat, vary: 0.05, dirt: 0, paint: (q, _n, c) => tone((q.y - y) / (r * squash[1]), c).multiplyScalar(0.8) });
  if (leafy) return void sprays(m, [x, y, z], r, { squash, count: cards, size: r * spray, tile, tone, below });
  const position = [], normal = [], paint = [], index = [], q = V(), t1 = V(), t2 = V(), n = V();
  for (let i = 0; i < tufts; i++) {
    const h = 1 - ((i + 0.5) / tufts) * (2 - below * 2), a = i * 2.399963 + m.random() * 0.5, s = Math.sqrt(1 - h * h);
    d.set(Math.cos(a) * s, h, Math.sin(a) * s);
    q.copy(d).multiplyScalar(lump(d) * r * 0.86);
    n.set(d.x / squash[0], d.y / squash[1] + 0.25, d.z / squash[2]).normalize();
    t1.crossVectors(n, V(0.3, 0.9, 0.2)).normalize(); t2.crossVectors(n, t1);
    const e = position.length / 3, size = r * long * (0.7 + m.random() * 0.6), wide = r * sharp * (0.8 + m.random() * 0.4), turn = m.random() * TAU;
    q.set(q.x * squash[0], q.y * squash[1], q.z * squash[2]);
    for (let k = 0; k < 4; k++) {
      const b = turn + (k / 4) * TAU, cx = Math.cos(b), cz = Math.sin(b);
      position.push(x + q.x + (t1.x * cx + t2.x * cz) * wide, y + q.y + (t1.y * cx + t2.y * cz) * wide, z + q.z + (t1.z * cx + t2.z * cz) * wide);
      normal.push(n.x * 0.6 + (t1.x * cx + t2.x * cz) * 0.8, n.y * 0.6 + (t1.y * cx + t2.y * cz) * 0.8, n.z * 0.6 + (t1.z * cx + t2.z * cz) * 0.8);
      tone(q.y / (r * squash[1]) - 0.1, c1).multiplyScalar(0.92); paint.push(c1.r, c1.g, c1.b);
      index.push(e + k, e + ((k + 1) % 4), e + 4);
    }
    const j = 0.35; // the tip leans
    position.push(x + q.x + n.x * size + (m.random() - 0.5) * wide * j, y + q.y + n.y * size, z + q.z + n.z * size + (m.random() - 0.5) * wide * j);
    normal.push(n.x, n.y, n.z);
    tone(q.y / (r * squash[1]) + 0.35, c1).multiplyScalar(1.06 + m.random() * 0.12); paint.push(c1.r, c1.g, c1.b);
  }
  m.put(geometry(position, normal, index, paint), '#ffffff', { mat, vary: 0, dirt: 0, ao: 0.75 });
}
/** The trunk of an old pine through the points, with its bark. */
export const trunk = (m, points, r0, r1, { color = '#6a4a38', sides = 9, n = 12, root = 1.7 } = {}) => m.put(tube(points, (t) => lerp(r0, r1, t) * (1 + (root - 1) * Math.exp(-t * 14)) * (1 + 0.10 * Math.sin(t * 40)), { n, sides }), color, { paint: (p, _n, c) => c.multiplyScalar(0.78 + 0.44 * noise(p.x * 30, p.y * 11, p.z * 30)) });
/** A bonsai pine: where its pads are, how large. */
export function pine(m, spots, points, r0, r1, options) {
  trunk(m, points, r0, r1);
  const curve = new THREE.CatmullRomCurve3(points.map((p) => V(...p)));
  for (const [x, y, z, r] of spots) {
    const from = curve.getPointAt(clamp((y - points[0][1]) / (points.at(-1)[1] - points[0][1]) - 0.14, 0.2, 0.97));
    m.put(tube([[from.x, from.y, from.z], [lerp(from.x, x, 0.5), lerp(from.y, y, 0.25), lerp(from.z, z, 0.5)], [x, y - r * 0.12, z]], (t) => lerp(r1 * 1.05, r1 * 0.5, t), { n: 6, sides: 6 }), '#6a4a38');
    foliage(m, [x, y, z], r, { squash: [1, 0.34, 0.92], tufts: 110, long: 0.20, sharp: 0.085, tile: 6, cards: 46, spray: 0.72, ...options });
  }
}
/** A jar of glazed clay: a drip of glaze over the shoulder, a lid of cloth when `lid`. */
export function jar(m, [x, y, z], r, h, { color = '#6f9c8c', clay = '#b98a66', lid = C.straw } = {}) {
  m.put(lathe([[0, 0], [0.55, 0], [0.62, 0.03], [0.86, 0.28], [1, 0.55], [0.92, 0.76], [0.62, 0.90], [0.50, 0.93], [0.56, 0.98], [0.52, 1], [0.40, 1]].map(([a, b]) => [a * r, b * h]), 18, { hard: 0.8 }).translate(x, y, z), '#ffffff', { mat: 'glaze', vary: 0.05, paint: (p, _n, c) => { const t = (p.y - y) / h, a = Math.atan2(p.x - x, p.z - z), edge = 0.36 + 0.10 * Math.sin(a * 3 + r * 90) + 0.05 * Math.sin(a * 7); c.multiply(c2.set(t > edge ? color : clay)).multiplyScalar(t > edge ? 0.82 + 0.35 * t : 0.85); } });
  if (!lid) return;
  m.put(lathe([[0.80, 0.90], [0.62, 0.945], [0.62, 1.02], [0.45, 1.09], [0, 1.11]].map(([a, b]) => [a * r, b * h]), 14, { hard: 0.9, wave: (a, q) => (q < h * 0.93 ? 1 + 0.10 * Math.cos(a * 7) : 1) }).translate(x, y, z), lid);
  m.put(new THREE.TorusGeometry(r * 0.62, r * 0.05, 5, 14).rotateX(Math.PI / 2).translate(x, y + h * 0.955, z), '#b04a3a');
}
/** A wooden case with a rope around it. */
export function crate(m, [x, y, z], w, h, d, { color = C.pale, turn = 0, cord = true } = {}) {
  m.at([x, y, z], turn, () => {
    const n = 3;
    for (let i = 0; i < n; i++) for (const s of [-1, 1]) {
      m.put(box(w, h / n - 0.005, d * 0.05, { b: 0.004, n: 2 }).translate(0, (i / n) * h + 0.002, s * d * 0.47), color, { vary: 0.13, paint: grain('x') });
      m.put(box(w * 0.05, h / n - 0.005, d * 0.9, { b: 0.004, n: 2 }).translate(s * w * 0.47, (i / n) * h + 0.002, 0), color, { vary: 0.13, paint: grain('z') });
    }
    for (let i = 0; i < 3; i++) m.put(box(w * 1.0, 0.016, d / 3 - 0.005, { b: 0.004, n: 2 }).translate(0, h - 0.008, lerp(-d / 3, d / 3, i / 2)), color, { vary: 0.13, paint: grain('x') });
    for (const a of [-1, 1]) for (const b of [-1, 1]) m.put(box(w * 0.09, h * 1.01, d * 0.09, { b: 0.005, n: 2 }).translate(a * w * 0.475, 0, b * d * 0.475), C.wood);
    if (!cord) return;
    for (const g of [[[0, 0.01, d * 0.505], [0, h * 0.5, d * 0.52], [0, h + 0.012, d * 0.46], [0, h + 0.018, 0], [0, h + 0.012, -d * 0.46], [0, h * 0.5, -d * 0.52], [0, 0.01, -d * 0.505]], [[w * 0.515, 0.01, 0], [w * 0.53, h * 0.5, 0], [w * 0.46, h + 0.014, 0], [0, h + 0.022, 0], [-w * 0.46, h + 0.014, 0], [-w * 0.53, h * 0.5, 0], [-w * 0.515, 0.01, 0]]]) m.put(tube(g, 0.009, { n: 14, sides: 5 }), C.straw);
    for (const s of [-1, 1]) m.put(tube([[0, h + 0.022, 0], [s * 0.03, h + 0.045, 0.012], [s * 0.05, h + 0.025, 0.02], [s * 0.02, h + 0.02, 0.01], [0, h + 0.024, 0]], 0.007, { n: 8, sides: 5 }), C.straw);
  });
}
/** A flat board with a crest, its frame and two hooks, facing +z, centred. */
export function plaque(m, w, h, { face = '#5b2f24', frame = C.gold, mark = true, color = C.cream } = {}) {
  m.put(box(w, h, 0.02).translate(0, -h / 2, 0), face, { mat: 'lacquer' });
  for (const s of [-1, 1]) {
    m.put(box(w * 1.06, h * 0.10, 0.034).translate(0, s * h * 0.5 - h * 0.05, 0.002), frame, { mat: 'brass' });
    m.put(box(h * 0.10, h * 1.06, 0.034).translate(s * w * 0.5, -h * 0.53, 0.002), frame, { mat: 'brass' });
  }
  if (mark) flower(m, Math.min(w, h) * 0.30, { z: 0.014, color });
}
/** Steam rising from a bowl, painted in white: three curls. */
export function curls(m, k, { color = C.cream, z = 0, mat = 'matte' } = {}) {
  for (const x of [-1, 0, 1]) m.put(tube([[x * k * 0.34, -k * 0.35, z], [x * k * 0.34 + k * 0.10, -k * 0.1, z], [x * k * 0.34 - k * 0.08, k * 0.15, z], [x * k * 0.34 + k * 0.04, k * 0.38, z]], k * 0.055, { n: 8, sides: 5 }), color, { mat, dirt: 0 });
}
export { ball, beam, box, crease, cylinder, lathe, rock, rope, sheet, tube, noise, clamp, lerp, smoothstep, TAU, V, rgb };
export const steps = (m, w, d, h, n, z, { x = 0, color = C.stone } = {}) => { for (let i = 0; i < n; i++) m.put(box(w * (1 - i * 0.04), h / n + 0.012, d / n + 0.05, { b: 0.014, n: 5 }).translate(x, (i / n) * h - 0.012, z + d - (i + 0.5) * (d / n) - 0.025), color, { vary: 0.08, paint: mossy(0.3) }); };

// --- smaller things of the streets ------------------------------------------------------------------------------------------------
export function bowl(m, [x, y, z], r, { color = '#c94f3d', food = '#e9b65c' } = {}) {
  m.put(lathe([[0, 0], [0.42, 0], [0.45, 0.10], [0.62, 0.22], [0.92, 0.55], [1, 0.82], [0.95, 0.82], [0.84, 0.62], [0, 0.62]].map(([a, b]) => [a * r, b * r]), 16, { hard: 0.8 }).translate(x, y, z), color, { mat: 'glaze' });
  if (!food) return;
  m.put(new THREE.CircleGeometry(r * 0.86, 14).rotateX(-Math.PI / 2).translate(x, y + r * 0.66, z), food);
  m.put(ball(r * 0.24, [1, 0.5, 1], 8).translate(x + r * 0.3, y + r * 0.68, z), C.cream); m.put(ball(r * 0.12, [1, 0.5, 1], 7).translate(x + r * 0.3, y + r * 0.76, z), '#f0a03c');
  m.put(box(r * 0.5, r * 0.5, r * 0.04, { b: r * 0.01, n: 1 }).rotateX(-0.35).translate(x - r * 0.2, y + r * 0.5, z - r * 0.5), '#2f4a3a');
  for (const s of [-1, 1]) m.put(beam([[x - r * 0.9, y + r * 0.9, z + r * (0.2 + s * 0.07)], [x + r * 0.9, y + r * 1.0, z + r * (0.45 + s * 0.05)]], r * 0.06, r * 0.06, { n: 1 }), C.dark);
}
export function stool(m, [x, y, z], h, r) {
  m.put(lathe([[0, h - 0.035], [r * 0.94, h - 0.035], [r, h - 0.022], [r, h - 0.010], [r * 0.92, h], [0, h]], 16).translate(x, y, z), C.pale, { paint: grain('x') });
  for (let i = 0; i < 4; i++) { const a = (i / 4 + 0.125) * TAU; m.put(beam([[x + Math.cos(a) * r * 0.85, y, z + Math.sin(a) * r * 0.85], [x + Math.cos(a) * r * 0.55, y + h - 0.03, z + Math.sin(a) * r * 0.55]], 0.026, 0.026, { n: 2 }), C.wood); }
  m.put(new THREE.TorusGeometry(r * 0.72, 0.008, 5, 14).rotateX(Math.PI / 2).translate(x, y + h * 0.38, z), C.wood);
}
export function barrel(m, [x, y, z], r, h, { color = C.pale, hoop = C.bamboo, lid = true, mark } = {}) {
  const bulge = (t) => r * (0.86 + 0.14 * Math.sin(Math.PI * t));
  for (let i = 0; i < 14; i++) m.put(beam([0, 0.33, 0.66, 1].map((t) => [0, t * h, bulge(t) - 0.012]), (TAU * r) / 14 - 0.002, 0.024, { b: 0.004, n: 4, up: [0, 0, 1] }).rotateY((i / 14) * TAU).translate(x, y, z), color, { vary: 0.12, paint: grain('y') });
  for (const t of [0.10, 0.17, 0.83, 0.90]) m.put(new THREE.TorusGeometry(bulge(t) + 0.004, r * 0.045, 5, 22).rotateX(Math.PI / 2).translate(x, y + t * h, z), hoop, { vary: 0.1 });
  if (lid) m.put(cylinder(r * 0.84, r * 0.84, 0.02, 16).translate(x, y + h - 0.03, z), C.board, { paint: grain('x') });
  if (mark) flower(m, r * 0.42, { x, y: y + h * 0.5, z: z + r * 1.0, color: mark });
}
/** Goods in a tray: rows of round things. */
export function tray(m, [x, y, z], w, d, color, { n = 4, k = 3, r = 0.045, turn = 0, leaf } = {}) {
  m.at([x, y, z], turn, () => {
    m.put(box(w, 0.018, d), C.pale); for (const s of [-1, 1]) { m.put(box(w, 0.055, 0.014).translate(0, 0, s * d / 2), C.wood); m.put(box(0.014, 0.055, d).translate(s * w / 2, 0, 0), C.wood); }
    for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) {
      const p = [lerp(-w / 2 + r * 1.1, w / 2 - r * 1.1, n > 1 ? i / (n - 1) : 0.5) + (m.random() - 0.5) * 0.008, 0.02 + r * 0.8, lerp(-d / 2 + r * 1.1, d / 2 - r * 1.1, k > 1 ? j / (k - 1) : 0.5)];
      m.put(ball(r, [1, 0.88, 1], 8).translate(...p), color, { vary: 0.16, mat: 'lacquer' });
      if (leaf) m.put(ball(r * 0.4, [1, 0.35, 0.6], 6).translate(p[0], p[1] + r * 0.85, p[2]), leaf);
    }
  });
}
/** A striped awning from (y0, z0) down to (y1, z1), with a cut border. */
export function awning(m, w, [y0, z0], [y1, z1], colors, { stripes = 10, drop = 0.11, mat = 'leaf', sag: k = 0.03 } = {}) {
  const n = (w * 2) / stripes, d = 0.016;
  for (let i = 0; i < stripes; i++) {
    const x0 = -w + i * n, c = colors[i % colors.length], at = (u, v) => [x0 + v * n, lerp(y0, y1, u) - k * Math.sin(Math.PI * u), lerp(z0, z1, u)];
    m.put(sheet(6, 2, (u, v) => at(u, v)), c, { mat, vary: 0.03, dirt: 0, tex: 'cloth' });
    m.put(sheet(4, 6, (u, v) => { const a = at(1, v), e = Math.sin(Math.PI * v); return [a[0], a[1] - u * drop * (0.62 + 0.38 * e), a[2] + d * u + 0.012 * Math.sin(v * TAU) * u]; }), c, { mat: 'leaf', vary: 0.03, dirt: 0, paint: (p, _n, q) => { if (p.y < y1 - drop * 0.5) q.multiplyScalar(0.92); } });
  }
  m.put(tube([[-w, y1 - 0.012, z1], [0, y1 - 0.012, z1], [w, y1 - 0.012, z1]], 0.015, { n: 4, sides: 7 }), C.wood);
}
/** A line of small lamps. */
export function lights(m, a, b, n, { drop = 0.10, r = 0.028, colors = ['#ffd58c'], mat = 'lamp' } = {}) {
  const at = (t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t) - drop * 4 * t * (1 - t), lerp(a[2], b[2], t)];
  m.put(tube([0, 0.25, 0.5, 0.75, 1].map(at), 0.006, { n: 16, sides: 5 }), C.ink);
  for (let i = 0; i < n; i++) { const [x, y, z] = at((i + 0.5) / n); m.put(cylinder(r * 0.45, r * 0.55, r * 0.7, 7, 0.002).translate(x, y - r * 0.7, z), C.ink); m.put(ball(r, [1, 1.15, 1], 9).translate(x, y - r * 1.6, z), colors[i % colors.length], { mat, dirt: 0, ao: 0.3 }); }
}
/** Ring of stones around a pool. */
export function bank(m, rx, rz, n, r, { y = 0, x = 0, z = 0, skip = () => false, moss = 0.6 } = {}) {
  for (let i = 0; i < n; i++) {
    const a = ((i + m.random() * 0.4) / n) * TAU, k = r * (0.75 + m.random() * 0.55);
    if (skip(a)) continue;
    m.put(rock(k, m.random, { squash: [1.15, 0.85, 1] }).rotateY(m.random() * TAU).translate(x + Math.cos(a) * rx, y + k * 0.35, z + Math.sin(a) * rz), m.random() > 0.6 ? C.stone2 : m.random() > 0.5 ? '#9c988c' : C.stone, { vary: 0.12, paint: mossy(moss) });
  }
}
/** Blades of grass or iris from one foot. */
export function blades(m, [x, y, z], h, n, { color = '#6b9a4a', spread = 0.5, wide = 0.016 } = {}) {
  for (let i = 0; i < n; i++) {
    const a = m.random() * TAU, l = h * (0.6 + m.random() * 0.5), o = spread * l * (0.5 + m.random() * 0.6), dx = Math.cos(a), dz = Math.sin(a);
    m.put(sheet(4, 1, (u, v) => { const w = (v - 0.5) * wide * (1 - u * 0.92); return [x + dx * o * u * u - dz * w, y + l * (u - 0.22 * u * u), z + dz * o * u * u + dx * w]; }), color, { mat: 'leaf', vary: 0.15, dirt: 0 });
  }
}
