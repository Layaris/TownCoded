// What stands in the great square: the stall of the fair and its four hosts, the garlands, the benches, the stele of the works,
// the lamps along the path, the crystals of the spirit of the tree. Files in `piazza/`, joined and dyed by three/poured.ts.
// Everything is `still`, except what the game dyes, which is painted white here: `dye-a`, `dye-b`, `dye-c` (the lights voted for
// the fair), `accent` (the trade of the island). `glow` in the alpha of the colours; near and `m.afar`, as for the courses.
import * as THREE from 'three';
import { C, TAU, V, beam, bowl, box, clamp, crease, grain, lerp, mossy, noise, rgb, smoothstep, toro } from './parts.mjs';
import * as kit from './kit.mjs';
import { ball, few, land, lathe, rope, sculpt, sheet, tube } from './rings.mjs';
import { near } from './sky.mjs';

const k2 = rgb('#fff'), S = { mat: 'still', dirt: 0 };
const WOOD = '#a4603a', LACQUER = '#7c2f2b', DARK = '#4a2d2e', GOLD = '#f0b740', PALE = '#ffe39a', CREAM = '#fff1d6';
const gilt = (p, n, c) => c.set('#c98a2b').lerp(k2.set(GOLD), smoothstep(n.y, -0.7, 0.2)).lerp(k2.set(PALE), 0.7 * smoothstep(n.y + 0.3 * noise(p.x * 20, p.y * 20, p.z * 20), 0.35, 1));
const gold = (m, g, glow = 0.06) => m.put(g, GOLD, { ...S, paint: gilt, glow });
/** Cloth seen from both sides: `at(u, v)`, and the way its front looks. */
function cloth(m, rows, cols, at, { mat = 'still', color = '#ffffff', paint, glow = 0.03, thick = 0.004 } = {}) {
  for (const side of [1, -1]) m.put(sheet(rows, cols, (u, v) => { const p = at(u, v); return [p[0], p[1] + side * thick * 0.5, p[2] + side * thick * 0.5]; }, null, side < 0), color, { ...S, mat, vary: 0.02, ao: 0.6, glow, paint });
}
/** A round paper lantern, hanging from (0, 0, 0) by a cord: paper dyed `mat`, caps in lacquer, a tassel. */
function lantern(m, r, h, { mat = 'dye-a', cord = 0.06 } = {}) {
  const ribs = few ? 4 : 11, sides = 20, top = -cord - r * 0.3, body = [];
  m.put(tube([[0, 0, 0], [0, -cord / 2, 0], [0, top, 0]], 0.006, { n: 3, sides: 5 }), DARK, S);
  for (let i = 0; i <= ribs * 2; i++) { const t = i / (ribs * 2); body.push([r * (0.58 + 0.42 * Math.sin(Math.PI * t) ** 0.55) * (i % 2 || few ? 1 : 0.955), top - h + t * h]); }
  m.put(lathe(body, sides, { hard: 0 }), '#ffffff', { ...S, mat, vary: 0, ao: 0.25, glow: (p) => 0.42 + 0.34 * Math.sin(Math.PI * clamp((p.y - top + h) / h, 0, 1)), paint: (p, _n, c) => { const t = (p.y - top + h) / h, v = Math.abs(((t * ribs) % 1) - 0.5) * 2; c.multiplyScalar((few ? 0.92 : 0.82 + 0.18 * (1 - v)) * (0.84 + 0.2 * Math.sin(Math.PI * t))); } });
  for (const y of [top - h - r * 0.13, top - r * 0.05]) {
    m.put(lathe([[0, 0], [r * 0.54, 0], [r * 0.62, r * 0.05], [r * 0.62, r * 0.15], [r * 0.54, r * 0.2], [0, r * 0.2]], sides), DARK, S), m.parts.at(-1).at.forEach((_, i, a) => { if (i % 3 === 1) a[i] += y * new THREE.Vector3().setFromMatrixScale(m.matrix).y; });
    near(m, () => gold(m, new THREE.TorusGeometry(r * 0.62, r * 0.035, 5, 20).rotateX(Math.PI / 2).translate(0, y + r * 0.1, 0)));
  }
  gold(m, ball(r * 0.12, [1, 1, 1], 8).translate(0, top - h - r * 0.24, 0));
  m.put(lathe([[0, -r * 0.95], [r * 0.17, -r * 0.92], [r * 0.12, -r * 0.4], [r * 0.05, -r * 0.28], [0, -r * 0.27]], 10).translate(0, top - h, 0), '#ffffff', { ...S, mat, vary: 0, glow: 0.05, paint: (p, _n, c) => c.multiplyScalar(0.7 + 0.2 * Math.sin(Math.atan2(p.x, p.z) * 10)) });
  // Five petals painted on the paper, in front and behind.
  near(m, () => { for (const s of [0, Math.PI]) m.at([0, top - h / 2, 0], s, () => { for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; m.put(ball(r * 0.17, [0.8, 1.25, 0.18], 9).rotateZ(-a).translate(Math.sin(a) * r * 0.24, Math.cos(a) * r * 0.24, r * 0.985), CREAM, { ...S, glow: 0.62, vary: 0 }); } m.put(ball(r * 0.09, [1, 1, 0.3], 8).translate(0, 0, r * 1.005), GOLD, { ...S, glow: 0.5 }); }); });
}
/** A flower cut in gold and cream, looking along +z. */
function crest(m, x, y, z, r, color = CREAM, mat = 'still') {
  // A small one is only printed.
  if (r < 0.06) {
    for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; m.put(new THREE.CircleGeometry(r * 0.44, 7).rotateZ(-a).translate(x + Math.sin(a) * r * 0.58, y + Math.cos(a) * r * 0.58, z), color, { ...S, mat, vary: 0.02, ao: 0, glow: 0.05 }); }
    m.put(new THREE.CircleGeometry(r * 0.26, 7).translate(x, y, z + 0.002), GOLD, { ...S, ao: 0, glow: 0.05 });
    return;
  }
  for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; m.put(ball(r * 0.42, [0.78, 1.15, 0.28], 10).rotateZ(-a).translate(x + Math.sin(a) * r * 0.58, y + Math.cos(a) * r * 0.58, z), color, { ...S, mat, vary: 0.02, glow: 0.05 }); }
  gold(m, ball(r * 0.24, [1, 1, 0.5], 10).translate(x, y, z + r * 0.06));
}
/** A board with rounded edges and its grain. */
const board = (m, a, b, w, h, color = WOOD, more = {}) => m.put(beam([a, b], w, h, { b: Math.min(w, h) * 0.22, n: few ? 1 : undefined, ...more }), color, { ...S, vary: 0.09, paint: grain(Math.abs(b[0] - a[0]) > Math.abs(b[1] - a[1]) + Math.abs(b[2] - a[2]) ? 'x' : Math.abs(b[1] - a[1]) > Math.abs(b[2] - a[2]) ? 'y' : 'z') });
const dye = ['dye-a', 'dye-b', 'dye-c'];

