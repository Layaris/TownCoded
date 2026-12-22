import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { seeded } from '@towncoded/shared';

/**
 * The small things of the themed rings, modelled in code: grass, ferns, stones, shells, icicles. The big ones are models
 * (ringModels.ts), sculpted by scripts/places/rings.mjs.
 * A shape is a plain list of painted triangles, feet at y = 0 and front along +z; a whole ring is then poured into one
 * mesh (see RingThemes.tsx). Per vertex: colour, `glow` (up to 1: lit at night; 1 to 2: always burning) and `sway`.
 */

type V3 = readonly [number, number, number];
const TAU = Math.PI * 2;

export class Clay {
  at: number[] = [];
  normal: number[] = [];
  color: number[] = [];
  /** Glow and sway. */
  fx: number[] = [];
  index: number[] = [];
  get triangles() {
    return this.index.length / 3;
  }
}

interface Paint {
  c: string;
  /** Colour at the bottom. */
  low?: string;
  glow?: number;
  /** Glow at the bottom, when it fades upwards. */
  glowLow?: number;
  /** How much the wind moves it: grows with the height. */
  sway?: number;
  at?: V3;
  turn?: V3;
  size?: V3 | number;
  /** Cut faces instead of a smooth skin. */
  flat?: boolean;
  /** Last word on the colour of a vertex. */
  tint?: (color: THREE.Color, x: number, y: number, z: number, ny: number) => number | void;
  /** It hangs over the edge of the land. */
  hangs?: boolean;
}

const pose = new THREE.Object3D();
const v = new THREE.Vector3(), n = new THREE.Vector3();
const top = new THREE.Color(), foot = new THREE.Color(), dye = new THREE.Color();
const turned = new THREE.Matrix3();

function add(clay: Clay, source: THREE.BufferGeometry, paint: Paint) {
  const { c, low = c, glow = 0, glowLow = glow, sway = 0, at = [0, 0, 0], turn = [0, 0, 0], size = 1, flat, tint, hangs } = paint;
  let g = source;
  if (flat) {
    g = g.index ? g.toNonIndexed() : g;
    g.computeVertexNormals();
  }
  pose.position.set(at[0], at[1], at[2]);
  pose.rotation.set(turn[0], turn[1], turn[2]);
  if (typeof size === 'number') pose.scale.setScalar(size);
  else pose.scale.set(size[0], size[1], size[2]);
  pose.updateMatrix();
  turned.getNormalMatrix(pose.matrix);
  const p = g.attributes.position!, m = g.attributes.normal!;
  let y0 = Infinity, y1 = -Infinity;
  for (let i = 0; i < p.count; i++) [y0, y1] = [Math.min(y0, p.getY(i)), Math.max(y1, p.getY(i))];
  top.set(c);
  foot.set(low);
  const first = clay.at.length / 3;
  for (let i = 0; i < p.count; i++) {
    const h = (p.getY(i) - y0) / (y1 - y0 || 1);
    v.fromBufferAttribute(p, i).applyMatrix4(pose.matrix);
    n.fromBufferAttribute(m, i).applyMatrix3(turned).normalize();
    dye.copy(foot).lerp(top, h);
    let shine = glowLow + (glow - glowLow) * h;
    const own = tint?.(dye, v.x, v.y, v.z, n.y);
    if (typeof own === 'number') shine = own;
    // A little darker where it looks down: a hand-painted shade.
    const k = shine > 1 ? 1 : 0.84 + 0.16 * n.y;
    clay.at.push(v.x, v.y, v.z);
    clay.normal.push(n.x, n.y, n.z);
    clay.color.push(dye.r * k, dye.g * k, dye.b * k);
    clay.fx.push(shine, sway * Math.max(0, v.y) ** 1.6);
  }
  // What is under the ground is never seen: the buried half of a stone is not drawn.
  const under = (i: number) => !hangs && clay.at[(first + i) * 3 + 1]! < -0.012;
  for (let i = 0, many = g.index?.count ?? p.count; i < many; i += 3) {
    const [a, b, d] = g.index ? [g.index.getX(i), g.index.getX(i + 1), g.index.getX(i + 2)] : [i, i + 1, i + 2];
    if (!under(a) || !under(b) || !under(d)) clay.index.push(first + a, first + b, first + d);
  }
  g.dispose();
}

// ---------------------------------------------------------------------------
// Tools

const rod = (r1: number, r0: number, h: number, sides = 6, open = false) => new THREE.CylinderGeometry(r1, r0, h, sides, 1, open).translate(0, h / 2, 0);

/** A stone, a mound, a cushion of leaves: a ball with a wavy skin. */
function lump(r: number, random: () => number, rough = 0.18, detail = 1) {
  let g: THREE.BufferGeometry = new THREE.IcosahedronGeometry(r, detail);
  g.deleteAttribute('uv');
  g.deleteAttribute('normal');
  g = mergeVertices(g, 1e-4);
  const waves = Array.from({ length: 4 }, () => [random() * 4 - 2, random() * 4 - 2, random() * 4 - 2, random() * TAU] as const);
  const p = g.attributes.position!;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    let k = 1;
    for (const [x, y, z, t] of waves) k += (Math.sin((v.x * x + v.y * y + v.z * z) / r + t) * rough) / 2;
    p.setXYZ(i, v.x * k, v.y * k, v.z * k);
  }
  g.computeVertexNormals();
  return g;
}

