// The steps of the sky course and of the courses built by the players. One tile in radius, the top at y = 0 where the feet
// stand, so the game only places and scales them. `glow` in the alpha of the colours (0 to 2), one material for all.
import * as THREE from 'three';
import { C, TAU, V, beam, box, clamp, crease, gable, grain, lerp, mossy, noise, rgb, rock, shimenawa, smoothstep, streamer, toro } from './parts.mjs';
import * as kit from './kit.mjs';
import { SNOW, ball, cylinder, ice, land, lathe, leaves, mix, rise, rope, sculpt, snowy, stone, tube, tuft } from './rings.mjs';
import { torii } from './landmarks.mjs';

const { geometry } = kit;
const k1 = rgb('#fff'), k2 = rgb('#fff'), still = { mat: 'still' };
const near = (m, fn) => { if (!m.afar) fn(); };

/** Branches and crowns covered with petals: pads [x, y, z, r], pairs of colours. All in one paint without a picture of leaves. */
function canopy(m, pads, shades, k, bark, { wood = '#7d5a4c', from = 1.1, blossom = false } = {}) {
  for (const [i, [x, y, z, r]] of pads.entries()) {
    const [low, high] = shades[i % 3], X = x * k, Y = y * k, Z = z * k, q = r * k;
    m.put(kit.tube([[0, from * k, 0], [X * 0.45, (y + from) / 2 * k - 0.06, Z * 0.45], [X, Y, Z]], (t) => lerp(0.05, 0.02, t), { n: m.afar ? 2 : 7, sides: m.afar ? 4 : 7 }), wood, { paint: bark });
    const g = new THREE.IcosahedronGeometry(1, m.afar ? 1 : 2), p = g.attributes.position, d = V(), s = i * 7;
    const lump = (v) => 0.8 + 0.4 * noise(v.x * 2 + s, v.y * 2, v.z * 2);
    for (let j = 0; j < p.count; j++) { d.fromBufferAttribute(p, j); const l = lump(d) * q * (m.afar ? 0.98 : 0.84); p.setXYZ(j, X + d.x * l, Y + d.y * l * 0.6, Z + d.z * l); }
    m.put(crease(g, 3), low, { mat: 'sway-7', dirt: 0, ao: 0.7, vary: 0.05, glow: (v) => 0.12 - 0.08 * clamp((v.y - Y) / q + 0.5, 0, 1), paint: (v, _n, c) => c.lerp(k2.set(high), smoothstep(v.y, Y - q * 0.3, Y + q * 0.7) * 0.75).multiplyScalar(m.afar ? 1 : 0.72) });
    // Leaves with five points, lying on the crown like scales.
    if (m.afar) {
      const list = [];
      for (let j = 0; j < 15; j++) { const h = 1 - (1.7 * (j + 0.5)) / 15, a = j * 2.4, e = Math.sqrt(1 - h * h * 0.9) * q; list.push({ from: [X + Math.cos(a) * e * 0.85, Y + h * q * 0.58, Z + Math.sin(a) * e * 0.85], to: [X + Math.cos(a) * e * 1.2, Y + h * q * 0.62, Z + Math.sin(a) * e * 1.2], wide: 0.26 }); }
      leaves(m, list, low, high, { mat: 'sway-8', glow: 0.06 });
      continue;
    }
    const at = [], normal = [], paint = [], index = [], many = Math.round(150 * (r / 0.55) ** 1.6), t1 = V(), t2 = V(), n = V();
    for (let j = 0; j < many; j++) {
      const h = 1 - (1.78 * (j + 0.5)) / many, a = j * 2.399963 + m.random() * 0.6, e = Math.sqrt(1 - h * h);
      d.set(Math.cos(a) * e, h, Math.sin(a) * e);
      const l = lump(d) * q * (0.88 + m.random() * 0.2), size = 0.076 + m.random() * 0.04;
      n.set(d.x + (m.random() - 0.5) * 0.7, d.y * 1.2 + 0.55, d.z + (m.random() - 0.5) * 0.7).normalize();
      t1.crossVectors(n, V(0.3, 0.2, 0.9)).normalize(); t2.crossVectors(n, t1);
      const o = at.length / 3, turn = m.random() * TAU, cx = X + d.x * l, cy = Y + d.y * l * 0.6, cz = Z + d.z * l, tone = clamp((h + 1) / 2 + (m.random() - 0.5) * 0.7, 0, 1), dark = 0.86 + m.random() * 0.26;
      for (let c = 0; c < 10; c++) {
        const b = turn + (c / 10) * TAU, R = size * (blossom ? (c % 2 ? 0.6 : 1) : c % 2 ? 0.42 : c === 0 ? 1.35 : 1.05), dip = c % 2 ? 0 : -size * 0.35;
        at.push(cx + (t1.x * Math.cos(b) + t2.x * Math.sin(b)) * R + n.x * dip, cy + (t1.y * Math.cos(b) + t2.y * Math.sin(b)) * R + n.y * dip, cz + (t1.z * Math.cos(b) + t2.z * Math.sin(b)) * R + n.z * dip);
        normal.push(d.x * 0.6 + n.x * 0.4, d.y * 0.6 + n.y * 0.4 + 0.25, d.z * 0.6 + n.z * 0.4);
        k1.set(low).lerp(k2.set(high), tone).multiplyScalar(dark * (c % 2 ? 0.85 : 1.08)); paint.push(k1.r, k1.g, k1.b);
      }
      // Five thin points and the heart.
      for (const [A, B, D] of [[9, 0, 1], [1, 2, 3], [3, 4, 5], [5, 6, 7], [7, 8, 9], [1, 3, 5], [1, 5, 7], [1, 7, 9]]) index.push(o + A, o + B, o + D);
    }
    const leaf = geometry(at, null, index, paint);
    leaf.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
    m.put(leaf, '#ffffff', { mat: 'sway-8', vary: 0.05, dirt: 0, ao: 0.6, glow: 0.07 });
  }
}