/** A wheel of a cart, its axle along x. */
function wheel(m, x, y, z, r) {
  m.at([x, y, z], [0, Math.PI / 2, 0], () => {
    m.put(new THREE.TorusGeometry(r * 0.88, r * 0.11, few ? 5 : 8, few ? 14 : 34).scale(1, 1, 0.75), WOOD, { ...S, vary: 0.05, paint: (p, _n, c) => c.multiplyScalar(0.85 + 0.25 * noise(p.x * 26, p.y * 26, p.z * 26)) });
    m.put(new THREE.TorusGeometry(r * 0.985, r * 0.03, few ? 4 : 6, few ? 14 : 34).scale(1, 1, 1.4), '#4c4a50', S);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + 0.2; m.put(beam([[Math.cos(a) * r * 0.12, Math.sin(a) * r * 0.12, 0], [Math.cos(a) * r * 0.86, Math.sin(a) * r * 0.86, 0]], r * 0.1, r * 0.09, { up: [0, 0, 1], n: 1 }), '#b8764a', { ...S, vary: 0.1 }); }
    m.put(lathe([[0, -r * 0.16], [r * 0.17, -r * 0.15], [r * 0.2, 0], [r * 0.17, r * 0.15], [0, r * 0.17]], 14).rotateX(Math.PI / 2), LACQUER, S);
    for (const s of [-1, 1]) gold(m, ball(r * 0.085, [1, 1, 0.6], 9).translate(0, 0, s * r * 0.17));
  });
}

