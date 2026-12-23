// The tools the places of the island are sculpted with: beams with worn edges, tiled roofs, stones, lanterns, leaves.
// Everything is geometry with colour in the vertices, no textures. `Model.finish()` adds the shadow of the corners.
import * as THREE from 'three';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const TAU = Math.PI * 2;
export const { lerp, clamp, smoothstep } = THREE.MathUtils;
export const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const rgb = (c) => new THREE.Color(c);

export function seeded(text) {
  let h = 2166136261;
  for (const c of String(text)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const hash = (x, y, z) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
/** Soft noise from 0 to 1. */
export function noise(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
  const e = (t) => t * t * (3 - 2 * t), u = e(x - i), v = e(y - j), w = e(z - k);
  const f = (a, b, c) => hash(i + a, j + b, k + c);
  return lerp(lerp(lerp(f(0, 0, 0), f(1, 0, 0), u), lerp(f(0, 1, 0), f(1, 1, 0), u), v), lerp(lerp(f(0, 0, 1), f(1, 0, 1), u), lerp(f(0, 1, 1), f(1, 1, 1), u), v), w);
}

// --- shapes ----------------------------------------------------------------------------------------------------------------
export function geometry(position, normal, index, color) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setIndex(index);
  if (normal) {
    g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
    face(g);
  } else g.computeVertexNormals();
  if (color) g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  return g;
}
/** Every triangle looks where its normals look; the empty ones go. */
function face(g) {
  const p = g.attributes.position, n = g.attributes.normal, out = [], a = V(), b = V(), c = V(), m = V(), k = V();
  for (let i = 0; i < g.index.count; i += 3) {
    const [x, y, z] = [g.index.getX(i), g.index.getX(i + 1), g.index.getX(i + 2)];
    a.fromBufferAttribute(p, x);
    b.fromBufferAttribute(p, y).sub(a);
    c.fromBufferAttribute(p, z).sub(a);
    b.cross(c);
    if (b.lengthSq() < 1e-16) continue;
    m.fromBufferAttribute(n, x).add(k.fromBufferAttribute(n, y)).add(k.fromBufferAttribute(n, z));
    out.push(...(b.dot(m) < 0 ? [x, z, y] : [x, y, z]));
  }
  g.setIndex(out);
}
export const crease = (g, angle = 0.6) => toCreasedNormals(g, angle);

/** A squared beam through the points: w wide, h high, its edges planed by b. */
export function beam(points, w, h, { b = Math.min(w, h) * 0.13, n, up = [0, 1, 0], size, closed = false } = {}) {
  const line = points.map((p) => (Array.isArray(p) ? V(...p) : p));
  const curve = line.length > 2 ? new THREE.CatmullRomCurve3(line, closed) : new THREE.LineCurve3(...line);
  const long = curve.getLength(), steps = n ?? Math.max(1, Math.min(14, Math.round(long / 0.16)));
  const position = [], normal = [], index = [], t = V(), side = V(), top = V(), at = V(), high = V(...up);
  const put = (s, u, d, face) => {
    position.push(at.x + side.x * s + top.x * u + t.x * d, at.y + side.y * s + top.y * u + t.y * d, at.z + side.z * s + top.z * u + t.z * d);
    normal.push(side.x * face[0] + top.x * face[1] + t.x * face[2], side.y * face[0] + top.y * face[1] + t.y * face[2], side.z * face[0] + top.z * face[1] + t.z * face[2]);
  };
  const S = [1, 0, 0], U = [0, 1, 0], S_ = [-1, 0, 0], U_ = [0, -1, 0];
  const frame = (k) => {
    curve.getPointAt(clamp(k, 0, 1), at);
    curve.getTangentAt(clamp(k, 0, 1), t).normalize();
    side.crossVectors(high, t);
    if (side.lengthSq() < 1e-6) side.crossVectors(V(0, 0, 1), t);
    side.normalize();
    top.crossVectors(t, side).normalize();
  };
  // Too small a bevel to be seen: four plain sides.
  const thin = b < 0.0045, inset = thin ? 0 : Math.min(b / long, 0.2);
  for (let i = 0; i <= steps; i++) {
    const k = i / steps;
    frame(i === 0 ? inset : i === steps ? 1 - inset : k);
    const [kw, kh] = size?.(k) ?? [1, 1], x = (w / 2) * kw, y = (h / 2) * kh, c = Math.min(b, x * 0.9, y * 0.9);
    if (thin) {
      put(x, -y, 0, S); put(x, y, 0, S); put(x, y, 0, U); put(-x, y, 0, U); put(-x, y, 0, S_); put(-x, -y, 0, S_); put(-x, -y, 0, U_); put(x, -y, 0, U_);
      if (i) for (let j = 0; j < 8; j += 2) { const p = (i - 1) * 8 + j, q = p + 1; index.push(p, q, p + 8, q, q + 8, p + 8); }
      continue;
    }
    put(x, -y + c, 0, S); put(x, y - c, 0, S); put(x - c, y, 0, U); put(-x + c, y, 0, U);
    put(-x, y - c, 0, S_); put(-x, -y + c, 0, S_); put(-x + c, -y, 0, U_); put(x - c, -y, 0, U_);
    if (i) for (let j = 0; j < 8; j++) {
      const p = (i - 1) * 8 + j, q = (i - 1) * 8 + ((j + 1) % 8);
      index.push(p, q, p + 8, q, q + 8, p + 8);
    }
  }
  for (const [k, loop, d] of [[0, 0, -1], [1, steps * 8, 1]]) {
    frame(k);
    const [kw, kh] = size?.(k) ?? [1, 1], x = (w / 2) * kw, y = (h / 2) * kh, c = thin ? 0 : Math.min(b, x * 0.9, y * 0.9), e = position.length / 3;
    for (const [s, u] of [[x - c, -y + c], [x - c, y - c], [-x + c, y - c], [-x + c, -y + c]]) put(s, u, 0, [0, 0, d]);
    index.push(e, e + 1, e + 2, e, e + 2, e + 3);
    if (!thin) for (let j = 0; j < 4; j++) {
      const a = loop + j * 2, z = loop + ((j * 2 + 2) % 8), m = e + ((j + 1) % 4);
      index.push(a, a + 1, e + j, a + 1, m, e + j, a + 1, z, m);
    }
  }
  return geometry(position, normal, index);
}
/** A block standing on (0,0,0). */
export function box(w, h, d, { b = Math.min(w, h, d) * 0.12, n } = {}) {
  const long = Math.max(w, h, d);
  const g = long === w ? beam([[-w / 2, 0, 0], [w / 2, 0, 0]], d, h, { b, n }) : long === d ? beam([[0, 0, -d / 2], [0, 0, d / 2]], w, h, { b, n }) : beam([[0, -h / 2, 0], [0, h / 2, 0]], w, d, { b, n, up: [0, 0, 1] });
  return g.translate(0, h / 2, 0);
}
/** Rows and columns: at(u, v) gives the place. */
export function sheet(rows, cols, at, color, flip = false) {
  const position = [], paint = [], index = [];
  for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) {
    position.push(...at(i / rows, j / cols));
    if (color) paint.push(...rgb(color(i / rows, j / cols)).toArray());
    if (i === rows || j === cols) continue;
    const a = i * (cols + 1) + j, c = a + cols + 1;
    index.push(...(flip ? [a, a + 1, c, a + 1, c + 1, c] : [a, c, a + 1, a + 1, c, c + 1]));
  }
  const g = geometry(position, null, index, color && paint);
  // Closed all around: both sides of the seam look the same way.
  const p = g.attributes.position, n = g.attributes.normal, a = V(), b = V();
  const same = (s, e) => {
    if (a.fromBufferAttribute(p, s).distanceTo(b.fromBufferAttribute(p, e)) > 1e-5) return;
    a.fromBufferAttribute(n, s).add(b.fromBufferAttribute(n, e)).normalize();
    n.setXYZ(s, a.x, a.y, a.z);
    n.setXYZ(e, a.x, a.y, a.z);
  };
  for (let i = 0; i <= rows; i++) same(i * (cols + 1), i * (cols + 1) + cols);
  return g;
}
/** Turned on the wheel: [radius, height] from the bottom up. */
export function lathe(profile, sides = 16, { hard = 0.7, wave } = {}) {
  const g = sheet(profile.length - 1, sides, (u, v) => {
    const [r, y] = profile[Math.round(u * (profile.length - 1))], a = v * TAU, k = wave?.(a, y) ?? 1;
    return [Math.sin(a) * r * k, y, Math.cos(a) * r * k];
  }, null, true);
  return hard ? crease(g, hard) : g;
}
export const cylinder = (r0, r1, h, sides = 12, b = 0.012) => lathe([[0, 0], [r0 - b, 0], [r0, b], [r1, h - b], [r1 - b, h], [0, h]], sides, { hard: 0.9 });
export function tube(points, r, { sides = 8, n = 12, closed = false, tip = true } = {}) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => (Array.isArray(p) ? V(...p) : p)), closed);
  const { normals, binormals } = curve.computeFrenetFrames(n, closed), p = V();
  const us = closed || !tip ? Array.from({ length: n + 1 }, (_, i) => [i / n, 1]) : [[0, 0], ...Array.from({ length: n + 1 }, (_, i) => [i / n, 1]), [1, 0]];
  return sheet(us.length - 1, sides, (u, v) => {
    const [t, k] = us[Math.round(u * (us.length - 1))], i = Math.round(t * n), a = v * TAU, w = (typeof r === 'function' ? r(t) : r) * k, x = Math.cos(a) * w, y = Math.sin(a) * w;
    curve.getPointAt(t, p);
    return [p.x + normals[i].x * x + binormals[i].x * y, p.y + normals[i].y * x + binormals[i].y * y, p.z + normals[i].z * x + binormals[i].z * y];
  }, null, true);
}
export const ball = (r, squash = [1, 1, 1], d = 12) => new THREE.SphereGeometry(r, d, Math.ceil(d * 0.65)).scale(...squash);
/** A stone: a ball cut by a few planes, a little worn. */
export function rock(r, random, { squash = [1, 0.75, 1], detail = 2, cuts = 9, angle = 0.5 } = {}) {
  const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, v = V(), s = random() * 90;
  const planes = Array.from({ length: cuts }, () => [V(random() - 0.5, random() - 0.45, random() - 0.5).normalize(), 0.70 + random() * 0.2]);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).multiplyScalar(0.9 + 0.2 * noise(v.x * 1.7 + s, v.y * 1.7, v.z * 1.7));
    for (const [n, d] of planes) { const over = v.dot(n) - d; if (over > 0) v.addScaledVector(n, -over * 0.94); }
    p.setXYZ(i, v.x, v.y, v.z);
  }
  return crease(g, angle).scale(r * squash[0], r * squash[1], r * squash[2]);
}
/** A boulder like those of the cliffs (three/cliffs.ts): a ball cut by a few planes, the edges between them worn round. One unit wide. */
export function boulder(random, { planes = 11, detail = 2 } = {}) {
  const cuts = Array.from({ length: planes }, (_, i) => {
    const n = i < 6 ? V().setComponent(i >> 1, i % 2 ? 1 : -1) : V(...[0, 0, 0].map(() => (random() < 0.5 ? -1 : 1) * (0.35 + random() * 0.65)));
    n.x += (random() - 0.5) * 0.5; n.y += (random() - 0.5) * 0.42; n.z += (random() - 0.5) * 0.5;
    return n.normalize().divideScalar(i < 6 ? 0.41 + random() * 0.08 : 0.43 + random() * 0.09);
  });
  const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, q = g.attributes.normal, v = V(), w = V();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize(); w.set(0, 0, 0);
    let sum = 0;
    for (const n of cuts) { const k = Math.max(0, v.dot(n)), pull = k ** 21; sum += pull * k; w.addScaledVector(n, pull); }
    v.multiplyScalar(sum ** (-1 / 22)); w.normalize();
    p.setXYZ(i, v.x, v.y, v.z); q.setXYZ(i, w.x, w.y, w.z);
  }
  return g;
}
/** Two or three strands twisted together. */
export function rope(points, width, twists, { n = 24, sides = 5, strands = 2, closed = false } = {}) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => V(...p)), closed), { normals, binormals } = curve.computeFrenetFrames(n, closed);
  return Array.from({ length: strands }, (_, k) => tube(Array.from({ length: closed ? n : n + 1 }, (_, i) => {
    const a = (i / n) * twists * TAU + (k / strands) * TAU;
    return curve.getPointAt(i / n).addScaledVector(normals[i], Math.cos(a) * width * 0.27).addScaledVector(binormals[i], Math.sin(a) * width * 0.27);
  }), width * 0.3, { n, sides, closed }));
}
/** A skin over a field: negative inside. Surface nets, one point in each cell the skin crosses. */
export function sculpt(field, lo, hi, h, color) {
  const n = lo.map((a, i) => Math.ceil((hi[i] - a) / h)), at = (i, j, k) => (i * (n[1] + 1) + j) * (n[2] + 1) + k;
  const f = new Float32Array((n[0] + 1) * (n[1] + 1) * (n[2] + 1));
  for (let i = 0; i <= n[0]; i++) for (let j = 0; j <= n[1]; j++) for (let k = 0; k <= n[2]; k++) f[at(i, j, k)] = field(lo[0] + i * h, lo[1] + j * h, lo[2] + k * h);
  const cell = new Int32Array(f.length).fill(-1), points = [], index = [];
  for (let i = 0; i < n[0]; i++) for (let j = 0; j < n[1]; j++) for (let k = 0; k < n[2]; k++) {
    let x = 0, y = 0, z = 0, hits = 0;
    for (let e = 0; e < 12; e++) {
      const axis = e >> 2, p = [0, 0, 0], q = [0, 0, 0], u = (axis + 1) % 3, v = (axis + 2) % 3;
      p[u] = q[u] = e & 1; p[v] = q[v] = (e >> 1) & 1; q[axis] = 1;
      const a = f[at(i + p[0], j + p[1], k + p[2])], b = f[at(i + q[0], j + q[1], k + q[2])];
      if (a < 0 === b < 0) continue;
      const t = a / (a - b);
      x += lerp(p[0], q[0], t); y += lerp(p[1], q[1], t); z += lerp(p[2], q[2], t); hits++;
    }
    if (!hits) continue;
    cell[at(i, j, k)] = points.length / 3;
    points.push(lo[0] + (i + x / hits) * h, lo[1] + (j + y / hits) * h, lo[2] + (k + z / hits) * h);
  }
  const step = [at(1, 0, 0), at(0, 1, 0), 1];
  for (let i = 1; i < n[0]; i++) for (let j = 1; j < n[1]; j++) for (let k = 1; k < n[2]; k++) for (let axis = 0; axis < 3; axis++) {
    const c = at(i, j, k), a = f[c] < 0, b = f[c + step[axis]] < 0;
    if (a === b) continue;
    const u = step[(axis + 1) % 3], v = step[(axis + 2) % 3], [p, q, r, s] = [cell[c], cell[c - u], cell[c - u - v], cell[c - v]];
    index.push(...(a ? [p, q, r, p, r, s] : [p, r, q, p, s, r]));
  }
  const normal = [], paint = [], e = h * 0.35, d = V();
  for (let i = 0; i < points.length; i += 3) {
    const [x, y, z] = [points[i], points[i + 1], points[i + 2]];
    d.set(field(x + e, y, z) - field(x - e, y, z), field(x, y + e, z) - field(x, y - e, z), field(x, y, z + e) - field(x, y, z - e)).normalize();
    normal.push(d.x, d.y, d.z);
    if (color) paint.push(...rgb(color(x, y, z, d)).toArray());
  }
  return geometry(points, normal, index, color && paint);
}
/** Balls that melt into each other: [x, y, z, r, sx, sy, sz]. */
export const blobs = (list, soft = 20) => (x, y, z) => {
  let sum = 0;
  for (const [a, b, c, r, sx = 1, sy = 1, sz = 1] of list) sum += Math.exp(-(Math.hypot((x - a) / sx, (y - b) / sy, (z - c) / sz) - r) * Math.min(sx, sy, sz) * soft);
  return -Math.log(sum) / soft;
};

