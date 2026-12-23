// The upside-down pagoda under the island: its gate, and what stands in its six rooms (three/AbyssScene.tsx).
// Feet at y = 0, sizes in tiles; `lantern` and `bell` hang from (0,0,0). One material, `glow` in the alpha, near and `m.afar`, as in play.mjs.
import * as THREE from 'three';
import { chochin, grain, hip, mossy, shimenawa } from './parts.mjs';
import { TAU, ball, beam, box, crease, lathe, lerp, noise, rgb, rock, sheet, smoothstep, tube } from './kit.mjs';

const k1 = rgb('#fff'), lit = { mat: 'still', dirt: 0, ao: 0.3 }, still = { mat: 'still' };
const LAC = '#8e2b2a', NIGHT = '#3a3560', INK = '#241d2c', GOLD = '#e0a93f', COLD = '#8fd8ff', GHOST = '#b69cff', ROCK = '#8d8a9c';
const ringOf = (n, f, from = 0) => { for (let i = 0; i < n; i++) { const a = from + (i / n) * TAU; f(Math.sin(a), Math.cos(a), a, i); } };
const sides = (m, near, far) => (m.afar ? far : near);
/** A flame: `h` high, standing on (x, y, z). */
function flame(m, x, y, z, h, color = '#ffb04a', heart = '#fff0b8') {
  const shape = (k) => [[0, 0], [0.17, 0.05], [0.25, 0.2], [0.21, 0.42], [0.11, 0.68], [0.04, 0.88], [0, 1]].map(([r, t]) => [r * h * k, t * h * (k > 0.8 ? 1 : 0.62)]);
  m.put(lathe(shape(1), sides(m, 18, 8), { hard: 0 }).translate(x, y, z), color, { ...lit, glow: 1 });
  m.put(lathe(shape(0.55), 10, { hard: 0 }).translate(x, y + 0.01, z + h * 0.1), heart, { ...lit, glow: 1 });
}
/** A band of gold with its bosses around a pillar. */
function band(m, r, y, h, n = 10) {
  m.put(lathe([[r, 0], [r + 0.03, h * 0.15], [r + 0.03, h * 0.85], [r, h]], sides(m, 28, 12)).translate(0, y, 0), GOLD, { ...still, dirt: 0, glow: 0.05 });
  if (!m.afar) ringOf(n, (s, c, a) => m.put(ball(h * 0.17, [1, 1, 0.6], 8).rotateY(a).translate(s * (r + 0.035), y + h / 2, c * (r + 0.035)), '#f6cf78', { ...still, dirt: 0 }));
}
/** Three upside-down storeys, hanging from (0,0,0) by the wide one: the pagoda itself, small. */
function hanging(m, k) {
  let y = 0;
  [1, 0.8, 0.62].forEach((w, i) => {
    m.at([0, y * k, 0], [Math.PI, 0, 0], () => {
      hip(m, { up: [0.2 * w * k, 0.2 * w * k], down: [0.52 * w * k, 0.52 * w * k], top: 0.24 * k, eave: 0.04 * k, color: NIGHT, pitch: 0.11 * k / 0.78, rows: k < 0.6 ? 2 : 3, rafters: m.afar ? 0 : k < 0.6 ? 3 : 5, high: 0.045 * k, thick: 0.02, size: 0.016, lift: 0.09 * k });
    });
    const b = 0.27 * w * k;
    m.put(box(b * 2, 0.24 * k, b * 2, { b: 0.01 }).translate(0, (y - 0.46) * k, 0), '#ffce86', { ...lit, glow: 0.85, paint: (p, _n, c) => { if (Math.abs(((p.x / b) * 2.5) % 1) < 0.12) c.multiplyScalar(0.8); } });
    for (const x of [-1, 1]) for (const z of [-1, 1]) m.put(box(0.035 * k, 0.26 * k, 0.035 * k).translate(x * b, (y - 0.47) * k, z * b), LAC, still);
    for (const q of [0, 1, 2, 3]) m.at([0, (y - 0.37) * k, 0], q * Math.PI / 2, () => { m.put(box(b * 2.1, 0.022 * k, 0.025 * k).translate(0, 0, b), LAC, still); m.put(box(0.02 * k, 0.2 * k, 0.02 * k).translate(0, -0.08 * k, b), LAC, still); });
    y -= 0.5;
  });
  // The spire points down.
  m.put(lathe([[0, -0.52], [0.012, -0.5], [0.02, -0.3], [0.05, -0.27], [0.02, -0.23], [0.06, -0.19], [0.025, -0.14], [0.075, -0.09], [0.04, -0.03], [0.09, 0]].map(([r, t]) => [r * k, t * k]), 14).translate(0, y * k, 0), GOLD, { ...still, dirt: 0, glow: 0.12 });
}