/** The stall: a cart with a counter of sweets under a striped cloth. The lawn at y = 0, the front along +z, 2.1 wide. */
function stall(m) {
  // Body: posts, planks, a band of dyed cloth with the crest of the fair.
  for (const s of [-1, 1]) for (const z of [-0.43, 0.43]) board(m, [s * 0.93, 0.02, z], [s * 0.93, 0.68, z], 0.085, 0.085, DARK);
  for (let i = 0; i < 9; i++) { const x = lerp(-0.79, 0.79, i / 8); for (const s of [-1, 1]) board(m, [x, 0.13, s * 0.435], [x, 0.62, s * 0.435], 0.186, 0.03); }
  for (let i = 0; i < 4; i++) { const z = lerp(-0.3, 0.3, i / 3); for (const s of [-1, 1]) board(m, [s * 0.935, 0.13, z], [s * 0.935, 0.62, z], 0.03, 0.186); }
  for (const z of [-0.45, 0.45]) { board(m, [-0.97, 0.125, z], [0.97, 0.125, z], 0.06, 0.06, DARK); board(m, [-0.97, 0.62, z], [0.97, 0.62, z], 0.06, 0.06, DARK); }
  for (const s of [-1, 1]) wheel(m, s * 1.03, 0.27, -0.12, 0.27);
  // The counter, in lacquer with an edge of gold.
  m.put(box(2.16, 0.05, 1.12, { b: 0.018 }).translate(0, 0.665, 0), LACQUER, { ...S, vary: 0.02, glow: 0.02, paint: grain('x', 0.5) });
  for (const z of [-0.555, 0.555]) gold(m, box(2.14, 0.018, 0.016, { b: 0.004, n: 1 }).translate(0, 0.68, z));
  cloth(m, 5, 40, (u, v) => [lerp(-0.9, 0.9, v), 0.655 - u * 0.24, 0.485 + 0.014 * Math.sin(v * 42) * u + u * 0.012], { mat: 'dye-a', paint: (p, _n, c) => c.multiplyScalar((0.86 + 0.13 * Math.sin((p.x + 0.9) * 23.3)) * (p.y < 0.437 ? 0.72 : 1)) });
  for (const x of [-0.6, 0, 0.6]) crest(m, x, 0.535, 0.513, 0.085);
  // Posts of the roof, tied to the counter.
  for (const s of [-1, 1]) for (const [z, y] of [[-0.44, 1.98], [0.44, 1.98]]) {
    m.put(tube([[s * 0.93, 0.68, z], [s * 0.93, 1.3, z], [s * 0.93, y, z]], 0.033, { n: 3, sides: 12 }), '#8c3a30', { ...S, paint: grain('y', 0.8) });
    for (const h of [0.73, 1.93]) gold(m, lathe([[0.034, -0.025], [0.046, -0.02], [0.046, 0.02], [0.034, 0.025]], 12, { hard: 0.8 }).translate(s * 0.93, h, z));
  }
  board(m, [-1.12, 2.2, 0], [1.12, 2.2, 0], 0.07, 0.07, DARK); for (const s of [-1, 1]) { gold(m, box(0.05, 0.09, 0.09, { b: 0.012 }).translate(s * 1.12, 2.155, 0)); board(m, [s * 0.93, 2.19, 0], [s * 0.93, 1.93, 0.52], 0.045, 0.045, DARK); board(m, [s * 0.93, 2.19, 0], [s * 0.93, 1.93, -0.52], 0.045, 0.045, DARK); board(m, [s * 0.93, 1.96, -0.5], [s * 0.93, 1.96, 0.5], 0.05, 0.05, DARK); }
  for (const z of [-0.6, 0.6]) board(m, [-1.1, 1.93, z], [1.1, 1.93, z], 0.035, 0.035, DARK);
  // The cloth of the roof: nine strips, full between the beams, each with its hem in front.
  const strips = 9, wide = 2.2 / strips;
  for (let i = 0; i < strips; i++) for (const s of [-1, 1]) {
    const x0 = -1.1 + i * wide, mat = i % 2 ? 'still' : 'dye-a', color = i % 2 ? CREAM : '#ffffff';
    cloth(m, 7, 5, (u, v) => [x0 + v * wide, lerp(2.255, 1.965, u) - 0.05 * Math.sin(Math.PI * u) + 0.02 * Math.sin(Math.PI * v), s * u * (0.7 + 0.02 * Math.sin(Math.PI * v))], { mat, color, glow: 0.05, paint: (p, _n, c) => c.multiplyScalar(0.94 + 0.09 * noise(p.x * 7, 1, p.z * 5)) });
    const hem = (v) => 0.2 + 0.065 * Math.sin(Math.PI * v);
    cloth(m, 4, 8, (u, v) => [x0 + v * wide, 1.966 + 0.02 * Math.sin(Math.PI * v) * (1 - u) - u * hem(v), s * (0.7 + 0.02 * Math.sin(Math.PI * v) + 0.022 * u * Math.sin(i * 1.7 + v * 3))], { mat, color, glow: 0.05, paint: (p, _n, c) => c.multiplyScalar(1.02 - 0.18 * smoothstep(1.967 - p.y, 0, 0.27)) });
    m.put(tube([0, 0.17, 0.34, 0.5, 0.66, 0.83, 1].map((v) => [x0 + v * wide, 1.967 - hem(v), s * (0.7 + 0.02 * Math.sin(Math.PI * v) + 0.022 * Math.sin(i * 1.7 + v * 3))]), 0.0085, { n: 9, sides: 5 }), GOLD, { ...S, glow: 0.06 });
    if (s > 0) near(m, () => crest(m, x0 + wide / 2, 1.86, 0.748, 0.043, i % 2 ? '#f5866f' : CREAM));
  }
  gold(m, tube([[-1.11, 2.262, 0], [0, 2.262, 0], [1.11, 2.262, 0]], 0.022, { n: 2, sides: 8 }));
  for (const s of [-1, 1]) m.at([s * 0.93, 1.93, 0.6], 0, () => lantern(m, 0.125, 0.27, { mat: s < 0 ? 'dye-a' : 'dye-c', cord: 0.12 }));
  goods(m);
}
/** What is sold: skewers of dango, rice cakes, a kettle, sweets in the shape of a fish, a steaming basket. */
function goods(m) {
  const y = 0.718;
  const plate = (x, z, w, d) => { m.put(box(w, 0.022, d, { b: 0.008, n: 1 }).translate(x, y, z), '#33222a', S); for (const s of [-1, 1]) { gold(m, box(w, 0.016, 0.012, { b: 0.004, n: 1 }).translate(x, y + 0.02, z + s * (d / 2 - 0.006))); gold(m, box(0.012, 0.016, d, { b: 0.004, n: 1 }).translate(x + s * (w / 2 - 0.006), y + 0.02, z)); } };
  plate(0.63, 0.36, 0.42, 0.26);
  for (let i = 0; i < 5; i++) m.at([0.49 + i * 0.07, y + 0.052, 0.36], [0, 0, 0], () => {
    m.put(tube([[0, 0, -0.1], [0, 0.004, 0], [0, 0.01, 0.17]], 0.006, { n: 2, sides: 5 }), '#d9b27c', S);
    ['#8fbf5e', '#fff3e2', '#ff9aa8'].forEach((c, k) => m.put(ball(0.034, [1, 0.94, 1], 14).translate(0, 0.004, -0.07 + k * 0.062), c, { ...S, vary: 0.02, glow: 0.05 }));
  });
  // Standing in a pot, for who comes from afar.
  m.put(lathe([[0, 0], [0.075, 0], [0.09, 0.03], [0.095, 0.1], [0.085, 0.115], [0.075, 0.1], [0, 0.09]], 18, { hard: 0.8 }).translate(0.8, y, 0.12), '#5f8f94', { ...S, paint: (p, _n, c) => { if (p.y > y + 0.07) c.set('#e9e2cc'); } });
  for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.5; m.at([0.8 + Math.cos(a) * 0.035, y + 0.08, 0.12 + Math.sin(a) * 0.035], [Math.sin(a) * 0.22, 0, -Math.cos(a) * 0.22], () => { m.put(tube([[0, 0, 0], [0, 0.16, 0], [0, 0.31, 0]], 0.006, { n: 2, sides: 5 }), '#d9b27c', S); ['#8fbf5e', '#fff3e2', '#ff9aa8'].forEach((c, k) => m.put(ball(0.037, [1, 0.94, 1], 14).translate(0, 0.14 + k * 0.066, 0), c, { ...S, vary: 0.02, glow: 0.05 })); }); }
  // A pyramid of rice cakes on its stand.
  m.put(lathe([[0, 0], [0.09, 0], [0.075, 0.03], [0.045, 0.045], [0.05, 0.08], [0.16, 0.1], [0.165, 0.118], [0, 0.118]], 20, { hard: 0.7 }).translate(-0.36, y, 0.36), '#c8743c', { ...S, paint: grain('x') });
  for (const [k, list] of [[0, [[-0.075, -0.045], [0.075, -0.045], [0, -0.09], [-0.045, 0.06], [0.045, 0.06], [0, -0.005]]], [1, [[-0.04, -0.03], [0.04, -0.03], [0, 0.035]]], [2, [[0, -0.005]]]]) list.forEach(([x, z], i) => m.put(ball(0.046, [1, 0.72, 1], 14).translate(-0.36 + x, y + 0.148 + k * 0.055, 0.36 + z), ['#ffb7c3', '#fff6ea', '#b9d58a'][(i + k) % 3], { ...S, vary: 0.02, glow: 0.05 }));
  // The basket of the steamed buns.
  for (const k of [0, 1]) { m.put(lathe([[0, 0], [0.15, 0], [0.155, 0.01], [0.155, 0.075], [0.145, 0.085], [0.138, 0.07], [0, 0.06]], 22, { hard: 0.8 }).translate(-0.76, y + k * 0.085, 0.2), '#d8ab68', { ...S, vary: 0.05, paint: (p, _n, c) => c.multiplyScalar(0.86 + 0.14 * Math.sin(Math.atan2(p.x + 0.76, p.z - 0.2) * 22)) }); m.put(new THREE.TorusGeometry(0.156, 0.008, few ? 3 : 5, few ? 12 : 26).rotateX(Math.PI / 2).translate(-0.76, y + 0.06 + k * 0.085, 0.2), '#a8743c', S); }
  for (let i = 0; i < 6; i++) { const a = (i / 5) * TAU, r = i === 5 ? 0 : 0.085; m.put(ball(0.05, [1, 0.8, 1], 12).translate(-0.76 + Math.cos(a) * r, y + 0.17, 0.2 + Math.sin(a) * r), '#fff4e4', { ...S, vary: 0.03, glow: 0.05 }); near(m, () => m.put(ball(0.009, [1, 0.7, 1], 6).translate(-0.76 + Math.cos(a) * r, y + 0.209, 0.2 + Math.sin(a) * r), '#e0584a', S)); }
  // Three golden fish on a leaf.
  plate(-0.02, 0.4, 0.26, 0.2);
  for (let i = 0; i < 3; i++) m.at([-0.1 + i * 0.078, y + 0.045, 0.4], [0, 0.25, 0], () => { m.put(ball(0.033, [0.85, 0.75, 1.9], 14), '#d98a3a', { ...S, vary: 0.06, paint: (p, _n, c) => c.multiplyScalar(0.9 + 0.2 * smoothstep(p.y, y + 0.03, y + 0.07)) }); m.put(new THREE.ConeGeometry(0.036, 0.055, few ? 4 : 8).scale(1, 1, 0.45).rotateX(Math.PI / 2 * 1).translate(0, 0, -0.078), '#c4732c', S); });
  // The kettle.
  m.at([0.37, y, 0.02], -0.6, () => {
    m.put(lathe([[0, 0], [0.07, 0], [0.1, 0.03], [0.108, 0.065], [0.09, 0.105], [0.05, 0.122], [0, 0.125]], 20, { hard: 0 }), '#3d4148', { ...S, paint: (p, _n, c) => c.multiplyScalar(0.8 + 0.45 * smoothstep(p.y, y, y + 0.12)) });
    m.put(tube([[0.08, 0.05, 0], [0.14, 0.075, 0], [0.16, 0.12, 0]], (t) => 0.021 * (1 - t * 0.45), { n: 6, sides: 8 }), '#3d4148', S);
    m.put(tube([[-0.075, 0.1, 0], [-0.07, 0.19, 0], [0, 0.225, 0], [0.07, 0.19, 0], [0.075, 0.1, 0]], 0.009, { n: 14, sides: 6 }), '#b5793f', S);
    gold(m, ball(0.017, [1, 1, 1], 9).translate(0, 0.135, 0));
  });
}