interface Leaf {
  /** Where it is tied, where it points, how wide. */
  from: V3;
  to: V3;
  wide: number;
  /** Bends the middle up or down. */
  fold?: number;
}
/** Leaves as folded diamonds. Their light comes mostly from above, so a crown reads as one soft mass. */
function leaves(list: Leaf[]) {
  const at: number[] = [], normal: number[] = [], index: number[] = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), side = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  for (const { from, to, wide, fold = 0.25 } of list) {
    a.set(...from);
    b.set(...to);
    side.copy(b).sub(a).cross(up).normalize().multiplyScalar(wide / 2);
    if (side.lengthSq() < 1e-6) side.set(wide / 2, 0, 0);
    const i = at.length / 3;
    const mx = a.x + (b.x - a.x) * 0.42, my = a.y + (b.y - a.y) * 0.42, mz = a.z + (b.z - a.z) * 0.42;
    at.push(a.x, a.y, a.z, mx + side.x, my - wide * fold, mz + side.z, b.x, b.y, b.z, mx - side.x, my - wide * fold, mz - side.z);
    n.copy(b).sub(a).normalize();
    const nx = n.x * 0.35, nz = n.z * 0.35;
    for (const s of [0, 0.5, 0, -0.5]) {
      n.set(nx + (side.x / wide) * s, 0.85, nz + (side.z / wide) * s).normalize();
      normal.push(n.x, n.y, n.z);
    }
    index.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setIndex(index);
  return g;
}

/** Blades from the ground: grass, ferns, dune grass. */
function tuft(clay: Clay, random: () => number, x: number, z: number, count: number, tall: number, c: string, low: string, wide = 0.07, spread = 0.7) {
  add(clay, leaves(Array.from({ length: count }, (_, i) => {
    const a = (i / count) * TAU + random(), h = tall * (0.65 + random() * 0.5), out = h * spread * (0.5 + random() * 0.6);
    return { from: [x + Math.cos(a) * 0.03, 0, z + Math.sin(a) * 0.03], to: [x + Math.cos(a) * out, h, z + Math.sin(a) * out], wide, fold: -0.2 };
  })), { c, low, sway: 0.1 });
}

const stone = (clay: Clay, random: () => number, x: number, z: number, r: number, c: string, low: string, squash = 0.7, extra: Partial<Paint> = {}) =>
  add(clay, lump(r, random, 0.3), { c, low, at: [x, r * squash * 0.45, z], turn: [0, random() * TAU, 0], size: [1, squash, 1], ...extra });

const mossy = (color: THREE.Color, _x: number, _y: number, _z: number, up: number) => void color.lerp(dyes.moss, THREE.MathUtils.smoothstep(up, 0.35, 0.9) * 0.85);
const dyes = { moss: new THREE.Color('#5f8f35') };

const RAW: Record<Trim, (clay: Clay, random: () => number, lite: boolean) => void> = {
  fern(clay, random, lite) {
    tuft(clay, random, 0, 0, lite ? 5 : 9, 0.4, '#94c04e', '#3b6b30', 0.12, 1.15);
  },
  mossStone(clay, random) {
    stone(clay, random, 0, 0, 0.3, '#a0a89d', '#57635b', 0.62, { tint: mossy });
    stone(clay, random, 0.3, 0.12, 0.15, '#9aa398', '#57635b', 0.6, { tint: mossy });
  },
  drift(clay, random) {
    add(clay, lump(0.6, random, 0.24), { c: '#f7fbff', low: '#b4cce8', size: [1.25, 0.34, 0.8] });
  },
  icicles(clay, random) {
    for (let i = 0; i < 4; i++) {
      const h = 0.4 + random() * 0.75;
      add(clay, rod(0.07, 0, h, 5), { c: '#eefaff', low: '#79bfec', glow: 0.12, glowLow: 0.35, hangs: true, at: [(i - 1.5) * 0.2 + (random() - 0.5) * 0.1, -h - 0.1, (random() - 0.5) * 0.12] });
    }
  },
  cinder(clay, random) {
    for (let i = 0; i < 3; i++) stone(clay, random, (i - 1) * 0.27, random() * 0.3, 0.11 + random() * 0.16, '#64575f', '#211c25', 0.8, { flat: true });
  },
  redGrass(clay, random, lite) {
    tuft(clay, random, 0, 0, lite ? 5 : 9, 0.42, '#f08a45', '#7a2a2c', 0.055, 0.65);
  },
  duneGrass(clay, random, lite) {
    tuft(clay, random, 0, 0, lite ? 6 : 11, 0.5, '#d9dc8c', '#7f9a55', 0.045, 0.55);
  },
  shells(clay, random) {
    shell(clay, 0, 0, random() * 6);
    shell(clay, 0.28, 0.16, random() * 6, 0.7);
    star(clay, -0.3, 0.12, random() * 2, random() > 0.5 ? '#ff8a4a' : '#e85a7a');
  },
  beachStone(clay, random) {
    stone(clay, random, 0, 0, 0.24, '#d8cbb2', '#85796c', 0.62);
    stone(clay, random, 0.27, 0.1, 0.13, '#cbbda6', '#85796c', 0.6);
  },
};

