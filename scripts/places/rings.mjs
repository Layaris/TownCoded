// What stands on the voted rings of land: bamboo, snow, volcano, sea. Feet at y = 0, front along +z.
// Material `still`, or `sway-N` for what the wind moves (N thousandths of a tile at one tile of height). `glow` goes in the
// alpha of the colours: up to 1 it is lit at night, from 1 to 2 it always burns. `m.afar`: the coarse copy, few large leaves.
import * as THREE from 'three';
import { C, TAU, V, beam, box, clamp, chochin, crease, foliage, grain, lerp, mossy, noise, rgb, rock, shimenawa, smoothstep, toro } from './parts.mjs';
import * as kit from './kit.mjs';

const { blobs, geometry, seeded } = kit;
/** For the coarse copy every tool turns with fewer sides and steps. */
let few = false;
const cut = (n, k, least) => (few ? Math.max(least, Math.round(n / k)) : n);
const ball = (r, squash, d = 12) => kit.ball(r, squash, cut(d, 2, 5));
const lathe = (profile, sides = 16, options) => kit.lathe(profile, sides === 6 ? 6 : cut(sides, 2.4, 5), options);
const cylinder = (a, b, h, sides = 12, w) => kit.cylinder(a, b, h, cut(sides, 2, 5), w);
const tube = (points, r, { n = 12, sides = 8, ...more } = {}) => kit.tube(points, r, { n: cut(n, 2.6, 1), sides: cut(sides, 2, 3), ...more });
const rope = (points, width, twists, options) => (few ? [kit.tube(points, width * 0.45, { n: Math.round(options.n / 4), sides: 4, closed: options.closed })] : kit.rope(points, width, twists, options));
const sheet = (rows, cols, ...more) => kit.sheet(cut(rows, 2, 1), cut(cols, 2, 1), ...more);
const sculpt = (field, lo, hi, h, color) => kit.sculpt(field, lo, hi, few ? h * 1.9 : h, color);

const UP = V(0, 1, 0), k1 = rgb('#fff'), k2 = rgb('#fff');
const mix = (a, b, t) => '#' + k1.set(a).lerp(k2.set(b), clamp(t, 0, 1)).getHexString();
/** Colour from the foot to the top. */
const rise = (low, high, y0, y1, more) => (p, n, c) => { c.set(low).lerp(k2.set(high), smoothstep(p.y, y0, y1)); more?.(p, n, c); };
const SNOW = '#f6fafe', SHADE = '#b5cfe9';
/** Snow lies where the thing looks up. */
const snowy = (from = 0.3, to = 0.75) => (p, n, c) => c.lerp(k2.set(SNOW), smoothstep(n.y + 0.25 * (noise(p.x * 9, p.y * 9, p.z * 9) - 0.5), from, to));
const ice = (p, n, c) => { c.set(SHADE).lerp(k2.set(SNOW), smoothstep(n.y, -0.5, 0.55)).multiplyScalar(0.97 + 0.06 * noise(p.x * 26, p.y * 26, p.z * 26)); };
const wet = (from, to) => (p, _n, c) => c.multiplyScalar(lerp(0.5, 1, smoothstep(p.y + 0.05 * noise(p.x * 14, 3, p.z * 14), from, to)));

/**
 * Leaves in one mesh, each folded along its rib: { from, to, wide, fold, sag, up } with colours at the foot and at the tip.
 * Their light comes mostly from above, so a crown reads as one soft mass.
 */
function leaves(m, list, foot, tip, { mat, glow = 0, vary = 0.16, flat = m.afar, oval = false } = {}) {
  const at = [], normal = [], paint = [], index = [], d = V(), side = V(), a = V(), b = V(), low = rgb(foot), high = rgb(tip), light = [];
  for (const { from, to, wide, fold = 0.22, sag = 0.06, tone = 0 } of list) {
    a.set(...from); b.set(...to); d.copy(b).sub(a);
    const long = d.length();
    side.crossVectors(d, UP);
    if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
    side.normalize();
    d.normalize();
    const e = at.length / 3, k = 1 + (m.random() - 0.5) * 2 * vary;
    const put = (t, s, h) => {
      at.push(lerp(a.x, b.x, t) + side.x * s * wide / 2, lerp(a.y, b.y, t) + h, lerp(a.z, b.z, t) + side.z * s * wide / 2);
      const n = V(d.x * 0.3 + side.x * s * 0.45, 0.85, d.z * 0.3 + side.z * s * 0.45).normalize();
      normal.push(n.x, n.y, n.z);
      k1.copy(low).lerp(high, clamp(t + tone, 0, 1)).multiplyScalar(k * (s ? 1 : 1.12));
      paint.push(k1.r, k1.g, k1.b);
      light.push(typeof glow === 'function' ? glow(t) : glow);
    };
    if (flat) {
      put(0, 0, 0); put(0.4, 1, sag * long); put(1, 0, 0); put(0.4, -1, sag * long);
      index.push(e, e + 1, e + 2, e, e + 2, e + 3);
    } else if (oval) {
      // Broad and round as a camellia's: the widest place before the middle, a short point.
      put(0, 0, 0); put(0.5, 0, sag * long); put(1, 0, 0);
      for (const s of [1, -1]) { put(0.2, s * 0.78, sag * long * 0.6 + wide * fold * 0.7); put(0.5, s, sag * long + wide * fold); put(0.82, s * 0.56, sag * long * 0.6 + wide * fold * 0.5); }
      index.push(e, e + 3, e + 1, e + 3, e + 4, e + 1, e + 4, e + 5, e + 1, e + 5, e + 2, e + 1, e, e + 1, e + 6, e + 6, e + 1, e + 7, e + 7, e + 1, e + 8, e + 8, e + 1, e + 2);
    } else {
      put(0, 0, 0); put(0.38, 1, sag * long + wide * fold); put(0.42, 0, sag * long); put(0.38, -1, sag * long + wide * fold); put(1, 0, 0);
      index.push(e, e + 1, e + 2, e, e + 2, e + 3, e + 1, e + 4, e + 2, e + 2, e + 4, e + 3);
    }
  }
  const g = geometry(at, null, index, paint);
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  let i = 0;
  m.put(g, '#ffffff', { mat, vary: 0, dirt: 0, ao: 0.6, glow: () => light[i++] });
}
/** Blades of grass from one foot. */
function tuft(m, [x, z], count, tall, tip, foot, { wide = 0.05, spread = 0.7, mat = 'sway-100' } = {}) {
  const n = m.afar ? Math.ceil(count * 0.4) : count, w = m.afar ? wide * 1.9 : wide;
  const at = [], paint = [], index = [], low = rgb(foot), high = rgb(tip);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + m.random(), h = tall * (0.6 + m.random() * 0.55), o = h * spread * (0.4 + m.random() * 0.7), dx = Math.cos(a), dz = Math.sin(a), k = 0.85 + m.random() * 0.3, e = at.length / 3;
    const steps = m.afar ? [0, 0.55] : [0, 0.4, 0.75];
    for (const t of steps) for (const s of [-1, 1]) {
      const q = (s * w * (1 - t * 0.6)) / 2;
      at.push(x + dx * (0.03 + o * t * t) - dz * q, h * (t * 1.25 - t * t * 0.35), z + dz * (0.03 + o * t * t) + dx * q);
      k1.copy(low).lerp(high, t).multiplyScalar(k); paint.push(k1.r, k1.g, k1.b);
    }
    at.push(x + dx * (0.03 + o), h * 0.9, z + dz * (0.03 + o)); k1.copy(high).multiplyScalar(k); paint.push(k1.r, k1.g, k1.b);
    for (let j = 0; j < steps.length - 1; j++) index.push(e + j * 2, e + j * 2 + 1, e + j * 2 + 2, e + j * 2 + 1, e + j * 2 + 3, e + j * 2 + 2);
    const j = (steps.length - 1) * 2;
    index.push(e + j, e + j + 1, e + j + 2);
  }
  const g = geometry(at, null, index, paint), nn = g.attributes.normal;
  for (let i = 0; i < nn.count; i++) nn.setXYZ(i, nn.getX(i) * 0.2, 0.95, nn.getZ(i) * 0.2);
  m.put(g, '#ffffff', { mat, vary: 0, dirt: 0, ao: 0.7 });
}
/** A stone half in the ground. */
function stone(m, x, z, r, color, { squash = 0.72, paint, cuts = 9, vary = 0.1 } = {}) {
  m.put(rock(r, m.random, { squash: [1.08, squash, 0.96], detail: m.afar ? 1 : 2, cuts }).rotateY(m.random() * TAU).translate(x, r * squash * 0.42, z), color, { paint, vary });
}
/** A mound of earth, moss or snow. */
function mound(m, rx, rz, h, paint, { bumps = 0.18, x = 0, z = 0, n = m.afar ? [3, 14] : [8, 36], seed = m.random() * 40, mat = 'still' } = {}) {
  m.put(kit.sheet(n[0], n[1], (u, v) => {
    const a = v * TAU, k = 1 + bumps * (noise(Math.cos(a) * 1.6 + seed, 5, Math.sin(a) * 1.6) - 0.5) * 2, X = Math.cos(a) * u * k, Z = Math.sin(a) * u * k;
    return [x + X * rx, h * Math.cos(Math.min(1, u) * Math.PI / 2) ** 0.75 * (0.86 + 0.28 * noise(X * 3 + seed, 1, Z * 3)) - u ** 6 * 0.03, z + Z * rz];
  }, null, true), '#ffffff', { mat, vary: 0, dirt: 0, paint });
}
const CORAL = ['#ff5a72', '#ff8a34', '#b06af2', '#ff6fb4', '#30cdbd'];
function coral(m, x, z, color, h, kind = m.random()) {
  const pale = mix(color, '#ffffff', 0.55), low = mix(color, '#7a2a5a', 0.45);
  if (kind > 0.68) {
    // A round one, wrinkled like a small brain.
    const g = new THREE.IcosahedronGeometry(1, few ? 1 : 4), p = g.attributes.position, d = V(), s = m.random() * 9;
    const furrow = (q) => Math.abs(Math.sin(noise(q.x * 2.2 + s, q.y * 2.2, q.z * 2.2) * 21));
    for (let i = 0; i < p.count; i++) { d.fromBufferAttribute(p, i); const k = 0.92 + 0.09 * furrow(d); p.setXYZ(i, d.x * k, d.y * k * 0.78, d.z * k); }
    const back = V();
    m.put(crease(g, 3).scale(h * 0.52, h * 0.52, h * 0.52).translate(x, h * 0.17, z), color, { glow: 0.3, dirt: 0, paint: (q, _n, c) => { back.set(q.x - x, (q.y - h * 0.17) / 0.78, q.z - z).normalize(); c.set(low).lerp(k2.set(mix(color, '#ffffff', 0.2)), 0.25 + 0.75 * furrow(back)); } });
    return;
  }
  const twig = (from, a, lean, long, r, deep) => {
    const to = [from[0] + Math.cos(a) * lean * long, from[1] + long, from[2] + Math.sin(a) * lean * long], mid = [lerp(from[0], to[0], 0.6), lerp(from[1], to[1], 0.45), lerp(from[2], to[2], 0.6)];
    m.put(tube([from, mid, to], (t) => r * (1 - 0.35 * t) * (1 + 0.12 * Math.sin(t * 30)), { n: 6, sides: 6 }), color, { dirt: 0, vary: 0.05, paint: (q, _n, c) => c.set(low).lerp(k2.set(color), smoothstep(q.y, 0, h * 0.4)).lerp(k2.set(pale), smoothstep(q.y, h * 0.55, h * 1.1)), glow: (q) => 0.12 + 0.32 * smoothstep(q.y, 0, h) });
    m.put(ball(r * 0.82, [1, 1, 1], 7).translate(...to), pale, { glow: 0.45, dirt: 0 });
    if (deep && !few) for (const s of [-1, 1]) twig(mid, a + s * 1.3 + m.random() * 0.4, 0.75, long * 0.5, r * 0.72, 0);
  };
  const n = 4 + Math.floor(m.random() * 2);
  for (let i = 0; i < n; i++) twig([x, -0.03, z], i * 2.4 + m.random(), 0.25 + m.random() * 0.5, h * (0.72 + m.random() * 0.45), h * 0.085, 1);
}
function star(m, x, z, turn, color, r = 0.16) {
  const arm = (a) => { const t = Math.abs(((a / TAU) * 5) % 1 - 0.5) * 2; return lerp(0.36, 1, t ** 1.7); };
  m.put(sheet(5, 40, (u, v) => { const a = v * TAU, e = arm(a), R = r * u * e; return [x + Math.cos(a + turn) * R, 0.012 + r * 0.36 * (1 - u ** 1.6) * (0.45 + 0.55 * e), z + Math.sin(a + turn) * R]; }, null, true), color, { dirt: 0, paint: (p, _n, c) => { const d = Math.hypot(p.x - x, p.z - z) / r; c.lerp(k2.set('#ffe9c8'), 0.55 * smoothstep(noise(p.x * 60, 2, p.z * 60), 0.55, 0.75) + 0.2 * (1 - d)); } });
}
function shell(m, x, z, turn, k = 1) {
  m.at([x, 0.02, z], [0.15, turn, 0], () => m.put(sheet(5, 27, (u, v) => {
    const a = Math.PI * (0.1 + 0.8 * v), R = (0.05 + 0.13 * u) * k, w = Math.abs(Math.sin(v * Math.PI * 9));
    return [Math.cos(a) * R * 1.05, (0.055 * Math.sin(u * Math.PI * 0.62) + 0.014 * w * u) * k, 0.07 * k - Math.sin(a) * R * 1.2];
  }), '#fff1e2', { dirt: 0, paint: (p, _n, c) => { const d = Math.hypot(p.x, p.z - 0.07 * k) / (0.2 * k); c.set('#fff4e6').lerp(k2.set('#ee9a80'), 0.55 * smoothstep(Math.sin(d * 21), 0.1, 0.9) + 0.25 * (1 - d)); } }));
}
/** A bamboo pole with its knots. */
function pole(m, a, b, r, color = '#b9b45f', { knots = 3, sides = 9, open = false, mat = 'still' } = {}) {
  if (few) [knots, sides] = [1, 4];
  const A = V(...a), B = V(...b), long = A.distanceTo(B), turn = new THREE.Matrix4().compose(A, new THREE.Quaternion().setFromUnitVectors(UP, B.clone().sub(A).normalize()), V(1, 1, 1)), profile = [[0, 0], [r, 0]];
  for (let i = 1; i < knots; i++) { const y = (i / knots) * long; profile.push([r * 0.97, y - r * 0.5], [r * 1.18, y - r * 0.12], [r * 1.18, y + r * 0.12], [r * 0.97, y + r * 0.45]); }
  profile.push([r, long], [r * 0.72, long + 0.001], ...(open ? [[r * 0.68, long - r * 1.6], [0, long - r * 1.6]] : [[0, long - r * 0.3]]));
  m.put(lathe(profile, sides, { hard: 0.9 }).applyMatrix4(turn), color, { mat, vary: 0.12, paint: (p, _n, c) => { const t = V(p.x, p.y, p.z).sub(A).dot(B.clone().sub(A)) / long, k = Math.abs(((t / long) * knots) % 1 - 0.5) * 2; if (k > 0.86) c.lerp(k2.set('#ece6b8'), 0.35); c.multiplyScalar(0.9 + 0.2 * noise(p.x * 40, p.y * 4, p.z * 40)); } });
}
const lash = (m, [x, y, z], r, h = 0.05, color = '#4a3a2c') => few || m.put(tube(Array.from({ length: 13 }, (_, i) => [x + Math.cos(i * 1.57) * r, y + (i / 12 - 0.5) * h, z + Math.sin(i * 1.57) * r]), 0.008, { n: 26, sides: 4 }), color);