/** Where one goes down: a round well of old stone at the edge of the island, a dark gate behind it, the pagoda hanging in it. */
function gate(m) {
  const r = m.random;
  // Two steps of cut stones around the well.
  for (const [R, h, w, n] of [[1.62, 0.16, 0.42, 22], [1.24, 0.34, 0.34, 17]]) ringOf(n, (s, c, a) => {
    const len = (TAU * R) / n - 0.012;
    m.put(box(len, h * (0.96 + r() * 0.06), w, { b: 0.03 }).rotateY(a).translate(s * (R - w / 2), 0, c * (R - w / 2)), ROCK, { ...still, vary: 0.12, paint: mossy(0.45) });
  });
  // The light that comes up from below.
  m.put(sheet(sides(m, 12, 4), sides(m, 40, 18), (u, v) => { const a = v * TAU, d = u * 0.92; return [Math.sin(a) * d, 0.12 + 0.1 * u * u, Math.cos(a) * d]; }, null, true), '#ffffff', { ...lit, ao: 0, vary: 0, glow: 0.95, paint: (p, _n, c) => {
    const d = Math.hypot(p.x, p.z), a = Math.atan2(p.x, p.z), t = 0.5 + 0.5 * Math.sin(a * 3 + d * 9);
    c.set('#160b34').lerp(k1.set('#6b43d6'), smoothstep(d, 0.1, 0.95) * (0.35 + 0.65 * t)).lerp(k1.set('#a8ecff'), 0.55 * smoothstep(t, 0.75, 1) * smoothstep(d, 0.3, 0.9));
  } });
  m.at([0, 0, -1.06], 0, () => {
    // Black lacquer, not the red of the shrine.
    for (const s of [-1, 1]) {
      const x = (y) => s * lerp(1.32, 1.17, y / 3);
      m.put(lathe([[0.27, 0], [0.3, 0.06], [0.28, 0.2], [0.2, 0.24]], sides(m, 18, 8)).translate(s * 1.32, 0, 0), ROCK, { ...still, paint: mossy(0.5) });
      m.put(tube([[x(0), 0.1, 0], [x(1.5), 1.5, 0], [x(3), 3, 0]], (t) => lerp(0.16, 0.135, t), { n: 8, sides: sides(m, 18, 8), tip: false }), LAC, { ...still, paint: (p, _n, c) => { if (p.y < 0.7) c.set(INK); } });
      for (const y of [0.7, 2.24]) m.put(lathe([[0.15, 0], [0.18, 0.012], [0.18, 0.05], [0.15, 0.062]], 16).translate(x(y), y, 0), GOLD, { ...still, dirt: 0, glow: 0.06 });
      m.at([s * 1.62, 2.3, 0], 0, () => chochin(m, 0.13, 0.3, { cord: 0.14, ribs: 8, paper: '#b7dcff', band: '#5a48b8' }));
    }
    const curve = (y, w, lift) => Array.from({ length: 9 }, (_, i) => { const t = i / 4 - 1; return [t * w, y + lift * Math.abs(t) ** 2.4, 0]; });
    m.put(beam([[-1.72, 2.36, 0], [1.72, 2.36, 0]], 0.15, 0.2, { b: 0.02, n: 8 }), LAC, still);
    m.put(beam(curve(2.98, 1.9, 0.36), 0.26, 0.2, { b: 0.025, n: 14 }), LAC, still);
    m.put(beam(curve(3.12, 1.96, 0.37), 0.32, 0.05, { b: 0.01, n: 14 }), GOLD, { ...still, dirt: 0, glow: 0.06 });
    m.put(beam(curve(3.21, 2, 0.38), 0.38, 0.13, { b: 0.03, n: 14 }), NIGHT, still);
    m.put(box(0.3, 0.5, 0.1).translate(0, 2.45, 0), LAC, still);
    m.at([0, 2.4, 0.1], 0, () => { m.put(box(0.46, 0.5, 0.05, { b: 0.015 }), GOLD, { ...still, dirt: 0 }); m.put(box(0.38, 0.42, 0.06, { b: 0.01 }).translate(0, 0.04, 0.005), INK, still);
      // Its sign: an arrow of roofs that point down.
      for (const [y, w] of [[0.36, 0.26], [0.25, 0.19], [0.15, 0.12]]) m.put(crease(new THREE.ExtrudeGeometry(new THREE.Shape([[-w / 2, 0.03], [w / 2, 0.03], [w / 2 - 0.05, -0.045], [-w / 2 + 0.05, -0.045]].map(([x, z]) => new THREE.Vector2(x, z))), { depth: 0.012, bevelEnabled: false })).translate(0, y, 0.034), '#c9b6ff', { ...lit, glow: 0.7 }); });
    shimenawa(m, [-1.05, 2.18, 0.16], [1.05, 2.18, 0.16], { drop: 0.16, thick: 0.085, papers: 4, tassels: 3 });
  });
  m.at([0, 2.06, -0.9], 0, () => hanging(m, 0.78));
  for (const s of [-1, 1]) m.at([s * 1.3, 0.16, 0.62], 0, () => { m.put(lathe([[0, 0], [0.16, 0], [0.17, 0.05], [0.1, 0.09], [0.07, 0.3], [0.09, 0.34], [0.2, 0.42], [0.22, 0.5], [0.17, 0.5], [0.13, 0.44], [0, 0.44]], sides(m, 16, 8)), INK, still);
    // The fire itself is drawn by the page (three/AbyssGate.tsx); in the bowl only its embers.
    ringOf(7, (s1, c1, a) => m.put(rock(0.045, r, { squash: [1, 0.8, 1] }).rotateY(a).translate(s1 * 0.085, 0.455, c1 * 0.085), '#6d63d8', { ...lit, glow: 0.7 })); });
  if (!m.afar) for (let i = 0; i < 9; i++) { const a = 0.6 + i * 0.63, d = 1.72 + r() * 0.12; m.put(rock(0.07 + r() * 0.06, r, { squash: [1.2, 0.6, 1] }).translate(Math.sin(a) * d, 0.02, Math.cos(a) * d), ROCK, { ...still, paint: mossy(0.6) }); }
}
/** A pillar of the rooms: five tiles high, half a tile of radius. */
function pillar(m) {
  const n = sides(m, 30, 12);
  m.put(lathe([[0, 0], [0.62, 0], [0.64, 0.05], [0.6, 0.14], [0.5, 0.18], [0, 0.18]], n), ROCK, still);
  m.put(lathe([[0.42, 0.16], [0.425, 1.2], [0.415, 3.8], [0.39, 4.7]], n), LAC, { ...still, vary: 0.02, paint: (p, _n, c) => { const a = Math.atan2(p.x, p.z), wave = 0.34 * Math.abs(Math.sin(a * 4)); if (p.y < 0.95 + wave * 0.5) c.set(INK); c.multiplyScalar(0.92 + 0.12 * noise(p.x * 3, p.y * 0.7, p.z * 3)); } });
  band(m, 0.425, 1.3, 0.13); band(m, 0.425, 0.3, 0.12); band(m, 0.4, 4.1, 0.16, 12);
  // Four arms of stacked wood under the beams.
  for (const [y, w, h] of [[4.55, 0.62, 0.14], [4.74, 0.95, 0.12], [4.9, 1.3, 0.12]]) for (const a of [0, Math.PI / 2]) m.put(box(w, h, 0.2, { b: 0.025 }).rotateY(a).translate(0, y, 0), y > 4.8 ? NIGHT : '#a8563c', { ...still, paint: grain('x') });
  if (!m.afar) for (const a of [0, 1, 2, 3]) m.at([0, 0, 0], a * Math.PI / 2, () => m.put(box(0.13, 0.1, 0.13, { b: 0.02 }).translate(0, 4.8, 0.4), GOLD, { ...still, dirt: 0 }));
  // A long charm on the front and on the back.
  for (const a of [0, Math.PI]) m.at([0, 0, 0], a, () => m.put(sheet(6, 2, (u, v) => { const x = lerp(-0.13, 0.13, v); return [x, 3.55 - u * 1.25, Math.sqrt(0.43 ** 2 - x * x) + 0.012 + 0.03 * u * u]; }), '#efe2bb', { ...still, dirt: 0, glow: 0.12, paint: (p, _n, c) => { const y = (3.55 - p.y) / 1.25, w = Math.abs(p.x); if (w < 0.035 && y > 0.12 && y < 0.86) c.set('#b03336'); if (w > 0.1 && y > 0.05 && y < 0.95) c.multiplyScalar(0.82); } }));
}
/** The brazier of the dark room, unlit: a cauldron of old bronze on three clawed feet. The flame is `flame`. */
function brazier(m) {
  const n = sides(m, 40, 12), near = !m.afar;
  const bronze = { ...still, dirt: 0.5, paint: (p, _n, c) => { c.multiplyScalar(0.8 + 0.4 * noise(p.x * 9, p.y * 14, p.z * 9)); c.lerp(k1.set('#6fa08c'), 0.5 * smoothstep(noise(p.x * 6 + 3, p.y * 7, p.z * 6), 0.52, 0.8)); } };
  const gold = { ...still, dirt: 0, paint: (p, _n, c) => c.multiplyScalar(0.82 + 0.34 * noise(p.x * 22, p.y * 22, p.z * 22)) };
  const bowl = [[0, 0.42], [0.16, 0.43], [0.31, 0.49], [0.42, 0.6], [0.475, 0.74], [0.48, 0.86], [0.45, 0.95], [0.455, 0.985], [0.53, 1.02], [0.55, 1.05], [0.54, 1.085], [0.49, 1.09], [0.45, 1.05], [0.41, 0.99], [0, 0.93]];
  m.put(lathe(bowl, n), '#5b4a3a', bronze);
  for (const [r, y, w] of [[0.545, 1.066, 0.022], [0.482, 0.885, 0.014], [0.466, 0.70, 0.014]]) m.put(new THREE.TorusGeometry(r, w, 7, n).rotateX(Math.PI / 2).translate(0, y, 0), GOLD, gold);
  // Around the belly: squared clouds in relief, and a flower of gold between one leg and the next.
  if (near) ringOf(15, (_s, _c, a, i) => m.at([0, 0, 0], a, () => {
    const at = (x, y) => { const r = lerp(0.474, 0.489, smoothstep(y, 0.72, 0.82)); return [Math.sin(x / r) * r, y, Math.cos(x / r) * r]; };
    if (i % 5 === 0) { ringOf(8, (u, v) => m.put(ball(0.026, [1, 1, 0.6], 8).translate(u * 0.038, 0.795 + v * 0.038, 0.49), GOLD, gold)); m.put(ball(0.026, [1, 1, 0.9], 9).translate(0, 0.795, 0.498), '#f6cf78', gold); return; }
    m.put(tube([at(-0.075, 0.735), at(0.072, 0.735), at(0.072, 0.853), at(-0.045, 0.853), at(-0.045, 0.775), at(0.03, 0.775), at(0.03, 0.815), at(-0.01, 0.815)].flatMap((q, k, all) => (k ? [q.map((v, j) => lerp(all[k - 1][j], v, 0.12)), q.map((v, j) => lerp(all[k - 1][j], v, 0.88))] : [q])), 0.0075, { n: 46, sides: 5 }), '#a5824c', gold);
  }));
  // Legs: out from the belly, in at the shin, a paw with its claws.
  ringOf(3, (_s, _c, a) => m.at([0, 0, 0], a, () => {
    m.put(tube([[0, 0.60, 0.37], [0, 0.56, 0.49], [0, 0.42, 0.53], [0, 0.26, 0.47], [0, 0.12, 0.43], [0, 0.05, 0.47]], (t) => lerp(0.088, 0.048, smoothstep(t, 0, 0.7)) + 0.012 * smoothstep(t, 0.8, 1), { n: sides(m, 16, 7), sides: sides(m, 12, 7) }), '#5b4a3a', bronze);
    m.put(ball(0.075, [1.15, 0.72, 1.2], sides(m, 12, 7)).translate(0, 0.045, 0.485), GOLD, gold);
    if (near) {
      for (const q of [-1, 0, 1]) { m.put(ball(0.032, [0.9, 0.95, 1.35], 9).translate(q * 0.05, 0.034, 0.555 - Math.abs(q) * 0.018), GOLD, gold); m.put(tube([[q * 0.052, 0.04, 0.585 - Math.abs(q) * 0.018], [q * 0.055, 0.03, 0.615 - Math.abs(q) * 0.018], [q * 0.056, 0.004, 0.625 - Math.abs(q) * 0.018]], (t) => 0.013 * (1 - 0.8 * t), { n: 4, sides: 6 }), '#efe2c4', still); }
      // A curl on the hip, and the bronze that bends into it.
      for (const q of [-1, 1]) m.put(tube(Array.from({ length: 13 }, (_, i) => { const t = i / 12, k = t * Math.PI * 2.6, r = 0.062 * (1 - 0.8 * t); return [q * (0.086 + 0.01 * t), 0.55 + Math.sin(k) * r, 0.475 + Math.cos(k) * r]; }), (t) => 0.014 - 0.006 * t, { n: 22, sides: 6 }), GOLD, gold);
    }
  }));
  // Two ears with a ring that hangs from each.
  for (const q of [-1, 1]) m.at([0, 0, 0], q * Math.PI / 2 + Math.PI / 6, () => {
    m.put(tube([[-0.1, 1.05, 0.5], [-0.105, 1.17, 0.56], [-0.06, 1.23, 0.59], [0.06, 1.23, 0.59], [0.105, 1.17, 0.56], [0.1, 1.05, 0.5]], 0.026, { n: sides(m, 22, 8), sides: 8 }), '#5b4a3a', bronze);
    m.put(ball(0.034, [1, 1, 0.8], 9).translate(0, 0.945, 0.468), GOLD, gold);
    if (near) m.put(new THREE.TorusGeometry(0.062, 0.011, 7, 22).rotateX(-0.12).translate(0, 0.885, 0.503), GOLD, gold);
  });
  // Coals: grey outside, red where the fire is.
  for (let i = 0; i < sides(m, 30, 7); i++) {
    const a = i * 2.4, d = 0.4 * Math.sqrt((i + 0.5) / sides(m, 30, 7));
    m.put(rock(0.075 + 0.03 * m.random(), m.random, { squash: [1.3, 0.8, 0.95] }).translate(Math.sin(a) * d, 1.0 - d * 0.1 + m.random() * 0.03, Math.cos(a) * d), '#2b2730', { ...still, paint: (p, _n, c) => { const hot = smoothstep(noise(p.x * 17, p.y * 17, p.z * 17), 0.48, 0.7) * (1 - d); c.lerp(k1.set('#ff6a1c'), hot); }, glow: (p) => 1.3 * smoothstep(noise(p.x * 17, p.y * 17, p.z * 17), 0.48, 0.7) * (1 - d) });
  }
}
const fire = (m) => { flame(m, 0, 0, 0, 1); flame(m, 0.15, 0, 0.05, 0.6, '#ff8a3a'); flame(m, -0.14, 0, 0.02, 0.7, '#ff9a3c'); flame(m, 0.01, 0, -0.14, 0.55, '#ff7a34'); };
/** The big round lantern of the ceilings. */
const lantern = (m) => {
  chochin(m, 0.34, 0.7, { cord: 0.5, ribs: m.afar ? 5 : 11, sides: sides(m, 24, 10), paper: '#ffd08a', band: '#c43f36' });
  if (!m.afar) for (const s of [-1, 1]) m.put(tube([[s * 0.2, -0.56, 0], [s * 0.31, -0.7, 0.02], [s * 0.3, -1.0, 0.02]], 0.012, { n: 6, sides: 5 }), '#c43f36', still);
};
/** The lamp carried in the dark: paper between six slender posts with their fretwork, a roof that curls up, a tassel. */
function lamp(m) {
  const H = 0.42, gold = { ...still, dirt: 0 };
  const R = (y) => 0.2 * (1 + 0.09 * Math.sin((y / H) * Math.PI) - 0.09 * (y / H));
  m.put(lathe(Array.from({ length: 7 }, (_, i) => { const y = 0.012 + (i / 6) * (H - 0.03); return [R(y) * 0.93, y]; }), 6, { hard: 0.2 }), '#ffe2a2', { ...lit, glow: 1, paint: (p, _n, c) => c.lerp(k1.set('#ffb765'), 0.55 * smoothstep(Math.abs(p.y / H - 0.42), 0.1, 0.55)) });
  ringOf(6, (s, c, a) => {
    m.put(tube([0, 0.25, 0.5, 0.75, 1].map((t) => [s * R(t * H), t * H, c * R(t * H)]), 0.0125, { n: 8, sides: 6 }), INK, still);
    for (const y of [0.012, H - 0.012]) m.put(ball(0.018, [1, 1, 1], 8).translate(s * R(y), y, c * R(y)), GOLD, gold);
    if (m.afar) return;
    // The fretwork of one side: a hoop above and below, a small lattice, a flower in the middle.
    const b = a + Math.PI / 6, side = (x, y, out = 0.004) => { const r = R(y) * Math.cos(Math.PI / 6) + out, u = x * R(y); return [Math.sin(b) * r + Math.cos(b) * u, y, Math.cos(b) * r - Math.sin(b) * u]; };
    const rod = (q, w = 0.0045) => m.put(tube(q, w, { n: 5, sides: 5 }), INK, still);
    for (const y of [0.07, H - 0.075]) rod([side(-0.5, y), side(0.5, y)], 0.006);
    for (const x of [-0.25, 0, 0.25]) { rod([side(x, 0.01), side(x, 0.07)]); rod([side(x, H - 0.075), side(x, H - 0.02)]); }
    for (const x of [-1, 1]) { rod([side(x * 0.5, 0.15), side(x * 0.3, 0.07)]); rod([side(x * 0.5, H - 0.155), side(x * 0.3, H - 0.075)]); }
    if (Math.round(a / (Math.PI / 3)) % 2 === 0) ringOf(5, (u, v) => m.put(ball(0.016, [1, 1.2, 0.35], 8).rotateZ(-Math.atan2(u, v)).translate(u * 0.021, v * 0.021, 0).rotateY(b).translate(...side(0, 0.205, 0.002)), '#c8372d', { ...still, dirt: 0 }));
  });
  m.put(lathe([[0, -0.055], [0.12, -0.055], [0.16, -0.045], [0.235, -0.02], [0.24, 0.0], [0.225, 0.012], [0, 0.012]], 6, { hard: 0.3 }), LAC, still);
  m.put(lathe([[0.232, -0.028], [0.246, -0.018], [0.246, -0.004], [0.238, 0.002]], 6, { hard: 0.3 }), GOLD, gold);
  // The roof, hollow under the eave, a ridge on each corner that ends in a curl.
  m.put(lathe([[0.19, H - 0.012], [0.3, H - 0.004], [0.305, H + 0.012], [0.23, H + 0.035], [0.15, H + 0.075], [0.085, H + 0.125], [0.05, H + 0.165], [0, H + 0.17]], 6, { hard: 0.3 }), NIGHT, still);
  ringOf(6, (s, c) => m.put(tube([[s * 0.05, H + 0.165, c * 0.05], [s * 0.15, H + 0.082, c * 0.15], [s * 0.24, H + 0.036, c * 0.24], [s * 0.31, H + 0.016, c * 0.31], [s * 0.345, H + 0.034, c * 0.345], [s * 0.35, H + 0.06, c * 0.35]], (t) => 0.0125 - 0.005 * t, { n: sides(m, 12, 5), sides: 6 }), GOLD, gold));
  m.put(lathe([[0.055, H + 0.155], [0.064, H + 0.168], [0.04, H + 0.185], [0.026, H + 0.2], [0.034, H + 0.215], [0.02, H + 0.235], [0, H + 0.24]], 14), GOLD, gold);
  m.put(new THREE.TorusGeometry(0.06, 0.0115, 8, 24).translate(0, H + 0.295, 0), GOLD, gold);
  // Under the cage: a bead and a tassel.
  m.put(ball(0.026, [1, 0.9, 1], 12).translate(0, -0.08, 0), GOLD, gold);
  m.put(lathe([[0, -0.1], [0.018, -0.105], [0.024, -0.135], [0.018, -0.15], [0.03, -0.17], [0.036, -0.25], [0.03, -0.275], [0, -0.27]], 12), '#c8372d', { ...still, paint: (p, _n, c) => c.multiplyScalar(0.72 + 0.5 * Math.abs(Math.sin(Math.atan2(p.x, p.z) * 9))) });
}
/** An eave that curls up around a square of side 2, to be scaled: a roof upside down. The pagoda goes on below and above. */
function tier(m) {
  m.at([0, 0, 0], [Math.PI, 0, 0], () => hip(m, { up: [1, 1], down: [1.42, 1.42], top: 0.24, eave: 0, color: NIGHT, pitch: m.afar ? 0.2 : 0.1, rows: m.afar ? 3 : 6, rafters: m.afar ? 0 : 16, high: 0.06, thick: 0.03, size: 0.02, lift: 0.14 }));
  for (let q = 0; q < 4; q++) m.at([0, 0, 0], q * Math.PI / 2, () => {
    m.put(box(2.0, 0.05, 0.05).translate(0, -0.27, 0.99), LAC, still);
    m.put(box(1.94, 0.24, 0.03).translate(0, -0.5, 0.95), '#ffc777', { ...lit, glow: 0.7 });
    for (let i = 0; i <= 8; i++) m.put(box(i % 4 ? 0.02 : 0.055, 0.26, 0.05).translate(lerp(-0.95, 0.95, i / 8), -0.52, 0.965), LAC, still);
    m.put(box(2.0, 0.05, 0.06).translate(0, -0.55, 0.98), LAC, still);
  });
}
/** The gate over the procession, in the red of the shrines gone dark. */
function arch(m) {
  for (const s of [-1, 1]) {
    m.put(tube([[s * 5.6, -0.6, 0], [s * 5.45, 2.4, 0], [s * 5.3, 5.2, 0]], (t) => lerp(0.36, 0.3, t), { n: 10, sides: sides(m, 20, 9), tip: false }), LAC, { ...still, paint: (p, _n, c) => { if (p.y < 0.9) c.set(INK); } });
    m.put(lathe([[0.36, 0], [0.42, 0.03], [0.42, 0.1], [0.36, 0.13]], sides(m, 20, 9)).translate(s * 5.52, 0.9, 0), GOLD, { ...still, dirt: 0 });
    m.at([s * 4.4, 4.05, 0], 0, () => chochin(m, 0.27, 0.6, { cord: 0.4, ribs: m.afar ? 4 : 9, paper: '#bfe0ff', band: '#5a48b8' }));
  }
  const curve = (y, w, lift) => Array.from({ length: 9 }, (_, i) => { const t = i / 4 - 1; return [t * w, y + lift * Math.abs(t) ** 2.4, 0]; });
  m.put(beam([[-6.3, 4.2, 0], [6.3, 4.2, 0]], 0.3, 0.4, { b: 0.03, n: 8 }), LAC, still);
  m.put(beam(curve(5.25, 6.9, 0.7), 0.5, 0.42, { b: 0.04, n: 16 }), LAC, still);
  m.put(beam(curve(5.52, 7.0, 0.72), 0.58, 0.08, { b: 0.02, n: 16 }), GOLD, { ...still, dirt: 0 });
  m.put(beam(curve(5.7, 7.1, 0.74), 0.66, 0.26, { b: 0.05, n: 16 }), NIGHT, still);
  m.put(box(0.6, 1.1, 0.2).translate(0, 4.25, 0), LAC, still);
  if (!m.afar) shimenawa(m, [-4, 3.95, 0.25], [4, 3.95, 0.25], { drop: 0.45, thick: 0.17, papers: 7, tassels: 6 });
}
/** The lantern one buys with the seals: it burns with the light of the well. */
function decor(m) {
  m.put(rock(0.24, m.random, { squash: [1.3, 0.45, 1.1], detail: m.afar ? 1 : 2 }).translate(0, 0.04, 0), ROCK, { ...still, paint: mossy(0.5) });
  m.put(tube([[-0.05, 0, 0], [-0.13, 0.5, 0], [-0.08, 0.95, 0], [0.1, 1.12, 0], [0.24, 1.06, 0]], (t) => 0.042 - 0.018 * t, { n: 14, sides: 8 }), INK, { ...still, paint: grain('y') });
  m.at([0.24, 1.05, 0], 0, () => { m.put(tube([[0, 0, 0], [0, -0.07, 0]], 0.007, { n: 2, sides: 5 }), GOLD, still); m.at([0, -0.05, 0], 0, () => hanging(m, 0.44)); });
}
export const pit = { gate, pillar, brazier, fire, lantern, lamp, tier, arch, decor };
