// What the games on the island are played with: the hill of the king, the firework shell, the mask of who is "it", the crown,
// and the things one can hide as. Feet at y = 0 (the shell and the mask have their middle there), sizes in tiles.
// One material, `glow` in the alpha of the colours, near and `m.afar`, as for the courses (sky.mjs).
import * as THREE from 'three';
import { boulder } from './kit.mjs';
import { C, TAU, V, beam, box, clamp, crease, grain, lerp, mossy, noise, pine, rgb, rock, smoothstep, streamer, toro } from './parts.mjs';
import * as kit from './kit.mjs';
import { SNOW, ball, few, ice, land, lathe, leaves, mix, rope, sculpt, snowy, stone, tube, tuft } from './rings.mjs';
import { daisy, near } from './sky.mjs';

const k2 = rgb('#fff'), still = { mat: 'still', dirt: 0 };
const GOLD = '#f2b83f', PALE = '#ffe39a', DEEP = '#c98a2b';
const gilt = (p, n, c) => c.set(DEEP).lerp(k2.set(GOLD), smoothstep(n.y, -0.7, 0.2)).lerp(k2.set(PALE), 0.7 * smoothstep(n.y + 0.3 * noise(p.x * 20, p.y * 20, p.z * 20), 0.35, 1));
/** A flat crown, for banners: the outline of the old one. */
const crest = (k, depth) => new THREE.ExtrudeGeometry(new THREE.Shape([[-0.2, 0], [0.2, 0], [0.24, 0.24], [0.11, 0.13], [0, 0.3], [-0.11, 0.13], [-0.24, 0.24]].map(([x, y]) => new THREE.Vector2(x * k, y * k))), { depth, bevelEnabled: true, bevelSize: 0.005, bevelThickness: 0.004, bevelSegments: 1 });

// --- the hill: the game lifts whoever stands on it by this very curve (HILL and slope() of isleShapes.ts) --------------------------
const HILL = 0.72, R = 2.35, slope = (d) => HILL * (1 - smoothstep(d, R * 0.62, R * 1.28));
function hill(m, snow) {
  const wave = [m.random() * TAU, m.random() * TAU], s = 3.7, rings = m.afar ? 7 : 26, sides = m.afar ? 24 : 84;
  const spot = (t, d) => { const k = d / (R * 1.34), e = 1 + k * 0.03 * Math.sin(t * 5 + wave[0]) + k * 0.02 * Math.sin(t * 9 + wave[1]); return [Math.sin(t) * d * e, slope(d) + 0.015, Math.cos(t) * d * e]; };
  m.put(kit.sheet(rings, sides, (u, v) => spot(v * TAU, u * R * 1.34), null, true), '#ffffff', { ...still, vary: 0, ao: 0.7, paint: (p, _n, c) => {
    const d = Math.hypot(p.x, p.z), t = noise(p.x * 1.6 + s, 2, p.z * 1.6), f = noise(p.x * 13, 3, p.z * 13);
    if (snow) { c.set('#cfe0f2').lerp(k2.set(SNOW), smoothstep(t * 0.7 + f * 0.4, 0.2, 0.75)); return; }
    c.set('#679c4a').lerp(k2.set('#93c260'), smoothstep(t * 0.75 + f * 0.35, 0.25, 0.8)).multiplyScalar(0.95 + 0.1 * f);
    // Earth beaten by the feet, where the king stands.
    c.lerp(k2.set('#c8a874').multiplyScalar(0.88 + 0.24 * f), 0.85 * smoothstep(0.5 * noise(p.x * 3.2, 5, p.z * 3.2) + 0.95 - d / (R * 0.62), 0.28, 0.6));
  } });
  const N = 17;
  for (let i = 0; i < N; i++) { const t = (i / N) * TAU + 0.1, d = R * 0.7, r = 0.12 + (i % 3) * 0.028, [x, y, z] = spot(t, d); m.at([0, y - 0.03, 0], 0, () => stone(m, x, z, r, i % 2 ? '#cfc9bb' : '#b7b2a6', { squash: 0.62, paint: snow ? snowy(0.15, 0.6) : mossy(0.75, '#7aa848') })); }
  const tips = snow ? ['#eaf1f9', '#9fb2c6'] : ['#bfe47a', '#5f9b44'];
  for (let i = 0; i < (snow ? 34 : 100) * (m.afar ? 0.4 : 1); i++) { const t = i * 2.4 + m.random() * 0.5, d = R * (0.76 + 0.5 * Math.sqrt(m.random())), [x, y, z] = spot(t, d); m.at([0, y - 0.012, 0], 0, () => tuft(m, [x, z], 7, 0.12 + m.random() * 0.1, ...tips, { wide: 0.03, spread: 0.8, mat: 'still' })); }
  if (!snow) near(m, () => { for (let i = 0; i < 26; i++) { const t = i * 2.4 + 0.9, d = R * (0.78 + 0.42 * m.random()), [x, y, z] = spot(t, d); m.at([0, y - 0.01, 0], 0, () => daisy(m, x, z, 0.09 + m.random() * 0.06, ['#ffffff', '#ffd76a', '#ff9fc4', '#c9b3ff'][i % 4], 0.055)); } });
  banner(m, HILL, 2.35);
}
/** The standard of the king: a pole in lacquer and gold, a red cloth moved by the wind. */
function banner(m, y, tall) {
  m.at([0, y, 0], 0, () => {
    m.put(rock(0.2, m.random, { squash: [1.2, 0.5, 1.1], detail: m.afar ? 1 : 2 }).translate(0, 0.03, 0), '#b7b2a6', { ...still, paint: mossy(0.5) });
    m.put(tube([[0, -0.1, 0], [0, tall / 2, 0], [0, tall, 0]], 0.042, { n: 4, sides: 12 }), '#7a3b2c', { ...still, paint: grain('y', 1.4) });
    for (const h of [0.3, 0.36, 1.05, tall - 1.32, tall - 0.12]) m.put(lathe([[0.043, -0.03], [0.056, -0.022], [0.056, 0.022], [0.043, 0.03]], 12, { hard: 0.8 }).translate(0, h, 0), GOLD, { ...still, paint: gilt, glow: 0.08 });
    m.put(lathe([[0.04, 0], [0.07, 0.015], [0.05, 0.05], [0.035, 0.07], [0.075, 0.11], [0.085, 0.15], [0.06, 0.2], [0.02, 0.24], [0, 0.3]], 14, { hard: 0.8 }).translate(0, tall - 0.02, 0), GOLD, { ...still, paint: gilt, glow: 0.2 });
    m.put(tube([[-0.05, tall - 0.09, 0], [0.55, tall - 0.09, 0]], 0.019, { n: 2, sides: 8 }), '#7a3b2c', still);
    m.put(ball(0.034, [1, 1, 1], 9).translate(0.56, tall - 0.09, 0), GOLD, { ...still, paint: gilt, glow: 0.15 });
    const fold = (u, v) => [0.055 + v * 0.45 + 0.02 * Math.sin(u * 5) * u, tall - 0.11 - u * 1.12 + (u > 0.985 ? 0.09 * (1 - Math.abs(v * 2 - 1)) : 0), 0.045 * Math.sin(v * 7 + u * 3.5) * (0.25 + u)];
    const part = (u0, u1, v0, v1, rows, cols, color) => { for (const back of [false, true]) m.put(kit.sheet(m.afar ? 2 : rows, m.afar ? 2 : cols, (a, b) => { const p = fold(lerp(u0, u1, a), lerp(v0, v1, b)); return [p[0], p[1], p[2] + (back ? -0.003 : 0.003)]; }, null, !back), color, { ...still, vary: 0.02, ao: 0.5, glow: 0.08, paint: (p, _n, c) => c.multiplyScalar(0.9 + 0.14 * Math.sin(((p.x - 0.055) / 0.45) * 7 + (tall - p.y) * 3 + 0.9)) }); };
    part(0.03, 0.95, 0.09, 0.91, 18, 14, '#d4342f'); part(0.03, 0.95, 0, 0.09, 18, 1, '#f0c25a'); part(0.03, 0.95, 0.91, 1, 18, 1, '#f0c25a'); part(0, 0.03, 0, 1, 1, 14, '#f0c25a'); part(0.95, 1, 0, 1, 2, 14, '#f0c25a');
    for (const side of [1, -1]) m.at([0.285, tall - 0.76, side * 0.055], [0, side > 0 ? 0.1 : Math.PI + 0.1, 0], () => { m.put(crest(0.68, 0.01), PALE, { ...still, glow: 0.2 }); near(m, () => { for (const [x, h] of [[-0.155, 0.17], [0, 0.21], [0.155, 0.17]]) m.put(ball(0.016, [1, 1, 0.6], 7).translate(x, h, 0.008), '#fff6d8', { ...still, glow: 0.25 }); }); });
    near(m, () => { for (let i = 0; i < 4; i++) { const v = 0.12 + i * 0.25; m.put(new THREE.TorusGeometry(0.03, 0.007, 5, 12).rotateY(Math.PI / 2).translate(0.055 + v * 0.45, tall - 0.1, 0), PALE, still); } m.put(tube([[0.05, tall - 0.12, 0.02], [0.1, tall - 0.4, 0.06], [0.06, tall - 0.62, 0.05]], 0.011, { n: 6, sides: 5 }), '#f6e6bd', still); m.put(lathe([[0, -0.13], [0.03, -0.13], [0.018, -0.02], [0, 0]], 8).translate(0.06, tall - 0.62, 0.05), '#f0c25a', still); });
  });
}