// --- bamboo -----------------------------------------------------------------------------------------------------------------------
const CULMS = [['#a9c653', '#5e9440'], ['#94bf50', '#4f8740'], ['#cdc963', '#97a045'], ['#86b45a', '#4b7d45']];
function culm(m, lay, x, z, high) {
  const lean = Math.atan2(z, x) + (lay() - 0.5) * 1.2, bend = high * (0.06 + lay() * 0.12), r = 0.064 + lay() * 0.034, [c, low] = CULMS[Math.floor(lay() * 4)], sides = m.afar ? 4 : 7;
  // Almost straight, then the crown hangs over.
  const spine = (h) => { const t = h / high; return [x + Math.cos(lean) * bend * (t ** 2.2 + 1.5 * Math.max(0, t - 0.72) ** 1.4), h - bend * 1.1 * Math.max(0, t - 0.78) ** 1.5, z + Math.sin(lean) * bend * (t ** 2.2 + 1.5 * Math.max(0, t - 0.72) ** 1.4)]; };
  const at = [], normal = [], paint = [], index = [];
  const ring = (h, thick, tone, white) => {
    const [cx, cy, cz] = spine(h), e = at.length / 3, t = h / high;
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * TAU;
      at.push(cx + Math.cos(a) * thick, cy, cz + Math.sin(a) * thick); normal.push(Math.cos(a), 0, Math.sin(a));
      k1.set(low).lerp(k2.set(c), t).multiplyScalar(tone * (0.92 + 0.16 * noise(a * 2, h * 3, x * 9))).lerp(k2.set('#eceed2'), white); paint.push(k1.r, k1.g, k1.b);
      if (e) { const p = e - sides + i, q = e - sides + ((i + 1) % sides); index.push(p, p + sides, q, q, p + sides, q + sides); }
    }
  };
  // Sections get longer going up; under every knot a dusty white band, over it a dark scar.
  const knots = Math.max(5, Math.round(high / 0.56)), knot = (k) => high * (k / knots) ** 1.12;
  for (let k = 0; k <= knots; k++) {
    const h = knot(k), thick = r * (1 - 0.7 * (h / high) ** 1.3);
    if (m.afar) { ring(h, thick * 1.2, 1, 0.06); continue; }
    if (k) { ring(h - 0.08, thick, 1, 0); ring(h - 0.018, thick, 0.96, 0.45); }
    ring(h + 0.006, thick * 1.2, 0.76, 0.05); ring(h + 0.045, thick * 0.985, 1.04, 0);
  }
  const g = geometry(at, null, index, paint);
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  // At night the feet of the grove are lit from below, like the lanes of Arashiyama.
  m.put(g, '#ffffff', { mat: 'sway-11', vary: 0, dirt: 0, ao: 0.8, glow: (p) => 0.62 * Math.max(0, 1 - p.y / 3.1) ** 1.4 });
  const list = [], sprays = m.afar ? 5 : 11;
  for (let k = 0; k < sprays; k++) {
    const h = high * (0.44 + 0.56 * Math.sqrt((k + 0.6) / sprays)), [cx, cy, cz] = spine(h), a = k * 2.4 + lay(), reach = 0.34 + lay() * 0.42 * (1.35 - h / high), tip = [cx + Math.cos(a) * reach, cy + 0.1 + lay() * 0.12, cz + Math.sin(a) * reach];
    if (!m.afar) m.put(tube([[cx, cy, cz], [lerp(cx, tip[0], 0.5), lerp(cy, tip[1], 0.75), lerp(cz, tip[2], 0.5)], tip], 0.009, { n: 3, sides: 4 }), '#8fa648', { mat: 'sway-11', dirt: 0 });
    const n = m.afar ? 5 : 11;
    for (let j = 0; j < n; j++) {
      const b = a + (j - (n - 1) / 2) * (m.afar ? 0.6 : 0.36) + (m.random() - 0.5) * 0.5, long = (0.24 + m.random() * 0.2) * (m.afar ? 1.35 : 1), t = 0.3 + 0.7 * ((j * 4) % n) / n, base = [lerp(cx, tip[0], t), lerp(cy, tip[1], t), lerp(cz, tip[2], t)];
      list.push({ from: base, to: [base[0] + Math.cos(b) * long, base[1] - long * (0.25 + m.random() * 0.55), base[2] + Math.sin(b) * long], wide: m.afar ? 0.13 : 0.058, sag: 0.08, tone: (h / high) * 0.5 - 0.25 });
    }
  }
  leaves(m, list, '#5f9a42', '#c3d964', { mat: 'sway-13', glow: (t) => 0.1 * (1 - t) });
}
function grove(m, seed, count) {
  const lay = seeded(seed);
  mound(m, 1.04, 1.04, 0.2, (p, n, c) => { const t = noise(p.x * 7, 2, p.z * 7); c.set('#4a7434').lerp(k2.set('#7fa344'), smoothstep(t, 0.25, 0.7)); if (noise(p.x * 13 + 5, 4, p.z * 13) > 0.62) c.lerp(k2.set('#a08a4e'), 0.55); });
  for (let i = 0; i < count; i++) { const a = i * 2.4 + lay() * 0.5, d = 0.84 * Math.sqrt((i + 0.3) / count); culm(m, lay, Math.cos(a) * d, Math.sin(a) * d, 4.3 + lay() * 1.8); }
  // Young shoots in their husks.
  for (let i = 0; i < 3; i++) {
    const a = lay() * TAU, h = 0.34 + lay() * 0.4, r = 0.075;
    m.at([Math.cos(a) * 0.9, 0.04, Math.sin(a) * 0.9], [Math.sin(a) * 0.12, a, -Math.cos(a) * 0.12], () => {
      const layers = m.afar ? 1 : 5;
      for (let j = 0; j < layers; j++) {
        const y0 = m.afar ? 0 : (j / layers) * h * 0.72, y1 = m.afar ? h : y0 + h * 0.42, r0 = r * (1 - (y0 / h) * 0.72), turn = j * 2.4;
        m.put(kit.sheet(m.afar ? 2 : 4, m.afar ? 6 : 10, (u, v) => { const q = v * TAU + turn, edge = 0.5 + 0.5 * Math.cos(v * TAU), k = r0 * (1 - u ** 1.6 * 0.92) + 0.004; return [Math.cos(q) * k, lerp(y0, y1 * (0.8 + 0.2 * edge), u), Math.sin(q) * k]; }), '#a8904e', { vary: 0.1, dirt: 0, paint: (p, _n, c) => c.set('#6d4c30').lerp(k2.set('#c2b55c'), smoothstep(p.y, y0, y1)).multiplyScalar(0.86 + 0.28 * noise(p.x * 80, p.y * 6, p.z * 80)) });
      }
    });
  }
  stone(m, 0.72, 0.66, 0.26, '#a3aaa0', { paint: mossy(0.9, '#6f9a3c') });
  stone(m, 0.5, 0.86, 0.12, '#959c92', { paint: mossy(0.9, '#6f9a3c') });
  for (const [x, z] of [[-0.74, 0.7], [0.2, -0.95], [-0.95, -0.2]]) fern(m, x, z, 0.42);
}
function fern(m, x, z, tall) {
  const fronds = m.afar ? 5 : 8, list = [];
  for (let i = 0; i < fronds; i++) {
    const a = (i / fronds) * TAU + m.random() * 0.5, long = tall * (0.8 + m.random() * 0.4), rib = (t) => [x + Math.cos(a) * long * t * 0.95, tall * (1.25 * t - 0.95 * t * t) + 0.02, z + Math.sin(a) * long * t * 0.95];
    if (m.afar) { list.push({ from: rib(0), to: rib(1), wide: 0.12, sag: 0.3 }); continue; }
    for (let j = 1; j < 9; j++) { const t = j / 9, p = rib(t), w = long * 0.3 * Math.sin(Math.PI * (0.25 + t * 0.68)); for (const s of [-1, 1]) { const b = a + s * (1.15 - t * 0.5); list.push({ from: p, to: [p[0] + Math.cos(b) * w, p[1] - w * 0.25, p[2] + Math.sin(b) * w], wide: 0.045, sag: 0.05, tone: t - 0.5 }); } }
    list.push({ from: rib(0.86), to: rib(1.04), wide: 0.03, tone: 0.5 });
  }
  leaves(m, list, '#477c37', '#9dc557', { mat: 'sway-60' });
}

/** Branches and crowns of leaves with five points, or petals: pads [x, y, z, r], pairs of colours. */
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