/** Fur: long strokes of light on a coat of two colours. */
const fur = (coat, belly, where, tip) => (p, n, c) => {
  c.set(coat).lerp(k2.set(belly), where(p, n));
  if (tip) c.lerp(k2.set(tip[0]), smoothstep(p.y, tip[1] - 0.05, tip[1] + 0.02));
  c.multiplyScalar((0.84 + 0.30 * noise(p.x * 60, p.y * 13, p.z * 60)) * (0.90 + 0.14 * n.y));
};
/** A lock of fur: from `a`, bent towards `b`, flat and pointed. */
const lock = (m, a, b, w, color, more) => m.put(tube([a, a.map((k, i) => (k + b[i]) / 2 + (i === 2 ? w * 0.5 : i === 1 ? w * 0.35 : 0)), b], (t) => w * Math.sin(Math.PI * (0.22 + 0.78 * t)) + 0.001, { n: few ? 2 : 5, sides: few ? 4 : 6 }), color, { ...S, vary: 0.05, ...more });
/**
 * Who keeps the stall, behind the counter: a head on a body in a happi. Same place as before: the head at 1.16, +z in front.
 * `ears`: where they start, bend and end, and how wide.
 */
function host(m, { coat, belly = '#fff3e0', inner = '#f7a9a0', ears, muzzle = [0.1, 0.075, 0.12], cheeks = 0.05, eye = '#2b1c24', iris = '#c98a3a', tip, whiskers }) {
  const list = [[0, 1.17, -0.01, 0.275, 1.12, 0.98, 0.98], [-0.13, 1.085, 0.06, 0.135], [0.13, 1.085, 0.06, 0.135], [0, 1.075, 0.2, muzzle[0], 1.1, muzzle[1] / muzzle[0], 1]];
  for (const s of [-1, 1]) for (const [x, y, z, r, a = 1, b = 1, c = 0.62] of ears) list.push([s * x, y, z, r, a, b, c]);
  const skin = kit.blobs(list, 34);
  const pale = (p) => clamp(smoothstep(1.15 - p.y, -0.01, 0.07) * smoothstep(p.z, 0.05, 0.17) + 0.8 * smoothstep(0.05 - Math.hypot(Math.abs(p.x) - 0.125, (p.y - 1.285) * 1.6), -0.02, 0.02) * smoothstep(p.z, 0.12, 0.2), 0, 1);
  m.put(sculpt(skin, [-0.5, 0.8, -0.36], [0.5, 1.86, 0.42], 0.0235), '#ffffff', { ...S, vary: 0, ao: 0.8, glow: 0.04, paint: fur(coat, belly, pale, tip) });
  for (const s of [-1, 1]) {
    // The inside of the ears, the eyes with their light, the cheeks.
    const [x, y, z, r, a = 1, b = 1] = ears.at(-1), [x0, y0] = ears[0], tilt = Math.atan2(x - x0, y - y0);
    m.put(ball(r * 0.66, [0.8 * a, 1.25 * b, 0.3], 12).rotateZ(-s * tilt).translate(s * (x * 0.6 + x0 * 0.4), y * 0.62 + y0 * 0.38, z + r * 0.52), inner, { ...S, vary: 0.02, glow: 0.05 });
    // Big eyes: a dark edge, an iris that is lighter below, the pupil, two lights.
    m.at([s * 0.128, 1.178, 0.232], [-0.06, s * 0.36, 0], () => {
      m.put(ball(0.070, [0.90, 1.16, 0.46], 20), eye, { ...S, vary: 0, ao: 0 });
      m.put(ball(0.060, [0.88, 1.14, 0.46], 18).translate(0, -0.003, 0.0085), iris, { ...S, vary: 0, ao: 0, glow: (p) => 0.05 + 0.22 * smoothstep(1.18 - p.y, 0, 0.06), paint: (p, _n, c) => c.multiplyScalar(0.34 + 1.05 * smoothstep(1.205 - p.y, -0.02, 0.085)) });
      m.put(ball(0.036, [0.9, 1.2, 0.46], 14).translate(0, 0.003, 0.0215), '#170d14', { ...S, vary: 0, ao: 0 });
      m.put(ball(0.0195, [1, 1.15, 0.5], 10).translate(-s * 0.002 + 0.019, 0.031, 0.031), '#ffffff', { ...S, glow: 0.9, vary: 0, ao: 0 });
      m.put(ball(0.0095, [1, 1, 0.5], 8).translate(-0.019, -0.031, 0.034), '#ffffff', { ...S, glow: 0.7, vary: 0, ao: 0 });
    });
    // Locks on the cheeks, in the ears.
    for (const [y0, l, w] of [[1.13, 0.105, 0.030], [1.075, 0.125, 0.034], [1.02, 0.095, 0.030]]) lock(m, [s * 0.235, y0 + 0.02, 0.075], [s * (0.27 + l * 0.62), y0 - 0.055, 0.045], w, k2.set(coat).lerp(rgb(belly), y0 < 1.1 ? 0.75 : 0.25).clone());
    near(m, () => { for (const k of [-1, 0, 1]) lock(m, [s * (x0 + k * 0.02), y0 - 0.015, z + r * 0.45], [s * (x0 * 0.45 + x * 0.55 + k * 0.035), y0 * 0.55 + y * 0.45 + 0.015, z + r * 0.62], 0.013, belly); });
    near(m, () => { m.put(tube([[s * 0.09, 1.282, 0.235], [s * 0.135, 1.302, 0.235], [s * 0.18, 1.287, 0.21]], (t) => 0.0085 * Math.sin(Math.PI * (0.15 + 0.7 * t)), { n: 6, sides: 6 }), rgb(coat).multiplyScalar(0.4), S); });
    m.put(ball(cheeks, [1, 0.62, 0.3], 12).rotateY(s * 0.6).translate(s * 0.222, 1.088, 0.178), '#ff9b8f', { ...S, glow: 0.08, vary: 0 });
    if (whiskers) near(m, () => { for (const k of [-1, 0, 1]) m.put(tube([[s * 0.12, 1.07 + k * 0.012, 0.27], [s * 0.22, 1.075 + k * 0.03, 0.27], [s * 0.33, 1.06 + k * 0.05, 0.22]], (t) => 0.0035 * (1 - t * 0.6), { n: 4, sides: 4 }), '#fff6e6', S); });
    m.put(tube([[0, 1.045, 0.302], [s * 0.022, 1.032, 0.301], [s * 0.048, 1.04, 0.287]], 0.0052, { n: 5, sides: 5 }), eye, S);
  }
  m.put(ball(0.028, [1.15, 0.8, 0.8], 12).translate(0, 1.095, 0.302), inner === '#f7a9a0' ? '#3a2430' : '#e9808a', { ...S, vary: 0 });
  // A tuft over the towel.
  for (const [x, l, t] of [[-0.035, 0.085, -0.06], [0, 0.115, 0.012], [0.035, 0.08, 0.07]]) lock(m, [x, 1.405, 0.10], [x + t, 1.405 + l, 0.165], 0.030, coat);
  // The happi: dyed, with cream lapels, a sash with its knot, and the paws on the counter.
  const coatField = kit.blobs([[0, 0.66, -0.02, 0.255, 1.05, 1, 0.85], [0, 0.84, -0.01, 0.2, 1.12, 0.9, 0.9], [-0.215, 0.82, 0.09, 0.095, 1, 0.9, 1.35], [0.215, 0.82, 0.09, 0.095, 1, 0.9, 1.35]], 30);
  m.put(sculpt(coatField, [-0.42, 0.36, -0.34], [0.42, 1.08, 0.34], 0.0255), '#ffffff', { ...S, vary: 0, glow: 0.02, ao: 0.9, paint: (p, _n, c) => { c.set('#276272').multiplyScalar(0.88 + 0.2 * noise(p.x * 11, p.y * 6, p.z * 11)); const w = p.y - 0.545 - 0.028 * Math.abs(((p.x * 9 + 50) % 1) * 2 - 1); if (w < 0.03) c.set(w < 0.0 ? '#f2e6cb' : '#d7bf8f'); } });
  for (const s of [-1, 1]) {
    m.put(beam([[s * 0.13, 0.985, 0.13], [s * 0.075, 0.88, 0.212], [s * -0.01, 0.755, 0.222]], 0.05, 0.022, { up: [0, 0, 1], n: 6 }), CREAM, { ...S, vary: 0.02 });
    m.put(ball(0.062, [1.05, 0.72, 1.25], 14).translate(s * 0.21, 0.752, 0.262), coat, { ...S, paint: fur(coat, belly, (p) => smoothstep(p.z, 0.28, 0.33) * 0.6) });
    near(m, () => { for (const k of [-1, 0, 1]) m.put(ball(0.018, [1, 0.8, 1], 7).translate(s * 0.21 + k * 0.028, 0.74, 0.328 - Math.abs(k) * 0.008), coat, S); });
  }
  // A flower printed on each side of the chest.
  near(m, () => { for (const s of [-1, 1]) m.at([s * 0.152, 0.842, 0.196], [-0.16, s * 0.5, 0], () => crest(m, 0, 0, 0, 0.034)); });
  m.put(lathe([[0.236, 0.655], [0.249, 0.67], [0.249, 0.715], [0.236, 0.73]], 28, { hard: 0.8 }).scale(1.04, 1, 0.84).translate(0, 0, -0.016), '#ffffff', { ...S, mat: 'accent', vary: 0, glow: 0.05 });
  // A twisted towel around the head.
  const band = Array.from({ length: 17 }, (_, i) => { const a = (i / 16) * TAU; return [Math.sin(a) * 0.299, 1.312 + 0.012 * Math.cos(a), -0.012 + Math.cos(a) * 0.262]; });
  m.put(rope(band.slice(0, 16), 0.052, 15, { n: 56, sides: 6, closed: true }), '#fff3df', { ...S, vary: 0.02, paint: (p, _n, c) => { if (Math.sin(Math.atan2(p.x, p.z) * 15 + p.y * 60) > 0.55) c.set('#e8604f'); } });
}
const hosts = {
  /** A rabbit: long ears, one bent. */
  suzu: (m) => host(m, { coat: '#fbe9d6', inner: '#ffb3b0', iris: '#d2476a', ears: [[0.115, 1.42, -0.02, 0.07], [0.135, 1.53, -0.025, 0.074], [0.15, 1.64, -0.03, 0.07], [0.158, 1.73, -0.03, 0.05]], muzzle: [0.085, 0.07] }),
  /** A fox: sharp ears with black tips. */
  ren: (m) => host(m, { coat: '#ee7f3c', inner: '#5a2f2a', iris: '#e0902c', tip: ['#4a2a28', 1.50], whiskers: true, ears: [[0.185, 1.37, -0.01, 0.105], [0.212, 1.455, -0.01, 0.075], [0.232, 1.535, -0.01, 0.047], [0.248, 1.60, -0.01, 0.022]] }),
  /** A cat in blue grey. */
  nami: (m) => host(m, { coat: '#aba3b4', iris: '#3f9f86', whiskers: true, ears: [[0.175, 1.36, 0, 0.11], [0.205, 1.44, 0, 0.078], [0.225, 1.51, 0, 0.046], [0.238, 1.56, 0, 0.022]] }),
  /** A bear: round ears, a wide muzzle. */
  kumo: (m) => host(m, { coat: '#93583f', belly: '#eccfa6', inner: '#e69581', iris: '#9a5a2a', ears: [[0.225, 1.365, -0.01, 0.075], [0.25, 1.4, -0.01, 0.082, 1, 1, 0.6]], muzzle: [0.115, 0.08] }),
};