/** The colours of a boulder: brown under the lawn, greyer below, damp and moss where the grass drips, snow where it can lie. */
const rocky = (deep, snow) => (p, n, c) => {
  const t = clamp(-p.y / deep, 0, 1);
  c.lerp(k2.set(snow ? '#8596b4' : '#857d8b'), smoothstep(t, 0.15, 1) * 0.8).multiplyScalar(0.90 + 0.10 * n.y + 0.16 * noise(p.x * 9, p.y * 9, p.z * 9));
  if (snow) c.lerp(k2.set(SNOW), 0.9 * smoothstep(n.y, 0.35, 0.75)); else c.lerp(k2.set('#7c9a49'), 0.75 * smoothstep(n.y, 0.42, 0.8) * (1 - t * 0.7));
};
/** A boulder without its back, that nobody sees: it is inside the rock. */
function outer(g) {
  const p = g.attributes.position, n = g.attributes.normal, at = [], nn = [];
  for (let i = 0; i < p.count; i += 3) if (Math.max(p.getZ(i), p.getZ(i + 1), p.getZ(i + 2)) > -0.08) for (let j = i; j < i + 3; j++) { at.push(p.getX(j), p.getY(j), p.getZ(j)); nn.push(n.getX(j), n.getY(j), n.getZ(j)); }
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(at, 3)).setAttribute('normal', new THREE.Float32BufferAttribute(nn, 3));
}
/** Boulders side by side around the middle: `size` of one, `out` where their faces are. */
function row(m, y, out, size, { snow = false, deep, turn = 0, tall = 0.86 } = {}) {
  const high = size;
  if (m.afar) size *= out > 1.2 ? 1.35 : 2.3; // from afar fewer and wider, never taller: they would come out of the lawn
  const many = Math.max(3, Math.round((TAU * out) / size / 0.92)), tints = snow ? ['#bcc8da', '#a8b6cc', '#ccd6e4'] : ['#bfae97', '#ab9f92', '#cdbea5'];
  for (let i = 0; i < many; i++) {
    const a = turn + ((i + (m.random() - 0.5) * 0.3) / many) * TAU, s = size * (0.88 + m.random() * 0.24), d = out - s * (m.afar ? 0.30 : 0.42);
    m.put(outer(kit.boulder(m.random, { detail: m.afar ? 1 : 2 })).scale(s * 1.12, high * tall * (0.88 + m.random() * 0.24), s * (m.afar ? 0.7 : 1)).rotateZ((m.random() - 0.5) * 0.4).rotateY(a).translate(Math.sin(a) * d, y + (m.random() - 0.5) * high * 0.14, Math.cos(a) * d),
      tints[Math.floor(m.random() * 3)], { ...still, vary: 0.07, dirt: 0, glow: 0.05, paint: rocky(deep, snow) });
  }
}
/** The rock that hangs under a step: boulders packed around a dark core in rows that get narrower, and crags that hang at the bottom. */
function hanging(m, r, deep, { snow = false, spikes = 6, layers = 5 } = {}) {
  const rows = m.afar ? 2 : Math.max(2, layers - 2), dark = snow ? '#5d6b88' : '#4d4248';
  m.put(kit.lathe([[r * 0.84, -0.05], [r * 0.70, -deep * 0.3], [r * 0.36, -deep * 0.62], [0, -deep * 0.8]].reverse(), m.afar ? 7 : 20, { hard: 0 }), dark, { ...still, vary: 0, dirt: 0 });
  for (let i = 0; i < rows; i++) {
    const t = i / rows, size = Math.min(deep / rows, r * 0.6) * lerp(1.22, 0.95, t);
    row(m, -0.07 - size * 0.40 - t * deep * 0.80, r * 0.97 * (1 - t) ** 0.75, size, { snow, deep, turn: i * 1.3 });
  }
  for (let i = 0; i < (m.afar ? (r > 2 ? 4 : 0) : spikes); i++) {
    const a = i * 2.4 + 0.7, e = i ? r * (0.16 + 0.20 * m.random()) : 0, h = deep * (i ? 0.30 + 0.14 * m.random() : 0.46), y = -deep * (i ? 0.60 : 0.76);
    const g = kit.boulder(m.random, { detail: 1 }), p = g.attributes.position;
    for (let j = 0; j < p.count; j++) { const k = lerp(1, 0.34, smoothstep(0.5 - p.getY(j), 0.25, 1)); p.setX(j, p.getX(j) * k); p.setZ(j, p.getZ(j) * k); }
    m.put(g.scale(h * 0.66, h * 1.15, h * 0.62).rotateY(a).translate(Math.cos(a) * e, y - h * 0.12, Math.sin(a) * e), snow ? '#a3b1c8' : '#a3978f', { ...still, vary: 0.07, dirt: 0, glow: 0.05, paint: rocky(deep, snow) });
  }
}
/** The lawn: flat where one stands, its edge hangs over the rock in soft tongues. `bare(x, z)`: nothing grows there. */
function lawn(m, r, { snow = false, tall = 0.085, many = 26, bare = () => false, petals = 5, edge = 0.17 } = {}) {
  const random = m.random, s = random() * 60, rows = m.afar ? [0, 0.6, 0.93, 1, 1.03] : [0, 0.16, 0.32, 0.48, 0.62, 0.74, 0.84, 0.91, 0.96, 1, 1.02, 1.03, 1.0, 0.95], sides = m.afar ? 22 : 84;
  const tongue = (a) => edge * (0.45 + 0.95 * noise(Math.cos(a) * 4.2 * r + s, 2, Math.sin(a) * 4.2 * r) + 0.35 * Math.max(0, Math.sin(a * 9 + 6 * noise(Math.cos(a) * 2, s, Math.sin(a) * 2))));
  const at = (u, v) => {
    const a = v * TAU, i = Math.round(u * (rows.length - 1)), k = rows[i], over = m.afar ? clamp((i - 3) / 1, 0, 1) : clamp((i - 8) / 5, 0, 1), wob = 1 + 0.018 * (noise(Math.cos(a) * 3 + s, 1, Math.sin(a) * 3) - 0.5) * 2, long = tongue(a);
    const fall = k <= 0.8 ? 0 : -0.02 * ((k - 0.8) / 0.2) ** 2;
    const x = Math.cos(a) * k * r * wob, z = Math.sin(a) * k * r * wob, bump = k < 0.95 ? -0.011 * noise(x * 5 + s, 3, z * 5) : -0.011;
    return [x, bump + fall - (m.afar ? over * long : [0, 0.05, 0.22, 0.55, 0.86, 1][Math.round(over * 5)] * long) * (over > 0 ? 1 : 0), z];
  };
  const G = snow ? ['#e3edf8', SNOW, '#b5cfe9'] : ['#79b04c', '#a6d468', '#4d8038'];
  m.put(kit.sheet(rows.length - 1, sides, at, null, true), '#ffffff', { ...still, vary: 0, dirt: 0, ao: 0.8, paint: (p, _n, c) => {
    const t = noise(p.x * 3.2 + s, 5, p.z * 3.2), f = noise(p.x * 21, 4, p.z * 21);
    c.set(G[0]).lerp(k2.set(G[1]), smoothstep(t * 0.75 + f * 0.35, 0.25, 0.8)).lerp(k2.set(G[2]), smoothstep(-p.y, 0.03, edge * 1.1) * (snow ? 0.8 : 0.9)).multiplyScalar(0.95 + 0.1 * f);
    if (!snow && noise(p.x * 9 + 4, 8, p.z * 9 + s) > 0.74) c.lerp(k2.set('#c9e07a'), 0.4);
  } });
  if (snow) {
    // Icicles under the edge.
    near(m, () => { for (let i = 0; i < 9 * r; i++) { const a = i * 2.4 + random(), h = 0.14 + random() * 0.24, w = 0.022 + random() * 0.02; m.put(tube([[Math.cos(a) * r, -tongue(a) * 0.7, Math.sin(a) * r], [Math.cos(a) * r, -tongue(a) * 0.7 - h, Math.sin(a) * r]], (t) => w * (1 - t * 0.92), { n: 3, sides: 6 }), '#d5ecff', { ...still, dirt: 0, glow: 0.12, paint: (p, _n, c) => c.lerp(k2.set('#8fbfec'), 0.5 * smoothstep(-p.y, 0.1, 0.5)) }); } });
  } else {
    // Blades that hang over the edge and short grass near it: the middle stays clean for the feet.
    const list = [], N = Math.round((m.afar ? 20 : 120) * r);
    for (let i = 0; i < N; i++) { const a = ((i + random() * 0.8) / N) * TAU, h = 0.06 + random() * 0.1, e = r * (1.0 + random() * 0.03), q = r * (0.9 + random() * 0.09); list.push({ from: [Math.cos(a) * q, 0.006, Math.sin(a) * q], to: [Math.cos(a) * (e + 0.05), -0.05 - h - tongue(a) * 0.35, Math.sin(a) * (e + 0.05)], wide: m.afar ? 0.09 : 0.03, sag: 0.3, fold: 0.1, tone: random() * 0.3 }); }
    leaves(m, list, '#8fc755', '#5b9440', still);
  }
  const tips = snow ? ['#dfeaf6', '#93a9bf'] : ['#bfe57c', '#5e9a43'];
  for (let i = 0; i < many * (snow ? 0.4 : 1) * (m.afar ? 0.5 : 1); i++) {
    const a = i * 2.4 + random() * 0.6, e = r * (0.6 + 0.34 * Math.sqrt(random())), x = Math.cos(a) * e, z = Math.sin(a) * e;
    if (!bare(x, z)) tuft(m, [x, z], 7, tall * (0.8 + random() * 0.7), ...tips, { wide: 0.024, spread: 0.8, ...still });
  }
  if (!snow) near(m, () => { for (let i = 0; i < petals; i++) {
    const a = 0.9 + i * 2.4, e = r * (0.68 + random() * 0.2), x = Math.cos(a) * e, z = Math.sin(a) * e;
    if (!bare(x, z)) daisy(m, x, z, 0.07 + random() * 0.05, i % 3 === 1 ? '#ff9fc4' : i % 3 ? '#ffe27a' : '#ffffff');
  } });
}
/** A daisy looking up: eight petals, a heart, a stem with a leaf. */
function daisy(m, x, z, h, color, r = 0.05) {
  const tilt = [m.random() * 0.5 - 0.25, m.random() * 6, m.random() * 0.5 - 0.25];
  m.at([x, h, z], tilt, () => {
    const list = Array.from({ length: 8 }, (_, i) => { const a = (i / 8) * TAU; return { from: [Math.cos(a) * r * 0.2, 0, Math.sin(a) * r * 0.2], to: [Math.cos(a) * r, 0.006, Math.sin(a) * r], wide: r * 0.62, sag: 0.12, fold: 0.05 }; });
    leaves(m, list, mix(color, '#ffffff', 0.4), color, { ...still, vary: 0.05, glow: 0.05 });
    m.put(ball(r * 0.27, [1, 0.6, 1], 7).translate(0, 0.008, 0), '#f6b52e', { ...still, dirt: 0 });
  });
  m.put(tube([[x, -0.01, z], [x, h, z]], 0.006, { n: 1, sides: 4 }), '#6ea84a', { ...still, dirt: 0 });
}
/** Ivy from the edge, with its leaves; `n` strands. */
function ivy(m, r, n, long = 0.75) {
  const list = [];
  for (let i = 0; i < n; i++) {
    const a = i * 2.4 + m.random() * 1.2, h = long * (0.5 + m.random() * 0.6), x = Math.cos(a), z = Math.sin(a), e = r * 1.015, w = m.random() * 6, line = (t) => [x * (e - 0.05 * t * t) - z * 0.05 * Math.sin(t * 5 + w), -0.08 - h * t, z * (e - 0.05 * t * t) + x * 0.05 * Math.sin(t * 5 + w)];
    near(m, () => m.put(tube([line(0), line(0.35), line(0.7), line(1)], (t) => 0.011 * (1 - t * 0.6), { n: 8, sides: 4 }), '#6b7d3d', { ...still, dirt: 0 }));
    const many = m.afar ? 4 : Math.round(h * 26);
    for (let j = 0; j < many; j++) { const t = (j + 0.5) / many, [px, py, pz] = line(t), s = j % 2 ? 1 : -1, big = (m.afar ? 0.15 : 0.075) * (1 - t * 0.45), b = a + s * 0.9; list.push({ from: [px, py, pz], to: [px + Math.cos(b) * big, py - big * 0.75, pz + Math.sin(b) * big], wide: big * 0.8, sag: 0.12, fold: 0.15, tone: (m.random() - 0.5) * 0.6 }); }
  }
  leaves(m, list, '#4f8a3c', '#9ccf5c', { ...still, glow: 0.12 });
}
/** Roots that come out of the rock. */
const roots = (m, r, deep, n) => near(m, () => { for (let i = 0; i < n; i++) { const a = i * 2.1 + m.random(), y = -deep * (0.22 + 0.3 * m.random()), e = r * (1 + y / deep) * 0.9, h = deep * (0.2 + m.random() * 0.2); m.put(tube([[Math.cos(a) * e * 0.86, y, Math.sin(a) * e * 0.86], [Math.cos(a) * e * 1.08, y - h * 0.3, Math.sin(a) * e * 1.08], [Math.cos(a + 0.12) * e, y - h, Math.sin(a + 0.12) * e]], (t) => 0.019 * (1 - t * 0.8), { n: 7, sides: 5 }), '#9a7350', { ...still, dirt: 0, glow: 0.05 }); } });
/** A paving stone: seven uneven sides, worn edges. */
function slab(m, x, z, r, { snow = false, y = 0, color = '#c6c2b6' } = {}) {
  const s = m.random() * 9, sides = 7;
  m.put(crease(kit.lathe(m.afar ? [[r, -0.04], [r * 0.93, 0.026], [0, 0.028]] : [[r, -0.05], [r, 0.006], [r * 0.965, 0.021], [r * 0.9, 0.028], [r * 0.4, 0.027], [0, 0.028]], sides, { hard: 0, wave: (a) => 0.88 + 0.24 * noise(Math.cos(a) * 1.8 + s, 1, Math.sin(a) * 1.8) }), 0.45).rotateY(s).translate(x, y, z), color, { ...still, vary: 0.09, dirt: 0, paint: (p, n, c) => { c.multiplyScalar(0.84 + 0.28 * noise(p.x * 17, 3, p.z * 17)); if (snow) c.lerp(k2.set(SNOW), 0.75 * smoothstep(noise(p.x * 5 + s, 1, p.z * 5), 0.35, 0.6) * n.y); else if (noise(p.x * 9 + s, 6, p.z * 9) > 0.68) c.lerp(k2.set('#93a862'), 0.35); } });
}
/** A lantern of stone with a cap of moss or snow. */
const lamp = (m, [x, y, z], h, snow) => m.at([x, y, z], 0, () => {
  toro(m, h, { moss: snow ? 0 : 0.9, color: '#b3b5ab' });
  if (snow) m.put(lathe([[h * 0.29, h * 0.735], [h * 0.29, h * 0.752], [h * 0.2, h * 0.815], [h * 0.1, h * 0.882], [0, h * 0.9]], 6, { hard: 0.9 }), SNOW, { ...still, dirt: 0, paint: ice });
});