const pieces = {
  grove(m) { grove(m, 'grove-a', 7); },
  'grove-b'(m) { grove(m, 'grove-second', 8); },
  basin(m) {
    const moss = mossy(0.85, '#6b9438');
    // The stone bowl; its water is drawn with the pools.
    m.at([0, 0, 0.16], 0, () => m.put(lathe([[0, -0.05], [0.33, -0.05], [0.36, 0.04], [0.425, 0.16], [0.45, 0.3], [0.44, 0.41], [0.415, 0.455], [0.36, 0.465], [0.315, 0.45], [0.29, 0.4], [0.26, 0.35], [0, 0.34]], 28, { hard: 0.8, wave: (a, y) => 1 + 0.035 * Math.sin(a * 3 + 1) + 0.022 * Math.sin(a * 7 + y * 9) }), '#adb3a8', { paint: (p, n, c) => { c.multiplyScalar(0.86 + 0.24 * noise(p.x * 24, p.y * 24, p.z * 24)); if (p.y < 0.33 && Math.hypot(p.x, p.z) > 0.3) c.lerp(k2.set('#5f8a38'), 0.75 * smoothstep(noise(p.x * 5, p.y * 5 + 3, p.z * 5) - p.y * 0.9, 0.18, 0.42)); if (Math.hypot(p.x, p.z) < 0.3) c.multiplyScalar(0.72); } }));
    for (const [x, z, r, s] of [[-0.62, 0.3, 0.27, 0.72], [0.6, 0.42, 0.21, 0.72], [0.72, -0.2, 0.33, 0.95], [-0.45, 0.72, 0.17, 0.5], [0.42, 0.72, 0.13, 0.55], [-0.78, -0.28, 0.2, 0.7]]) stone(m, x, z, r, '#9ea59b', { squash: s, paint: moss });
    // Pebbles around the foot.
    if (!few) for (let i = 0; i < 16; i++) { const a = m.random() * TAU, d = 0.5 + m.random() * 0.14; m.put(rock(0.035 + m.random() * 0.03, m.random, { detail: 1 }).translate(Math.cos(a) * d, 0.015, 0.16 + Math.sin(a) * d), m.random() > 0.5 ? '#c9c8bd' : '#8f9690'); }
    // Deer scarer: a bamboo spout that fills and knocks on the stone.
    for (const s of [-1, 1]) pole(m, [0.52 + s * 0.095, 0, -0.32], [0.52 + s * 0.095, 0.86, -0.32], 0.03, '#8f9a48', { knots: 3 });
    pole(m, [0.4, 0.55, -0.32], [0.64, 0.55, -0.32], 0.014, '#7a5a38', { knots: 1, sides: 6 });
    pole(m, [0.62, 0.42, -0.68], [0.44, 0.66, 0.06], 0.056, '#c0c865', { knots: 3, sides: 12, open: true });
    lash(m, [0.52 + 0.095, 0.55, -0.32], 0.036); lash(m, [0.52 - 0.095, 0.55, -0.32], 0.036);
    // The pipe that feeds the bowl.
    pole(m, [-0.42, 0, -0.42], [-0.42, 0.97, -0.42], 0.04, '#a4ad50', { knots: 4 });
    pole(m, [-0.47, 0.95, -0.52], [-0.1, 0.78, 0.02], 0.036, '#c8cf72', { knots: 2, open: true, sides: 10 });
    lash(m, [-0.42, 0.9, -0.42], 0.05, 0.07);
    // The ladle on the rim: cup and handle.
    m.at([0.12, 0.475, 0.2], [0, 0.9, 0], () => { m.put(lathe([[0, 0], [0.05, 0], [0.055, 0.07], [0.047, 0.07], [0.043, 0.012], [0, 0.012]], 12, { hard: 0.6 }), '#d9b06c'); m.put(tube([[0.05, 0.05, 0], [0.4, 0.03, 0]], 0.009, { n: 2, sides: 6 }), '#c99a58'); });
    // A low fence of split bamboo behind it, tied with black cord.
    for (let i = 0; i < 15; i++) { const x = -0.94 + (i / 14) * 1.88; pole(m, [x, 0, -0.76 - Math.abs(x) * 0.06], [x, 0.82 + (i % 3) * 0.05, -0.76 - Math.abs(x) * 0.06], 0.032, i % 2 ? '#cfc873' : '#b4ae5a', { knots: 3, sides: 7 }); }
    for (const y of [0.28, 0.66]) {
      for (const z of [-0.722, -0.83]) pole(m, [-0.99, y, z], [0.99, y + 0.005, z], 0.022, '#8c7a42', { knots: 6, sides: 6 });
      if (!few) for (let i = 1; i < 14; i += 3) { const x = -0.94 + (i / 14) * 1.88; m.put(tube([[x - 0.03, y - 0.03, -0.705], [x + 0.03, y + 0.035, -0.694], [x + 0.03, y - 0.03, -0.694], [x - 0.03, y + 0.035, -0.705]], 0.007, { n: 6, sides: 4 }), '#2f2620'); }
    }
    for (const [x, z] of [[-0.86, 0.06], [0.3, 0.84], [0.95, 0.2]]) fern(m, x, z, 0.32);
  },
  stoneLamp(m) {
    toro(m, 1.25, { moss: 0.9, color: '#b4baac' });
    stone(m, 0.27, 0.14, 0.09, '#8f9a80', { paint: mossy(1.3, '#6f9a3c') });
    fern(m, -0.2, 0.2, 0.16);
  },

  // --- snow --------------------------------------------------------------------------------------------------------------------------
  firs(m) { firs(m, 'firs-a', [[-0.32, -0.3, 3.4], [0.52, 0.02, 2.4], [-0.3, 0.6, 1.6]]); },
  'firs-b'(m) { firs(m, 'firs-b', [[0.24, -0.28, 3.15], [-0.5, 0.12, 2.65], [0.38, 0.6, 1.3]]); },
  crystals(m) {
    mound(m, 0.86, 0.86, 0.22, ice);
    const prism = (x, z, h, r, low, high, tilt, turn) => {
      const q = new THREE.Matrix4().compose(V(x, 0, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt[0], turn, tilt[1])), V(1, 1, 1)), at = [], paint = [], index = [];
      // Six faces of different width, a point cut askew, bright worn edges.
      const corners = Array.from({ length: 6 }, (_, i) => ((i + (m.random() - 0.5) * 0.45) / 6) * TAU), tip = [(m.random() - 0.5) * r * 0.7, h, (m.random() - 0.5) * r * 0.7], neck = corners.map(() => h * (0.66 + m.random() * 0.14));
      const point = (i, y, k) => [Math.cos(corners[i]) * r * k, y, Math.sin(corners[i]) * r * k];
      const quad = (a, b, c, d, tones) => { const e = at.length / 3; [a, b, c, d].forEach((p, i) => { at.push(...p); k1.set(low).lerp(k2.set(high), clamp(p[1] / h, 0, 1)).multiplyScalar(tones[i]); if (tones[i] > 1.3) k1.lerp(k2.set('#e6fbff'), 0.35); paint.push(k1.r, k1.g, k1.b); }); index.push(e, e + 1, e + 2, e, e + 2, e + 3); };
      for (let i = 0; i < 6; i++) {
        const j = (i + 1) % 6, tone = 0.7 + m.random() * 0.5, a0 = point(i, -0.1, 0.74), b0 = point(j, -0.1, 0.74), a1 = point(i, neck[i], 1), b1 = point(j, neck[j], 1), w = 0.065, L = (p, q, t) => p.map((v, k) => lerp(v, q[k], t));
        const [a0i, b0i, a1i, b1i] = [L(a0, b0, w), L(b0, a0, w), L(a1, b1, w), L(b1, a1, w)];
        quad(b0i, a0i, L(a0i, a1i, 0.96), L(b0i, b1i, 0.96), [tone, tone * 0.9, tone * 1.05, tone * 1.15]);
        quad(a0i, a0, a1, a1i, [0.95, 0.95, 1.4, 1.4]); quad(b0, b0i, b1i, b1, [0.95, 0.95, 1.4, 1.4]);
        quad(L(b0i, b1i, 0.96), L(a0i, a1i, 0.96), a1i, b1i, [1.12, 1.12, 1.12, 1.12]);
        quad(b1, a1, tip, tip, [tone * 1.1, tone * 1.1, 1.38, 1.38]);
      }
      const g = crease(geometry(at, null, index, paint), 0.01).applyMatrix4(q);
      m.put(g, '#ffffff', { vary: 0.06, dirt: 0, ao: 0.35, glow: (p) => lerp(1.22, 1.08, clamp(p.y / h, 0, 1)) });
    };
    for (let i = 0; i < 11; i++) {
      const a = i * 2.4 + m.random() * 0.6, d = i ? 0.2 + 0.44 * (i / 11) : 0, h = (i ? 1.12 - d * 0.85 : 1.85) * (0.78 + m.random() * 0.42), r = 0.1 + h * 0.078;
      prism(Math.cos(a) * d, Math.sin(a) * d, h, r, i % 3 ? '#1f86dc' : '#5f62ea', '#a8ecff', [Math.sin(a) * d * 0.9, -Math.cos(a) * d * 0.9], m.random() * 2);
    }
    if (!few) for (let i = 0; i < 12; i++) { const a = i * 2.1 + m.random(), d = 0.5 + m.random() * 0.28, h = 0.12 + m.random() * 0.2; prism(Math.cos(a) * d, Math.sin(a) * d, h + 0.1, 0.035 + h * 0.08, '#4a9be8', '#d4f6ff', [Math.sin(a) * 0.5, -Math.cos(a) * 0.5], m.random() * 2); }
    // Snow caught between them.
    for (let i = 0; i < 6; i++) { const a = i * 1.05 + 0.3; m.put(ball(0.14 + m.random() * 0.08, [1.3, 0.5, 1], 12).translate(Math.cos(a) * 0.42, 0.13, Math.sin(a) * 0.42), SNOW, { paint: ice, dirt: 0, vary: 0.02 }); }
  },
  igloo(m) {
    const R = 1.06, dome = (r, a, p) => [Math.sin(a) * Math.cos(p) * r, Math.sin(p) * r, Math.cos(a) * Math.cos(p) * r];
    // Blocks of snow with soft edges over a blue dome that shows in the joints.
    m.put(sheet(9, 36, (u, v) => dome(R * 0.965, v * TAU, u * Math.PI / 2), null, true), '#8fb6dc', { glow: 0.1, dirt: 0, vary: 0, paint: (p, _n, c) => c.lerp(k2.set('#b5d2ee'), p.y / R) });
    const rows = 6;
    for (let j = 0; j < rows; j++) {
      const p0 = (j / rows) * 1.43 + 0.012, p1 = ((j + 1) / rows) * 1.43 - 0.014, count = Math.max(5, Math.round(16 * Math.cos((p0 + p1) / 2)));
      for (let i = 0; i < count; i++) {
        const a = ((i + (j % 2) / 2) / count) * TAU, half = (TAU / count) * 0.478;
        if (j < 3 && Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < (j === 2 ? 0.2 : 0.4)) continue;
        const out = R * (1.032 + m.random() * 0.02), s = m.random() * 9;
        m.put(sheet(6, 6, (u, v) => {
          const e = Math.min(1, Math.min(u, 1 - u) * 5.5) * Math.min(1, Math.min(v, 1 - v) * 5.5), lift = Math.sqrt(1 - (1 - e) ** 2);
          return dome(lerp(R * 0.955, out + 0.014 * (noise(a * 4 + v * 2.4 + s, u * 2.4, 7) - 0.5), lift), a + (v - 0.5) * 2 * half * (0.955 + 0.045 * (1 - lift)), lerp(p0, p1, u));
        }, null, true), mix(SNOW, '#dbe9f6', m.random()), { vary: 0.03, dirt: 0, paint: (p, n, c) => c.lerp(k2.set(SHADE), 0.4 * (1 - smoothstep(n.y, -0.3, 0.5))) });
      }
    }
    m.put(sheet(3, 18, (u, v) => dome(R * (1.055 - u * 0.03), v * TAU, Math.PI / 2 - u * 0.24)), SNOW, { paint: ice, dirt: 0, vary: 0 });
    // The way in: a short vault, warm light inside.
    const arch = 9;
    for (const [z, w, k] of [[R + 0.18, 0.2, 1], [R - 0.03, 0.22, 0.98]]) for (let i = 0; i < arch; i++) {
      const a = ((i + 0.5) / arch) * Math.PI, r0 = 0.355 * k, r1 = 0.515 * k, h = Math.PI / arch / 2 * 0.94;
      m.put(sheet(5, 8, (u, v) => { const q = v * TAU, s = Math.cos(q), t = Math.sin(q), bx = Math.sign(s) * Math.min(1, Math.abs(s) * 1.35), by = Math.sign(t) * Math.min(1, Math.abs(t) * 1.35), e = 1 - 0.12 * (Math.abs(u - 0.5) * 2) ** 6, r = lerp(r0, r1, 0.5 + by * 0.5 * e), b = a + bx * h * e; return [Math.cos(b) * r, Math.sin(b) * r * 1.2 + 0.02, z + (u - 0.5) * w]; }), mix(SNOW, '#dde9f5', m.random()), { vary: 0.03, dirt: 0, paint: (p, n, c) => c.lerp(k2.set('#ffc987'), 0.55 * smoothstep(0.42 - Math.hypot(p.x, p.y / 1.2), -0.02, 0.06)) });
      m.put(sheet(1, 1, (u, v) => { const r = lerp(r0 + 0.012, r1 - 0.012, u), b = a + (v - 0.5) * 2 * h * 0.92; return [Math.cos(b) * r, Math.sin(b) * r * 1.2 + 0.02, z + w * 0.485]; }, null, true), SNOW, { vary: 0.03, dirt: 0 });
    }
    m.put(sheet(4, 16, (u, v) => { const a = v * Math.PI, r = u * 0.4; return [Math.cos(a) * r, Math.sin(a) * r * 1.2 + 0.02, R - 0.02]; }, null, true), '#ffc27a', { glow: 0.95, dirt: 0, ao: 0.2, vary: 0, paint: (p, _n, c) => c.set('#ffe0a4').lerp(k2.set('#ff9440'), smoothstep(Math.hypot(p.x, p.y - 0.16), 0.05, 0.4)) });
    // A small lantern on the floor, a mat of straw.
    m.at([0.12, 0.02, R + 0.1], 0, () => chochin(m, 0.055, 0.13, { cord: 0, mark: false, long: 0.2 }));
    m.put(box(0.44, 0.02, 0.3, { b: 0.006 }).translate(0, 0.004, R + 0.42), C.straw, { paint: grain('x', 1.6) });
    for (const s of [-1, 1]) mound(m, 0.34, 0.27, 0.17, ice, { x: s * 0.8, z: R - 0.04, n: [6, 20] });
    mound(m, 0.3, 0.24, 0.15, ice, { x: -0.7, z: -0.86, n: [6, 20] });
    // The spade that made it.
    m.at([0.78, 0.02, R - 0.02], [-0.18, 0.5, 0.12], () => { m.put(tube([[0, 0.12, 0], [0, 0.86, 0]], 0.018, { n: 2, sides: 7 }), '#b9854f', { paint: grain('y') }); m.put(box(0.17, 0.24, 0.022, { b: 0.008 }).translate(0, -0.03, 0), '#9a6b42', { paint: grain('y') }); m.put(box(0.14, 0.03, 0.035, { b: 0.01 }).translate(0, 0.85, 0), '#8c5c38'); });
  },
  snowman(m) {
    const field = blobs([[0, 0.34, 0, 0.43, 1, 0.92, 1], [0, 0.96, 0, 0.3], [0.5, 0.05, 0.22, 0.17, 1.2, 0.6, 1], [-0.42, 0.02, 0.2, 0.14, 1.3, 0.5, 1]], 26);
    m.put(sculpt((x, y, z) => field(x, y, z) + 0.022 * (noise(x * 7, y * 7, z * 7) - 0.5) + 0.008 * (noise(x * 24, y * 24, z * 24) - 0.5), [-0.7, -0.1, -0.5], [0.8, 1.35, 0.56], 0.035), SNOW, { paint: (p, n, c) => c.set('#bdd3ea').lerp(k2.set('#fbfdff'), smoothstep(n.y + p.y * 0.5, -0.45, 0.65)), dirt: 0, vary: 0 });
    // A knitted scarf with its fringe.
    const knit = (p, _n, c) => { const a = Math.atan2(p.z, p.x); c.multiplyScalar(0.84 + 0.26 * Math.abs(Math.sin(a * 22 + p.y * 60))); };
    m.put(sheet(48, 9, (u, v) => { const a = u * TAU, b = v * TAU, r = 0.068 * (1 + 0.09 * Math.sin(a * 24)); return [Math.cos(a) * (0.24 + Math.cos(b) * r), 0.755 + Math.sin(b) * r * 1.05 + 0.012 * Math.sin(a * 2), Math.sin(a) * (0.24 + Math.cos(b) * r)]; }, null, true), '#cf3f3a', { paint: knit, vary: 0, dirt: 0 });
    m.at([0.15, 0.76, 0.29], [-0.36, 0.4, 0.1], () => {
      m.put(sheet(12, 6, (u, v) => [(v - 0.5) * 0.14, -u * 0.36, 0.035 + 0.02 * Math.sin(u * 5) + 0.012 * Math.cos((v - 0.5) * 3)]), '#cf3f3a', { dirt: 0, vary: 0, paint: (p, _n, c) => { if (Math.abs(p.y + 0.25) < 0.026 || Math.abs(p.y + 0.31) < 0.014) c.set('#f6e9cf'); c.multiplyScalar(0.84 + 0.24 * Math.abs(Math.sin(p.y * 150))); } });
      m.put(sheet(12, 6, (u, v) => [(v - 0.5) * 0.14, -u * 0.36, 0.012 + 0.02 * Math.sin(u * 5)], null, true), '#a92f33', { dirt: 0 });
      for (let i = 0; i < 6; i++) m.put(tube([[-0.06 + i * 0.024, -0.36, 0.02], [-0.06 + i * 0.026, -0.42, 0.03]], 0.008, { n: 2, sides: 4 }), '#cf3f3a', { dirt: 0 });
    });
    // Carrot, coal, buttons of stone.
    m.at([0, 0.96, 0.27], [Math.PI / 2 - 0.06, 0, 0], () => m.put(lathe([[0, -0.03], [0.045, -0.02], [0.05, 0.02], [0.043, 0.05], [0.044, 0.055], [0.034, 0.11], [0.035, 0.116], [0.022, 0.18], [0.02, 0.186], [0.006, 0.265], [0, 0.27]], 12, { hard: 0.5 }), '#f58a30', { dirt: 0, paint: (p, _n, c) => c.multiplyScalar(0.9 + 0.2 * noise(p.x * 20, p.y * 90, p.z * 20)) }));
    for (const s of [-1, 1]) m.put(rock(0.04, m.random, { squash: [1, 1.05, 0.7], detail: 1 }).translate(s * 0.105, 1.055, 0.268), '#1c222b', { dirt: 0 });
    for (let i = 0; i < 5; i++) m.put(rock(0.017, m.random, { detail: 1 }).translate((i - 2) * 0.048, 0.862 + Math.abs(i - 2) * 0.014, 0.262 - Math.abs(i - 2) * 0.01), '#1c222b', { dirt: 0 });
    for (const [y, z] of [[0.55, 0.375], [0.4, 0.425], [0.25, 0.42]]) m.put(rock(0.034, m.random, { squash: [1, 1, 0.6], detail: 1 }).translate(-0.02, y, z), '#4a4f58', { dirt: 0 });
    // Arms of twigs, one in a mitten.
    for (const s of [-1, 1]) {
      const bark = { paint: (p, _n, c) => c.multiplyScalar(0.75 + 0.5 * noise(p.x * 50, p.y * 50, p.z * 50)), dirt: 0 };
      m.put(tube([[s * 0.34, 0.55, 0], [s * 0.5, 0.64, 0.05], [s * 0.62, 0.72, 0.04], [s * 0.74, 0.93, 0.02]], (t) => lerp(0.027, 0.015, t), { n: 8, sides: 6 }), '#6b4a35', bark);
      for (const [a, b] of s > 0 ? [[[0.66, 0.79, 0.03], [0.8, 0.84, 0.06]], [[0.7, 0.86, 0.02], [0.68, 0.99, 0]]] : [[[-0.55, 0.67, 0.05], [-0.6, 0.58, 0.1]]]) m.put(tube([a, a.map((v, i) => lerp(v, b[i], 0.5) + (i === 1 ? 0.012 : 0)), b], (t) => lerp(0.013, 0.007, t), { n: 3, sides: 5 }), '#6b4a35', bark);
      if (s < 0) { m.put(ball(0.065, [0.85, 1.15, 0.6], 12).translate(-0.755, 0.99, 0.02), '#3c78b4', { paint: knit, dirt: 0 }); m.put(ball(0.03, [0.8, 1.3, 0.8], 8).rotateZ(-0.9).translate(-0.69, 0.975, 0.03), '#3c78b4', { dirt: 0 }); m.put(lathe([[0, -0.02], [0.044, -0.02], [0.05, 0], [0.044, 0.03], [0, 0.03]], 12, { hard: 0.5 }).translate(-0.745, 0.92, 0.02), '#f6e9cf', { dirt: 0 }); }
    }
    // A straw hat with snow on it.
    m.at([0, 1.13, -0.02], [-0.12, 0, 0.06], () => {
      const straw = (p, _n, c) => { const a = Math.atan2(p.z, p.x), r = Math.hypot(p.x, p.z); c.set('#a97c42').lerp(k2.set('#ecd9a2'), 0.35 + 0.65 * noise(a * 26, r * 10, 3)).multiplyScalar(Math.abs(Math.sin(r * 34)) < 0.24 ? 0.68 : 1); };
      m.put(lathe([[0.42, -0.012], [0.45, -0.005], [0.445, 0.008], [0.36, 0.055], [0.27, 0.12], [0.16, 0.205], [0.07, 0.29], [0.02, 0.335], [0, 0.34]], 32, { hard: 0.9 }), '#e0c78a', { paint: straw, dirt: 0, vary: 0 });
      m.put(lathe([[0.05, 0.28], [0.2, 0.14], [0.42, -0.012]].reverse(), 24, { hard: 0 }), '#9c7440', { dirt: 0 });
      m.put(sheet(5, 26, (u, v) => { const a = v * TAU, r = (0.07 + 0.2 * u) * (1 + 0.16 * Math.sin(a * 3 + 1) * u + 0.07 * Math.sin(a * 7)), y = 0.372 - r * 1.03 + 0.03 * (1 - u * u); return [Math.cos(a) * r * (u ? 1 : 0), y + (u ? 0 : 0.055), Math.sin(a) * r * (u ? 1 : 0)]; }, null, true), SNOW, { paint: ice, dirt: 0, vary: 0 });
    });
    for (const s of [-1, 1]) m.put(tube([[s * 0.26, 1.16, 0.02], [s * 0.29, 1.0, 0.05], [s * 0.19, 0.83, 0.17]], 0.009, { n: 6, sides: 4 }), '#8c2f2f', { dirt: 0 });
  },
  snowLamp(m) {
    // A little hut of snow with a candle in it.
    const hole = (x, y, z) => Math.hypot(x / 0.95, (y - 0.17) / 1.15, Math.max(0, 0.02 - z)) - 0.15;
    m.put(sculpt((x, y, z) => { const r = Math.hypot(x, y / 1.3, z), skin = r - 0.34 + 0.02 * (noise(x * 8, y * 8, z * 8) - 0.5) + 0.006 * (noise(x * 30, y * 30, z * 30) - 0.5), rim = Math.hypot(Math.hypot(x / 0.95, (y - 0.17) / 1.15) - 0.165, (z - 0.31) * 0.8) - 0.045, body = Math.min(skin, rim); return Math.max(body, -hole(x, y, z)); }, [-0.45, -0.06, -0.42], [0.45, 0.52, 0.45], 0.024), SNOW, {
      dirt: 0, vary: 0, ao: 0.8, paint: (p, n, c) => { ice(p, n, c); c.lerp(k2.set('#ffb865'), smoothstep(0.03 - hole(p.x, p.y, p.z), 0, 0.03)); }, glow: (p) => 0.06 + 0.86 * smoothstep(0.03 - hole(p.x, p.y, p.z), 0, 0.03) });
    m.put(cylinder(0.035, 0.034, 0.12, 10, 0.006).translate(0, 0.02, 0.13), '#fff0cc', { glow: 0.7, dirt: 0 });
    m.put(lathe([[0, 0], [0.018, 0.02], [0.022, 0.045], [0.012, 0.08], [0, 0.115]], 8, { hard: 0 }).translate(0, 0.145, 0.13), '#ffd36a', { glow: 1, dirt: 0, ao: 0 });
    mound(m, 0.22, 0.17, 0.12, ice, { x: 0.29, z: 0.12, n: [5, 16] });
    mound(m, 0.15, 0.12, 0.07, ice, { x: -0.27, z: 0.2, n: [4, 12] });
    // A hare made of snow keeps it company: leaves for ears, two red berries for eyes. More berries on the roof.
    m.at([0.27, 0.10, 0.20], [0, 0.5, 0], () => {
      m.put(sculpt(kit.blobs([[0, 0.055, -0.03, 0.085, 0.92, 0.80, 1.2], [0, 0.075, 0.055, 0.058, 0.95, 0.9, 1], [0, 0.07, -0.135, 0.026]], 34), [-0.12, -0.03, -0.18], [0.12, 0.17, 0.14], m.afar ? 0.035 : 0.014), SNOW, { dirt: 0, vary: 0, ao: 0.7, paint: ice, glow: 0.05 });
      for (const s of [-1, 1]) m.put(ball(0.0115, [1, 1, 0.7], 8).translate(s * 0.036, 0.088, 0.100), '#d42f2f', { mat: 'glaze', dirt: 0 });
      leaves(m, [-1, 1].map((s) => ({ from: [s * 0.018, 0.118, 0.05], to: [s * 0.050, 0.195, -0.045], wide: 0.042, sag: -0.1, fold: 0.2 })), '#3f7f45', '#6fb05a', { mat: 'still' });
    });
    m.at([-0.10, 0.425, 0.02], [0, 0.4, 0], () => {
      leaves(m, [[-0.12, 0.05, 0.04], [0.11, 0.05, 0.05], [0.02, 0.06, -0.11], [-0.06, 0.03, 0.12]].map(([x, y, z]) => ({ from: [0, 0.01, 0], to: [x, y, z], wide: 0.05, sag: 0.2, fold: 0.2 })), '#35713f', '#5fa354', { mat: 'still' });
      for (const [x, y, z] of [[0, 0.03, 0.02], [0.03, 0.025, 0.035], [-0.025, 0.026, 0.035], [0.008, 0.050, 0.030], [0.02, 0.03, -0.005]]) m.put(ball(0.017, [1, 1, 1], m.afar ? 5 : 9).translate(x, y, z), '#d42f2f', { mat: 'glaze', dirt: 0 });
    });
  },

  // --- volcano ------------------------------------------------------------------------------------------------------------------------
  cone(m) {
    const R = 1.55, H = 2.15, lay = seeded('cone'), streams = [0, 1, 2].map((k) => k * 2.1 + 0.55 + lay() * 0.7);
    const shape = [[1.02, -0.02], [0.86, 0.075], [0.72, 0.185], [0.6, 0.315], [0.5, 0.46], [0.42, 0.61], [0.36, 0.76], [0.318, 0.9], [0.296, 0.985], [0.275, 1.01], [0.25, 0.985], [0.215, 0.92], [0.2, 0.9]];
    const lava = (a, h) => { let hot = 0; for (const [k, s] of streams.entries()) { const way = s + Math.sin(h * 4 + k * 2) * 0.2 + 0.06 * Math.sin(h * 17 + k), off = Math.abs(Math.atan2(Math.sin(a - way), Math.cos(a - way))); hot = Math.max(hot, (1 - smoothstep(off, 0.05, 0.11 + h * 0.16)) * smoothstep(h, 0.02 + k * 0.14, 0.1 + k * 0.14)); } return hot; };
    const rows = 40, cols = 84, seen = (u) => { const t = u * (shape.length - 1), i = Math.min(shape.length - 2, Math.floor(t)); return [lerp(shape[i][0], shape[i + 1][0], t - i), lerp(shape[i][1], shape[i + 1][1], t - i)]; };
    m.put(sheet(rows, cols, (u, v) => {
      const [r, h] = seen(u), a = v * TAU, out = u < 0.78 ? 1 : 0.25, X = Math.cos(a), Z = Math.sin(a), rough = noise(X * 5, h * 7, Z * 5) - 0.5, ridges = Math.abs(noise(X * 4.2 + 9, h * 1.5, Z * 4.2) - 0.5) * 2;
      const k = 1 + out * (0.2 * (0.5 - ridges) * (1 - h * 0.55) + 0.07 * rough + 0.03 * (noise(X * 15, h * 22, Z * 15) - 0.5) - 0.055 * lava(a, h) * (h < 0.96 ? 1 : 0));
      return [X * r * R * k, h * H * (1 + 0.05 * h * Math.sin(a * 3 + 2)), Z * r * R * k];
    }), '#ffffff', { vary: 0, dirt: 0.4, ao: 0.8, paint: (p, n, c) => {
      const a = Math.atan2(p.z, p.x), h = p.y / H, hot = lava(a, h);
      c.set('#3a3239').lerp(k2.set('#6e5c62'), smoothstep(h + n.y * 0.5, 0.2, 1.2)).lerp(k2.set('#9a5142'), Math.max(0, h - 0.5) * 1.5).multiplyScalar(0.72 + 0.56 * noise(p.x * 11, p.y * 9, p.z * 11));
      if (n.y > 0.55 && h < 0.5) c.lerp(k2.set('#8a7f86'), 0.35 * noise(p.x * 6, 1, p.z * 6));
      const crust = smoothstep(noise(p.x * 13, p.y * 9, p.z * 13), 0.6, 0.74) * (1 - h * 0.6);
      if (hot > 0.04) c.lerp(k2.set('#ff5410'), hot * (1 - crust * 0.8)).lerp(k2.set('#ffc04a'), Math.max(0, hot - 0.55) * (1 - crust) * (0.5 + h));
      const lip = smoothstep(h, 0.9, 0.99) * (Math.hypot(p.x, p.z) < R * 0.272 ? 1 : 0); c.lerp(k2.set('#ff6a1c'), lip * 0.75);
    }, glow: (p) => { const h = p.y / H, hot = lava(Math.atan2(p.z, p.x), h), crust = smoothstep(noise(p.x * 13, p.y * 9, p.z * 13), 0.6, 0.74) * (1 - h * 0.6), lip = smoothstep(h, 0.9, 0.99) * (Math.hypot(p.x, p.z) < R * 0.272 ? 0.6 : 0), v = Math.max(hot * (1 - crust) * 0.76, lip); return v > 0.08 ? 1 + v : 0; } });
    // The lake in the crater, with plates of crust.
    m.put(sheet(5, 28, (u, v) => [Math.cos(v * TAU) * u * 0.36, H * 0.912 + 0.012 * noise(u * 6, v * 9, 1), Math.sin(v * TAU) * u * 0.36], null, true), '#ff9a34', { vary: 0, dirt: 0, ao: 0, glow: (p) => 1.88 - 0.8 * smoothstep(noise(p.x * 11, 3, p.z * 11), 0.56, 0.66), paint: (p, _n, c) => c.set('#ffb74a').lerp(k2.set('#a8330e'), smoothstep(noise(p.x * 11, 3, p.z * 11), 0.56, 0.66)) });
    for (let i = 0; i < 13; i++) { const a = lay() * TAU, d = 1.12 + lay() * 0.5; stone(m, Math.cos(a) * d, Math.sin(a) * d, 0.07 + lay() * 0.2, '#4c4148', { squash: 0.85, cuts: 13, paint: (p, n, c) => c.multiplyScalar(0.8 + 0.4 * noise(p.x * 25, p.y * 25, p.z * 25)).lerp(k2.set('#8d8188'), 0.3 * smoothstep(n.y, 0.3, 0.9)) }); }
  },
  columns(m) {
    // Hexagonal basalt, as the lava left it when it cooled.
    const span = 2, w = 0.205, lay = seeded('columns');
    for (let q = -span; q <= span; q++) for (let r = Math.max(-span, -q - span); r <= Math.min(span, -q + span); r++) {
      const x = w * Math.sqrt(3) * (q + r / 2), z = w * 1.5 * r, d = Math.hypot(x, z + 0.25), high = seeded(`column:${q}:${r}`), h = Math.max(0.1, (1.55 - d * 1.15) * (0.72 + high() * 0.5)), tone = mix('#625864', '#8a7e86', high()), R = w * 0.965, e = 0.016;
      // Joints across the column: every drum is a little turned.
      const drums = few ? 1 : Math.max(1, Math.round(h / 0.34)), cut = Array.from({ length: drums + 1 }, (_, i) => (i === 0 ? -0.02 : i === drums ? h : ((i + (lay() - 0.5) * 0.4) / drums) * h));
      for (let i = 0; i < drums; i++) {
        const [y0, y1] = [cut[i], cut[i + 1]], k = 1 - lay() * 0.03, last = i === drums - 1;
        m.put(lathe([[0, y0], [(R - e) * k, y0], [R * k, y0 + e], [R * k, y1 - e], [(R - e) * k, y1], ...(last ? [[R * 0.6, y1 - 0.012], [0, y1 - 0.02]] : [[0, y1]])], 6, { hard: 0.3 }).rotateY((lay() - 0.5) * 0.06).translate(x, 0, z), tone, { vary: 0.09, dirt: 0,
          paint: (p, n, c) => { c.multiplyScalar((0.55 + 0.5 * smoothstep(p.y, 0, 0.75)) * (0.82 + 0.36 * noise(p.x * 14, p.y * 5, p.z * 14))); if (n.y > 0.7) c.lerp(k2.set('#a59a9e'), 0.3); const hot = smoothstep(0.34 - p.y - 0.12 * noise(p.x * 9, 4, p.z * 9), 0, 0.3); c.lerp(k2.set('#ff5a14'), hot * 0.85); },
          glow: (p) => { const hot = smoothstep(0.34 - p.y - 0.12 * noise(p.x * 9, 4, p.z * 9), 0, 0.3); return hot > 0.05 ? 1 + hot * 0.4 : 0; } });
      }
    }
    // Lava between their feet.
    m.put(sheet(5, 30, (u, v) => { const a = v * TAU, r = u * 0.86 * (1 + 0.09 * Math.sin(a * 3) + 0.05 * Math.sin(a * 5 + 1)); return [Math.cos(a) * r, 0.026 * (1 - u ** 4), Math.sin(a) * r]; }, null, true), '#ff7a1e', { vary: 0, dirt: 0, ao: 0, paint: (p, _n, c) => c.set('#ffa23a').lerp(k2.set('#5a2018'), smoothstep(Math.hypot(p.x, p.z) + 0.3 * noise(p.x * 9, 1, p.z * 9), 0.78, 1.0)), glow: (p) => 1.6 - 0.75 * smoothstep(Math.hypot(p.x, p.z) + 0.3 * noise(p.x * 9, 1, p.z * 9), 0.78, 1.0) });
    for (let i = 0; i < (few ? 4 : 9); i++) { const a = i * 0.7 + lay() * 0.5; stone(m, Math.cos(a) * 0.9, Math.sin(a) * 0.9, 0.06 + lay() * 0.13, '#544952', { squash: 0.8, cuts: 13, paint: (p, _n, c) => c.multiplyScalar(0.8 + 0.4 * noise(p.x * 25, p.y * 25, p.z * 25)) }); }
    // A broken drum on the ground.
    m.at([0.86, 0.09, 0.5], [Math.PI / 2, 0.6, 0.5], () => m.put(lathe([[0, 0], [0.12, 0], [0.135, 0.012], [0.135, 0.24], [0.12, 0.255], [0, 0.255]], 6, { hard: 0.3 }), '#756a73', { paint: (p, _n, c) => c.multiplyScalar(0.82 + 0.36 * noise(p.x * 14, p.y * 5, p.z * 14)) }));
  },
  maple(m) {
    const k = 1.12, bark = (p, _n, c) => c.multiplyScalar(0.7 + 0.55 * noise(p.x * 26, p.y * 8, p.z * 26));
    m.put(kit.tube([[0, -0.06, 0], [0.05, 0.5, 0.03], [-0.06, 1.0, 0], [0.06, 1.55, 0.03], [0.02, 1.9, 0]].map((p) => p.map((v) => v * k)), (t) => 0.115 * (1 - 0.55 * t) * (1 + 0.9 * Math.exp(-t * 16)) * (1 + 0.08 * Math.sin(t * 31)), { n: m.afar ? 5 : 18, sides: m.afar ? 5 : 11 }), '#7d5a4c', { paint: bark });
    for (const a of [0.4, 1.7, 2.9, 4.4, 5.4]) m.put(kit.tube([[Math.cos(a) * 0.04, 0.2, Math.sin(a) * 0.04], [Math.cos(a) * 0.17, 0.07, Math.sin(a) * 0.17], [Math.cos(a) * 0.33, -0.03, Math.sin(a) * 0.33]], (t) => lerp(0.07, 0.022, t), { n: m.afar ? 2 : 6, sides: m.afar ? 4 : 7 }), '#7d5a4c', { paint: bark });
    const pads = [[0, 2.2, 0, 0.72], [-0.68, 1.72, 0.14, 0.56], [0.7, 1.84, -0.1, 0.58], [0.12, 1.6, 0.66, 0.5], [-0.1, 1.86, -0.62, 0.54], [0.38, 2.5, 0.2, 0.42], [-0.36, 2.42, -0.16, 0.4]], shades = [['#c5342c', '#ff9446'], ['#a5232f', '#f9653c'], ['#d8472c', '#ffc05a']];
    canopy(m, pads, shades, k, bark);
    // Some have fallen.
    if (!m.afar) for (let j = 0; j < 22; j++) { const a = m.random() * TAU, d = 0.25 + m.random() * 0.75, b = m.random() * TAU, s = 0.075; m.put(geometry([0, 1, 2, 3, 4, 5, 6, 7, 8, 9].flatMap((c) => { const R = s * (c % 2 ? 0.42 : 1.1), e = b + (c / 10) * TAU; return [Math.cos(a) * d + Math.cos(e) * R, 0.012 + (c % 2 ? 0.012 : 0), Math.sin(a) * d + Math.sin(e) * R]; }), Array.from({ length: 10 }, () => [0, 1, 0]).flat(), [[9, 0, 1], [1, 2, 3], [3, 4, 5], [5, 6, 7], [7, 8, 9], [1, 3, 5], [1, 5, 7], [1, 7, 9]].flat()), shades[j % 3][j % 2], { dirt: 0 }); }
  },
  hotSpring(m) {
    const lay = seeded('spring'), damp = (p, n, c) => { c.multiplyScalar(0.8 + 0.4 * noise(p.x * 16, p.y * 16, p.z * 16)); wet(0.05, 0.17)(p, n, c); if (n.y > 0.5) c.lerp(k2.set('#b8a9a8'), 0.25); };
    for (let i = 0; i < 17; i++) {
      const a = (i / 17) * TAU + lay() * 0.12, d = 1.36 + (lay() - 0.5) * 0.1;
      // Open in front: one can walk in.
      if (Math.abs(Math.atan2(Math.sin(a - Math.PI / 2), Math.cos(a - Math.PI / 2))) < 0.4) continue;
      stone(m, Math.cos(a) * d, Math.sin(a) * d * 0.94, 0.19 + lay() * 0.14, lay() > 0.5 ? '#7d7074' : '#94857f', { squash: 0.88, cuts: 11, paint: damp });
      if (!few && i % 2) { const b = a + 0.17; stone(m, Math.cos(b) * (d + 0.17), Math.sin(b) * (d + 0.17) * 0.94, 0.08 + lay() * 0.06, '#6c6064', { paint: damp }); }
    }
    // Slabs to step on.
    for (const [x, z, r] of [[0, 1.33, 0.32], [0.36, 1.46, 0.17], [-0.36, 1.45, 0.19]]) m.put(lathe([[0, -0.03], [r, -0.03], [r * 1.02, 0.03], [r * 0.95, 0.066], [0, 0.074]], 14, { hard: 0.6, wave: (a) => 1 + 0.08 * Math.sin(a * 3 + x * 9) + 0.05 * Math.sin(a * 5) }).translate(x, 0, z), '#8d8184', { paint: damp });
    // Bucket of cedar with its hoops, a towel on it, a pair of clogs.
    m.at([0.76, 0.06, 1.2], 0.4, () => {
      for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU, tall = i % 7 === 0 ? 0.3 : 0.2; m.put(beam([[Math.sin(a) * 0.112, 0, Math.cos(a) * 0.112], [Math.sin(a) * 0.128, tall, Math.cos(a) * 0.128]], 0.056, 0.016, { b: 0.004, n: 1, up: [Math.sin(a), 0, Math.cos(a)] }), '#dba868', { vary: 0.12, paint: grain('y') }); }
      m.put(lathe([[0, 0.02], [0.112, 0.02], [0, 0.03]], 14), '#b98449');
      for (const y of [0.045, 0.15]) m.put(new THREE.TorusGeometry(0.125 + y * 0.06, 0.009, 5, 22).rotateX(Math.PI / 2).translate(0, y, 0), '#b9a04e');
      m.put(tube([[0, 0.27, -0.13], [0, 0.275, 0.13]], 0.013, { n: 2, sides: 7 }), '#a06b3c');
      m.put(sheet(6, 4, (u, v) => { const a = u * Math.PI, r = 0.03 + 0.004 * v; return [0.128 + (u - 0.5) * 0.06 + (Math.abs(u - 0.5) - 0.5) * -0.012, 0.225 - Math.abs(u - 0.5) * 0.2 - Math.cos(a) * 0 , (v - 0.5) * 0.11 + r * 0]; }), '#f4efe6', { dirt: 0, paint: (p, _n, c) => { if (Math.abs(p.y - 0.15) < 0.012) c.set('#5b86b8'); } });
    });
    for (const s of [-1, 1]) m.at([-0.68 + s * 0.065, 0.005, 1.34], [0, 0.35 + s * 0.06, 0], () => { m.put(box(0.085, 0.02, 0.2, { b: 0.006 }).translate(0, 0.03, 0), '#c08c54', { paint: grain('z') }); for (const z of [-0.05, 0.045]) m.put(box(0.08, 0.032, 0.02, { b: 0.003 }).translate(0, 0, z), '#a87442'); for (const e of [-1, 1]) m.put(tube([[0, 0.05, 0.055], [e * 0.024, 0.066, 0.01], [e * 0.036, 0.05, -0.035]], 0.007, { n: 4, sides: 5 }), '#b8433a'); });
    // The spout, and the yuzu that float.
    pole(m, [-0.5, 0, -1.4], [-0.5, 0.82, -1.4], 0.055, '#a3a853', { knots: 3, sides: 11 });
    pole(m, [-0.55, 0.78, -1.52], [-0.28, 0.6, -0.86], 0.046, '#cccf76', { knots: 2, sides: 11, open: true });
    lash(m, [-0.5, 0.74, -1.4], 0.066, 0.08);
    m.put(tube([[-0.29, 0.6, -0.88], [-0.255, 0.42, -0.79], [-0.245, 0.06, -0.765]], (t) => 0.024 + 0.012 * t, { n: 7, sides: 7 }), '#c9f0ee', { dirt: 0, ao: 0.3, vary: 0 });
    m.put(new THREE.TorusGeometry(0.09, 0.012, 5, 18).rotateX(Math.PI / 2).translate(-0.245, 0.064, -0.76), '#eafcfb', { dirt: 0, ao: 0 });
    for (const [x, z] of [[0.3, 0.1], [-0.35, 0.5], [0.05, -0.45], [0.42, 0.28], [-0.62, -0.1]]) {
      m.put(sheet(9, 14, (u, v) => { const a = v * TAU, b = u * Math.PI, r = 0.085 * (1 - 0.1 * Math.exp(-(b * b) * 9)) * (1 + 0.018 * noise(a * 6, b * 9, x * 9)); return [x + Math.cos(a) * Math.sin(b) * r, 0.074 + Math.cos(b) * r * 0.92, z + Math.sin(a) * Math.sin(b) * r]; }, null, true), '#ffc93c', { dirt: 0, vary: 0.06, paint: (p, _n, c) => c.multiplyScalar(0.92 + 0.14 * noise(p.x * 90, p.y * 90, p.z * 90)) });
      m.put(tube([[x, 0.14, z], [x + 0.008, 0.166, z]], 0.007, { n: 2, sides: 5 }), '#5c6d2e', { dirt: 0 });
      leaves(m, [{ from: [x, 0.155, z], to: [x + 0.07, 0.165, z + 0.03], wide: 0.036 }], '#3f7a34', '#7fae48', { mat: 'still' });
    }
  },
  brazier(m) {
    const iron = { paint: (p, _n, c) => c.multiplyScalar(0.72 + 0.55 * noise(p.x * 40, p.y * 30, p.z * 40)) };
    // Three hammered legs that cross and hold the basket.
    for (const a of [0.5, 2.6, 4.7]) {
      const x = Math.cos(a), z = Math.sin(a);
      m.put(tube([[x * 0.34, -0.02, z * 0.34], [x * 0.25, 0.3, z * 0.25], [x * 0.1, 0.72, z * 0.1], [x * 0.14, 0.9, z * 0.14], [x * 0.21, 1.02, z * 0.21]], 0.018, { n: 12, sides: 6 }), '#454049', iron);
      m.put(tube([[x * 0.34, 0.012, z * 0.34], [x * 0.41, 0.018, z * 0.41], [x * 0.42, 0.06, z * 0.42]], 0.015, { n: 5, sides: 5 }), '#454049', iron);
    }
    m.put(new THREE.TorusGeometry(0.105, 0.013, 5, 18).rotateX(Math.PI / 2).translate(0, 0.7, 0), '#5a525c', iron);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU, x = Math.cos(a), z = Math.sin(a); m.put(tube([[x * 0.05, 0.8, z * 0.05], [x * 0.14, 0.82, z * 0.14], [x * 0.19, 0.94, z * 0.19], [x * 0.222, 1.08, z * 0.222]], 0.011, { n: 7, sides: 5 }), '#454049', iron); m.put(ball(0.017, [1, 1, 1], 7).translate(x * 0.222, 1.088, z * 0.222), '#6d6470', iron); }
    for (const [y, r, w] of [[1.05, 0.216, 0.018], [0.93, 0.188, 0.011], [0.83, 0.15, 0.011]]) m.put(new THREE.TorusGeometry(r, w, 6, 26).rotateX(Math.PI / 2).translate(0, y, 0), '#5a525c', iron);
    // Burning logs over the coals.
    m.put(sheet(5, 18, (u, v) => [Math.cos(v * TAU) * u * 0.17, 0.955 - u * u * 0.09 + 0.03 * noise(u * 7, v * 12, 3), Math.sin(v * TAU) * u * 0.17], null, true), '#ff8a2a', { dirt: 0, ao: 0, vary: 0, paint: (p, _n, c) => c.set('#ffb03c').lerp(k2.set('#7a1c0c'), smoothstep(noise(p.x * 26, 2, p.z * 26), 0.45, 0.62)), glow: (p) => 1.7 - 0.6 * smoothstep(noise(p.x * 26, 2, p.z * 26), 0.45, 0.62) });
    for (const [a, y, t] of [[0.3, 0.99, 0.12], [1.5, 1.02, -0.14], [2.6, 1.04, 0.2]]) { const x = Math.cos(a) * 0.15, z = Math.sin(a) * 0.15; m.put(tube([[-x, y - t * 0.15, -z], [0, y, 0], [x, y + t * 0.3, z]], 0.03, { n: 4, sides: 8 }), '#4a2c20', { dirt: 0, paint: (p, _n, c) => { c.multiplyScalar(0.6 + 0.8 * noise(p.x * 40, p.y * 40, p.z * 40)); if (noise(p.x * 30 + 4, p.y * 30, p.z * 30) > 0.56) c.set('#ff6a1a'); }, glow: (p) => (noise(p.x * 30 + 4, p.y * 30, p.z * 30) > 0.56 ? 1.5 : 0) }); }
    // Tongues of fire that twist around each other.
    const tongue = (x, z, h, r, s, low, high, g) => m.put(sheet(9, 9, (u, v) => { const a = v * TAU + u * 1.6 * s, w = r * Math.sin(Math.min(1, u * 1.15 + 0.16) * Math.PI) ** 0.8 * (1 - u) ** 0.35 * (1 + 0.16 * Math.sin(a * 3 + u * 6)), o = 0.05 * Math.sin(u * 5 + s * 2) * u; return [x + o * s + Math.cos(a) * w, 0.95 + u * h, z + o + Math.sin(a) * w]; }), '#ffffff', { mat: 'sway-55', dirt: 0, ao: 0, vary: 0, paint: (p, _n, c) => { const t = clamp((p.y - 0.95) / h, 0, 1); c.set(low).lerp(k2.set(high), smoothstep(t, 0.15, 0.95)); }, glow: g });
    tongue(0, 0, 0.56, 0.105, 1, '#ffab32', '#ff4c0c', 1.62); tongue(0.075, 0.045, 0.36, 0.07, -1, '#ffbf4a', '#ff5a10', 1.66); tongue(-0.07, -0.05, 0.4, 0.07, 1.4, '#ffbf4a', '#ff5a10', 1.66); tongue(-0.05, 0.08, 0.28, 0.055, -1.3, '#ffd05e', '#ff6a14', 1.7); tongue(0.06, -0.08, 0.3, 0.055, 0.8, '#ffd05e', '#ff6a14', 1.7);
    for (let i = 0; i < 5; i++) { const a = i * 1.3; stone(m, Math.cos(a) * 0.13, Math.sin(a) * 0.13, 0.055 + m.random() * 0.03, '#4c4148'); }
  },

  // --- sea -----------------------------------------------------------------------------------------------------------------------------
  palms(m) { palms(m, 'palms-a', [[-0.2, 0.05, 3.5], [0.3, -0.15, 2.5]]); },
  'palms-b'(m) { palms(m, 'palms-second', [[0.16, 0.12, 3.2], [-0.32, -0.12, 2.75]]); },
  lagoon(m) {
    // A vermilion torii with its feet in the water.
    const red = '#d8402a', worn = (p, _n, c) => { c.multiplyScalar(0.9 + 0.18 * noise(p.x * 30, p.y * 4, p.z * 30)); if (p.y < 0.5) c.lerp(k2.set('#8d3a2a'), 0.45 * (1 - smoothstep(p.y, 0.28, 0.5))); };
    for (const s of [-1, 1]) {
      const x = (y) => s * (0.82 - 0.035 * y);
      m.put(tube([[x(-0.05), -0.05, 0], [x(1), 1, 0], [x(2.05), 2.05, 0]], (t) => lerp(0.125, 0.098, t), { n: 5, sides: 18 }), red, { paint: worn });
      m.put(lathe([[0, -0.04], [0.168, -0.04], [0.17, 0.0], [0.16, 0.27], [0.15, 0.3], [0, 0.31]], 18, { hard: 0.8 }).translate(s * 0.822, 0, 0), '#2b2833', { paint: (p, _n, c) => { if (p.y < 0.13) c.lerp(k2.set('#56705a'), 0.5 * noise(p.x * 20, p.y * 20, p.z * 20)); } });
      m.put(lathe([[0.1, 1.94], [0.135, 1.955], [0.14, 1.985], [0, 1.99]], 18, { hard: 0.7 }).translate(s * 0.752, 0, 0), '#2b2833');
      if (!few) for (let i = 0; i < 9; i++) { const a = m.random() * TAU; m.put(lathe([[0.022, 0], [0.012, 0.018], [0.007, 0.016], [0, 0.008]], 6, { hard: 0.4 }).rotateX(Math.PI / 2).rotateY(Math.PI / 2 - a).translate(s * 0.822 + Math.cos(a) * 0.168, 0.05 + m.random() * 0.08, Math.sin(a) * 0.168), '#d9d2c2', { dirt: 0 }); }
      // Wedges where the lower beam goes through.
      m.put(box(0.05, 0.05, 0.19, { b: 0.008 }).translate(s * 0.905, 1.6, 0), '#b8321f');
    }
    m.put(beam([[-1.08, 1.55, 0], [1.08, 1.55, 0]], 0.12, 0.14, { b: 0.014 }), red, { paint: worn });
    const top = (y, long, bend) => Array.from({ length: 9 }, (_, i) => { const t = i / 4 - 1; return [t * long, y + bend * Math.abs(t) ** 2.4, 0]; });
    m.put(beam(top(2.0, 1.27, 0.125), 0.19, 0.16, { n: 16, b: 0.016 }), red, { paint: worn });
    m.put(beam(top(2.115, 1.36, 0.145), 0.27, 0.075, { n: 16, b: 0.014 }), '#2f2b36');
    m.put(beam(top(2.17, 1.38, 0.15), 0.19, 0.05, { n: 16, b: 0.016 }), '#3c3744');
    for (const s of [-1, 1]) m.put(box(0.012, 0.075, 0.15, { b: 0.003 }).translate(s * 1.275, 2.09, 0), C.gold);
    m.put(box(0.2, 0.33, 0.045, { b: 0.01 }).translate(0, 1.605, 0.05), '#2f2b36'); m.put(box(0.15, 0.27, 0.02, { b: 0.004 }).translate(0, 1.635, 0.07), '#f0c25e', { glow: 0.25 });
    for (const [y, w] of [[1.86, 0.09], [1.8, 0.11], [1.74, 0.07], [1.68, 0.1]]) m.put(box(w, 0.016, 0.008, { b: 0.002 }).translate(0, y, 0.082), '#5b2f24', { dirt: 0 });
    shimenawa(m, [-0.7, 1.45, 0.11], [0.7, 1.45, 0.11], { drop: 0.09, thick: 0.05, papers: 4, tassels: 3 });
    // Two paper lanterns.
    for (const s of [-1, 1]) m.at([s * 0.52, 1.32, 0], 0, () => { m.mats.lampSway = 'sway-12'; chochin(m, 0.115, 0.26, { cord: 0.12, long: 0.3 }); });
    const lay = seeded('lagoon');
    for (let i = 0; i < 10; i++) { const a = i * 0.68 + lay() * 0.34 + 2.4, r = 0.12 + lay() * 0.2; if (Math.sin(a) > 0.82) continue; stone(m, Math.cos(a) * 1.52, Math.sin(a) * 1.36, r, lay() > 0.5 ? '#c3b6a0' : '#a99f92', { paint: (p, n, c) => { c.multiplyScalar(0.86 + 0.28 * noise(p.x * 18, p.y * 18, p.z * 18)); wet(0.03, 0.14)(p, n, c); if (n.y > 0.4 && noise(p.x * 9, 2, p.z * 9) > 0.55) c.lerp(k2.set('#7c9a5c'), 0.35); } }); }
    coral(m, -1.15, -0.72, '#ff5a72', 0.5, 0); coral(m, 1.2, -0.6, '#ff8a34', 0.42, 0); coral(m, -1.05, 0.55, '#30cdbd', 0.3, 0.9);
    star(m, 1.02, 1.12, 0.6, '#ff8a4a'); shell(m, -0.55, 1.36, 0.7);
  },
  boat(m) {
    // A small fishing boat pulled on the sand, its sail half full of wind.
    const tilt = [0.09, 1.0, 0.02], width = (t) => 0.37 * Math.sin(Math.PI * Math.min(1, t * 0.86 + 0.14)) ** 0.62, up = (t) => 1.088 * Math.abs(t - 0.42) ** 2;
    const skin = (t, j, out = 0) => { const a = j * Math.PI, w = width(t) + out, r = up(t); return [(t - 0.5) * 2.1, 0.42 + r - Math.sin(a) ** 0.72 * (0.38 + r * 0.35 + out), -Math.cos(a) * w]; };
    m.at([0, 0, 0], tilt, () => {
      // Planks that overlap, one side and the other, then the inside.
      const rows = 5;
      for (const s of [0, 1]) for (let i = 0; i < rows; i++) {
        const j0 = (i / rows) * 0.5, j1 = ((i + 1.1) / rows) * 0.5, f = (j) => (s ? 1 - j : j);
        m.put(sheet(22, 2, (u, v) => skin(u, f(lerp(j0, Math.min(0.5, j1), v)), 0.012 - 0.012 * v), null, !s), '#d39a5c', { vary: 0.1, paint: grain('x', 1.3) });
        m.put(sheet(22, 1, (u, v) => skin(u, f(j0 + v * 0.004), 0.012 - v * 0.02), null, !!s), '#9a683e', { vary: 0.05 });
      }
      m.put(sheet(16, 12, (u, v) => skin(u * 0.99 + 0.005, v, -0.022), null, false), '#b57d49', { paint: grain('x', 1.4) });
      m.put(beam(Array.from({ length: 9 }, (_, i) => { const p = skin(i / 8, 0.5, 0.012); return [p[0], p[1] - 0.012, 0]; }), 0.05, 0.05, { n: 14 }), '#8a5c38');
      for (const t of [0.14, 0.3, 0.46, 0.62, 0.78]) m.put(beam(Array.from({ length: 9 }, (_, i) => skin(t, 0.03 + (i / 8) * 0.94, -0.03)), 0.035, 0.024, { n: 10, up: [1, 0, 0], b: 0.004 }), '#9d6b40');
      // The painted board along the sides, with a rope under it.
      for (const j of [0, 1]) {
        m.put(beam(Array.from({ length: 12 }, (_, i) => { const p = skin(i / 11, j, 0.012); return [p[0], p[1] + 0.005, p[2]]; }), 0.05, 0.075, { n: 20 }), '#357fa8', { paint: (p, _n, c) => { if (noise(p.x * 22, p.y * 22, p.z * 22) > 0.7) c.lerp(k2.set('#c9b48c'), 0.4); } });
        m.put(rope(Array.from({ length: 12 }, (_, i) => { const p = skin(i / 11, j ? 0.965 : 0.035, 0.03); return p; }), 0.03, 26, { n: 60, sides: 4 }), '#e2cd96');
      }
      m.put(sheet(3, 8, (u, v) => { const p = skin(0.0, v, 0); return [p[0] + 0.004, lerp(0.42 + up(0), p[1], u), p[2]]; }), '#a86f42', { paint: grain('z') });
      m.put(beam([[1.02, 0.12, 0], [1.075, 0.45, 0], [1.13, 0.86, 0]], 0.05, 0.07, { up: [1, 0, 0], n: 6 }), '#8a5c38'); m.put(ball(0.05, [1, 1, 1], 10).translate(1.135, 0.89, 0), C.gold);
      for (const x of [-0.5, 0.1, 0.55]) m.put(box(0.14, 0.036, 0.62 * (width(x / 2.1 + 0.5) / 0.37), { b: 0.008 }).translate(x, 0.345, 0), '#c68f56', { paint: grain('z') });
      // Mast, yards and the sail in five strips of cloth.
      m.put(tube([[0.18, 0.1, 0], [0.18, 1, 0], [0.18, 2.06, 0]], (t) => lerp(0.037, 0.022, t), { n: 6, sides: 10 }), '#b98650', { paint: grain('y') }); m.put(ball(0.034, [1, 1, 1], 9).translate(0.18, 2.08, 0), C.gold);
      const cloth = (y, z, off = 0) => [0.2 + off + 0.235 * Math.cos((z / 1.08) * Math.PI) * Math.cos(((y - 1.24) / 1.2) * Math.PI * 0.9), y, z];
      for (const y of [1.85, 0.645]) m.put(tube([[0.205, y, -0.6], [0.205, y + (y > 1 ? 0.012 : 0), 0], [0.205, y, 0.6]], 0.021, { n: 6, sides: 8 }), '#a8743f', { paint: grain('z') });
      for (const f of [false, true]) m.put(sheet(14, 20, (u, v) => { const z = (v - 0.5) * 1.08, seam = 0.012 * Math.abs(Math.sin(v * Math.PI * 5)); return cloth(1.84 - u * 1.185, z, seam + (f ? -0.004 : 0.004)); }, null, f), '#fbf0d8', { mat: 'sway-6', glow: 0.12, dirt: 0, vary: 0, paint: (p, _n, c) => { const v = p.z / 1.08 + 0.5; if (Math.abs(((v * 5) % 1) - 0.5) > 0.465) c.multiplyScalar(0.78); c.multiplyScalar(0.93 + 0.1 * noise(p.x * 30, p.y * 30, p.z * 30)); } });
      for (const f of [false, true]) m.put(sheet(3, 30, (u, v) => cloth(1.26 + Math.sin(v * TAU) * u * 0.25, Math.cos(v * TAU) * u * 0.25, f ? -0.013 : 0.024), null, !f), '#dd4f38', { mat: 'sway-6', glow: 0.1, dirt: 0, vary: 0 });
      for (const s of [-1, 1]) for (const y of [0.66, 1.84]) m.put(tube([[0.2, y, s * 0.55], [y > 1 ? 0.19 : -0.5, y > 1 ? 1.98 : 0.5, s * (y > 1 ? 0.03 : 0.33)]], 0.006, { n: 2, sides: 4 }), '#d9c79a', { dirt: 0 });
      // The oar laid across, a coil of rope.
      m.at([-0.35, 0.43, 0.1], [0, 0.35, 0.05], () => { m.put(tube([[-0.75, 0.03, 0], [0.55, 0, 0]], 0.017, { n: 2, sides: 7 }), '#b98650'); m.put(box(0.36, 0.014, 0.085, { b: 0.005 }).translate(-0.86, 0.025, 0), '#a8743f', { paint: grain('x') }); });
      for (let i = 0; i < 3; i++) m.put(new THREE.TorusGeometry(0.085 - i * 0.008, 0.016, 5, 18).rotateX(Math.PI / 2).translate(0.78, 0.33 + i * 0.026, 0), '#dcc48a');
    });
    // Nets with their floats, a crate, a basket of the catch.
    const net = new THREE.IcosahedronGeometry(1, 4), p = net.attributes.position, d = V();
    for (let i = 0; i < p.count; i++) { d.fromBufferAttribute(p, i); const k = 0.8 + 0.4 * noise(d.x * 3, d.y * 3, d.z * 3); p.setXYZ(i, d.x * k * 0.27, d.y * k * 0.13, d.z * k * 0.22); }
    m.put(crease(net, 3).translate(-0.78, 0.07, 0.72), '#5f9a96', { dirt: 0, vary: 0, paint: (q, _n, c) => { const g = Math.min(Math.abs(Math.sin((q.x + q.z + q.y) * 62)), Math.abs(Math.sin((q.x - q.z + q.y * 0.5) * 62))); c.multiplyScalar(g < 0.32 ? 1.35 : 0.62); } });
    for (const [x, z] of [[-0.62, 0.92], [-0.95, 0.5], [-0.98, 0.86]]) { m.put(ball(0.07, [1, 1, 1], 14).translate(x, 0.066, z), '#3fc2b4', { glow: 0.7, dirt: 0, paint: (q, n, c) => c.lerp(k2.set('#c9fff5'), smoothstep(n.y, 0.5, 1) * 0.6) }); for (const a of [0, 1.57]) m.put(new THREE.TorusGeometry(0.072, 0.005, 4, 16).rotateY(a).translate(x, 0.066, z), '#dcc48a', { dirt: 0 }); }
    m.at([0.78, 0, 0.55], 0.5, () => { for (const s of [-1, 1]) { for (let i = 0; i < 3; i++) { m.put(box(0.31, 0.062, 0.016, { b: 0.004 }).translate(0, 0.01 + i * 0.075, s * 0.122), '#cb9760', { vary: 0.14, paint: grain('x') }); m.put(box(0.016, 0.062, 0.23, { b: 0.004 }).translate(s * 0.147, 0.01 + i * 0.075, 0), '#cb9760', { vary: 0.14, paint: grain('z') }); } for (const e of [-1, 1]) m.put(box(0.03, 0.235, 0.03, { b: 0.005 }).translate(s * 0.135, 0, e * 0.105), '#93633a'); }
      m.put(box(0.28, 0.12, 0.22), '#3f5a6a'); for (let i = 0; i < 7; i++) { const x = -0.1 + (i % 4) * 0.066, z = -0.05 + Math.floor(i / 4) * 0.09; m.at([x, 0.15 + (i % 3) * 0.02, z], [0.2, i * 1.3, 0.3], () => { m.put(ball(0.05, [0.42, 0.42, 1.35], 10), '#b9cad6', { dirt: 0, paint: (q, n, c) => c.lerp(k2.set('#3d6c93'), smoothstep(n.y, 0.1, 0.7)) }); m.put(geometry([0, 0, -0.06, 0, 0.032, -0.1, 0, -0.032, -0.1], [1, 0, 0, 1, 0, 0, 1, 0, 0], [0, 1, 2]), '#6f93ad', { dirt: 0 }); }); } });
    shell(m, 0.42, 0.86, 1.1); star(m, 0.08, 0.98, 0.3, '#e85a7a', 0.13);
  },
  tidePool(m) {
    const R = 1.18, lay = seeded('tide'), damp = (p, n, c) => { c.multiplyScalar(0.84 + 0.32 * noise(p.x * 18, p.y * 18, p.z * 18)); wet(0.03, 0.13)(p, n, c); if (n.y > 0.4 && noise(p.x * 8, 5, p.z * 8) > 0.56) c.lerp(k2.set('#6f9a62'), 0.4); };
    for (let i = 0; i < 13; i++) { const a = i * 0.483 + lay() * 0.3; stone(m, Math.cos(a) * R * (1 + lay() * 0.05), Math.sin(a) * R * 0.92, i % 2 ? 0.09 + lay() * 0.07 : 0.15 + lay() * 0.13, lay() > 0.5 ? '#c9bba4' : '#a39a90', { paint: damp }); }
    for (const [i, [a, d, h, kind]] of [[0.4, 0.72, 0.44, 0], [2.1, 0.8, 0.5, 0.2], [3.6, 0.6, 0.38, 0.9], [5.1, 0.78, 0.42, 0.1], [1.25, 0.5, 0.3, 0.8]].entries()) coral(m, Math.cos(a) * d * R, Math.sin(a) * d * R * 0.9, CORAL[i], h, kind);
    // Anemones that sway.
    for (const [x, z, color] of [[-0.25, 0.35, '#ff8fb4'], [0.5, -0.55, '#f7c35a']]) {
      m.put(lathe([[0, 0], [0.07, 0], [0.058, 0.07], [0.075, 0.1], [0, 0.1]], 12, { hard: 0.7 }).translate(x, 0, z), mix(color, '#7a2a5a', 0.4), { glow: 0.2, dirt: 0 });
      for (let i = 0; i < (few ? 5 : 16); i++) { const a = i * 2.4, r = 0.02 + 0.055 * Math.sqrt(i / 16), o = 0.05 + 0.07 * (i / 16); m.put(tube([[x + Math.cos(a) * r, 0.09, z + Math.sin(a) * r], [x + Math.cos(a) * (r + o * 0.4), 0.17, z + Math.sin(a) * (r + o * 0.4)], [x + Math.cos(a) * (r + o), 0.2, z + Math.sin(a) * (r + o)]], (t) => lerp(0.014, 0.008, t), { n: 3, sides: 5 }), color, { mat: 'sway-100', dirt: 0, glow: (p) => 0.2 + 0.4 * smoothstep(p.y, 0.1, 0.2), paint: (p, _n, c) => c.lerp(k2.set('#fff3e0'), smoothstep(p.y, 0.15, 0.2) * 0.7) }); }
    }
    star(m, R * 0.82, R * 0.72, 0.7, '#ff8a4a'); star(m, -R * 1.02, 0.42, 1.5, '#e85a7a'); star(m, -0.55, -0.35, 0.2, '#b06af2', 0.12);
    shell(m, R * 0.35, R * 1.12, 2.4); shell(m, -0.72, 1.06, 4.4, 0.7);
  },
  seaPine(m) {
    const k = 1.1, lay = seeded('sea-pine'), bark = (p, _n, c) => { c.multiplyScalar(0.66 + 0.62 * noise(p.x * 20, p.y * 9, p.z * 20)); if (noise(p.x * 34, p.y * 16, p.z * 34) > 0.62) c.lerp(k2.set('#c99a72'), 0.3); };
    // The wind from the sea has bent it towards the village.
    const spine = [[0, -0.06, -0.1], [0.06, 0.5, -0.16], [-0.04, 1.0, 0.12], [0.1, 1.5, 0.6], [0.05, 1.78, 1.15]].map((p) => p.map((v) => v * k)), curve = new THREE.CatmullRomCurve3(spine.map((p) => V(...p)));
    m.put(kit.tube(spine, (t) => 0.125 * (1 - 0.62 * t) * (1 + 0.8 * Math.exp(-t * 18)) * (1 + 0.1 * Math.sin(t * 34)), { n: m.afar ? 7 : 26, sides: m.afar ? 5 : 11 }), '#8d6549', { paint: bark });
    for (const a of [0.6, 2.2, 3.7, 5.2]) m.put(kit.tube([[Math.cos(a) * 0.05, 0.2, Math.sin(a) * 0.05 - 0.12], [Math.cos(a) * 0.2, 0.06, Math.sin(a) * 0.2 - 0.12], [Math.cos(a) * 0.38, -0.03, Math.sin(a) * 0.38 - 0.12]], (t) => lerp(0.07, 0.02, t), { n: m.afar ? 2 : 6, sides: m.afar ? 4 : 7 }), '#8d6549', { paint: bark });
    for (const [x, y, z, r, f] of [[0.05, 1.98, 1.2, 0.52, 0.93], [0.42, 1.72, 0.62, 0.44, 0.66], [-0.4, 1.62, 0.42, 0.46, 0.6], [0.12, 2.0, 0.36, 0.42, 0.72], [-0.12, 1.25, -0.2, 0.32, 0.4], [-0.32, 1.84, 0.98, 0.34, 0.8]]) {
      const [X, Y, Z] = [x * k, y * k, z * k], from = curve.getPointAt(f);
      m.put(kit.tube([[from.x, from.y, from.z], [lerp(from.x, X, 0.55), lerp(from.y, Y, 0.3), lerp(from.z, Z, 0.55)], [X, Y - 0.05, Z]], (t) => lerp(0.05, 0.02, t), { n: m.afar ? 2 : 6, sides: m.afar ? 4 : 6 }), '#8d6549', { paint: bark });
      if (m.afar) {
        const g = new THREE.IcosahedronGeometry(r * k, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * 1.17, p.getY(i) * 0.46, p.getZ(i) * 1.02);
        m.put(crease(g, 3).translate(X, Y, Z), '#4f9560', { mat: 'sway-6', dirt: 0, paint: rise('#2c6a50', '#93c974', Y - r * 0.4, Y + r * 0.5) });
      } else foliage(m, [X, Y, Z], r * k, { squash: [1.16, 0.42, 1], tufts: Math.round(720 * r), color: '#3f8a5e', tip: '#b4dd84', long: 0.17, sharp: 0.036, mat: 'green' });
    }
    if (!m.afar) for (let i = 0; i < 4; i++) { const a = lay() * TAU, x = Math.cos(a) * 0.35, z = Math.sin(a) * 0.35 + 0.1; m.put(lathe([[0, 0], [0.03, 0.01], [0.042, 0.035], [0.03, 0.065], [0, 0.085]], 9, { hard: 0.3, wave: (b, y) => 1 + 0.16 * Math.sin(b * 5 + y * 160) }).rotateZ(1.2).translate(x, 0.035, z), '#7a5236'); }
    stone(m, -0.34, 0.16, 0.24, '#bfb29c', { paint: mossy(0.6, '#8fa35a') }); stone(m, -0.14, 0.32, 0.11, '#a99f92', { paint: mossy(0.6, '#8fa35a') });
    tuft(m, [0.36, 0.3], 16, 0.44, '#d3d98c', '#718a4a'); tuft(m, [-0.46, -0.2], 11, 0.34, '#d3d98c', '#718a4a');
  },
  seaRocks(m) {
    // The wedded rocks, tied by a straw rope, a tiny torii on the bigger one.
    const strata = (p, n, c) => { const y = p.y + 0.09 * p.x + 0.05 * noise(p.x * 5, p.y * 5, p.z * 5); c.multiplyScalar(0.72 + 0.36 * noise(y * 15, 3, 7) + 0.2 * noise(p.x * 17, p.y * 17, p.z * 17)); c.lerp(k2.set('#d6cdbd'), 0.4 * smoothstep(n.y, 0.35, 0.9)); wet(0.12, 0.3)(p, n, c); if (n.y > 0.3 && p.y > 0.4 && noise(p.x * 7, 2, p.z * 7) > 0.6) c.lerp(k2.set('#6f8f4c'), 0.5); };
    const crag = (x, y, z, r, s, seed) => {
      const field = (X, Y, Z) => { const a = (X - x) / s[0], b = (Y - y) / s[1], d = (Z - z) / s[2], l = Math.hypot(a, b, d), lay = Y + 0.09 * X, step = Math.abs(((lay * 5.5 + noise(X * 2.5 + seed, Y * 2, Z * 2.5)) % 1) - 0.5); let f = l - r + 0.17 * (noise(X * 3 + seed, Y * 3, Z * 3) - 0.5) + 0.07 * (noise(X * 8 + seed, Y * 8, Z * 8) - 0.5) - 0.045 * step; f = Math.max(f, (a * 0.8 + b * 0.5 - d * 0.3) - r * 0.86, (-a * 0.7 + b * 0.62 + d * 0.35) - r * 0.88, (d * 0.92 + b * 0.35) - r * 0.86); return f * Math.min(...s); };
      m.put(crease(sculpt(field, [x - r * s[0] * 1.2, -0.06, z - r * s[2] * 1.2], [x + r * s[0] * 1.2, y + r * s[1] * 1.2, z + r * s[2] * 1.2], r > 0.5 ? 0.048 : 0.04), 0.7), '#a89d90', { paint: strata, vary: 0.03 });
      // Where a rope that goes around it touches the stone.
      return (Y, a, off = 0.024) => { let d = 1; while (d > 0.05 && field(x + Math.sin(a) * d, Y, z + Math.cos(a) * d) > 0) d -= 0.006; return [x + Math.sin(a) * (d + off), Y, z + Math.cos(a) * (d + off)]; };
    };
    const big = crag(-0.4, 0.36, -0.06, 0.64, [0.9, 1.36, 0.86], 3), little = crag(0.62, 0.22, 0.08, 0.42, [0.86, 1.26, 0.86], 17);
    for (const [x, z, r] of [[0.16, 0.5, 0.15], [0.3, -0.42, 0.19], [-0.86, 0.46, 0.14], [0.96, 0.4, 0.11], [-0.05, 0.62, 0.08]]) stone(m, x, z, r, '#988d82', { paint: strata });
    shimenawa(m, big(0.86, 0.5, 0.05), little(0.5, -0.3, 0.05), { drop: 0.1, thick: 0.075, papers: 3, tassels: 4 });
    // The same rope goes around each of them.
    for (const [round, y] of [[big, 0.86], [little, 0.5]]) m.put(rope(Array.from({ length: 16 }, (_, i) => round(y + 0.02 * Math.sin(i), (i / 16) * TAU)), 0.06, 16, { n: 64, sides: 5, closed: true }), C.straw);
    m.at([-0.42, 1.12, -0.1], 0, () => { const red = '#d8402a'; for (const s of [-1, 1]) m.put(tube([[s * 0.13, -0.06, 0], [s * 0.112, 0.27, 0]], 0.02, { n: 2, sides: 8 }), red); m.put(beam([[-0.17, 0.19, 0], [0.17, 0.19, 0]], 0.024, 0.026), red); m.put(beam([[-0.22, 0.29, 0], [-0.1, 0.274, 0], [0, 0.27, 0], [0.1, 0.274, 0], [0.22, 0.29, 0]], 0.042, 0.034, { n: 8 }), red); m.put(beam([[-0.235, 0.316, 0], [-0.1, 0.298, 0], [0, 0.294, 0], [0.1, 0.298, 0], [0.235, 0.316, 0]], 0.056, 0.016, { n: 8 }), '#2f2b36'); });
    coral(m, 0.1, 0.78, '#ff6fb4', 0.3, 0); star(m, 0.75, 0.66, 0.4, '#ff8a4a'); shell(m, -0.4, 0.74, 0.5, 0.8);
  },
  floatLamp(m) {
    // Driftwood, and a glass float of the fishermen in its net.
    const drift = (p, _n, c) => c.multiplyScalar(0.74 + 0.5 * noise(p.x * 34, p.y * 5, p.z * 34));
    m.put(tube([[0, -0.03, 0], [0.012, 0.4, 0.01], [-0.012, 0.85, 0], [0, 1.22, 0]], (t) => lerp(0.052, 0.036, t) * (1 + 0.07 * Math.sin(t * 23)), { n: 14, sides: 9 }), '#b09270', { paint: drift });
    m.put(tube([[-0.07, 1.1, 0], [0.06, 1.135, 0], [0.2, 1.17, 0], [0.31, 1.165, 0]], (t) => lerp(0.028, 0.02, t), { n: 7, sides: 7 }), '#b09270', { paint: drift });
    m.put(tube([[0.005, 0.86, 0], [0.09, 1.02, 0], [0.16, 1.15, 0]], 0.016, { n: 4, sides: 6 }), '#9c7f60', { paint: drift });
    lash(m, [0, 1.12, 0], 0.05, 0.09, '#dcc48a'); lash(m, [0.27, 1.165, 0], 0.028, 0.02, '#dcc48a');
    m.put(tube([[0.27, 1.16, 0], [0.27, 1.02, 0]], 0.009, { n: 2, sides: 5 }), '#dcc48a');
    m.put(ball(0.146, [1, 1, 1], 20).translate(0.27, 0.88, 0), '#5fd6c8', { glow: 1, dirt: 0, ao: 0.3, vary: 0, paint: (p, n, c) => { c.set('#1c9d9c').lerp(k2.set('#b8fff0'), smoothstep(p.y, 0.74, 1.02)); if (n.y > 0.35 && n.x < -0.2 && n.z > 0.35) c.lerp(k2.set('#ffffff'), 0.7); if (noise(p.x * 60, p.y * 60, p.z * 60) > 0.74) c.lerp(k2.set('#e6fffa'), 0.5); } });
    // The knots of the net run around it both ways.
    for (let i = 0; i < 7; i++) for (const s of [-1, 1]) m.put(tube(Array.from({ length: 9 }, (_, j) => { const t = j / 8, b = 0.12 + t * 2.9, a = (i / 7) * TAU + s * (t - 0.5) * 1.8; return [0.27 + Math.cos(a) * Math.sin(b) * 0.153, 0.88 + Math.cos(b) * 0.153, Math.sin(a) * Math.sin(b) * 0.153]; }), 0.0068, { n: 11, sides: 4 }), '#e6d3a0', { dirt: 0 });
    m.put(new THREE.TorusGeometry(0.03, 0.012, 5, 12).rotateX(Math.PI / 2).translate(0.27, 1.028, 0), '#dcc48a'); m.put(tube([[0.27, 0.73, 0], [0.275, 0.67, 0], [0.268, 0.62, 0]], (t) => 0.01 + 0.012 * t, { n: 4, sides: 6 }), '#dcc48a');
    for (let i = 0; i < 3; i++) m.put(new THREE.TorusGeometry(0.052 - i * 0.001, 0.0125, 5, 16).rotateX(Math.PI / 2 + 0.08 * (i - 1)).translate(0, 0.79 + i * 0.024, 0), '#e6d3a0');
    stone(m, 0.09, 0.05, 0.07, '#bfb29c'); stone(m, -0.07, 0.06, 0.06, '#a99f92'); shell(m, 0.02, 0.17, 0.4, 0.6);
  },
};