/** A stone seen from above: feet, a hollow, moss. */
const foot = (m, w, h) => m.put(lathe([[0, 0], [w, 0], [w * 1.02, h * 0.3], [w * 0.9, h * 0.8], [w * 0.8, h], [0, h]], 8, { hard: 0.5 }), '#a9aba0', { ...S, paint: mossy(0.6) });

const pieces = {
  stall,
  ...Object.fromEntries(Object.entries(hosts).map(([name, make]) => [`host-${name}`, make])),
  /** A pole of the garlands: 2.1 tall, an arm towards +z with its lantern. */
  ...Object.fromEntries(dye.map((mat, i) => [`pole-${i}`, (m) => {
    foot(m, 0.13, 0.12);
    m.put(tube([[0, 0.08, 0], [0, 1, 0], [0, 2.04, 0]], (t) => 0.043 - t * 0.008, { n: 4, sides: 14 }), '#8c3a30', { ...S, vary: 0.03, paint: grain('y', 0.7) });
    for (const y of [0.17, 0.62, 1.9]) gold(m, lathe([[0.036, -0.022], [0.052, -0.016], [0.052, 0.016], [0.036, 0.022]], 14, { hard: 0.8 }).translate(0, y, 0));
    gold(m, lathe([[0, 0], [0.05, 0.005], [0.06, 0.035], [0.035, 0.06], [0.05, 0.085], [0.03, 0.13], [0, 0.17]], 14, { hard: 0.7 }).translate(0, 2.03, 0), 0.12);
    m.put(tube([[0, 1.86, 0.02], [0, 1.97, 0.12], [0, 1.965, 0.25], [0, 1.93, 0.29]], 0.017, { n: 8, sides: 8 }), '#3f2a2c', S);
    m.at([0, 1.925, 0.285], 0, () => lantern(m, 0.125, 0.27, { mat, cord: 0.05 }));
  }])),
  /** A cord with seven little flags, 1.6 long along x, its ends at y = 0. */
  garland(m) {
    const at = (x) => -0.2 * (1 - (x / 0.8) ** 2);
    m.put(rope([-0.8, -0.4, 0, 0.4, 0.8].map((x) => [x, at(x), 0]), 0.024, 22, { n: 60, sides: 4 }), '#e8cf9a', { ...S, vary: 0.04 });
    for (let i = 0; i < 7; i++) {
      const x = -0.66 + i * 0.22, y = at(x), mat = dye[i % 3];
      cloth(m, 5, 4, (u, v) => { const w = (v - 0.5) * 0.17; return [x + w * (1 - 0.12 * u), y - 0.004 - u * (0.2 + (u > 0.9 ? 0.04 * (1 - Math.abs(v * 2 - 1)) : 0)), 0.014 * Math.sin(v * 5 + i * 1.9) * u]; }, { mat, paint: (p, _n, c) => c.multiplyScalar(p.y < y - 0.165 || p.y > y - 0.025 ? 0.78 : 1), glow: 0.08 });
      near(m, () => { for (const s of [1, -1]) m.at([x, y - 0.1, s * 0.02], s > 0 ? 0 : Math.PI, () => crest(m, 0, 0, 0, 0.04, '#fffaf0')); });
    }
  },
  /** A lantern on a long cord, to hang from the boughs. */
  ...Object.fromEntries(dye.map((mat, i) => [`hanging-${i}`, (m) => lantern(m, 0.135, 0.3, { mat, cord: 0.95 })])),
  /** A mast of the festival: 3.6 tall, lacquered, with green bamboo leaves and paper streamers at the top. Its front is +z. */
  mast(m) {
    foot(m, 0.12, 0.1);
    m.put(tube([[0, 0.06, 0], [0, 1.8, 0], [0, 3.5, 0]], (t) => 0.045 - t * 0.014, { n: 4, sides: 12 }), '#8c3a30', { ...S, vary: 0.03, paint: grain('y', 0.7) });
    for (const y of [0.16, 0.7, 2.2, 3.36]) gold(m, lathe([[0.034, -0.022], [0.052, -0.016], [0.052, 0.016], [0.034, 0.022]], 12, { hard: 0.8 }).translate(0, y, 0));
    gold(m, lathe([[0, 0], [0.045, 0.005], [0.055, 0.035], [0.03, 0.06], [0.045, 0.085], [0.028, 0.13], [0, 0.17]], 12, { hard: 0.7 }).translate(0, 3.48, 0), 0.12);
    for (let i = 0; i < (few ? 5 : 11); i++) {
      const a = i * 2.4, y = 3.0 + (i % 5) * 0.075, l = 0.24 + 0.06 * (i % 3);
      cloth(m, 5, 2, (u, v) => { const w = (v - 0.5) * 0.065 * Math.sin(Math.PI * Math.min(1, u * 0.9 + 0.12)), r = 0.03 + u * l; return [Math.cos(a) * r - Math.sin(a) * w, y + 0.1 * Math.sin(u * 2.6) - 0.12 * u * u, Math.sin(a) * r + Math.cos(a) * w]; }, { color: i % 2 ? '#5f9a4c' : '#79b057', thick: 0.003 });
    }
    near(m, () => { for (let i = 0; i < 3; i++) { const a = 0.6 + i * 2.1, mat = dye[i]; cloth(m, 7, 3, (u, v) => { const w = (v - 0.5) * 0.07, r = 0.075 + 0.05 * u; return [Math.cos(a) * r - Math.sin(a) * w, 2.96 - u * 0.5, Math.sin(a) * r + Math.cos(a) * w + 0.018 * Math.sin(u * 7 + i)]; }, { mat, glow: 0.06 }); } });
  },
  /** A cord 5.68 long along x, its ends at y = 0, with six paper lanterns (three/Festival.tsx knows where they are). */
  festoon(m) {
    const long = 5.68, at = (x) => -0.62 * (1 - (2 * x / long) ** 2), xs = Array.from({ length: 13 }, (_, i) => long * (i / 12 - 0.5));
    m.put(tube(xs.map((x) => [x, at(x), 0]), 0.013, { n: few ? 14 : 36, sides: few ? 3 : 6 }), '#c9a468', { ...S, vary: 0.05 });
    for (let i = 0; i < 6; i++) { const x = long * ((i + 0.5) / 6 - 0.5); m.at([x, at(x), 0], 0, () => lantern(m, 0.19, 0.42, { mat: dye[i % 3], cord: 0.12 })); }
  },
  /** A bench 1.95 wide: slats, turned arms, a cushion. The seat at 0.484 and the back behind (-z), as people sit there. */
  bench(m) {
    for (const s of [-1, 1]) {
      for (const z of [-0.22, 0.2]) board(m, [s * 0.86, 0, z], [s * 0.86, z < 0 ? 0.9 : 0.64, z * (z < 0 ? 1.22 : 1)], 0.075, 0.075, DARK);
      board(m, [s * 0.86, 0.33, -0.22], [s * 0.86, 0.33, 0.22], 0.06, 0.07, DARK); board(m, [s * 0.86, 0.12, -0.21], [s * 0.86, 0.12, 0.2], 0.045, 0.045, DARK);
      m.put(beam([[s * 0.86, 0.68, -0.25], [s * 0.86, 0.665, 0], [s * 0.86, 0.655, 0.24], [s * 0.86, 0.62, 0.3]], 0.085, 0.036, { n: 8 }), WOOD, { ...S, paint: grain('z') });
      gold(m, ball(0.02, [1, 1, 0.7], 9).translate(s * 0.86, 0.58, 0.242));
    }
    for (let i = 0; i < 4; i++) board(m, [-0.97, 0.395, -0.185 + i * 0.125], [0.97, 0.395, -0.185 + i * 0.125], 0.115, 0.045);
    board(m, [-0.86, 0.335, 0.2], [0.86, 0.335, 0.2], 0.04, 0.06, DARK);
    for (let i = 0; i < 9; i++) { const x = lerp(-0.72, 0.72, i / 8); board(m, [x, 0.43, -0.235], [x, 0.8, -0.262], 0.075, 0.024); }
    m.put(beam([[-0.99, 0.845, -0.268], [-0.5, 0.875, -0.268], [0, 0.885, -0.268], [0.5, 0.875, -0.268], [0.99, 0.845, -0.268]], 0.07, 0.075, { n: 12 }), DARK, { ...S, paint: grain('x') });
    for (const s of [-1, 1]) gold(m, box(0.05, 0.09, 0.084, { b: 0.014 }).translate(s * 0.985, 0.8, -0.268));
    crest(m, 0, 0.885, -0.228, 0.036); crest(m, 0, 0.885, -0.31, 0.03);
    // Two cushions, full in the middle, buttoned.
    for (const s of [-1, 1]) {
      const at = (u, v) => { const x = (u - 0.5) * 2, z = (v - 0.5) * 2, edge = (1 - x ** 6) * (1 - z ** 6); return [s * 0.405 + x * 0.385, 0.42 + 0.064 * edge ** 0.4 - 0.022 * Math.exp(-(x * x + z * z) * 30), 0.01 + z * 0.2]; };
      m.put(sheet(18, 12, at, null, true), '#ffffff', { ...S, mat: 'accent', vary: 0.02, glow: 0.03, paint: (p, _n, c) => c.multiplyScalar(0.84 + 0.18 * smoothstep(p.y, 0.42, 0.48)) });
      gold(m, ball(0.014, [1, 0.6, 1], 8).translate(s * 0.405, 0.464, 0.01));
      near(m, () => { for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) m.put(ball(0.018, [1, 1, 1], 7).translate(s * 0.405 + x * 0.385, 0.425, 0.01 + z * 0.2), GOLD, S); });
    }
  },
  /** The lamp of the path: stone, six sides, 0.76 tall. */
  lamp: (m) => { m.mats = { ...m.mats }; const put = m.put.bind(m); m.put = (g, c, o = {}) => put(g, c, o.mat === 'lamp' ? { ...o, glow: 0.9 } : { dirt: 0.5, ...o }); toro(m, 0.76, { moss: 0.8 }); m.put = put; },
  /** The stele of the works: its foot. */
  stele(m) {
    m.put(lathe([[0, 0], [0.56, 0], [0.58, 0.05], [0.52, 0.1], [0.5, 0.11], [0.5, 0.17], [0.42, 0.24], [0.36, 0.28], [0, 0.28]], 8, { hard: 0.35 }), '#8f948f', { ...S, paint: mossy(0.8) });
    m.put(lathe([[0, 0.26], [0.33, 0.26], [0.35, 0.3], [0.31, 0.36], [0.285, 0.62], [0.27, 0.92], [0.3, 1.0], [0.34, 1.03], [0.34, 1.07], [0.29, 1.1], [0, 1.1]], 24, { hard: 0.6 }), '#b4b8b2', { ...S, paint: (p, n, c) => { mossy(0.4)(p, n, c); c.multiplyScalar(0.9 + 0.16 * noise(p.x * 15, p.y * 15, p.z * 15)); } });
    m.put(new THREE.TorusGeometry(0.41, 0.05, few ? 6 : 12, few ? 20 : 56).translate(0, 1.55, 0), GOLD, { ...S, paint: gilt, glow: 0.05 });
    for (const s of [-1, 1]) { m.put(lathe([[0, 0], [0.392, 0], [0.392, 0.012], [0.372, 0.02], [0.36, 0.012], [0.12, 0.022], [0, 0.024]], 40, { hard: 0.7 }).rotateX((s * Math.PI) / 2).translate(0, 1.55, s * 0.016), '#2d4a55', { ...S, vary: 0, paint: (p, _n, c) => { const r = Math.hypot(p.x, p.y - 1.55); c.multiplyScalar(0.8 + 0.3 * noise(p.x * 9, p.y * 9, 3)); if (r > 0.357) c.set('#d79a38'); } }); near(m, () => { for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU; gold(m, ball(0.011, [1, 1, 0.6], 6).translate(Math.sin(a) * 0.335, 1.55 + Math.cos(a) * 0.335, s * 0.036)); } }); }
    for (const s of [-1, 1]) m.put(tube([[s * 0.1, 1.08, 0], [s * 0.24, 1.12, 0], [s * 0.33, 1.24, 0]], (t) => 0.035 - 0.012 * t, { n: 7, sides: 9 }), GOLD, { ...S, paint: gilt });
  },
  /** One ring of gold for each work, around the stele: radius 1. */
  ring: (m) => gold(m, new THREE.TorusGeometry(1, 0.035, few ? 4 : 8, few ? 16 : 40).rotateX(Math.PI / 2).scale(1, 0.8, 1), 0.08),
  /** A pearl for each work, on the edge of the disc. */
  pearl: (m) => m.put(ball(0.036, [1, 1, 1], 12), '#fff6e2', { ...S, vary: 0, ao: 0, glow: 0.25, paint: (p, n, c) => c.lerp(k2.set('#ffc9b8'), 0.5 * smoothstep(-n.y, -0.2, 0.9)) }),
  /** A standard beside the stele: its pole goes under the ground, so one length serves for all. */
  standard(m) {
    m.put(tube([[0, -1.6, 0], [0, -0.8, 0], [0, 0, 0]], 0.03, { n: 3, sides: 12 }), '#8c3a30', { ...S, paint: grain('y', 0.7) });
    gold(m, lathe([[0, -0.02], [0.04, -0.015], [0.045, 0.02], [0.025, 0.04], [0.04, 0.065], [0, 0.13]], 12, { hard: 0.7 }), 0.12);
    m.put(tube([[-0.05, -0.05, 0], [0.33, -0.05, 0]], 0.012, { n: 1, sides: 8 }), '#3f2a2c', S); gold(m, ball(0.022, [1, 1, 1], 8).translate(0.335, -0.05, 0));
    cloth(m, 14, 6, (u, v) => [0.045 + v * 0.26, -0.065 - u * 0.66 - (u > 0.98 ? 0.04 * (1 - Math.abs(v * 2 - 1)) : 0), 0.02 * Math.sin(v * 5 + u * 4) * (0.3 + u)], { mat: 'accent', glow: 0.06, paint: (p, _n, c) => { if (p.x < 0.07 || p.x > 0.28 || p.y > -0.1 || p.y < -0.67) c.multiplyScalar(0.7); } });
    for (const s of [1, -1]) m.at([0.175, -0.38, s * 0.032], s > 0 ? 0 : Math.PI, () => crest(m, 0, 0, 0, 0.075));
  },
  /** The spirit of the tree: a cut crystal in its golden cap, hanging from (0, 0, 0) by a long thread. */
  wish(m) {
    m.put(tube([[0, 1.5, 0], [0, 0.8, 0], [0, 0.24, 0]], 0.004, { n: 1, sides: 4 }), '#f4e2b4', { ...S, glow: 0.1 });
    gold(m, lathe([[0, 0.172], [0.040, 0.168], [0.052, 0.186], [0.030, 0.2], [0.018, 0.226], [0.024, 0.24], [0, 0.252]], 12, { hard: 0.7 }), 0.12);
    // A cut stone: a crown of small faces, a girdle, long faces to the point. It is bright inside and at the edges.
    const cut = [[0.036, 0.178], [0.070, 0.128], [0.088, 0.078], [0.088, 0.058], [0.058, -0.052], [0.022, -0.152], [0, -0.182]], N = few ? 6 : 9;
    const stone = sheet(cut.length - 1, N, (u, v) => { const i = Math.round(u * (cut.length - 1)), [r, y] = cut[i], a = (v * N + (i % 2) * 0.5) * (TAU / N); return [Math.sin(a) * r, y, Math.cos(a) * r]; }, null, true);
    // Each face mirrors something else: one is deep, the next is white with light.
    const spark = (n) => noise(n.x * 5.3 + 7, n.y * 6.1 + 2, n.z * 5.3), flash = (n) => smoothstep(spark(n), 0.46, 0.64);
    m.put(crease(stone, 0.02), '#ffffff', { ...S, mat: 'spark', vary: 0, ao: 0, glow: (p) => 0.36 + 0.4 * smoothstep(-p.y, -0.12, 0.17), paint: (p, n, c) => c.multiplyScalar(0.70 + 0.62 * smoothstep(spark(n), 0.25, 0.6) + 0.22 * smoothstep(-p.y, -0.1, 0.16)).lerp(k2.set('#ffffff'), 0.85 * flash(n)) });
    // The light runs along the edges.
    near(m, () => { for (let i = 0; i < N; i++) for (const [j, k] of [[2, 3], [3, 4], [4, 5]]) { const at = (q, w) => { const a = (w + (q % 2) * 0.5) * (TAU / N); return [Math.sin(a) * cut[q][0] * 1.004, cut[q][1], Math.cos(a) * cut[q][0] * 1.004]; }; m.put(tube([at(j, i), at(k, i)], 0.0013, { n: 1, sides: 3 }), '#ffffff', { ...S, mat: 'spark', vary: 0, ao: 0, glow: 0.8, paint: (_p, _n, c) => c.lerp(k2.set('#ffffff'), 0.6) }); } });
    // The wish itself: a strip of paper with a line of writing, a small tassel under the stone.
    m.at([0, -0.178, 0], [0, 0.4, 0], () => {
      gold(m, ball(0.012, [1, 1, 1], 8), 0.1);
      cloth(m, 5, 2, (u, v) => [(v - 0.5) * 0.062, -0.012 - u * 0.20, 0.012 * Math.sin(u * 4.2)], { color: '#fff4de', glow: 0.22, thick: 0.002, paint: (p, _n, c) => { if (p.y < -0.375 || p.y > -0.205) c.set('#e9a3a0'); } });
      near(m, () => { for (const s of [-1, 1]) for (let i = 0; i < 4; i++) m.put(box(0.018 - 0.004 * (i % 2), 0.007, 0.002).translate(0.002 * (i % 3), -0.062 - i * 0.030, 0.012 * Math.sin((0.062 + i * 0.03) * 21) + s * 0.004), '#4a3a44', { ...S, vary: 0 }); });
    });
  },
};