// --- a model ---------------------------------------------------------------------------------------------------------------
/** Materials of the game, by name. The names decide what the game lights, snows on or moves. */
export const MATERIALS = {
  matte: { roughness: 0.84 }, roof: { roughness: 0.62 }, lacquer: { roughness: 0.42 }, glaze: { roughness: 0.24 }, brass: { roughness: 0.34, metallic: 0.42 }, leaf: { roughness: 0.84, both: true }, green: { roughness: 0.9 },
  iron: { roughness: 0.5, metallic: 0.3 }, lamp: { roughness: 0.8 }, cool: { roughness: 0.8 }, water: { roughness: 0.24 },
  ember: { roughness: 0.6, emissive: [0.72, 0.19, 0.03] }, surface: { roughness: 0.12, opacity: 0.42 }, tint: { roughness: 0.42 },
};
/** Squares of the shared picture of the materials (scripts/homes/matter.py), and how wide each is on the island, in tiles. */
const LAYER = { plain: 0, wood: 1, straw: 2, tatami: 3, plaster: 4, cloth: 5, stone: 6, glaze: 7, washi: 8 };
const SPAN = { plain: 1, wood: 0.55, straw: 0.32, tatami: 0.3, plaster: 0.8, cloth: 0.16, stone: 0.7, glaze: 0.45, washi: 0.4 };
/** What a piece is made of, from the material the game gives it and its colour; `tex` of `put` says it by hand. */
function matterOf(mat, color, size) {
  // Too small for anybody to see what it is made of.
  if (size < 0.075) return 'plain';
  if (mat === 'roof') return 'stone';
  if (mat !== 'matte' && mat !== 'leaf') return 'plain';
  const { h, s, l } = rgb(color).getHSL({}, THREE.SRGBColorSpace), deg = h * 360;
  if (mat === 'leaf') return deg > 60 && deg < 170 && s > 0.25 ? 'plain' : 'cloth';
  if (color === C_STRAW || color === '#d3b57c') return 'straw';
  if (s < 0.17 && l > 0.2 && l < 0.85) return 'stone';
  if (deg > 10 && deg < 42 && l < 0.72 && s > 0.2) return 'wood';
  if (deg > 25 && deg < 70 && l >= 0.72) return size > 0.2 ? 'plaster' : 'washi';
  return 'plain';
}
const C_STRAW = '#dcbf82';
/**
 * Where each corner lies on the picture of the materials: seen from the side its triangle looks at, the grain along the longest side of
 * the piece, every piece somewhere else on the picture. Corners shared by two sides are made twice.
 */