function firs(m, seed, trees) {
  const lay = seeded(seed);
  mound(m, 1.05, 0.98, 0.2, ice);
  for (const [x, z, tall] of trees) {
    const h = tall * (0.95 + lay() * 0.14), wide = h * 0.29;
    m.put(kit.tube([[x, 0, z], [x, h * 0.45, z], [x, h * 0.96, z]], (t) => lerp(0.03 * h, 0.006, t), { n: m.afar ? 1 : 5, sides: m.afar ? 4 : 7 }), '#5a4032', { paint: (p, _n, c) => c.multiplyScalar(0.7 + 0.6 * noise(p.x * 30, p.y * 9, p.z * 30)) });
    if (m.afar) {
      const tiers = h > 2.2 ? 6 : 5;
      for (let t = 0; t < tiers; t++) {
        const k = t / tiers, y = h * (0.1 + 0.84 * k), r = wide * (1.08 - k * 0.86), high = (h * 1.05) / tiers + 0.06, n = 14, turn = lay() * 2;
        const skirt = (R, lift, dip, low, tip) => m.put(kit.sheet(2, n, (u, v) => { const i = Math.round(v * n) % 2, a = v * TAU + turn, e = i ? 0.72 : 1, q = u * R * e; return [x + Math.cos(a) * q, y + lift + high * (1 - u) ** 1.25 - (u === 1 && !i ? dip : 0), z + Math.sin(a) * q]; }, null, true), '#ffffff', { mat: 'sway-6', dirt: 0, vary: 0, paint: rise(low, tip, y, y + high) });
        skirt(r, 0, r * 0.2, '#2c6152', '#4f8a76'); skirt(r * 0.86, 0.02 + r * 0.1, r * 0.06, '#dcebf8', '#ffffff');
      }
      continue;
    }
    // Boughs in whorls: a rib that droops, needles on both sides, snow lying on top.
    const whorls = Math.round(5 + h * 2.2);
    for (let t = 0; t < whorls; t++) {
      const k = t / (whorls - 1), y = h * (0.12 + 0.8 * k ** 0.92), r = wide * (1.06 - k * 0.93), n = Math.max(5, Math.round(11 - k * 6)), turn = lay() * TAU;
      for (let i = 0; i < n; i++) {
        const a = turn + ((i + (m.random() - 0.5) * 0.4) / n) * TAU, long = r * (0.86 + m.random() * 0.26), w = long * (0.5 + 0.14 * k) + 0.02, up = 0.12 + 0.5 * k, dx = Math.cos(a), dz = Math.sin(a), s = m.random() * 9;
        const rib = (u) => [long * u, long * (up * u - (0.42 + up * 0.55) * u * u)];
        const wing = (u) => w * Math.sin(Math.PI * Math.min(1, u * 0.82 + 0.16)) ** 0.9;
        const place = (u, v, lift, squeeze = 1) => { const [o, q] = rib(u), e = (v - 0.5) * wing(u) * squeeze; return [x + dx * o - dz * e, y + q + lift - Math.abs(e) * 0.42, z + dz * o + dx * e]; };
        m.put(sheet(9, 2, (u, v) => { const edge = Math.abs(v - 0.5) * 2, jag = Math.round(u * 9) % 2 ? 0.55 : 1.12; return place(Math.min(1.06, u + edge * 0.13), 0.5 + (v - 0.5) * jag, 0); }, null, true), '#ffffff', { mat: 'sway-6', vary: 0.09, dirt: 0, ao: 0.85, paint: (p, _n, c) => { const d = Math.hypot(p.x - x, p.z - z) / long; c.set('#1f4d40').lerp(k2.set('#5f9c80'), smoothstep(d, 0.25, 1.05)).multiplyScalar(0.8 + 0.4 * noise(p.x * 46, p.y * 20, p.z * 46)); } });
        m.put(sheet(4, 2, (u, v) => { const t = 0.1 + u * 0.78, e = Math.sin(u * Math.PI) ** 0.5 * (1 - Math.abs(v - 0.5) * 2); return place(t, v, 0.008 + (0.04 + 0.03 * noise(t * 7 + s, v * 3, 4)) * e, 0.44 + 0.3 * noise(t * 8 + s, 2, 2)); }, null, true), '#ffffff', { mat: 'sway-6', vary: 0.02, dirt: 0, ao: 0.6, paint: ice });
      }
    }
    m.put(lathe([[0, 0], [0.05, 0.03], [0.035, 0.12], [0.012, 0.2], [0, 0.23]], 8, { hard: 0 }).translate(x, h * 0.93, z), SNOW, { mat: 'sway-6', dirt: 0, paint: ice });
  }
  if (!m.afar) for (let i = 0; i < 3; i++) { const a = lay() * TAU; m.put(lathe([[0, 0], [0.028, 0.01], [0.036, 0.05], [0.02, 0.1], [0, 0.115]], 8, { hard: 0.3, wave: (b, y) => 1 + 0.15 * Math.sin(b * 5 + y * 150) }).rotateZ(1.3).translate(Math.cos(a) * 0.78, 0.12, Math.sin(a) * 0.74), '#7a5236'); }
}