/** A round of leaves that look out, each folded: [x, y, z, r] with a heart of shadow. */
function bush(m, [x, y, z, r], many, foot, tip, { wide = 0.088, long = 0.15, flat = 0.85 } = {}) {
  m.put(new THREE.IcosahedronGeometry(r * 0.86, few ? 1 : 2).scale(1, flat, 1).translate(x, y, z), mix(foot, '#1f3a26', 0.45), { ...still, vary: 0.05, ao: 0.6, paint: (p, _n, c) => c.multiplyScalar(0.8 + 0.4 * smoothstep(p.y, y - r, y + r)) });
  const list = [], n = m.afar ? Math.ceil(many / 4) : many, k = m.afar ? 1.7 : 1;
  for (let i = 0; i < n; i++) {
    const h = 1 - ((i + 0.5) / n) * 1.72, a = i * 2.399963 + m.random() * 0.5, e = Math.sqrt(1 - h * h), d = [Math.cos(a) * e, h, Math.sin(a) * e], L = long * k * (0.8 + m.random() * 0.45);
    const from = [x + d[0] * r * 0.8, y + d[1] * r * 0.8 * flat, z + d[2] * r * 0.8];
    // Lying on the round like scales, their tips a little up.
    const w = m.random() * TAU, t1 = V(-Math.sin(a), 0, Math.cos(a)), t2 = V(...d).cross(t1), g = t1.multiplyScalar(Math.cos(w)).addScaledVector(t2, Math.sin(w)).multiplyScalar(0.78).add(V(...d).multiplyScalar(0.5));
    const base = from.map((q, j) => q + d[j] * r * 0.09 - g.getComponent(j) * L * 0.4);
    list.push({ from: base, to: [base[0] + g.x * L, base[1] + g.y * L, base[2] + g.z * L], wide: wide * k, sag: 0.05, fold: 0.18, tone: h * 0.45 + (m.random() - 0.5) * 0.3 });
  }
  leaves(m, list, foot, tip, { mat: 'still', vary: 0.12, oval: true });
}
/** A camellia looking along `d`: two rounds of petals and a tuft of gold. */
function camellia(m, at, d, r, [low, high]) {
  const turn = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), V(...d).normalize()));
  m.at(at, [turn.x, turn.y, turn.z], () => {
    for (const [n, k, z, tilt] of m.afar ? [[5, 1, 0, 0.5]] : [[6, 1, 0, 0.35], [5, 0.66, 0.02, 0.75]]) for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + z * 30, w = r * k * 0.62;
      m.put(kit.sheet(m.afar ? 1 : 3, m.afar ? 2 : 5, (u, v) => { const q = (v - 0.5) * 2, x = r * k * (0.12 + 0.88 * u * (1 - 0.12 * q * q)), y = q * w * Math.sin(Math.PI * (0.16 + 0.62 * u)), h = z + u * u * r * k * tilt + q * q * 0.12 * r; return [Math.cos(a) * x - Math.sin(a) * y, Math.sin(a) * x + Math.cos(a) * y, h]; }), high, { ...still, vary: 0.07, glow: 0.05, ao: 0.5, paint: (p, _n, c) => c.set(low).lerp(k2.set(high), smoothstep(Math.hypot(p.x, p.y) / (r * k), 0.15, 0.85)) });
    }
    m.put(ball(r * 0.2, [1, 1, 0.8], 8).translate(0, 0, 0.03), '#ffcf4d', { ...still, glow: 0.1 });
    near(m, () => { for (let i = 0; i < 8; i++) m.put(ball(r * 0.06, [1, 1, 1], 5).translate(Math.cos(i * 0.785) * r * 0.22, Math.sin(i * 0.785) * r * 0.22, 0.05), '#fff0a8', still); });
  });
}