const variants = {
  stone(m, snow) {
    hanging(m, 1, 1.05, { snow });
    lawn(m, 1, { snow });
    if (!snow) { ivy(m, 1, 6); roots(m, 1, 1.05, 4); }
    const paint = snow ? snowy(0.2, 0.6) : mossy(0.8, '#7fae4a');
    stone(m, 0.66, -0.34, 0.15, '#bdb8ac', { paint, squash: 0.62 }); stone(m, 0.8, -0.16, 0.075, '#aaa69c', { paint }); stone(m, -0.72, 0.5, 0.06, '#c6c0b2', { paint });
    if (!snow) near(m, () => { for (const [x, z, h] of [[-0.62, -0.58, 0.11], [-0.7, -0.5, 0.075]]) toadstool(m, x, z, h); });
  },
  /** Paved, with a stone lantern on its far edge: a fall comes back here. */
  lantern(m, snow) {
    hanging(m, 1, 1.25, { snow, layers: 6, spikes: 7 });
    lawn(m, 1, { snow, bare: (x, z) => Math.hypot(x, z - 0.74) < 0.3 || Math.hypot(x, z) < 0.76, many: 34 });
    if (!snow) { ivy(m, 1, 7, 0.9); roots(m, 1, 1.25, 4); }
    slab(m, 0, 0, 0.27, { snow, color: '#d2cdc0' });
    for (let i = 0; i < 6; i++) slab(m, Math.sin(i * 1.047 + 0.52) * 0.5, Math.cos(i * 1.047 + 0.52) * 0.5, 0.225, { snow, color: i % 2 ? '#c9c4b7' : '#b9b5aa' });
    slab(m, 0, 0.76, 0.25, { snow, color: '#aeaba1' });
    lamp(m, [0, 0.01, 0.74], 0.86, snow);
  },
  /** The boulder where the climb starts: it stands on the grass, 0.92 tall. */
  start(m, snow) {
    const r = 1.35, h = 0.92;
    m.put(kit.lathe([[r * 0.95, -h - 0.05], [r * 0.90, -0.4], [r * 0.86, -0.05]], m.afar ? 12 : 26, { hard: 0 }), snow ? '#5d6b88' : '#4d4248', { ...still, vary: 0, dirt: 0 });
    row(m, -0.31, r * 0.985, 0.50, { snow, deep: 2, tall: 0.9 });
    row(m, -0.74, r * 1.09, 0.58, { snow, deep: 2, turn: 0.35 });
    lawn(m, r, { snow, bare: (x, z) => Math.hypot(x, z) < 0.85 || (Math.abs(x) < 0.4 && z < -0.3), many: 34 });
    if (!snow) ivy(m, r, 6, 0.6);
    const paint = snow ? snowy(0.2, 0.6) : mossy(0.9, '#7aa848');
    for (const [x, z, q] of [[1.42, 0.35, 0.27], [-1.36, 0.8, 0.33], [0.62, -1.46, 0.3], [-0.85, -1.33, 0.24], [1.3, 0.78, 0.15], [-1.52, 0.42, 0.16]]) m.at([0, -h, 0], 0, () => stone(m, x, z, q, '#b7b1a4', { paint, squash: 0.85 }));
    slab(m, 0, 0, 0.26, { snow, color: '#d2cdc0' });
    for (let i = 0; i < 6; i++) slab(m, Math.sin(i * 1.047 + 0.52) * 0.49, Math.cos(i * 1.047 + 0.52) * 0.49, 0.22, { snow, color: i % 2 ? '#c9c4b7' : '#b9b5aa' });
    // Two red poles with the straw rope, open towards the next step.
    for (const x of [-0.98, 0.98]) {
      m.put(tube([[x, 0, -0.66], [x * 0.985, 0.75, -0.66], [x * 0.97, 1.5, -0.66]], 0.052, { n: 5, sides: 12 }), '#d2503a', { ...still, dirt: 0, paint: (p, _n, c) => { c.multiplyScalar(0.88 + 0.2 * noise(p.x * 30, p.y * 5, p.z * 30)); if (p.y < 0.16) c.set('#3b2f38'); } });
      m.put(lathe([[0.1, -0.03], [0.1, 0.045], [0.078, 0.07], [0, 0.07]], 12).translate(x, 0, -0.66), '#aeb0a6', { ...still, paint });
      m.put(lathe([[0.056, 0], [0.07, 0.02], [0.05, 0.05], [0.07, 0.09], [0.06, 0.13], [0.018, 0.18], [0, 0.2]], 12, { hard: 0.8 }).translate(x * 0.97, 1.48, -0.66), '#f2b73e', { ...still, dirt: 0, glow: 0.2 });
      m.put(rope([0, 1, 2, 3, 4, 5].map((i) => [x * 0.98 + Math.cos(i * 1.047) * 0.062, 1.33, -0.66 + Math.sin(i * 1.047) * 0.062]), 0.034, 7, { n: 20, sides: 5, closed: true }), C.straw, { ...still, dirt: 0 });
    }
    shimenawa(m, [-0.94, 1.34, -0.66], [0.94, 1.34, -0.66], { drop: 0.2, thick: 0.075, papers: m.afar ? 2 : 4, tassels: m.afar ? 0 : 3 });
    // The board with an arrow: this way up.
    m.put(tube([[0, -0.05, -1.08], [0, 0.32, -1.08]], 0.034, { n: 1, sides: 8 }), '#7f5838', still);
    m.put(box(0.56, 0.4, 0.05, { b: 0.014, n: 4 }).translate(0, 0.25, -1.06), '#b98352', { ...still, dirt: 0, paint: grain('x', 1.4) });
    for (const y of [0.25, 0.63]) m.put(box(0.6, 0.035, 0.07, { n: 1 }).translate(0, y, -1.06), '#7f5838', { ...still, dirt: 0 });
    m.put(new THREE.ExtrudeGeometry(new THREE.Shape([[0, 0.14], [0.13, -0.005], [0.052, -0.005], [0.052, -0.125], [-0.052, -0.125], [-0.052, -0.005], [-0.13, -0.005]].map((p) => new THREE.Vector2(...p))), { depth: 0.012, bevelEnabled: true, bevelSize: 0.005, bevelThickness: 0.005, bevelSegments: 1 }).translate(0, 0.45, -1.036), '#ffeab0', { ...still, dirt: 0, glow: 0.4 });
  },
  /** The islet over the clouds. The last step is on the side of +z: the torii stands there, the bell hangs in front of it. */
  top(m, snow) {
    const r = 2.5, free = (x, z) => (Math.abs(x) < 0.5 && z > -0.4) || Math.hypot(x, z + 0.85) < 1.05 || Math.hypot(x + 1.5, z + 0.5) < 0.25;
    hanging(m, r, 2.6, { snow, layers: 7, spikes: 11 });
    lawn(m, r, { snow, bare: free, many: 70, tall: 0.11, petals: 16, edge: 0.24 });
    if (!snow) { ivy(m, r, 15, 1.2); roots(m, r, 2.6, 8); }
    for (let i = 0; i < 7; i++) slab(m, (i % 2 ? 1 : -1) * 0.13, 2.02 - i * 0.4, 0.27, { snow, color: i % 2 ? '#cbc6b9' : '#b9b5aa' });
    m.at([0, 0, 1.86], 0, () => torii(m, 0.82, 1.86, { rope: false }));
    // The frame of the bell: four posts that lean in, two beams, a tiled roof.
    const W = '#c24a37', D = '#6d2c2b';
    m.at([0, 0, -0.85], 0, () => {
      m.put(box(1.62, 0.12, 1.05, { b: 0.022, n: 6 }).translate(0, -0.03, 0), '#b9b7ac', { ...still, dirt: 0, paint: snow ? snowy(0.3, 0.7) : mossy(0.5) });
      for (const x of [-1, 1]) for (const z of [-1, 1]) {
        m.put(beam([[x * 0.62, 0.09, z * 0.37], [x * 0.55, 1.68, z * 0.29]], 0.088, 0.088, { up: [0, 0, 1], n: 3 }), W, { ...still, dirt: 0, paint: grain('y') });
        m.put(lathe([[0.1, 0], [0.1, 0.05], [0.07, 0.08], [0, 0.08]], 10).translate(x * 0.62, 0.07, z * 0.37), '#4a444c', { ...still, dirt: 0 });
      }
      for (const z of [-0.29, 0.29]) { m.put(beam([[-0.74, 1.66, z], [0.74, 1.66, z]], 0.085, 0.1, { n: 3 }), W, { ...still, dirt: 0, paint: grain('x') }); m.put(beam([[-0.7, 0.55, z * 1.2], [0.7, 0.55, z * 1.2]], 0.045, 0.06, { n: 3 }), D, { ...still, dirt: 0 }); }
      for (const x of [-0.56, 0.56]) m.put(beam([[x, 1.66, -0.42], [x, 1.66, 0.42]], 0.07, 0.085, { n: 2 }), D, { ...still, dirt: 0 });
      m.put(beam([[0, 1.72, -0.34], [0, 1.72, 0.34]], 0.1, 0.11, { n: 2 }), D, { ...still, dirt: 0 });
      gable(m, { w: 0.98, d: 0.68, top: 2.2, eave: 1.75, color: '#557f8e', cols: m.afar ? 6 : 15, rows: m.afar ? 1 : 5, rafters: m.afar ? 0 : 9, high: 0.08, ends: 0.9, thick: 0.035, lift: 0.07, ...still });
      if (snow) for (const z of [-1, 1]) m.put(kit.sheet(m.afar ? 2 : 7, m.afar ? 4 : 22, (u, v) => { const x = lerp(-0.94, 0.94, v), t = u * (0.8 + 0.1 * noise(x * 4, 2, z)); return [x, lerp(2.24, 1.80, t) - 0.12 * t * (1 - t) + 0.045 * Math.sin(Math.min(1, u * 1.02) * Math.PI) ** 0.4, z * t * 0.68]; }, null, z < 0), SNOW, { ...still, dirt: 0, paint: ice });
      // The log that strikes it, on two ropes.
      m.put(tube([[0.40, 1.02, 0], [0.86, 1.02, 0]], 0.055, { n: 2, sides: 10 }), '#b88452', { ...still, dirt: 0, paint: grain('x', 1.5) });
      for (const x of [0.50, 0.76]) { m.put(tube([[x, 1.05, 0], [x * 0.9 + 0.05, 1.7, 0]], 0.009, { n: 1, sides: 4 }), C.straw, { ...still, dirt: 0 }); m.put(new THREE.TorusGeometry(0.057, 0.011, 5, 12).rotateY(Math.PI / 2).translate(x, 1.02, 0), C.straw, { ...still, dirt: 0 }); }
    });
    // An old cherry tree bent by the wind.
    m.at([-1.52, 0, -0.5], 0, () => {
      const bark = (p, _n, c) => c.multiplyScalar(0.68 + 0.56 * noise(p.x * 24, p.y * 9, p.z * 24));
      m.put(kit.tube([[0, -0.05, 0], [-0.13, 0.42, 0.04], [0.06, 0.88, -0.03], [-0.04, 1.3, -0.08]], (t) => 0.115 * (1 - 0.6 * t) * (1 + 0.9 * Math.exp(-t * 15)) * (1 + 0.09 * Math.sin(t * 29)), { n: m.afar ? 5 : 18, sides: m.afar ? 5 : 11 }), '#6f4b42', { ...still, paint: bark });
      canopy(m, [[-0.12, 1.62, -0.1, 0.52], [0.5, 1.4, 0.3, 0.4], [-0.5, 1.36, 0.1, 0.38], [0.1, 1.98, -0.06, 0.36], [0.12, 1.42, -0.5, 0.36]], snow ? [['#cfdff0', '#ffffff'], ['#bdd2ea', '#f7fbff'], ['#d8e6f4', '#ffffff']] : [['#f08bb0', '#ffe3ee'], ['#e97ba6', '#ffd0e0'], ['#f59cbb', '#fff2f6']], 1, bark, { wood: '#6f4b42', from: 0.8, blossom: true });
      stone(m, 0.24, 0.28, 0.13, '#b7b1a4', { paint: snow ? snowy(0.2, 0.6) : mossy(0.9, '#7aa848') });
    });
    near(m, () => { if (!snow) for (let i = 0; i < 46; i++) { const a = m.random() * TAU, e = 0.3 + Math.sqrt(m.random()) * 1.9, b = m.random() * TAU, x = Math.cos(a) * e - 0.25, z = Math.sin(a) * e; if (Math.hypot(x, z) < 2.3) leaves(m, [{ from: [x, 0.012, z], to: [x + Math.cos(b) * 0.065, 0.02, z + Math.sin(b) * 0.065], wide: 0.042, sag: 0.1 }], '#ffc6da', '#fff0f5', { ...still, vary: 0.05 }); } });
    lamp(m, [1.58, 0, -0.55], 0.92, snow); lamp(m, [1.42, 0, 1.12], 0.8, snow);
    stone(m, 1.9, 0.3, 0.2, '#b7b1a4', { paint: snow ? snowy(0.2, 0.6) : mossy(0.9, '#7aa848') }); stone(m, -1.7, 0.95, 0.24, '#aaa59a', { paint: snow ? snowy(0.2, 0.6) : mossy(0.9, '#7aa848') }); stone(m, -1.46, 1.2, 0.12, '#bdb8ac', { paint: snow ? snowy(0.2, 0.6) : mossy(0.9, '#7aa848') });
  },
  /** Cap one tile wide, its top at 0.588: the game bends it, and jumps are measured on it. */
  mushroom(m, snow) {
    hanging(m, 0.62, 0.66, { snow, spikes: 3, layers: 3 });
    lawn(m, 0.68, { snow, many: 12, petals: 3, edge: 0.1, tall: 0.045, bare: (x, z) => Math.hypot(x, z) < 0.4 });
    const line = new THREE.SplineCurve([[0.93, 0.128], [1, 0.19], [0.95, 0.32], [0.76, 0.46], [0.42, 0.56], [0, 0.588]].map((p) => new THREE.Vector2(...p)));
    const RED = '#ef4433', DEEP = '#b81f30';
    m.put(kit.sheet(m.afar ? 6 : 20, m.afar ? 18 : 60, (u, v) => { const p = line.getPoint(u), a = v * TAU, k = 1 + 0.012 * Math.sin(a * 5 + 1) * (1 - u); return [Math.sin(a) * p.x * k, p.y, Math.cos(a) * p.x * k]; }, null, true), RED, { ...still, vary: 0, dirt: 0, ao: 0.5, glow: 0.05, paint: (p, _n, c) => {
      const a = Math.atan2(p.x, p.z), e = Math.hypot(p.x, p.z);
      c.set(DEEP).lerp(k2.set(RED), smoothstep(p.y, 0.14, 0.34)).lerp(k2.set('#ff8a4e'), 0.6 * smoothstep(p.y, 0.4, 0.585)).lerp(k2.set('#8d1428'), 0.55 * smoothstep(-p.y, -0.24, -0.13)).multiplyScalar(0.90 + 0.12 * noise(Math.cos(a) * 14, e * 3, Math.sin(a) * 14) + 0.10 * noise(Math.cos(a) * 34, e * 1.5, Math.sin(a) * 34));
    } });
    // The pale border rolled under the cap, and the gills.
    m.put(new THREE.TorusGeometry(0.952, 0.03, m.afar ? 4 : 7, m.afar ? 18 : 60).rotateX(Math.PI / 2).translate(0, 0.13, 0), '#ffd9b8', { ...still, dirt: 0 });
    m.put(kit.sheet(m.afar ? 1 : 3, m.afar ? 18 : 40, (u, v) => { const a = v * TAU, e = lerp(0.95, 0.27, u); return [Math.sin(a) * e, 0.135 + 0.055 * Math.sin(u * Math.PI * 0.6), Math.cos(a) * e]; }), '#f3c6a0', { ...still, dirt: 0, glow: 0.05 });
    near(m, () => { for (let i = 0; i < 44; i++) { const a = (i / 44) * TAU, s = Math.sin(a), c = Math.cos(a), w = 0.007, q = i % 2 ? 0.52 : 0.31, y0 = 0.128, y1 = 0.185; m.put(kit.geometry([s * 0.94 - c * w, y0, c * 0.94 + s * w, s * 0.94 + c * w, y0, c * 0.94 - s * w, s * 0.62, y0 - 0.024, c * 0.62, s * q, y1 - 0.03, c * q, s * q, y1, c * q, s * 0.94, 0.15, c * 0.94], null, [0, 1, 2, 0, 2, 5, 2, 3, 4, 2, 4, 5, 1, 5, 2, 3, 2, 4]), '#ffe9d0', { ...still, dirt: 0, vary: 0.04, glow: 0.06 }); } });
    m.put(lathe([[0.37, -0.03], [0.32, 0.0], [0.275, 0.05], [0.262, 0.1], [0.285, 0.15], [0.34, 0.2]], 28, { hard: 0, wave: (a) => 1 + 0.018 * Math.sin(a * 11) }), '#fff0d8', { ...still, dirt: 0, glow: 0.12, paint: (p, _n, c) => c.lerp(k2.set('#d9b98c'), 0.7 * smoothstep(-p.y, -0.06, 0.03)).multiplyScalar(0.93 + 0.1 * noise(Math.atan2(p.x, p.z) * 18, p.y * 4, 2)) });
    // The torn veil around the stem.
    m.put(kit.sheet(2, m.afar ? 12 : 44, (u, v) => { const a = v * TAU, e = lerp(0.265, 0.40, u); return [Math.sin(a) * e, 0.105 - u * (0.05 + 0.022 * Math.abs(Math.sin(a * 6 + Math.sin(a * 3)))), Math.cos(a) * e]; }), '#fff7e6', { ...still, dirt: 0 });
    // White warts, each with its own outline: thick crusts that break up towards the rim. Measured along the skin, so
    // the low ones bend with it.
    const long = line.getLength();
    const wart = (k, a, w, seed) => {
      m.put(kit.sheet(m.afar ? 2 : 5, m.afar ? 12 : 26, (u, v) => {
        const b = v * TAU, rough = 0.86 + 0.3 * noise(Math.cos(b) * 1.7 + seed, seed, Math.sin(b) * 1.7), e = w * u * rough;
        let t = k + Math.cos(b) * e / long, turn = a;
        // On top the skin has no side: across the middle it is a flat place.
        if (k > 0.99) { const R = e, f = clamp(1 - R / long, 0, 1); t = f; turn = -b; } else turn = a + Math.sin(b) * e / Math.max(0.2, line.getPoint(clamp(k, 0, 1)).x);
        t = clamp(t, 0.02, 1);
        const p = line.getPoint(t), d = line.getTangent(Math.min(0.995, t)), high = Math.min(k > 0.99 ? 0.028 : 0.038, w * 0.34) * Math.sqrt(Math.max(0, 1 - u * u * u)) * (0.75 + 0.4 * noise(seed + Math.cos(b) * u * 3, 7, Math.sin(b) * u * 3)) - (u === 1 ? 0.006 : 0);
        const x = p.x + d.y * high, y = p.y - d.x * high;
        return [Math.sin(turn) * x, y, Math.cos(turn) * x];
      }, null, true), '#fff3e2', { ...still, dirt: 0, vary: 0.03, glow: 0.05, ao: 0.6, paint: (p, n, c) => c.multiplyScalar(0.88 + 0.16 * noise(p.x * 16, p.y * 16, p.z * 16)).lerp(k2.set('#e7bd9a'), 0.45 * smoothstep(-n.y, -0.55, 0.1)) });
    };
    if (!snow) wart(1, 0, 0.17, 3); if (!snow) for (let i = 0; i < 5; i++) wart(0.72, i * 1.257 + 0.3, 0.12 + (i % 2) * 0.035, i * 3.1); for (let i = 0; i < 9; i++) wart(0.5 - (i % 3) * 0.05, i * 0.698 + 0.1, 0.085 + (i % 3) * 0.018, i * 5.3 + 1);
    near(m, () => { for (let i = 0; i < 26; i++) { const k = 0.2 + 0.6 * noise(i * 3.7, 1.3, 0.4); if (!snow || k < 0.36) wart(k, i * 2.399 + 0.25, 0.022 + 0.022 * noise(i * 5.1, 8.2, 3.3), i * 1.7 + 40); } });
    if (snow) m.put(kit.sheet(m.afar ? 3 : 12, m.afar ? 16 : 60, (u, v) => { const a = v * TAU, k = 1 - u * (0.52 + 0.30 * noise(Math.cos(a) * 3.1, 4, Math.sin(a) * 3.1)), p = line.getPoint(k), d = line.getTangent(Math.min(0.995, k)), h = 0.045 * Math.sqrt(1 - u ** 7) - (u === 1 ? 0.02 : 0), x = Math.max(0, p.x + d.y * h * Math.min(1, u * 4)); return [Math.sin(a) * x, p.y + Math.max(0.35, -d.x) * h * (u === 1 ? 0.3 : 1), Math.cos(a) * x]; }), SNOW, { ...still, dirt: 0, ao: 0.4, paint: ice });
    // A small face under the cap, looking out.
    for (const s of [-1, 1]) { m.put(ball(0.03, [0.85, 1.2, 0.5], 9).translate(s * 0.09, 0.062, 0.268), '#43282f', { ...still, dirt: 0 }); near(m, () => { m.put(ball(0.009, [1, 1, 0.6], 5).translate(s * 0.09 + 0.01, 0.076, 0.284), '#ffffff', { ...still, dirt: 0, glow: 0.7 }); m.put(ball(0.026, [1.2, 0.7, 0.3], 8).translate(s * 0.155, 0.035, 0.245), '#ff9f96', { ...still, dirt: 0 }); }); }
    near(m, () => { m.put(tube([[-0.022, 0.05, 0.277], [0, 0.036, 0.281], [0.022, 0.05, 0.277]], 0.006, { n: 5, sides: 4 }), '#43282f', { ...still, dirt: 0 }); if (!snow) { toadstool(m, 0.46, 0.3, 0.1); toadstool(m, -0.5, 0.18, 0.075); } });
  },
};
function toadstool(m, x, z, h) {
  m.put(lathe([[h * 0.2, -0.01], [h * 0.13, h * 0.4], [h * 0.15, h * 0.75]], 8, { hard: 0 }).translate(x, 0, z), '#fff0d8', { ...still, dirt: 0 });
  m.put(lathe([[h * 0.16, h * 0.66], [h * 0.5, h * 0.62], [h * 0.52, h * 0.7], [h * 0.4, h * 0.95], [h * 0.18, h * 1.1], [0, h * 1.14]], 12, { hard: 0.9 }).translate(x, 0, z), '#e9493a', { ...still, dirt: 0, glow: 0.04 });
  for (let i = 0; i < 4; i++) m.put(ball(h * 0.09, [1, 0.6, 1], 5).translate(x + Math.cos(i * 1.7) * h * 0.3, h * 1.0, z + Math.sin(i * 1.7) * h * 0.3), '#fff6ea', { ...still, dirt: 0 });
}