function palms(m, seed, trees) {
  const lay = seeded(seed);
  for (const [x, z, h] of trees) {
    const lean = lay() * TAU, out = h * 0.3, cx = Math.cos(lean), cz = Math.sin(lean), spine = (t) => [x + cx * out * t ** 1.8, h * t, z + cz * out * t ** 1.8], rows = m.afar ? 5 : 17, sides = m.afar ? 5 : 11;
    // The trunk: a scar for every leaf that fell.
    const line = new THREE.CatmullRomCurve3(Array.from({ length: 8 }, (_, i) => V(...spine(i / 7))));
    m.put(kit.sheet(rows * (m.afar ? 1 : 3), sides, (u, v) => { const t = Math.min(0.999, u), [px, py, pz] = line.getPoint(t).toArray(), f = m.afar ? 0 : (u * rows) % 1, r = 0.108 * (1 - 0.42 * t) * (1 + 0.55 * Math.exp(-t * 20)) * (1 + (m.afar ? 0 : 0.16 * (1 - f))), a = v * TAU; return [px + Math.cos(a) * r, py + 0.012 * Math.sin(a * 2 + u * 40), pz + Math.sin(a) * r]; }), '#c49d6e', { mat: 'sway-4.5', dirt: 0.5, vary: 0.04, paint: (p, _n, c) => { const f = ((p.y / h) * rows) % 1; c.multiplyScalar((m.afar ? 1 : 0.7 + 0.38 * smoothstep(f, 0, 0.3)) * (0.84 + 0.3 * noise(p.x * 40, p.y * 5, p.z * 40))); } });
    const [hx, hy, hz] = spine(1), fronds = m.afar ? 8 : 13;
    for (let f = 0; f < fronds; f++) {
      const a = (f / fronds) * TAU + lay() * 0.35, long = h * (0.35 + lay() * 0.07), up = [0.2, 0.62, 0.38][f % 3], list = [], rib = (t) => [hx + Math.cos(a) * long * t, hy + long * (up * t * 1.6 - t * t * (0.75 + up)), hz + Math.sin(a) * long * t], joints = m.afar ? 5 : 15;
      for (let j = 0; j < joints; j++) {
        const t = 0.13 + (j / joints) * 0.86, p = rib(t), reach = 0.52 * Math.sin(Math.PI * (0.2 + t * 0.74)) + 0.05;
        for (const s of [-1, 1]) { const b = a + s * (1.12 - t * 0.62) + (m.afar ? 0 : (m.random() - 0.5) * 0.12); list.push({ from: p, to: [p[0] + Math.cos(b) * reach, p[1] - reach * (0.38 + (m.afar ? 0 : m.random() * 0.2)), p[2] + Math.sin(b) * reach], wide: m.afar ? 0.17 : 0.058, sag: 0.1, tone: t * 0.4 - 0.15 }); }
      }
      list.push({ from: rib(0.9), to: rib(1.06), wide: m.afar ? 0.12 : 0.05, tone: 0.5 });
      leaves(m, list, '#3b8444', f % 3 ? '#a6d458' : '#cbdc6e', { mat: 'sway-8.5', flat: true, vary: 0.12 });
      m.put(kit.tube([rib(0), rib(0.35), rib(0.7), rib(1)], (t) => 0.024 * (1 - t * 0.8), { n: m.afar ? 3 : 8, sides: m.afar ? 3 : 5 }), '#c5cf74', { mat: 'sway-8.5', dirt: 0 });
    }
    // Old leaves that hang, fibre around the heart, coconuts.
    if (!m.afar) {
      m.put(lathe([[0.075, -0.2], [0.11, -0.08], [0.09, 0.03], [0, 0.08]], 10, { hard: 0.4, wave: (b, y) => 1 + 0.12 * Math.sin(b * 7 + y * 40) }).translate(hx, hy, hz), '#a88656', { mat: 'sway-4.5' });
      const dry = []; for (let i = 0; i < 12; i++) { const a = i * 0.52 + lay() * 0.3; dry.push({ from: [hx + Math.cos(a) * 0.08, hy - 0.05, hz + Math.sin(a) * 0.08], to: [hx + Math.cos(a) * (0.2 + lay() * 0.12), hy - 0.4 - lay() * 0.25, hz + Math.sin(a) * (0.2 + lay() * 0.12)], wide: 0.06, sag: -0.1 }); }
      leaves(m, dry, '#8a6a3c', '#d2b675', { mat: 'sway-4.5' });
    }
    for (let i = 0; i < (m.afar ? 2 : 4); i++) { const a = i * 1.7 + 0.4; m.put(ball(0.095, [1, 1.12, 1], m.afar ? 5 : 12).translate(hx + Math.cos(a) * 0.14, hy - 0.13, hz + Math.sin(a) * 0.14), i % 2 ? '#7d5432' : '#8f9a44', { mat: 'sway-4.5', dirt: 0, paint: (p, _n, c) => c.multiplyScalar(0.8 + 0.4 * noise(p.x * 40, p.y * 12, p.z * 40)) }); }
  }
  stone(m, 0.42, 0.42, 0.24, '#cdbd9f', { paint: (p, n, c) => c.multiplyScalar(0.82 + 0.34 * noise(p.x * 16, p.y * 16, p.z * 16)) }); stone(m, 0.62, 0.2, 0.12, '#b3a68f');
  tuft(m, [-0.5, 0.42], 16, 0.5, '#d2d884', '#6f8f4a'); tuft(m, [0.18, -0.55], 12, 0.4, '#d2d884', '#6f8f4a');
  // A coconut that fell, one of them open.
  m.put(ball(0.1, [1, 1.1, 1], m.afar ? 6 : 13).rotateZ(1.1).translate(0.1, 0.09, 0.62), '#7d5432', { paint: (p, _n, c) => c.multiplyScalar(0.76 + 0.48 * noise(p.x * 60, p.y * 14, p.z * 60)) });
  if (!m.afar) m.at([-0.16, 0.05, 0.7], [0.5, 0, 0.25], () => m.put(lathe([[0, -0.085], [0.06, -0.07], [0.092, -0.015], [0.094, 0.014], [0.082, 0.016], [0.07, -0.02], [0.04, -0.045], [0, -0.052]], 16, { hard: 0.7 }), '#ffffff', { dirt: 0, paint: (p, _n, c) => { const r = Math.hypot(p.x, p.z); c.set(r < 0.0835 && p.y > -0.055 + r * 0.1 ? '#fff6e6' : '#6f4a2c'); } }));
}

/** Lists made with these tools: `few` follows the coarse copy. */
export const land = (list) => Object.fromEntries(Object.entries(list).map(([name, make]) => [name, (m) => { few = !!m.afar; make(m); few = false; }]));
export const rings = land(pieces);
export { SNOW, SHADE, ball, canopy, cylinder, few, ice, lathe, leaves, mix, mound, rise, rope, sculpt, sheet, snowy, stone, tube, tuft };