function lay({ at, n, c, w, index }, local, scale, layer, k, along, above) {
  // What is smooth has no sides to tell apart, and tiles are looked at from above: nothing to make twice.
  if (layer === 'plain' || above) return { at, n, c, w, index, m: Array.from({ length: at.length }, (_, i) => layer === 'plain' ? 0 : i % 3 === 2 ? LAYER[layer] : at[i - i % 3 + (i % 3 ? 2 : 0)] / SPAN[layer]) };
  const out = { at: [], n: [], c: [], w: w && [], m: [], index: [] }, seen = new Map(), luck = noise(k * 7.31, 3.7, k * 1.9), turn = noise(k * 3.17, 9.1, 0.5);
  const a = V(), b = V(), d = V(), span = SPAN[layer];
  for (let i = 0; i < index.length; i += 3) {
    const tri = [index[i], index[i + 1], index[i + 2]];
    a.fromArray(local.at, tri[0] * 3); b.fromArray(local.at, tri[1] * 3).sub(a); d.fromArray(local.at, tri[2] * 3).sub(a);
    b.cross(d);
    const f = [Math.abs(b.x * scale[1] * scale[2]), Math.abs(b.y * scale[0] * scale[2]), Math.abs(b.z * scale[0] * scale[1])], side = f.indexOf(Math.max(...f));
    const u = side === along ? (side + 1) % 3 : along, v = 3 - side - u;
    for (const j of tri) {
      const key = j * 3 + side;
      let id = seen.get(key);
      if (id === undefined) {
        seen.set(key, id = out.at.length / 3);
        for (let q = 0; q < 3; q++) { out.at.push(at[j * 3 + q]); out.n.push(n[j * 3 + q]); out.c.push(c[j * 3 + q]); }
        out.w?.push(w[j]);
        out.m.push(local.at[j * 3 + u] * scale[u] / span + luck * 5, local.at[j * 3 + v] * scale[v] / span + turn * 5 + side * 0.37, LAYER[layer]);
      }
      out.index.push(id);
    }
  }
  return { ...out, w: out.w ?? null };
}
export class Model {
  constructor(name) {
    this.name = name;
    this.parts = [];
    this.random = seeded(name);
    this.matrix = new THREE.Matrix4();
  }
  /** `fn` works around another place: moved, turned, scaled. */
  at(place, turn, fn, scale = 1) {
    const before = this.matrix, r = Array.isArray(turn) ? turn : [0, turn, 0];
    this.matrix = before.clone().multiply(new THREE.Matrix4().compose(V(...place), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), typeof scale === 'number' ? V(scale, scale, scale) : V(...scale)));
    fn(this);
    this.matrix = before;
    return this;
  }
  /** Adds a shape. `keep`: small round things that must stay round when the model is made lighter (not in its copy from afar). `vary`: how much this piece differs from its brothers. `paint(p, n, c)` can change the colour of each point, in the model's own space. `glow`: how much each point shines, kept in the alpha of the colours (0 to 2). */
  put(g, color = '#ffffff', { mat = 'matte', vary = 0.07, paint, ao = 1, dirt = 1, glow, keep = false, tex } = {}) {
    if (Array.isArray(g)) { for (const one of g) this.put(one, color, { mat, vary, paint, ao, dirt, glow, keep, tex }); return this; }
    const uv = mat === 'fronds' ? g.attributes.uv.array : null;
    if (this.mats) [mat, glow = 0] = [this.mats[mat] ?? mat, glow ?? (mat === 'lamp' ? 0.95 : 0)].flat();
    const base = rgb(color), k = 1 + (this.random() - 0.5) * 2 * vary, warm = 1 + (this.random() - 0.5) * vary * 0.7, p = g.attributes.position, n = g.attributes.normal, own = g.attributes.color;
    base.r *= k * warm; base.g *= k; base.b *= k / warm;
    const c = new Float32Array(p.count * 3), w = glow === undefined ? null : new Float32Array(p.count), one = rgb('#fff'), v = V(), m = V();
    for (let i = 0; i < p.count; i++) {
      one.copy(base);
      if (own) one.multiply(m.fromBufferAttribute(own, i) && { r: m.x, g: m.y, b: m.z });
      if (paint) paint(v.fromBufferAttribute(p, i), m.fromBufferAttribute(n, i), one);
      c.set([one.r, one.g, one.b], i * 3);
      if (w) w[i] = typeof glow === 'function' ? glow(v.fromBufferAttribute(p, i), one) : glow;
    }
    const flip = this.matrix.determinant() < 0, index = g.index ? [...g.index.array] : Array.from({ length: p.count }, (_, i) => i);
    if (flip) for (let i = 0; i < index.length; i += 3) [index[i + 1], index[i + 2]] = [index[i + 2], index[i + 1]];
    const at = p.clone().applyMatrix4(this.matrix), facing = n.clone().applyNormalMatrix(new THREE.Matrix3().getNormalMatrix(this.matrix));
    let part = { at: at.array, n: facing.array, c, w, index };
    if (this.fine && !uv) {
      g.computeBoundingBox();
      const e = this.matrix.elements, scale = [0, 4, 8].map((o) => Math.hypot(e[o], e[o + 1], e[o + 2])), size = g.boundingBox.getSize(V()).toArray().map((v, i) => v * scale[i]);
      part = lay(part, { at: p.array }, scale, tex ?? matterOf(mat, color, Math.max(...size)), this.parts.length, size.indexOf(Math.max(...size)), mat === 'roof');
    }
    this.parts.push({ ...part, uv, mat, ao, dirt, keep });
    return this;
  }
  /** Shadow in the corners, dust near the ground, small stains; then one mesh for each material. */
  finish({ ground = 0, dark = 0.36, rays = 110, dirt = 0.16, reach = 0.35, names = {}, bury = false } = {}) {
    const shade = occlusion(this.parts, ground, rays), out = new Map();
    let o = 0;
    for (const { at, n, c, w, m: lie, uv, index, mat, ao, dirt: soil, keep } of this.parts) {
      let m = out.get(mat);
      if (!m) out.set(mat, m = { at: [], n: [], c: [], lock: [], index: [], seen: new Map(), ...(w ? { w: [] } : {}), ...(uv ? { uv: [] } : {}), ...(this.fine ? { m: [] } : {}) });
      const map = [];
      for (let i = 0; i < at.length; i += 3, o++) {
        const [x, y, z] = [at[i], at[i + 1], at[i + 2]];
        const open = lerp(1, dark + (1 - dark) * Math.pow(shade[o], 0.85), ao), s = (0.95 + 0.10 * noise(x * 5 + 7, y * 5, z * 5)) * (1 - soil * dirt * (1 - smoothstep(y - ground, 0, reach)) * (0.5 + noise(x * 9, y * 9 + 3, z * 9)));
        // In the shade the colour turns warm, not grey.
        const v = [c[i] * s * open, c[i + 1] * s * Math.pow(open, 1.05), c[i + 2] * s * Math.pow(open, 1.08)].map((k) => clamp(k, 0, 1));
        const key = [x, y, z].map((k) => Math.round(k * 4096)).join() + '|' + [n[i], n[i + 1], n[i + 2]].map((k) => Math.round(k * 60)).join() + '|' + v.map((k) => Math.round(k * 400)).join() + (w ? `|${Math.round(w[i / 3] * 60)}` : '') + (uv ? `|${o}` : '') + (lie ? `|${lie.slice(i, i + 3).map((k) => Math.round(k * 200)).join()}` : '');
        let id = m.seen.get(key);
        if (id === undefined) {
          m.seen.set(key, id = m.at.length / 3);
          m.at.push(x, y, z); m.n.push(n[i], n[i + 1], n[i + 2]); m.c.push(...v); m.lock.push(keep ? 1 : 0);
          m.w?.push(w[i / 3]);
          m.m?.push(...(lie ? lie.slice(i, i + 3) : [0, 0, 0]));
          m.uv?.push(uv[i / 3 * 2], uv[i / 3 * 2 + 1]);
        }
        map.push(id);
      }
      for (let i = 0; i < index.length; i += 3) {
        const [a, b, d] = [map[index[i]], map[index[i + 1]], map[index[i + 2]]];
        // What is under the ground is never seen.
        if (bury && Math.max(m.at[a * 3 + 1], m.at[b * 3 + 1], m.at[d * 3 + 1]) < -0.012) continue;
        if (a !== b && b !== d && a !== d) m.index.push(a, b, d);
      }
    }
    return [...out].map(([mat, { at, n, c, w, uv, m, lock, index }]) => ({ name: names[mat] ?? mat, look: MATERIALS[mat] ?? MATERIALS.matte, at, n, c, w, uv, m, lock: lock.includes(1) ? Uint8Array.from(lock) : null, index }));
  }
}
/** How much of the sky each point sees: the model is drawn from many sides, a point behind something is in the shade. */
function occlusion(parts, ground, rays) {
  const size = 320, count = parts.reduce((s, p) => s + p.at.length / 3, 0), open = new Float32Array(count), all = new Float32Array(count), depth = new Float32Array(size * size);
  let r = 0, lo = V(9e9, 9e9, 9e9), hi = lo.clone().negate();
  for (const { at } of parts) for (let i = 0; i < at.length; i += 3) { lo.min(V(at[i], at[i + 1], at[i + 2])); hi.max(V(at[i], at[i + 1], at[i + 2])); }
  const mid = lo.clone().add(hi).multiplyScalar(0.5);
  r = lo.distanceTo(hi) / 2 * 1.02;
  const bias = Math.max(0.012, r * 0.009), px = size / (2 * r);
  for (let k = 0; k < rays; k++) {
    // Mostly from above, a little from below: the light that comes back from the ground.
    const y = 1 - (k + 0.5) / rays * 1.35, a = k * 2.399963, s = Math.sqrt(Math.max(0, 1 - y * y)), d = V(Math.cos(a) * s, y, Math.sin(a) * s), side = V(0, 1, 0).cross(d);
    if (side.lengthSq() < 1e-4) side.set(1, 0, 0);
    side.normalize();
    const top = d.clone().cross(side), weight = y > 0 ? 1 : 0.45;
    depth.fill(-9e9);
    const screens = parts.map(({ at }) => {
      const q = new Float32Array(at.length);
      for (let i = 0; i < at.length; i += 3) {
        const [x, h, z] = [at[i] - mid.x, at[i + 1] - mid.y, at[i + 2] - mid.z];
        q[i] = (x * side.x + h * side.y + z * side.z + r) * px;
        q[i + 1] = (x * top.x + h * top.y + z * top.z + r) * px;
        q[i + 2] = x * d.x + h * d.y + z * d.z;
      }
      return q;
    });
    parts.forEach(({ index }, w) => {
      const q = screens[w];
      for (let i = 0; i < index.length; i += 3) {
        const A = index[i] * 3, B = index[i + 1] * 3, C = index[i + 2] * 3, ax = q[A], ay = q[A + 1], bx = q[B], by = q[B + 1], cx = q[C], cy = q[C + 1], area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
        if (Math.abs(area) < 1e-9) continue;
        const x0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - 0.5)), x1 = Math.min(size - 1, Math.floor(Math.max(ax, bx, cx) - 0.5)), y0 = Math.max(0, Math.ceil(Math.min(ay, by, cy) - 0.5)), y1 = Math.min(size - 1, Math.floor(Math.max(ay, by, cy) - 0.5));
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
          const u = ((x + 0.5 - ax) * (cy - ay) - (cx - ax) * (y + 0.5 - ay)) / area, v = ((bx - ax) * (y + 0.5 - ay) - (x + 0.5 - ax) * (by - ay)) / area;
          if (u < 0 || v < 0 || u + v > 1) continue;
          const z = q[A + 2] + u * (q[B + 2] - q[A + 2]) + v * (q[C + 2] - q[A + 2]), at = y * size + x;
          if (z > depth[at]) depth[at] = z;
        }
      }
    });
    let o = 0;
    parts.forEach(({ at, n }, w) => {
      const q = screens[w];
      for (let i = 0; i < at.length; i += 3, o++) {
        const c = n[i] * d.x + n[i + 1] * d.y + n[i + 2] * d.z;
        if (c <= 0.02) continue;
        const f = c * weight;
        all[o] += f;
        if (y < 0 && at[i + 1] - ground < 0.02) continue;
        // Looked at a little off its own skin.
        const x = clamp(Math.floor(q[i] + (n[i] * side.x + n[i + 1] * side.y + n[i + 2] * side.z) * bias * px), 0, size - 1), h = clamp(Math.floor(q[i + 1] + (n[i] * top.x + n[i + 1] * top.y + n[i + 2] * top.z) * bias * px), 0, size - 1);
        if (depth[h * size + x] <= q[i + 2] + bias * (1.6 + 1.2 / Math.max(c, 0.3))) open[o] += f;
      }
    });
  }
  return open.map((v, i) => (all[i] ? v / all[i] : 1));
}