const pieces = {
  ...Object.fromEntries(Object.entries(variants).flatMap(([name, make]) => [[name, (m) => make(m, false)], [`${name}-snow`, (m) => make(m, true)]])),
  /** A cloud flat enough to stand on. */
  cloud(m) {
    const random = m.random, list = [[0, -0.22, 0, 0.15, 4.4, 1, 4.4]];
    // A ring of round puffs, big and small, a second one under it, and the belly.
    for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU + random() * 0.25, r = i % 3 === 0 ? 0.34 : 0.22 + random() * 0.07; list.push([Math.cos(a) * (1.12 - r), -r * 0.62, Math.sin(a) * (1.12 - r), r, 1, 0.86, 1]); }
    for (let i = 0; i < 8; i++) { const a = i * 0.785 + 0.5, r = 0.2 + random() * 0.1; list.push([Math.cos(a) * 0.66, -0.36 - random() * 0.05, Math.sin(a) * 0.66, r, 1.1, 0.85, 1.1]); }
    for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.2, r = 0.22 + random() * 0.06; list.push([Math.cos(a) * 0.27, -0.46, Math.sin(a) * 0.27, r, 1.15, 0.85, 1.15]); }
    const field = kit.blobs(list, 34);
    // Flat on top, where one stands.
    const flat = (x, y, z) => { const a = field(x, y, z), b = (y + 0.004 + 0.02 * smoothstep(Math.hypot(x, z), 0.75, 1.1)) * 1.0, k = 0.035, h = clamp(0.5 + (0.5 * (a - b)) / k, 0, 1); return lerp(b, a, h) + k * h * (1 - h); };
    m.put(sculpt(flat, [-1.4, -0.72, -1.4], [1.4, 0.08, 1.4], m.afar ? 0.062 : 0.036), '#ffffff', { ...still, vary: 0, dirt: 0, ao: 0.55, glow: (p) => 0.02 + 0.1 * smoothstep(-p.y, 0.1, 0.5), paint: (p, n, c) => {
      c.set('#f1f5fd').lerp(k2.set('#8fb6f0'), smoothstep(-n.y, -0.45, 0.8) * 0.8).lerp(k2.set('#eec4ec'), 0.5 * smoothstep(noise(p.x * 1.7 + 3, 1, p.z * 1.7), 0.5, 0.75) * smoothstep(-p.y, 0.06, 0.3)).lerp(k2.set('#fff0dc'), 0.5 * smoothstep(n.y, 0.6, 1));
    } });
    // Curls, as clouds are drawn on kimonos: two where one stands, some on the side.
    const curl = (R, turns, w) => Array.from({ length: 26 }, (_, i) => { const t = i / 25, a = t * turns * TAU, r = R * (1 - t * 0.86); return [Math.cos(a) * r, Math.sin(a) * r, w * Math.sin(Math.PI * t)]; });
    const draw = (R, turns, thick) => m.put(kit.tube(curl(R, turns, 0), (t) => thick * (m.afar ? 1.6 : 1.15) * (1 - t * 0.45), { n: m.afar ? 12 : 40, sides: m.afar ? 3 : 6 }), '#7fb0ee', { ...still, dirt: 0, ao: 0.2, glow: 0.1 });
    m.at([0.16, 0.006, 0.06], [-Math.PI / 2, 0, 0.4], () => draw(0.24, 1.6, 0.017), [1, 1, 0.6]);
    m.at([-0.3, 0.006, -0.12], [Math.PI / 2, 0, 2.3], () => draw(0.17, 1.4, 0.014), [1, 1, 0.6]);
  },
  /** Old planks tied with rope: they give way a moment after being touched. */
  plank(m) {
    const RED = ['#d9694a', '#c65a40', '#de7a52', '#cf6246', '#d57250', '#bd543c'], WOOD = '#c9a179';
    for (let i = 0; i < 6; i++) {
      const z = -0.78 + i * 0.312, w = 2 * Math.sqrt(1 - Math.min(0.72, z * z)) * 0.98 - (i % 2) * 0.12, x = (i % 3) * 0.05 - 0.05, s = i * 7.3, y = -0.002 - (i % 2) * 0.01;
      m.at([x, y, z], [0, (i % 2 ? 1 : -1) * 0.03, ((i % 3) - 1) * 0.014], () => {
        const n = m.afar ? 3 : 16, g = m.afar ? beam([[-w / 2, -0.055, 0], [w / 2, -0.055, 0]], 0.27, 0.11, { n: 1, b: 0.02 }) : beam(Array.from({ length: 7 }, (_, k) => [lerp(-w / 2, w / 2, k / 6), -0.055, 0]), 0.275, 0.11, { n, b: 0.016, size: (t) => [0.95 + 0.07 * noise(t * 5 + s, 1, 2) - 0.13 * Math.max(0, Math.abs(t - 0.5) * 2 - 0.93) * 8, 1] }), p = g.attributes.position;
        // Bitten ends; the walking side stays flat.
        for (let k = 0; k < p.count; k++) { const e = Math.abs(p.getX(k)) / (w / 2); if (e > 0.985) p.setX(k, p.getX(k) + Math.sign(p.getX(k)) * 0.07 * (noise(p.getZ(k) * 16 + s, p.getY(k) * 10, s) - 0.55)); }
        m.put(crease(g, 0.6), '#ffffff', { ...still, vary: 0.05, dirt: 0, paint: (q, nn, c) => {
          const f = noise(q.x * 2.6 + s, q.z * 44, q.y * 40), worn = smoothstep(noise(q.x * 3.1 + s, q.z * 9, 4) + 0.4 * smoothstep(Math.abs(q.x) / (w / 2), 0.75, 1), 0.52, 0.72);
          c.set(RED[i]).lerp(k2.set(WOOD), worn * (m.afar ? 0.3 : 0.85)).multiplyScalar(0.72 + 0.42 * f).lerp(k2.set('#6d3a30'), nn.y < -0.5 ? 0.55 : 0);
        } });
        near(m, () => {
          for (const e of [-0.46, 0.46]) { const X = e * 1.02 - x; for (const q of [-0.07, 0.07]) m.put(ball(0.017, [1, 0.45, 1], 7).translate(X + 0.17 * Math.sign(e) * 0.7, 0.002, q), '#5d5a62', { ...still, dirt: 0 }); }
          // Cracks along the grain.
          for (let k = 0; k < 3; k++) { const X = (m.random() - 0.5) * w * 0.7, Z = (m.random() - 0.5) * 0.16, L = 0.08 + m.random() * 0.13; m.put(kit.geometry([X - L, 0.0025, Z, X, 0.0025, Z + 0.011, X + L, 0.0025, Z + 0.006 * (k - 1), X, 0.0025, Z - 0.007], [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], [0, 1, 2, 0, 2, 3]), '#4a2622', { ...still, dirt: 0, vary: 0 }); }
        });
      });
    }
    // Two poles under them and the rope that ties every plank.
    for (const x of [-0.5, 0.5]) {
      m.put(tube([[x, -0.165, -0.93], [x, -0.16, 0], [x, -0.165, 0.93]], (t) => 0.052 + 0.006 * Math.sin(t * 40), { n: 12, sides: 9 }), '#8a5a40', { ...still, dirt: 0, paint: grain('z', 1.4) });
      for (let i = 0; i < 6; i++) { const z = -0.78 + i * 0.312, y = -(i % 2) * 0.012, loop = (o) => { const a = 0.045, t = 0.014, w = 0.0; return [[x - a + o, y + t * 0.4, z + w], [x + a + o, y + t * 0.4, z], [x + a * 1.55 + o, y - 0.08, z], [x + a + o, y - 0.21, z], [x - a + o, y - 0.21, z], [x - a * 1.55 + o, y - 0.08, z]]; };
        for (const o of m.afar ? [0] : [-0.022, 0.022]) m.at([0, 0, 0], 0, () => m.put(rope(loop(o).map(([X, Y, Z]) => [X, Y, Z + (Y < -0.1 ? 0 : 0)]).map(([X, Y, Z]) => [x + o * 2.4, Y, Z + (X - x - o) * 3.1]), 0.042, 6, { n: 26, sides: 4, closed: true }), '#e6cf9a', { ...still, dirt: 0, vary: 0.08 })); }
      near(m, () => { for (const z of [-0.95, 0.95]) m.put(rope([[x, -0.16, z], [x + 0.03, -0.3, z * 1.02], [x - 0.02, -0.46, z]], 0.036, 3, { n: 10, sides: 4 }), '#e6cf9a', { ...still, dirt: 0 }); });
    }
    // Strips of paper that hang below: a warning.
    for (const [x, z] of m.afar ? [] : [[-0.5, 0.96], [0.5, 0.96], [0.5, -0.97], [-0.5, -0.97]]) streamer(m, [x + 0.05, -0.17, z], 0.26);
  },
  /** What swings when it rings, around the point where it hangs: a temple bell in bronze, green with age in its folds. */
  bell(m) {
    const bronze = (p, _n, c) => { const f = noise(p.x * 13, p.y * 7, p.z * 13); c.set('#c79a4c').lerp(k2.set('#edd08a'), 0.5 * smoothstep(f, 0.45, 0.75)).lerp(k2.set('#5f9080'), 0.75 * smoothstep(noise(p.x * 6 + 4, p.y * 5, p.z * 6) + 0.35 * smoothstep(-p.y, 0.55, 1), 0.62, 0.85)); };
    m.at([0, -1.68, 0], 0, () => {
      m.put(lathe([[0.30, 0.72], [0.345, 0.70], [0.362, 0.715], [0.362, 0.76], [0.34, 0.785], [0.318, 0.83], [0.305, 0.95], [0.296, 1.1], [0.285, 1.24], [0.262, 1.36], [0.2, 1.45], [0.1, 1.5], [0, 1.51]], 60, { hard: 0.9 }), '#ffffff', { ...still, vary: 0, dirt: 0, glow: 0.05, paint: bronze });
      m.put(kit.sheet(3, m.afar ? 10 : 24, (u, v) => { const a = v * TAU, r = lerp(0.30, 0.2, u); return [Math.sin(a) * r, lerp(0.72, 1.25, u), Math.cos(a) * r]; }), '#2f3b36', { ...still, dirt: 0 });
      for (const [y, r] of m.afar ? [[1.0, 0.303]] : [[0.86, 0.316], [0.89, 0.313], [1.1, 0.299], [1.13, 0.297], [1.3, 0.28]]) m.put(new THREE.TorusGeometry(r, 0.0085, 5, m.afar ? 12 : 44).rotateX(Math.PI / 2).translate(0, y, 0), '#e8c777', { ...still, dirt: 0, glow: 0.05 });
      near(m, () => {
        for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + Math.PI / 4; for (const d of [-0.05, 0.05]) m.put(tube([[Math.sin(a + d) * 0.318, 0.84, Math.cos(a + d) * 0.318], [Math.sin(a + d) * 0.3, 1.1, Math.cos(a + d) * 0.3], [Math.sin(a + d) * 0.282, 1.29, Math.cos(a + d) * 0.282]], 0.007, { n: 5, sides: 4 }), '#e8c777', { ...still, dirt: 0 }); }
        // Rows of small bosses, and the flower where the log strikes.
        for (let row = 0; row < 3; row++) for (let i = 0; i < 20; i++) { const a = (i / 20) * TAU + 0.157; if (Math.abs(((a / TAU) * 4 + 0.5) % 1 - 0) < 0.16 || ((a / TAU) * 4 + 0.5) % 1 > 0.84) continue; const y = 1.165 + row * 0.044, r = 0.292 - row * 0.006; m.put(ball(0.0135, [1, 1, 1], 6).translate(Math.sin(a) * r, y, Math.cos(a) * r), '#f0d48c', { ...still, dirt: 0 }); }
        for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) m.at([Math.sin(a) * 0.3, 0.97, Math.cos(a) * 0.3], [0, a, 0], () => { for (let i = 0; i < 8; i++) m.put(ball(0.02, [1, 0.6, 0.35], 6).translate(0.034, 0, 0.007).rotateZ((i / 8) * TAU), '#f0d48c', { ...still, dirt: 0, glow: 0.06 }); m.put(ball(0.018, [1, 1, 0.5], 7).translate(0, 0, 0.008), '#ffe3a0', { ...still, dirt: 0 }); });
      });
      // The loop of the dragon on top.
      m.put(tube([[-0.075, 1.48, 0], [-0.085, 1.56, 0], [0, 1.635, 0], [0.085, 1.56, 0], [0.075, 1.48, 0]], 0.024, { n: 12, sides: 8 }), '#d9b060', { ...still, dirt: 0, paint: bronze });
    });
  },
  /** The start of a player's course: a round stone on the grass, a pole and a pennant. */
  flag(m) {
    m.put(lathe([[1.26, -0.01], [1.255, 0.03], [1.225, 0.052], [1.175, 0.06], [1.1, 0.061], [0.6, 0.062], [0, 0.062]], 56, { hard: 0.5, wave: (a) => 1 + 0.004 * Math.sin(a * 13) }), '#cfc8b7', { ...still, dirt: 0, paint: (p, _n, c) => { const e = Math.hypot(p.x, p.z); c.multiplyScalar(0.86 + 0.24 * noise(p.x * 12, 2, p.z * 12)); if (e > 1.2) c.lerp(k2.set('#8fa862'), 0.6 * smoothstep(noise(p.x * 4, 5, p.z * 4), 0.45, 0.7)); } });
    // A mosaic: a red ring between two of pale stone, and a star of the winds in the middle.
    const arc = (r0, r1, a0, a1, y, color, n = 4) => m.put(kit.sheet(1, m.afar ? 1 : n, (u, v) => { const a = lerp(a0, a1, v), r = lerp(r0, r1, u); return [Math.sin(a) * r, y, Math.cos(a) * r]; }, null, true), color, { ...still, dirt: 0, vary: 0.1, ao: 0 });
    const N = m.afar ? 12 : 24;
    for (let i = 0; i < N; i++) { const a = (i / N) * TAU, w = TAU / N; arc(0.93, 1.1, a + w * 0.05, a + w * 0.95, 0.073, i % 6 === 0 ? '#f4d27c' : '#dc4f40'); near(m, () => arc(0.79, 0.9, a + w * 0.08, a + w * 0.92, 0.072, i % 2 ? '#efe6d2' : '#ddd2ba')); }
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, R = i % 2 ? 0.46 : 0.7, q = 0.13; for (const s of [-1, 1]) m.put(kit.geometry([0, 0.078, 0, Math.sin(a + s * 0.39) * q * 1.6, 0.074, Math.cos(a + s * 0.39) * q * 1.6, Math.sin(a) * R, 0.071, Math.cos(a) * R], [0, 1, 0, 0, 1, 0, 0, 1, 0], [0, 1, 2]), s < 0 ? (i % 2 ? '#e8b64c' : '#dc4f40') : i % 2 ? '#f7dc93' : '#f0806a', { ...still, dirt: 0, vary: 0.02, ao: 0 }); }
    // The pole of bamboo in its stone, a gilded tip, the pennant.
    m.put(lathe([[0.17, 0.05], [0.17, 0.11], [0.12, 0.17], [0.07, 0.18]], 10).translate(0, 0, -1.02), '#b3aea2', { ...still, dirt: 0, paint: mossy(0.5) });
    const profile = [[0.05, 0.1]]; for (let i = 1; i < 6; i++) { const y = 0.1 + i * 0.41; if (!m.afar) profile.push([0.049 - i * 0.001, y - 0.02], [0.057 - i * 0.001, y - 0.006], [0.057 - i * 0.001, y + 0.006], [0.048 - i * 0.001, y + 0.02]); } profile.push([0.042, 2.52], [0, 2.52]);
    m.put(lathe(profile, 10, { hard: 0.9 }).translate(0, 0, -1.02), '#d8c777', { ...still, dirt: 0, paint: (p, _n, c) => c.multiplyScalar(0.86 + 0.24 * noise(p.x * 40, p.y * 3, p.z * 40)) });
    m.put(lathe([[0.045, 2.49], [0.075, 2.51], [0.06, 2.545], [0.085, 2.58], [0.095, 2.62], [0.07, 2.665], [0.02, 2.7], [0, 2.735]], 14, { hard: 0.8 }).translate(0, 0, -1.02), '#f3bc46', { ...still, dirt: 0, glow: 0.22 });
    const cloth = (x) => { const t = x / 1.12; return [Math.sin(t * 7.5) * 0.055 * (0.2 + t), Math.sin(t * 5 + 1) * 0.02 * t]; };
    const band = (u0, u1, v0, v1, rows, color) => m.put(kit.sheet(m.afar ? 1 : rows, m.afar ? 4 : v1 - v0 < 0.1 ? 1 : 24, (a, b) => { const u = lerp(u0, u1, a), v = lerp(v0, v1, b), x = v * 1.12, [dz, dy] = cloth(x), top = 2.42 - 0.24 * v ** 1.6, low = 1.74 + 0.40 * v ** 1.1; return [0.05 + x, lerp(low, top, u) + dy - 0.04 * v * v, -1.02 + dz]; }), color, { ...still, dirt: 0, vary: 0, glow: 0.16, ao: 0.4, paint: (p, _n, c) => c.multiplyScalar(0.92 + 0.13 * Math.sin(((p.x - 0.05) / 1.12) * 7.5 + 1.5)) });
    band(0.1, 0.9, 0.035, 1, 5, '#e24b3f'); band(0, 0.1, 0, 1, 1, '#f7d98d'); band(0.9, 1, 0, 1, 1, '#f7d98d'); band(0.1, 0.9, 0, 0.035, 5, '#f7d98d');
    m.at([0.36, 2.09, -0.945], [0, 0.12, 0], () => { m.put(new THREE.TorusGeometry(0.13, 0.028, m.afar ? 3 : 6, m.afar ? 9 : 26), '#fff6dc', { ...still, dirt: 0, glow: 0.28 }); m.put(ball(0.045, [1, 1, 0.5], 8), '#fff6dc', { ...still, dirt: 0, glow: 0.28 }); });
    near(m, () => { m.put(tube([[0, 2.44, -1.02], [0.03, 2.3, -0.98], [0, 1.72, -0.965]], 0.008, { n: 4, sides: 4 }), '#f0e2ba', { ...still, dirt: 0 }); for (const [a, h] of [[2.6, 0.2], [3.7, 0.16], [0.6, 0.14], [5, 0.17], [1.6, 0.15]]) tuft(m, [Math.sin(a) * 1.27, Math.cos(a) * 1.27], 8, h, '#b4dd76', '#5e9a43', { wide: 0.03, ...still }); });
  },
};
export const sky = land(pieces);
export { daisy, near, slab };
