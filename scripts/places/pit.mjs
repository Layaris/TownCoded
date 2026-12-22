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
/** The brazier of the dark room, unlit: the flame is `flame`. */
function brazier(m) {
  const n = sides(m, 26, 10);
  m.put(lathe([[0, 0], [0.44, 0], [0.47, 0.05], [0.42, 0.13], [0.24, 0.19], [0.17, 0.36], [0.19, 0.5], [0.16, 0.56], [0.2, 0.66], [0.38, 0.78], [0.48, 0.94], [0.5, 1.06], [0.46, 1.1], [0.42, 1.06], [0.36, 0.94], [0, 0.9]], n), '#4c4756', { ...still, paint: (p, nn, c) => c.lerp(k1.set('#7fa79a'), 0.35 * smoothstep(noise(p.x * 7, p.y * 7, p.z * 7), 0.5, 0.8)) });
  m.put(new THREE.TorusGeometry(0.485, 0.028, 6, n).rotateX(Math.PI / 2).translate(0, 1.07, 0), GOLD, { ...still, dirt: 0 });
  ringOf(3, (s, c, a) => { m.put(tube([[s * 0.42, 0.88, c * 0.42], [s * 0.6, 0.86, c * 0.6], [s * 0.6, 0.55, c * 0.6], [s * 0.38, 0.32, c * 0.38], [s * 0.46, 0.03, c * 0.46]], (t) => 0.055 - 0.015 * t, { n: 10, sides: 7 }), GOLD, { ...still, dirt: 0 }); m.put(ball(0.085, [1.1, 0.6, 1.1], 9).translate(s * 0.47, 0.05, c * 0.47), GOLD, { ...still, dirt: 0 }); });
  // Charcoal.
  for (let i = 0; i < (m.afar ? 5 : 13); i++) { const a = i * 2.4, d = 0.32 * Math.sqrt(m.random()); m.put(rock(0.1, m.random, { squash: [1.3, 0.7, 0.9] }).translate(Math.sin(a) * d, 0.95 + m.random() * 0.05, Math.cos(a) * d), i % 3 ? '#2b2730' : '#4a3a3c', still); }
}
const fire = (m) => { flame(m, 0, 0, 0, 1); flame(m, 0.15, 0, 0.05, 0.6, '#ff8a3a'); flame(m, -0.14, 0, 0.02, 0.7, '#ff9a3c'); flame(m, 0.01, 0, -0.14, 0.55, '#ff7a34'); };
/** The big round lantern of the ceilings. */
const lantern = (m) => {
  chochin(m, 0.34, 0.7, { cord: 0.5, ribs: m.afar ? 5 : 11, sides: sides(m, 24, 10), paper: '#ffd08a', band: '#c43f36' });
  if (!m.afar) for (const s of [-1, 1]) m.put(tube([[s * 0.2, -0.56, 0], [s * 0.31, -0.7, 0.02], [s * 0.3, -1.0, 0.02]], 0.012, { n: 6, sides: 5 }), '#c43f36', still);
};
/** The lamp carried in the dark: a paper cage on a short handle, held from the top. */
function lamp(m) {
  const R = 0.2, H = 0.42;
  ringOf(6, (s, c) => { m.put(tube([[s * R, 0, c * R], [s * R * 1.08, H / 2, c * R * 1.08], [s * R * 0.9, H, c * R * 0.9]], 0.014, { n: 5, sides: 5 }), INK, still); });
  m.put(lathe([[R * 0.93, 0.02], [R * 1.02, H / 2], [R * 0.84, H - 0.02]], 6, { hard: 0 }), '#ffe2a2', { ...lit, glow: 1 });
  m.put(lathe([[0, -0.05], [0.16, -0.05], [0.24, -0.015], [0.24, 0.02], [0, 0.025]], 6, { hard: 0.3 }), LAC, still);
  m.put(lathe([[0.25, H - 0.01], [0.26, H + 0.015], [0.13, H + 0.09], [0.05, H + 0.14], [0, H + 0.15]], 6, { hard: 0.3 }), NIGHT, still);
  m.put(new THREE.TorusGeometry(0.07, 0.013, 6, 18).translate(0, H + 0.21, 0), GOLD, { ...still, dirt: 0 });
  m.put(ball(0.03, [1, 1, 1], 9).translate(0, -0.08, 0), GOLD, { ...still, dirt: 0 });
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