const pieces = {
  hill(m) { hill(m, false); },
  'hill-snow'(m) { hill(m, true); },

  /** A firework shell in paper: the fuse ends at (0.17, 0.62), where the game lights it. */
  bomb(m) {
    const gores = 12, bump = (a, y) => 1 - 0.022 * (1 - Math.abs(Math.sin((a * gores) / 2)) ** 0.5) * (1 - y * y) + 0;
    m.put(kit.sheet(m.afar ? 8 : 26, m.afar ? 24 : 96, (u, v) => { const t = (u - 0.5) * Math.PI, a = v * TAU, y = Math.sin(t), e = Math.cos(t) * bump(a, y); return [Math.sin(a) * e * 0.365, y * 0.36, Math.cos(a) * e * 0.365]; }, (u, v) => { const g = Math.floor(v * gores + 1e-6) % 2; return g ? '#fbe9c6' : '#e5463c'; }, true), '#ffffff', { ...still, vary: 0, glow: 0.12, ao: 0.6, paint: (p, _n, c) => c.multiplyScalar((0.74 + 0.3 * smoothstep(p.y, -0.36, 0.2)) * (0.94 + 0.1 * noise(p.x * 40, p.y * 9, p.z * 40))) });
    // Twisted cords: one around the middle and two crossing at the poles.
    const hoop = (turn, k = 0.378) => Array.from({ length: 16 }, (_, i) => { const a = (i / 16) * TAU; return V(Math.cos(a) * k, 0, Math.sin(a) * k).applyEuler(turn).toArray(); });
    for (const t of [new THREE.Euler(0, 0, 0), new THREE.Euler(Math.PI / 2, 0, 0), new THREE.Euler(Math.PI / 2, 0, Math.PI / 2)]) m.put(rope(hoop(t), 0.05, 13, { n: 91, sides: 4, closed: true }), '#efc571', { ...still, vary: 0.05, glow: 0.08 });
    near(m, () => { for (const a of [0, 1, 2, 3]) m.put(ball(0.04, [1, 1, 0.7], 9).translate(0, 0, 0.385).rotateY((a * Math.PI) / 2 + Math.PI / 4 * 0), '#d9a24c', still); });
    // The gilded cap and the fuse, plaited, burnt at its end.
    m.put(lathe([[0.17, 0.315], [0.185, 0.335], [0.165, 0.36], [0.13, 0.375], [0.12, 0.4], [0.085, 0.43], [0.045, 0.445], [0, 0.447]], 24, { hard: 0.6 }), GOLD, { ...still, glow: 0.16, paint: gilt });
    near(m, () => { for (let i = 0; i < 16; i++) m.put(ball(0.0135, [1, 1, 1], 6).translate(Math.sin((i / 16) * TAU) * 0.18, 0.337, Math.cos((i / 16) * TAU) * 0.18), PALE, { ...still, glow: 0.2 }); });
    m.put(rope([[0, 0.42, 0], [0.015, 0.5, 0], [0.07, 0.555, 0.012], [0.13, 0.575, 0.008], [0.17, 0.62, 0]], 0.062, 4.5, { n: 26, sides: 5, strands: 3 }), '#e9d8ae', { ...still, paint: (p, _n, c) => c.lerp(k2.set('#4a3730'), smoothstep(p.x, 0.12, 0.17)) });
    // The seal of the maker on both sides: a chrysanthemum of fire.
    for (const s of [1, -1]) m.at([Math.sin(Math.PI / 4) * s * 0.034, 0, Math.cos(Math.PI / 4) * s * 0.034], [0, s > 0 ? Math.PI / 4 : (Math.PI * 5) / 4, 0], () => {
      m.put(lathe([[0.15, -0.075], [0.158, 0], [0.158, 0.012], [0.146, 0.022], [0, 0.026]], 30, { hard: 0.7 }).rotateX(Math.PI / 2).translate(0, 0.02, 0.348), '#fff6e2', { ...still, glow: 0.18 });
      m.put(new THREE.TorusGeometry(0.152, 0.009, m.afar ? 3 : 6, m.afar ? 14 : 36).translate(0, 0.02, 0.362), GOLD, { ...still, glow: 0.15 });
      for (let i = 0; i < 16; i++) { if (m.afar && i % 2) continue; const a = (i / 16) * TAU, L = i % 2 ? 0.115 : 0.09; m.put(kit.sheet(1, 2, (u, v) => { const w = (v - 0.5) * 0.034 * Math.sin(Math.PI * (0.25 + 0.7 * u)), r = lerp(0.036, L, u); return [Math.sin(a) * r + Math.cos(a) * w, 0.02 + Math.cos(a) * r - Math.sin(a) * w, 0.3765 + (v === 0.5 ? 0.007 : 0)]; }, null, true), i % 2 ? '#f29a35' : '#d8392f', { ...still, glow: 0.2 }); }
      m.put(ball(0.028, [1, 1, 0.5], 10).translate(0, 0.02, 0.378), '#d8392f', { ...still, glow: 0.2 });
    });
  },

  /** The mask of who is "it": an ogre cut in wood and lacquered. */
  oni(m) {
    const list = [[0, 0.03, -0.02, 0.2, 1.12, 1.12, 0.62], [0, -0.14, 0.0, 0.14, 1.25, 0.95, 0.72]];
    for (const s of [-1, 1]) list.push([s * 0.115, 0.125, 0.075, 0.05, 1.75, 0.8, 0.9], [s * 0.165, -0.045, 0.065, 0.062, 1, 1, 0.9], [s * 0.075, -0.1, 0.105, 0.05, 1, 0.9, 0.8], [s * 0.215, 0.05, -0.03, 0.055, 0.8, 1.2, 0.8], [s * 0.035, 0.115, 0.1, 0.03, 1, 1.4, 1]);
    list.push([0, 0.015, 0.125, 0.036, 0.9, 1.7, 1], [0, -0.03, 0.15, 0.047, 1.05, 0.85, 1], [-0.045, -0.04, 0.13, 0.032], [0.045, -0.04, 0.13, 0.032], [0, -0.225, 0.07, 0.05, 1.3, 0.8, 1]);
    const skin = kit.blobs(list, 55), hole = (x, y, z, c, r) => Math.hypot((Math.abs(x) - c[0]) / r[0], (y - c[1]) / r[1], (z - c[2]) / r[2]) - 1;
    // Hollow behind, sockets for the eyes, a wide mouth.
    const field = (x, y, z) => Math.max(skin(x, y, z), -0.05 * hole(x, y, z, [0, 0, -0.17], [0.2, 0.26, 0.13]), -0.045 * hole(x, y, z, [0.105, 0.052, 0.15], [0.066, 0.046, 0.075]), -0.045 * hole(x, y + 0.35 * x * x * -1, z, [0, -0.158, 0.16], [0.125, 0.036, 0.075]));
    m.put(sculpt(field, [-0.32, -0.33, -0.17], [0.32, 0.32, 0.24], m.afar ? 0.03 : 0.0125), '#ffffff', { ...still, vary: 0, glow: 0.14, paint: (p, n, c) => {
      c.set('#a81f2c').lerp(k2.set('#e8392f'), smoothstep(p.z + 0.25 * n.z, -0.1, 0.25)).lerp(k2.set('#ff7a55'), 0.5 * smoothstep(n.y + 0.2 * n.z, 0.35, 1));
      const x = Math.abs(p.x);
      if (hole(p.x, p.y, p.z, [0, 0, -0.17], [0.212, 0.272, 0.142]) < 0) c.set('#5a3a2c');
      if (hole(p.x, p.y, p.z, [0.105, 0.052, 0.15], [0.074, 0.054, 0.083]) < 0) c.set('#3a1018');
      if (hole(p.x, p.y - 0.35 * p.x * p.x, p.z, [0, -0.158, 0.16], [0.133, 0.043, 0.083]) < 0) c.set('#43101a');
      // Golden lines of war on the cheeks and between the brows.
      const line = Math.min(Math.abs(p.y + 0.02 + 0.5 * (x - 0.2) ** 1), Math.abs(p.y + 0.065 + 0.5 * (x - 0.2)));
      if (x > 0.15 && x < 0.245 && p.z > 0.0 && line < 0.009) c.set('#f6c04a');
    } });
    for (const s of [-1, 1]) {
      m.put(ball(0.046, [1.12, 0.86, 0.8], 16).translate(s * 0.106, 0.052, 0.098), '#ffd04a', { ...still, glow: 0.4 });
      m.put(ball(0.017, [0.8, 1.3, 0.6], 9).translate(s * 0.099, 0.05, 0.131), '#22121a', still);
      near(m, () => m.put(ball(0.006, [1, 1, 1], 5).translate(s * 0.099 + 0.009, 0.064, 0.139), '#ffffff', { ...still, glow: 0.8 }));
      // Bushy brows, horns in rings, fangs.
      const hair = []; for (let i = 0; i < 9; i++) { const t = i / 8, x = s * lerp(0.035, 0.2, t), y = lerp(0.115, 0.175, t) - 0.02 * Math.sin(t * Math.PI); hair.push({ from: [x, y, 0.135 - t * t * 0.05], to: [x + s * 0.07, y + 0.035 + 0.03 * t, 0.15 - t * t * 0.075], wide: 0.045, sag: 0.1 }); }
      m.put(tube([[s * 0.03, 0.108, 0.13], [s * 0.1, 0.135, 0.136], [s * 0.2, 0.19, 0.085]], (t) => 0.021 * Math.sin(Math.PI * (0.2 + 0.72 * t)) + 0.004, { n: 8, sides: 8 }), '#241a24', still);
      leaves(m, hair, '#1f1620', '#4b3540', { mat: 'still' });
      m.put(tube([[s * 0.135, 0.2, -0.01], [s * 0.18, 0.3, 0.005], [s * 0.195, 0.4, 0.035], [s * 0.165, 0.49, 0.06]], (t) => 0.056 * (1 - t) ** 0.8 * (1 + (few ? 0 : 0.09 * Math.abs(Math.sin(t * 22)))) + 0.004, { n: 26, sides: 14 }), '#ffffff', { ...still, glow: 0.2, paint: (p, _n, c) => c.set('#c98f3a').lerp(k2.set('#fff0c0'), smoothstep(p.y, 0.2, 0.42)) });
      m.put(new THREE.TorusGeometry(0.062, 0.013, m.afar ? 4 : 7, m.afar ? 8 : 20).rotateX(Math.PI / 2).rotateZ(-s * 0.35).translate(s * 0.14, 0.212, -0.008), GOLD, { ...still, glow: 0.12, paint: gilt });
      m.put(tube([[s * 0.082, -0.178, 0.112], [s * 0.088, -0.13, 0.142], [s * 0.074, -0.082, 0.15]], (t) => 0.018 * (1 - t) + 0.002, { n: 6, sides: 8 }), '#fffbe8', { ...still, glow: 0.12 });
      m.put(tube([[s * 0.04, -0.128, 0.126], [s * 0.04, -0.165, 0.142], [s * 0.036, -0.192, 0.138]], (t) => 0.012 * (1 - t) + 0.002, { n: 4, sides: 7 }), '#fffbe8', { ...still, glow: 0.12 });
      // Tassels at the ears.
      m.put(tube([[s * 0.255, 0.03, 0], [s * 0.285, -0.03, 0.01], [s * 0.28, -0.1, 0.01]], 0.011, { n: 6, sides: 6 }), '#f3d27a', still);
      m.put(lathe([[0, -0.14], [0.03, -0.14], [0.024, -0.05], [0.012, 0], [0, 0.004]], 9, { hard: 0.8 }).translate(s * 0.28, -0.1, 0.01), '#fff0c8', still);
    }
    near(m, () => { for (let i = -2; i <= 2; i++) m.put(box(0.021, 0.024, 0.014, { b: 0.005, n: 1 }).translate(i * 0.0225, -0.147 + i * i * 0.0006, 0.118 - i * i * 0.002), '#fff6df', { ...still, glow: 0.08 }); });
    // The mane.
    const mane = []; for (let i = 0; i < (m.afar ? 12 : 44); i++) { const a = lerp(-0.35, Math.PI + 0.35, ((i * 7) % 44) / 43), k = 0.9 + m.random() * 0.4, x = Math.cos(a), y = Math.sin(a); mane.push({ from: [x * 0.2, 0.03 + y * 0.2, -0.05 - m.random() * 0.03], to: [x * 0.3 * k, 0.03 + y * 0.31 * k, -0.08 + m.random() * 0.05], wide: m.afar ? 0.13 : 0.085, sag: 0.05, tone: m.random() * 0.4 }); }
    leaves(m, mane, '#1f1620', '#54404a', { mat: 'still' });
  },

  /** The crown of the games: worn by who leads, and on the head of the statue. */
  crown(m) {
    const n = 7, r = 0.212, VEL = '#a3223c';
    m.put(lathe([[0.2, 0], [0.226, 0.003], [0.232, 0.014], [0.226, 0.025], [0.214, 0.032], [0.212, 0.07], [0.224, 0.078], [0.229, 0.088], [0.222, 0.098], [0.206, 0.1], [0.2, 0.09], [0.198, 0.01]], 56, { hard: 0.6 }), GOLD, { ...still, glow: 0.1, paint: gilt });
    // Velvet inside, gathered under a golden button.
    m.put(kit.sheet(m.afar ? 3 : 9, m.afar ? 14 : 48, (u, v) => { const a = v * TAU, q = (0.2 - 0.198 * u) * (1 - 0.03 * (1 - u) * Math.abs(Math.sin(a * 6))), h = 0.075 + 0.075 * Math.sin(u * Math.PI * 0.72) + 0.006 * Math.cos(a * 12) * (1 - u); return [Math.sin(a) * q, h, Math.cos(a) * q]; }), VEL, { ...still, ao: 0.6, paint: (p, _n, c) => { const a = Math.atan2(p.x, p.z); c.multiplyScalar(0.82 + 0.3 * (0.5 + 0.5 * Math.cos(a * 12))); } });
    m.put(ball(0.022, [1, 0.7, 1], 10).translate(0, 0.137, 0), GOLD, { ...still, paint: gilt, glow: 0.15 });
    m.put(lathe([[0, 0.004], [0.2, 0.004]], 24, { hard: 0 }), '#6d1a2c', still);
    const S = m.afar ? 2 : 9;
    for (let i = 0; i < n; i++) {
      const t = (i / n) * TAU, tall = i ? 0.155 : 0.19;
      // A leaf of gold that bends outwards, with a rib.
      for (const side of [1, -1]) m.put(kit.sheet(S, m.afar ? 2 : 6, (u, v) => { const q = (v - 0.5) * 2, w = 0.084 * (1 - u) ** 0.75 * (0.72 + 0.5 * Math.sin(Math.min(1, u * 1.5) * Math.PI)) + 0.006, a = t + (q * w) / r, R1 = r + 0.028 * u * u + 0.007 * (1 - q * q) * (1 - u) + side * 0.0045; return [Math.sin(a) * R1, 0.09 + tall * u, Math.cos(a) * R1]; }, null, side < 0), GOLD, { ...still, glow: 0.1, paint: gilt });
      const R2 = r + 0.028; m.put(ball(i ? 0.0245 : 0.03, [1, 1, 1], 14).translate(Math.sin(t) * R2, 0.098 + tall, Math.cos(t) * R2), '#fff7ea', { ...still, glow: 0.25, paint: (p, k, c) => c.lerp(k2.set('#e7b9c9'), 0.5 * smoothstep(-k.y, 0, 0.9)) });
      // Cut stones in their settings, pearls between them.
      const stoneAt = (a, y, size, color, sq = [1, 1.25, 0.6]) => m.at([Math.sin(a) * 0.221, y, Math.cos(a) * 0.221], [0, a, 0], () => { m.put(new THREE.TorusGeometry(size * 1.05, size * 0.24, m.afar ? 3 : 6, m.afar ? 7 : 16).scale(1, sq[1], 1), PALE, { ...still, glow: 0.12 }); m.put(crease(new THREE.IcosahedronGeometry(size, m.afar ? 0 : 1).scale(...sq), 0.2), color, { ...still, glow: 0.4, vary: 0.02, paint: (_p, k, c) => c.lerp(k2.set('#ffffff'), 0.45 * smoothstep(k.y + k.z * 0.3, 0.4, 1)) }); });
      stoneAt(t, 0.052, i ? 0.021 : 0.026, ['#ec3553', '#3fb7e6', '#38c48a'][i % 3]);
      if (!i) stoneAt(t, 0.155, 0.02, '#ec3553', [1, 1.4, 0.6]);
      near(m, () => { const b = t + Math.PI / n; m.put(ball(0.011, [1, 1, 1], 8).translate(Math.sin(b) * 0.219, 0.052, Math.cos(b) * 0.219), '#fff3e2', { ...still, glow: 0.2 }); m.put(ball(0.013, [1, 1, 1], 8).translate(Math.sin(b) * 0.22, 0.115, Math.cos(b) * 0.22), GOLD, { ...still, glow: 0.15, paint: gilt }); });
    }
  },

  // --- hide and seek: things that stand around an island -------------------------------------------------------------------------
  /** Where the champion of the month stands: a lotus of stone on two steps. Top at 1.02 (PLINTH of statueShapes.ts), the front looks along z. */
  plinth(m) {
    const worn = (moss) => (p, n, c) => { c.multiplyScalar(0.86 + 0.24 * noise(p.x * 13, p.y * 13, p.z * 13)); mossy(moss, '#86a55c')(p, n, c); };
    const slab = (r, y, h, moss) => m.put(lathe([[0, y], [r, y], [r * 1.012, y + h * 0.12], [r * 1.012, y + h * 0.74], [r * 0.985, y + h * 0.93], [r * 0.95, y + h], [0, y + h]], 8, { hard: 0.35 }).rotateY(Math.PI / 8), y ? '#c3c5ba' : '#a9aca3', { ...still, vary: 0.04, paint: worn(moss) });
    slab(0.87, 0, 0.16, 0.75); slab(0.715, 0.16, 0.14, 0.5);
    m.put(lathe([[0, 0.3], [0.56, 0.3], [0.5, 0.36], [0.42, 0.4], [0.375, 0.44], [0.36, 0.52], [0.365, 0.66], [0.4, 0.7], [0.43, 0.74], [0.45, 0.88], [0.52, 0.94], [0.56, 0.955], [0.565, 1.0], [0.545, 1.02], [0, 1.02]], m.afar ? 14 : 44, { hard: 0.55 }), '#b7bab0', { ...still, vary: 0.03, paint: worn(0.2) });
    // Petals of stone: each swells in the middle, ends in a point and has a rib. A row that falls, two that open.
    const petals = (n, turn, [r0, y0], [r1, y1], wide, out, color) => {
      for (let i = 0; i < n; i++) {
        const t = ((i + turn) / n) * TAU;
        m.put(kit.sheet(m.afar ? 3 : 8, m.afar ? 2 : 8, (u, v) => {
          const q = (v - 0.5) * 2, w = wide * Math.sin(Math.PI * (0.2 + 0.8 * u)) ** 0.62 * (1 - 0.1 * u), swell = Math.sin(Math.PI * Math.min(1, u * 0.94 + 0.03)) * (1 - q * q), r = lerp(r0, r1, u) + out * swell + 0.006 * Math.max(0, 1 - Math.abs(q) * 7) * (1 - u) + (y1 > y0 ? -0.012 * u ** 3 : 0.014 * u ** 5), a = t + (q * w) / Math.max(r, 0.2);
          return [Math.sin(a) * r, lerp(y0, y1, u) + 0.03 * u ** 3 * Math.sign(y1 - y0) * (1 - q * q), Math.cos(a) * r];
        }, null, y1 > y0), color, { ...still, vary: 0.05, ao: 0.9, paint: (p, _n, c) => { const k = clamp((p.y - y0) / (y1 - y0), 0, 1); c.multiplyScalar(0.7 + 0.42 * smoothstep(k, 0, 0.75)); worn(0.12)(p, _n, c); } });
      }
    };
    petals(14, 0, [0.40, 0.47], [0.635, 0.315], 0.118, 0.055, '#c9cbc0');
    petals(14, 0.5, [0.40, 0.67], [0.592, 0.945], 0.140, 0.055, '#bdc0b5');
    petals(14, 0, [0.385, 0.635], [0.602, 0.865], 0.136, 0.085, '#d8dacf');
    m.put(lathe([[0.5, 1.012], [0.525, 1.012], [0.533, 1.024], [0.525, 1.038], [0.505, 1.04], [0.497, 1.028]], m.afar ? 16 : 56, { hard: 0.5 }), GOLD, { ...still, paint: gilt, glow: 0.1 });
    // On the lower step, a plate of gold: a chrysanthemum between two branches of laurel.
    m.at([0, 0.232, 0.672], [-0.06, 0, 0], () => {
      m.put(box(0.44, 0.105, 0.02, { b: 0.008 }).translate(0, -0.0525, 0), '#6b4a2c', { ...still, vary: 0.04 });
      m.put(box(0.415, 0.083, 0.024, { b: 0.006 }).translate(0, -0.0415, 0), GOLD, { ...still, paint: gilt, glow: 0.06 });
      near(m, () => {
        for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; m.put(ball(0.0125, [0.55, 1.2, 0.45], 7).rotateZ(-a).translate(Math.sin(a) * 0.022, Math.cos(a) * 0.022, 0.014), PALE, { ...still, glow: 0.18 }); }
        m.put(ball(0.010, [1, 1, 0.6], 8).translate(0, 0, 0.017), '#c8423c', { ...still, glow: 0.1 });
        for (const s of [-1, 1]) for (let i = 0; i < 6; i++) for (const k of [-1, 1]) m.put(ball(0.0115, [1.35, 0.5, 0.35], 7).rotateZ(s * k * 0.65).translate(s * (0.062 + i * 0.022), k * 0.011 - 0.004 + i * 0.0015, 0.013), PALE, { ...still, glow: 0.15 });
      });
    });
  },
  /** What waits for the first champion: a cushion of red silk on the lotus. */
  cushion(m) {
    const half = 0.285, high = 0.088, SILK = '#c42f3a';
    m.at([0, 1.02 + high * 0.96, 0], [0, 0.25, 0], () => {
      // Full in the middle, thin at the seam, with its corners drawn out; a button pulls it down, folds run from the button to the corners.
      const skin = (side) => m.put(kit.sheet(m.afar ? 5 : 34, m.afar ? 16 : 72, (u, v) => {
        const a = v * TAU, c = Math.cos(a), s = Math.sin(a), square = (Math.abs(c) ** 5 + Math.abs(s) ** 5) ** (-1 / 5), corner = Math.abs(Math.sin(2 * a)) ** 6, r = u * half * square * (0.93 + 0.10 * corner);
        const h = high * (1 - u ** 3.4) ** 0.55 * (1 - 0.38 * Math.exp(-((u * 6.5) ** 2))) * (1 - 0.05 * Math.cos(a * 8) * Math.exp(-u * 3) - 0.045 * Math.cos(a * 32) * smoothstep(u, 0.72, 0.95));
        return [s * r, side * h, c * r];
      }, null, side > 0), SILK, { ...still, vary: 0.02, ao: 0.8, paint: (p, n, c) => {
        const k = noise(p.x * 7, 3, p.z * 7);
        c.multiplyScalar(0.78 + 0.34 * smoothstep(n.y * side, -0.1, 0.9) + 0.08 * k);
        // Two woven bands of gold follow the edge.
        const t = Math.atan2(p.x, p.z), cc = Math.abs(Math.cos(t)), ss = Math.abs(Math.sin(t)), u = Math.hypot(p.x, p.z) / (half * (cc ** 5 + ss ** 5) ** (-1 / 5) * 0.96), band = (at, w) => smoothstep(w - Math.abs(u - at), 0, 0.012);
        c.lerp(k2.set('#f3c65c'), 0.85 * Math.max(band(0.70, 0.032), band(0.79, 0.012))).lerp(k2.set('#e25a5c'), 0.35 * smoothstep(0.5 - u, 0, 0.4));
      } });
      skin(1); skin(-1);
      const seam = []; for (let i = 0; i <= 64; i++) { const a = (i / 64) * TAU, c = Math.cos(a), s = Math.sin(a), k = half * (Math.abs(c) ** 5 + Math.abs(s) ** 5) ** (-1 / 5) * (0.93 + 0.10 * Math.abs(Math.sin(2 * a)) ** 6); seam.push([s * k, 0, c * k]); }
      m.put(tube(seam, 0.0085, { n: m.afar ? 24 : 96, sides: m.afar ? 3 : 7 }), GOLD, { ...still, paint: gilt, glow: 0.06 });
      m.put(ball(0.022, [1, 0.55, 1], 12).translate(0, high * 0.68, 0), GOLD, { ...still, paint: gilt, glow: 0.12 });
      for (let i = 0; i < 4; i++) m.at([0, 0, 0], [0, (i + 0.5) * Math.PI / 2, 0], () => {
        m.put(ball(0.021, [1, 1, 1], 10).translate(0, -0.004, 0.374), GOLD, { ...still, paint: gilt, glow: 0.1 });
        m.put(lathe([[0, -0.085], [0.024, -0.082], [0.021, -0.045], [0.012, -0.02], [0, -0.014]], 12).translate(0, 0, 0.385), '#f0c25a', { ...still, paint: (p, _n, c) => c.multiplyScalar(0.8 + 0.2 * Math.sin(Math.atan2(p.x, p.z - 0.385) * 9)) });
      });
    });
  },
  lantern(m) {
    toro(m, 1.44, { moss: 1, color: '#adb1a5' });
    near(m, () => { for (let i = 0; i < 5; i++) { const a = i * 1.9 + 0.5; tuft(m, [Math.cos(a) * 0.36, Math.sin(a) * 0.36], 6, 0.12, '#aed672', '#5b9440', { wide: 0.025, mat: 'still' }); } });
    for (const a of [0.9, 3.4]) stone(m, Math.sin(a) * 0.38, Math.cos(a) * 0.38, 0.07, '#a7a79c', { paint: mossy(0.8) });
  },
  bush(m) {
    for (let i = 0; i < 4; i++) { const a = i * 1.6 + 0.4; m.put(tube([[Math.cos(a) * 0.05, -0.04, Math.sin(a) * 0.05], [Math.cos(a) * 0.08, 0.14, Math.sin(a) * 0.08], [Math.cos(a) * 0.2, 0.36, Math.sin(a) * 0.2]], (t) => 0.035 * (1 - t * 0.5), { n: 5, sides: 7 }), '#76543f', { ...still, paint: grain('y', 1.5) }); }
    const lumps = [[0, 0.47, 0, 0.36], [-0.27, 0.34, 0.08, 0.27], [0.28, 0.36, 0.02, 0.27], [0.05, 0.31, 0.28, 0.26], [-0.08, 0.34, -0.27, 0.27], [0.12, 0.68, -0.04, 0.23], [-0.15, 0.64, 0.06, 0.22]];
    for (const [i, l] of lumps.entries()) bush(m, l, i ? 105 : 150, ['#2f6a3a', '#37753c', '#2b6340'][i % 3], ['#7fbb58', '#8cc760', '#6fb05c'][i % 3]);
    const RED = ['#b41f45', '#ff6b8b'], PINK = ['#ef7fa0', '#ffe2ea'];
    for (let i = 0; i < 12; i++) {
      const h = lerp(-0.15, 0.95, (i + 0.5) / 12), a = i * 2.4 + 0.5, d = V(Math.cos(a) * Math.sqrt(1 - h * h), h, Math.sin(a) * Math.sqrt(1 - h * h));
      // Out to the skin of the bush, whichever round is there.
      let far = 0; for (const [x, y, z, r] of lumps) { const o = V(x, y - 0.42, z), b = o.dot(d), q = b * b - o.lengthSq() + (r * 1.06) ** 2; if (q > 0) far = Math.max(far, b + Math.sqrt(q)); }
      camellia(m, [d.x * far, 0.42 + d.y * far, d.z * far], [d.x, d.y + 0.25, d.z], 0.082 + m.random() * 0.02, i % 3 ? RED : PINK);
    }
    near(m, () => { for (let i = 0; i < 7; i++) { const a = i * 2.4 + 1, e = 0.5 + m.random() * 0.14; m.put(ball(0.03, [1, 0.2, 0.7], 6).rotateY(a * 3).translate(Math.cos(a) * e, 0.012, Math.sin(a) * e), i % 3 ? '#f2577c' : '#ffd3de', still); } });
  },
  barrel(m) {
    const line = new THREE.SplineCurve([[0.35, 0], [0.4, 0.05], [0.435, 0.38], [0.415, 0.7], [0.385, 0.79]].map((p) => new THREE.Vector2(...p))), at = (y) => { let lo = 0, hi = 1; for (let i = 0; i < 16; i++) { const k = (lo + hi) / 2; if (line.getPoint(k).y < y) lo = k; else hi = k; } return line.getPoint(lo).x; };
    // Straw matting, woven: the painted band runs around it.
    m.put(kit.sheet(m.afar ? 6 : 30, m.afar ? 18 : 96, (u, v) => { const p = line.getPoint(u), a = v * TAU, k = few ? 1 : 1 + 0.006 * Math.sin(a * 48) + 0.003 * Math.sin(u * 60); return [Math.sin(a) * p.x * k, p.y, Math.cos(a) * p.x * k]; }, null, true), '#ecd9ab', { ...still, vary: 0, ao: 0.8, paint: (p, _n, c) => { const a = Math.atan2(p.x, p.z); c.multiplyScalar((0.88 + 0.13 * Math.sin(a * 48)) * (0.94 + 0.12 * noise(a * 20, p.y * 6, 1))); if (p.y > 0.655 && p.y < 0.72) c.lerp(k2.set('#c8382f'), 0.85); if (p.y < 0.13 && p.y > 0.075) c.lerp(k2.set('#2f4f86'), 0.8); } });
    m.put(lathe([[0.385, 0.785], [0.375, 0.815], [0.35, 0.812], [0.345, 0.785]], 36, { hard: 0.7 }), '#d8b87c', { ...still, vary: 0.02 });
    // The lid: boards, a bung, the rope that closes it.
    m.put(lathe([[0.36, 0.79], [0.36, 0.835], [0.35, 0.845], [0, 0.845]], 34, { hard: 0.6 }), '#d6a566', { ...still, vary: 0, paint: (p, _n, c) => { const b = Math.abs((((p.x + 2) / 0.12) % 1) - 0.5); c.multiplyScalar((b > 0.45 ? 0.62 : 1) * (0.84 + 0.26 * noise(p.x * 26, 2, p.z * 3))); } });
    const girth = (y, w, tw) => m.put(rope(Array.from({ length: 18 }, (_, i) => { const a = (i / 18) * TAU, k = at(y) + w * 0.35; return [Math.sin(a) * k, y, Math.cos(a) * k]; }), w, tw, { n: 112, sides: 4, closed: true }), '#cfa258', { ...still, vary: 0.06 });
    girth(0.155, 0.052, 16); girth(0.205, 0.052, 16); girth(0.615, 0.052, 16); girth(0.565, 0.052, 16);
    // Cords in a zigzag between the two, over the front they leave room for the mark.
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU, b = a + TAU / 24, c = a + TAU / 12, arc = (from, to, y0, y1) => Array.from({ length: 4 }, (_, j) => { const t = j / 3, q = lerp(from, to, t), y = lerp(y0, y1, t), k = at(y) + 0.012; return [Math.sin(q) * k, y, Math.cos(q) * k]; }); if (i === 0 || i === 11) continue; m.put(tube(arc(a, b, 0.22, 0.55), 0.0125, { n: 5, sides: 5 }), '#c0924c', still); m.put(tube(arc(b, c, 0.55, 0.22), 0.0125, { n: 5, sides: 5 }), '#c0924c', still); }
    // The mark of the brewer: a red sun with a wave, no letters.
    m.at([0, 0.385, 0.425], 0, () => {
      m.put(lathe([[0.195, 0], [0.195, 0.014], [0.185, 0.024], [0, 0.028]], 36, { hard: 0.7 }).rotateX(Math.PI / 2), '#fff8ea', still);
      m.put(new THREE.TorusGeometry(0.186, 0.009, m.afar ? 3 : 6, m.afar ? 16 : 40).translate(0, 0, 0.022), '#33425f', still);
      m.put(lathe([[0.125, 0], [0.12, 0.01], [0, 0.012]], 30, { hard: 0.7 }).rotateX(Math.PI / 2).translate(0, 0.015, 0.026), '#db3d33', { ...still, glow: 0.05 });
      for (let i = 0; i < 3; i++) m.put(tube(Array.from({ length: 9 }, (_, j) => { const x = lerp(-0.13, 0.13, j / 8) * (1 - i * 0.12); return [x, -0.055 - i * 0.034 + 0.012 * Math.sin(j * 1.57 + i), 0.036]; }), 0.0085, { n: 18, sides: 5 }), i === 1 ? '#6f9fd0' : '#fff8ea', still);
    });
    // The knot on the lid and its two ends.
    m.put(rope([[-0.34, 0.86, 0], [-0.15, 0.875, 0.01], [0, 0.88, 0], [0.15, 0.875, -0.01], [0.34, 0.86, 0]], 0.05, 4, { n: 28, sides: 5 }), '#cfa258', still);
    m.put(rope([[0, 0.86, -0.34], [0, 0.885, 0], [0, 0.86, 0.34]], 0.05, 4, { n: 28, sides: 5 }), '#cfa258', still);
    for (const s of [-1, 1]) m.put(tube([[0, 0.9, 0], [s * 0.09, 0.945, 0.02], [s * 0.13, 0.91, 0.05], [s * 0.05, 0.895, 0.03]], 0.017, { n: 10, sides: 7 }), '#d9b06a', still);
    m.put(ball(0.038, [1, 0.8, 1], 10).translate(0, 0.905, 0.01), '#c0924c', still);
  },
  crate(m) {
    const W = '#cf9a5e', board = (x, y, z, w, h, d) => m.put(box(w, h, d, { b: 0.008, n: m.afar ? 1 : 5 }).translate(x, y - h / 2, z), W, { ...still, vary: 0.13, paint: grain(w > d ? 'x' : 'z', 1.7) });
    m.put(box(0.8, 0.03, 0.6, { n: 1 }).translate(0, 0.02, 0), '#7a5334', still);
    for (const y of [0.1, 0.27, 0.44]) { for (const z of [-0.325, 0.325]) board(0, y, z, 0.88, 0.135, 0.04); for (const x of [-0.42, 0.42]) board(x, y, 0, 0.04, 0.135, 0.61); }
    for (const x of [-1, 1]) for (const z of [-1, 1]) {
      m.put(box(0.075, 0.56, 0.075, { b: 0.01, n: 3 }).translate(x * 0.375, 0, z * 0.27), '#96683f', { ...still, paint: grain('y', 1.5) });
      near(m, () => { for (const y of [0.065, 0.135, 0.235, 0.305, 0.405, 0.475]) { m.put(ball(0.0115, [1, 1, 0.5], 6).translate(x * 0.375, y, z * 0.347), '#5b5a60', still); m.put(ball(0.0115, [0.5, 1, 1], 6).translate(x * 0.442, y, z * 0.25), '#5b5a60', still); } });
    }
    // A handle of rope at each end, a branded mark on the front.
    for (const x of [-1, 1]) m.put(rope([[x * 0.45, 0.3, -0.12], [x * 0.475, 0.23, -0.07], [x * 0.48, 0.21, 0], [x * 0.475, 0.23, 0.07], [x * 0.45, 0.3, 0.12]], 0.034, 5, { n: 18, sides: 5 }), '#e4cf98', still);
    for (const z of [1, -1]) m.at([0, 0.27, z * 0.348], [0, z > 0 ? 0 : Math.PI, 0], () => { m.put(new THREE.TorusGeometry(0.05, 0.006, 4, m.afar ? 10 : 22), '#6b3f24', still); for (let i = 0; i < 6; i++) m.put(tube([[0, 0, 0], [Math.cos(i * 1.047) * 0.045, Math.sin(i * 1.047) * 0.045, 0]], 0.0035, { n: 1, sides: 4 }), '#6b3f24', still); });
    m.put(kit.sheet(m.afar ? 1 : 5, m.afar ? 1 : 7, (u, v) => [lerp(-0.4, 0.4, v), 0.43 + 0.02 * noise(u * 5, v * 7, 1), lerp(-0.3, 0.3, u)], null, true), '#e9d79a', { ...still, paint: (p, _n, c) => c.multiplyScalar(0.7 + 0.5 * noise(p.x * 40, 1, p.z * 15)) });
    const fruit = (x, y, z, i) => m.at([x, y, z], [m.random() * 0.7 - 0.35, i * 1.7, m.random() * 0.7 - 0.35], () => {
      const r = 0.146;
      m.put(kit.sheet(m.afar ? 5 : 13, m.afar ? 8 : 24, (u, v) => { const t = (u - 0.5) * Math.PI, a = v * TAU, dip = 0.13 * Math.exp(-(((1 - u) * 9) ** 2)) + 0.06 * Math.exp(-((u * 9) ** 2)), e = Math.cos(t) * (1 + 0.012 * Math.cos(a * 9) * smoothstep(u, 0.6, 0.95)); return [Math.sin(a) * e * r, (Math.sin(t) * 0.87 - Math.sign(Math.sin(t)) * dip) * r, Math.cos(a) * e * r]; }, null, true), i % 3 ? '#ff9b2b' : '#ffae3a', { ...still, vary: 0.05, glow: 0.05, ao: 0.8, paint: (p, _n, c) => { c.multiplyScalar(0.86 + 0.16 * smoothstep(p.y, -r, r * 0.6) + 0.06 * noise(p.x * 90, p.y * 90, p.z * 90)); if (p.y > r * 0.62 && Math.hypot(p.x, p.z) < r * 0.2) c.set('#9fae4a'); } });
      m.put(tube([[0, r * 0.68, 0], [0.006, r * 0.92, 0.004]], 0.011, { n: 1, sides: 6 }), '#5d7a34', still);
      if (i % 2 === 0) leaves(m, [{ from: [0, r * 0.84, 0], to: [0.13, r * 0.9, 0.03], wide: 0.075, sag: 0.16 }, ...(i % 4 ? [] : [{ from: [0, r * 0.84, 0], to: [-0.07, r * 0.86, 0.09], wide: 0.06, sag: 0.16 }])], '#3d8038', '#79bf52', { mat: 'still' });
    });
    [[-0.27, 0.56, 0.14], [0, 0.565, 0.16], [0.27, 0.56, 0.14], [-0.27, 0.56, -0.14], [0.01, 0.565, -0.14], [0.28, 0.56, -0.14], [-0.14, 0.735, 0.01], [0.14, 0.73, 0.0], [0, 0.79, 0.09]].forEach(([x, y, z], i) => fruit(x, i === 8 ? 0.875 : y, i === 8 ? 0.02 : z, i));
  },
  rock(m) {
    const paint = (p, n, c) => { c.multiplyScalar(0.84 + 0.3 * noise(p.x * 9, p.y * 9, p.z * 9)).lerp(k2.set('#c9cbbd'), 0.5 * smoothstep(noise(p.x * 5 + 3, p.y * 5, p.z * 5), 0.62, 0.75)); mossy(1.1, '#79a544')(p, n, c); };
    const big = boulder(m.random, { planes: 20, detail: m.afar ? 2 : 5 }).scale(1.10, 0.90, 0.98).translate(0, 0.27, 0), other = boulder(m.random, { planes: 18, detail: m.afar ? 1 : 4 }).scale(0.56, 0.46, 0.52).translate(0.42, 0.12, 0.22);
    m.put(big, '#a3a69c', { ...still, vary: 0, paint }); m.put(other, '#b1b2a6', { ...still, vary: 0, paint });
    stone(m, -0.42, 0.26, 0.1, '#a9a99e', { paint: mossy(0.9) });
    // Cushions of moss that swell on top.
    for (const [g, x, z, r] of [[big, -0.1, 0.02, 0.23], [big, 0.12, -0.12, 0.17], [other, 0.42, 0.2, 0.12]]) { const p = g.attributes.position; let y = 0; for (let i = 0; i < p.count; i++) if (Math.hypot(p.getX(i) - x, p.getZ(i) - z) < 0.09) y = Math.max(y, p.getY(i)); m.put(kit.sheet(m.afar ? 2 : 7, m.afar ? 9 : 26, (u, v) => { const a = v * TAU, e = r * u * (0.85 + 0.3 * noise(Math.cos(a) * 2, x * 9, Math.sin(a) * 2)); return [x + Math.cos(a) * e, y - 0.02 + 0.062 * Math.sqrt(1 - u * u) * (0.8 + 0.4 * noise(Math.cos(a) * u * 4, 2, Math.sin(a) * u * 4)) - 0.10 * u ** 4, z + Math.sin(a) * e]; }, null, true), '#86b34e', { ...still, vary: 0.05, paint: (q, _n, c) => c.multiplyScalar(0.8 + 0.4 * noise(q.x * 34, q.y * 34, q.z * 34)) }); }
    // The rope of the sacred stones, pulled tight around it: as far out as the stone is on that side.
    const Y = 0.33, p = big.attributes.position, reach = (a) => { let far = 0; for (let i = 0; i < p.count; i++) if (Math.abs(p.getY(i) - Y) < 0.07) far = Math.max(far, p.getX(i) * Math.cos(a) + p.getZ(i) * Math.sin(a)); return far; };
    const N = 28, h = Array.from({ length: N }, (_, i) => reach((i / N) * TAU)), pull = Array.from({ length: N }, (_, i) => { const a = (i / N) * TAU, d = (h[(i + 1) % N] - h[(i + N - 1) % N]) / ((2 * TAU) / N), k = h[i] + 0.018; return [Math.cos(a) * k - Math.sin(a) * d, Y + 0.025 * Math.sin(a + 0.6), Math.sin(a) * k + Math.cos(a) * d]; });
    m.put(rope(pull, 0.085, 13, { n: 117, sides: 5, strands: 3, closed: true }), '#e2cc92', { ...still, vary: 0.07 });
    for (const i of [4, 7, 10]) { const [x, y, z] = pull[i], a = Math.atan2(x, z); m.at([x * 1.05, y - 0.02, z * 1.05], [0, a, 0], () => streamer(m, [0, 0, 0.012], 0.24)); }
    near(m, () => { for (const i of [5.5, 8.5]) { const [x, y, z] = pull[Math.floor(i)]; m.put(lathe([[0, -0.15], [0.026, -0.15], [0.02, -0.06], [0.01, 0], [0, 0]], 8, { hard: 0.8 }).translate(x * 1.06, y - 0.02, z * 1.06), '#d9bd7c', still); } for (const a of [0.6, 2.3, 3.6, 5.1]) tuft(m, [Math.cos(a) * 0.5, Math.sin(a) * 0.46], 7, 0.13, '#aed672', '#5b9440', { wide: 0.026, mat: 'still' }); });
  },
  bonsai(m) {
    const glaze = (p, n, c) => c.set('#2c5a7c').lerp(k2.set('#5f9dc0'), smoothstep(p.y + 0.05 * noise(p.x * 9, 2, p.z * 9), 0.06, 0.25)).lerp(k2.set('#b9e0ea'), 0.6 * smoothstep(n.y, 0.4, 1) + 0.3 * smoothstep(noise(p.x * 14, p.y * 5, p.z * 14), 0.68, 0.8));
    // A tray in blue glaze with rounded corners.
    const tray = (list, color, options) => m.put(crease(kit.sheet(list.length - 1, m.afar ? 16 : 56, (u, v) => { const [w, d, y] = list[Math.round(u * (list.length - 1))], a = v * TAU, c = Math.cos(a), s = Math.sin(a), k = (Math.abs(c) ** 5 + Math.abs(s) ** 5) ** -0.2; return [s * k * w, y, c * k * d]; }, null, true), 0.6), color, options);
    tray([[0.27, 0.17, 0.05], [0.3, 0.2, 0.06], [0.325, 0.225, 0.13], [0.33, 0.23, 0.235], [0.365, 0.262, 0.245], [0.368, 0.265, 0.285], [0.345, 0.242, 0.292], [0.33, 0.228, 0.27]], '#ffffff', { ...still, vary: 0, paint: glaze });
    for (const x of [-1, 1]) for (const z of [-1, 1]) m.put(box(0.1, 0.075, 0.08, { b: 0.014, n: 2 }).translate(x * 0.2, 0, z * 0.13), '#2f5e80', still);
    near(m, () => { for (const z of [1, -1]) for (let i = -2; i <= 2; i++) m.put(new THREE.TorusGeometry(0.026, 0.005, 4, 14).translate(i * 0.095, 0.155, z * 0.228), '#d9ecee', still); });
    m.put(kit.sheet(m.afar ? 3 : 9, m.afar ? 12 : 34, (u, v) => { const a = v * TAU, c = Math.cos(a), s = Math.sin(a), k = (Math.abs(c) ** 5 + Math.abs(s) ** 5) ** -0.2, x = s * k * 0.335 * u, z = c * k * 0.232 * u; return [x, 0.272 + 0.075 * Math.cos(Math.min(1, u) * 1.57) * (0.7 + 0.6 * noise(x * 7 + 3, 1, z * 7)), z]; }, null, true), '#7fae49', { ...still, vary: 0, paint: (p, _n, c) => c.multiplyScalar(0.78 + 0.42 * noise(p.x * 26, 3, p.z * 26)) });
    for (const [x, z, r] of [[0.2, 0.09, 0.055], [0.15, 0.14, 0.035], [-0.22, -0.07, 0.045]]) m.at([0, 0.29, 0], 0, () => stone(m, x, z, r, '#c9c6b8', { cuts: 7 }));
    pine(m, [[0.36, 0.735, 0.03, 0.235], [-0.33, 0.85, 0, 0.215], [0.02, 1.1, 0, 0.29], [0.12, 0.95, 0.13, 0.17], [-0.1, 0.99, -0.14, 0.17]], [[-0.06, 0.27, 0], [0.09, 0.45, 0.02], [-0.07, 0.65, 0], [0.05, 0.88, -0.02], [0, 1.03, 0]], 0.066, 0.026, { mat: 'still', tufts: m.afar ? 26 : 330, ...(m.afar ? { long: 0.3, sharp: 0.2 } : { long: 0.17, sharp: 0.042 }), color: '#3d7f49', tip: '#a5cf66' });
    near(m, () => { for (const a of [0.4, 2.2, 3.9, 5.3]) m.put(tube([[-0.06 + Math.cos(a) * 0.04, 0.38, Math.sin(a) * 0.04], [-0.06 + Math.cos(a) * 0.1, 0.33, Math.sin(a) * 0.09], [-0.06 + Math.cos(a) * 0.17, 0.3, Math.sin(a) * 0.14]], (t) => 0.026 * (1 - t * 0.7), { n: 5, sides: 6 }), '#6a4a38', still); });
  },
};
export const play = land(pieces);