function star(clay: Clay, x: number, z: number, turn: number, color: string) {
  const at = [0, 0.07, 0], index: number[] = [];
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU, r = i % 2 ? 0.055 : 0.16;
    at.push(Math.cos(a) * r, i % 2 ? 0.035 : 0.012, Math.sin(a) * r);
    index.push(0, 1 + ((i + 1) % 10), 1 + i);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  add(clay, g, { c: `#${new THREE.Color(color).lerp(new THREE.Color('#ffffff'), 0.25).getHexString()}`, low: color, at: [x, 0.02, z], turn: [0, turn, 0] });
}

function shell(clay: Clay, x: number, z: number, turn: number, size = 1) {
  // A fan of ribs.
  const at = [0, 0.02, 0.07], index: number[] = [], ribs = 9;
  for (let i = 0; i <= ribs; i++) {
    const a = Math.PI * (0.12 + (0.76 * i) / ribs);
    at.push(Math.cos(a) * 0.14, i % 2 ? 0.075 : 0.05, 0.05 - Math.sin(a) * 0.17);
    if (i) index.push(0, i, i + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  add(clay, g, { c: '#fff1e2', low: '#f2a98f', at: [x, 0, z], turn: [0, turn, 0], size });
}

/** Small things that only decorate: nobody bumps into them. */
export type Trim = 'fern' | 'mossStone' | 'drift' | 'icicles' | 'cinder' | 'redGrass' | 'duneGrass' | 'shells' | 'beachStone';

const made = new Map<string, Clay>();
/** One of a few versions of a shape. */
export function ringShape(kind: Trim, version: number, lite: boolean): Clay {
  const key = `${kind}:${version}:${Number(lite)}`;
  let clay = made.get(key);
  if (!clay) {
    clay = new Clay();
    RAW[kind](clay, seeded(`ring-shape:${kind}:${version}`), lite);
    made.set(key, clay);
  }
  return clay;
}

/** The outer edge of the two rings of land (measured on their models): one corner every `360 / length` degrees from `from`. */
export const RIMS = [
  { from: 3.75, at: [30.58, 30.7, 30.23, 30.26, 30.28, 30.38, 30.29, 30.09, 30.29, 29.94, 29.97, 29.74, 29.85, 30.31, 30.63, 30.74, 30.83, 31.02, 31.05, 30.93, 30.61, 30.48, 30.75, 30.69, 30.48, 30.62, 30.49, 30.08, 30.07, 29.7, 29.84, 29.9, 29.99, 30.35, 30.69, 30.61, 30.65, 30.75, 30.59, 30.48, 30.71, 30.78, 30.9, 31.05, 30.66, 30.71, 30.21, 30.06, 30.12, 30.04, 30.15, 30.29, 30.17, 30.42, 30.06, 30.1, 30.12, 30.17, 30.58, 30.48, 30.63, 31.1, 31.01, 30.78] },
  { from: 0, at: [43.74, 43.56, 43.36, 43.25, 43.24, 43.08, 43.33, 42.94, 43.17, 43.12, 43.1, 43.41, 43.08, 43.21, 43.15, 42.7, 42.6, 42.66, 42.73, 42.85, 43.17, 43.37, 43.24, 43.51, 43.66, 43.97, 43.6, 43.64, 43.53, 43.7, 43.75, 43.26, 43.65, 43.32, 43.52, 43.67, 43.37, 43.32, 43.41, 43.4, 43.33, 43.14, 43.01, 42.69, 42.69, 42.7, 42.86, 42.53, 42.62, 43.18, 43.26, 43.38, 43.58, 43.68, 43.48, 43.5, 43.26, 43.5, 43.18, 43.44, 43.45, 43.47, 43.67, 43.77, 43.71, 43.73, 43.67, 43.89, 43.7, 43.43, 43.16, 43.29, 43, 42.9, 42.66, 42.64, 42.67, 43.12, 43.23, 43.34, 43.25, 43.2, 42.95, 43.18, 43.18, 43.15, 43.07, 43.15, 43.24, 43.61, 43.69, 43.79, 43.79, 43.95, 44.02, 44.01] },
] as const;
export function rimAt(ring: number, angle: number): number {
  const { from, at } = RIMS[ring]!;
  const i = THREE.MathUtils.euclideanModulo((angle * 180) / Math.PI - from, 360) / (360 / at.length);
  const k = Math.floor(i) % at.length;
  return THREE.MathUtils.lerp(at[k]!, at[(k + 1) % at.length]!, i % 1);
}