// The seal of the trade in the middle of the stele, on both sides, in the colour of the trade.
const mark = (m, g, glow = 0.5) => m.put(g, '#ffffff', { ...S, mat: 'accent', vary: 0, ao: 0.4, glow });
const line = (m, points, r = 0.022) => mark(m, tube(points.map(([x, y]) => [x, y, 0]), r, { n: 10, sides: 8 }));
const seals = {
  code(m) { for (const s of [-1, 1]) { mark(m, beam([[s * 0.1, 0.12, 0], [s * 0.2, 0, 0]], 0.036, 0.036)); mark(m, beam([[s * 0.2, 0.006, 0], [s * 0.1, -0.12, 0]], 0.036, 0.036)); } mark(m, beam([[0.045, 0.13, 0], [-0.045, -0.13, 0]], 0.034, 0.034)); },
  research(m) { mark(m, new THREE.TorusGeometry(0.105, 0.022, 8, few ? 14 : 30).translate(-0.03, 0.045, 0)); mark(m, beam([[0.05, -0.035, 0], [0.16, -0.15, 0]], 0.05, 0.04)); line(m, [[-0.085, 0.05], [-0.07, 0.085], [-0.04, 0.1]], 0.01); },
  data(m) { [0.1, 0.17, 0.13, 0.25].forEach((h, i) => mark(m, box(0.055, h, 0.036, { b: 0.01 }).translate(-0.12 + i * 0.08, -0.13, 0))); },
  design(m) { for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU; mark(m, ball(0.07, [0.62, 1.25, 0.35], 14).translate(0, 0.095, 0).rotateZ(a)); } mark(m, ball(0.032, [1, 1, 0.7], 10)); },
  ops(m) { mark(m, new THREE.TorusGeometry(0.1, 0.03, 8, few ? 14 : 30)); for (let i = 0; i < 8; i++) mark(m, box(0.045, 0.05, 0.04, { b: 0.01 }).translate(0, 0.115, 0).rotateZ((i / 8) * TAU)); mark(m, ball(0.032, [1, 1, 0.7], 10)); },
  writing(m) { mark(m, beam([[0.15, 0.16, 0], [-0.03, -0.04, 0]], 0.036, 0.03)); mark(m, new THREE.ConeGeometry(0.03, 0.11, few ? 6 : 12).rotateZ(Math.PI * 0.76).translate(-0.07, -0.085, 0)); line(m, [[-0.13, -0.15], [-0.04, -0.13], [0.03, -0.155], [0.14, -0.14]], 0.012); },
  other(m) { for (let i = 0; i < 5; i++) mark(m, ball(0.068, [0.72, 1.2, 0.35], 14).translate(0, 0.095, 0).rotateZ((i / 5) * TAU)); mark(m, ball(0.036, [1, 1, 0.7], 10)); },
};
for (const [name, make] of Object.entries(seals)) pieces[`seal-${name}`] = (m) => { for (const s of [1, -1]) m.at([0, 1.55, s * 0.055], s > 0 ? 0 : Math.PI, () => make(m)); };

export const square = land(pieces);
