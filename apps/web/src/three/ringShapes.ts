import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { seeded, type RingPiece } from '@towncoded/shared';

/**
 * What grows and stands on the themed rings of land, modelled in code: groves, frosted firs, little volcanoes, palms...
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
const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
const lathe = (points: readonly (readonly [number, number])[], sides = 6) => new THREE.LatheGeometry(points.map((p) => new THREE.Vector2(...p)), sides);
const ball = (r: number, wide = 9, high = 6) => new THREE.SphereGeometry(r, wide, high);
const tube = (points: readonly V3[], r: number, sides = 5, steps = points.length * 2) =>
  new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), steps, r, sides);
const mixed = (a: string, b: string, t: number) => `#${new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString()}`;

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

const patchy = (color: THREE.Color, x: number, y: number, z: number, up: number) => void color.lerp(dyes.moss, THREE.MathUtils.smoothstep(up, 0.35, 0.9) * Math.max(0, Math.sin(x * 9 + y * 5) * Math.cos(z * 8 - y * 3)) * 0.9);
const mossy = (color: THREE.Color, _x: number, _y: number, _z: number, up: number) => void color.lerp(dyes.moss, THREE.MathUtils.smoothstep(up, 0.35, 0.9) * 0.85);
const dyes = { moss: new THREE.Color('#5f8f35'), lava: new THREE.Color('#ff5a10'), hot: new THREE.Color('#ffb43c'), knot: new THREE.Color('#e6e7b4'), rust: new THREE.Color('#8d4a3c') };

// ---------------------------------------------------------------------------
// Bamboo

const CULMS = [['#b9d65c', '#6fa043'], ['#a0ca55', '#5c9444'], ['#d6d66a', '#a3a948'], ['#93c05e', '#568a49']] as const;

function culm(clay: Clay, random: () => number, x: number, z: number, height: number, leafy: number, sides: number) {
  const lean = Math.atan2(z, x) + (random() - 0.5) * 1.2, bend = height * (0.05 + random() * 0.11), r = 0.062 + random() * 0.034;
  const [c, low] = CULMS[Math.floor(random() * CULMS.length)]!;
  const spine = (h: number): V3 => [x + Math.cos(lean) * bend * (h / height) ** 2.2, h, z + Math.sin(lean) * bend * (h / height) ** 2.2];
  // Sections between the knots, each a little thinner, with a pale ring where they join.
  const knots = Math.max(4, Math.round(height / 0.62));
  const at: number[] = [], normal: number[] = [], index: number[] = [], pale: number[] = [];
  const ringAt = (h: number, thick: number, light: number) => {
    const [cx, cy, cz] = spine(h);
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * TAU;
      at.push(cx + Math.cos(a) * thick, cy, cz + Math.sin(a) * thick);
      normal.push(Math.cos(a), 0, Math.sin(a));
      pale.push(light);
    }
  };
  let rows = 0;
  for (let k = 0; k <= knots; k++) {
    const h = (k / knots) * height, thick = r * (1 - 0.62 * (k / knots));
    ringAt(Math.max(0, h - 0.025), thick, 0);
    ringAt(h + 0.012, thick * 1.24, 1);
    rows += 2;
  }
  for (let j = 0; j < rows - 1; j++) for (let i = 0; i < sides; i++) {
    const a = j * sides + i, b = j * sides + ((i + 1) % sides);
    index.push(a, a + sides, b, b, a + sides, b + sides);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setIndex(index);
  let i = 0;
  // At night the feet of the grove are lit from below, like the lanes of Arashiyama.
  add(clay, g, { c, low, sway: 0.0105, tint: (color, _x, y) => {
    if (pale[i++]) color.lerp(dyes.knot, 0.6);
    return 0.62 * Math.max(0, 1 - y / 3.1) ** 1.4;
  } });
  // Sprays of long leaves from the upper knots.
  const list: Leaf[] = [];
  for (let k = 0; k < leafy; k++) {
    const h = height * (0.42 + 0.58 * Math.sqrt((k + 0.5) / leafy));
    const [cx, cy, cz] = spine(h), a = k * 2.4 + random(), reach = 0.3 + random() * 0.36 * (1.3 - h / height);
    const tx = cx + Math.cos(a) * reach, ty = cy + 0.12 + random() * 0.12, tz = cz + Math.sin(a) * reach;
    for (let j = 0; j < 7; j++) {
      const b = a + (j - 3) * 0.44 + (random() - 0.5) * 0.4, long = 0.3 + random() * 0.24;
      const along = 0.35 + 0.65 * ((j * 3) % 7) / 6, base: V3 = [cx + (tx - cx) * along, cy + (ty - cy) * along, cz + (tz - cz) * along];
      list.push({ from: base, to: [base[0] + Math.cos(b) * long, base[1] - long * (0.28 + random() * 0.4), base[2] + Math.sin(b) * long], wide: 0.095 });
    }
  }
  add(clay, leaves(list), { c: mixed('#b6da5c', '#dfe07a', random() * 0.6), low: '#6fa648', sway: 0.013, glow: 0, glowLow: 0.1 });
}

const RAW: Partial<Record<RingPiece | Trim, (clay: Clay, random: () => number, lite: boolean, small: boolean) => void>> = {
  grove(clay, random, lite, small) {
    const count = lite ? (small ? 3 : 4) : small ? 5 : 7;
    add(clay, lump(1, random, 0.2), { c: '#6f9c3f', low: '#4d7d34', at: [0, -0.06, 0], size: [1.02, 0.24, 1.02] });
    for (let i = 0; i < count; i++) {
      const a = i * 2.4 + random() * 0.5, d = 0.86 * Math.sqrt((i + 0.3) / count);
      culm(clay, random, Math.cos(a) * d, Math.sin(a) * d, (small ? 3.4 : 4.3) + random() * (small ? 1.1 : 1.9), lite || small ? 4 : 5, lite ? 4 : small ? 4 : 5);
    }
    // Young shoots, still in their husk.
    for (let i = 0; i < (lite ? 1 : 3); i++) {
      const a = random() * TAU, h = 0.34 + random() * 0.4;
      add(clay, rod(0.008, 0.075, h, 5), { c: '#b8b45c', low: '#7a5a38', at: [Math.cos(a) * 0.93, 0.06, Math.sin(a) * 0.93], turn: [Math.sin(a) * 0.12, 0, -Math.cos(a) * 0.12] });
    }
    stone(clay, random, 0.72, 0.66, 0.26, '#a3aaa0', '#5f6b62', 0.7, { tint: mossy });
    if (!lite) tuft(clay, random, -0.74, 0.7, 8, 0.4, '#8dbb4c', '#3f7032', 0.09, 1);
  },

  basin(clay, random, lite, small) {
    const rock = (x: number, z: number, r: number, squash = 0.7) => stone(clay, random, x, z, r, '#a6ada3', '#5a655e', squash, { tint: mossy });
    // The stone bowl; its water is drawn with the pools.
    add(clay, lathe([[0.32, 0], [0.42, 0.18], [0.44, 0.4], [0.4, 0.46], [0.31, 0.45], [0.26, 0.36], [0, 0.34]], lite ? 7 : 11), { c: '#b3b9ae', low: '#6b756d', at: [0, 0, 0.16], tint: (color, _x, y, _z, up) => void (y < 0.3 && mossy(color, 0, 0, 0, up + 0.35)) });
    rock(-0.62, 0.3, 0.27);
    rock(0.6, 0.42, 0.21);
    rock(0.72, -0.2, 0.33, 0.9);
    rock(-0.45, 0.72, 0.17, 0.5);
    // Deer scarer: a bamboo spout that fills and knocks on the stone.
    for (const s of [-1, 1]) add(clay, rod(0.028, 0.032, 0.86, 5), { c: '#8f9f4a', low: '#5d6f36', at: [0.52 + s * 0.09, 0, -0.32] });
    add(clay, rod(0.055, 0.06, 0.95, 7), { c: '#c5cf6d', low: '#8fa648', at: [0.62, 0.42, -0.66], turn: [1.12, -0.35, 0] });
    add(clay, rod(0.036, 0.04, 0.95, 6), { c: '#b7c35c', low: '#6f8a3d', at: [-0.42, 0, -0.42] });
    add(clay, rod(0.034, 0.034, 0.62, 6), { c: '#cdd57a', at: [-0.46, 0.86, -0.5], turn: [1.35, 0.6, 0] });
    // A low fence of split bamboo behind it.
    const posts = lite ? 6 : small ? 9 : 12;
    for (let i = 0; i < posts; i++) {
      const x = -0.92 + (i / (posts - 1)) * 1.84;
      add(clay, rod(0.032, 0.034, 0.84 + (i % 3) * 0.05, 4), { c: i % 2 ? '#cfc873' : '#b9b45f', low: '#7c7440', at: [x, 0, -0.76 - Math.abs(x) * 0.06] });
    }
    for (const y of [0.28, 0.66]) add(clay, box(1.96, 0.05, 0.05), { c: '#6d5a34', at: [0, y, -0.73] });
    if (!lite) for (const [x, z] of [[-0.8, 0], [0.3, 0.76], [0.95, 0.2]] as const) tuft(clay, random, x, z, 9, 0.36, '#86b44a', '#3c6b31', 0.1, 1.1);
  },

  stoneLamp(clay, random, lite) {
    const s = 6;
    add(clay, lathe([[0.27, 0], [0.28, 0.08], [0.17, 0.16], [0.095, 0.22], [0.085, 0.52], [0.1, 0.6], [0.23, 0.68], [0.24, 0.74], [0, 0.745]], s), { c: '#bcc2b5', low: '#838d84', flat: true, tint: patchy });
    add(clay, rod(0.125, 0.125, 0.2, s), { c: '#ffd48a', low: '#ff9d4a', glow: 0.95, at: [0, 0.745, 0] });
    if (!lite) for (let i = 0; i < s; i++) add(clay, box(0.035, 0.21, 0.035), { c: '#8d978e', at: [Math.sin((i / s) * TAU) * 0.13, 0.85, Math.cos((i / s) * TAU) * 0.13], turn: [0, (i / s) * TAU, 0] });
    add(clay, lathe([[0, 0.945], [0.31, 0.95], [0.34, 1.0], [0.18, 1.09], [0.07, 1.16], [0.085, 1.2], [0, 1.29]], s), { c: '#b7beb1', low: '#838d84', flat: true, tint: patchy });
    if (!lite) stone(clay, random, 0.27, 0.12, 0.1, '#8fae52', '#4d7a34', 0.6);
  },

  fern(clay, random, lite) {
    tuft(clay, random, 0, 0, lite ? 5 : 9, 0.4, '#94c04e', '#3b6b30', 0.12, 1.15);
  },
  mossStone(clay, random) {
    stone(clay, random, 0, 0, 0.3, '#a0a89d', '#57635b', 0.62, { tint: mossy });
    stone(clay, random, 0.3, 0.12, 0.15, '#9aa398', '#57635b', 0.6, { tint: mossy });
  },

  // -------------------------------------------------------------------------
  // Snow

  firs(clay, random, lite, small) {
    const trees: [number, number, number][] = small ? [[-0.2, 0, 2.5], [0.45, 0.3, 1.5]] : [[-0.32, -0.3, 3.4], [0.52, 0.02, 2.4], [-0.3, 0.6, 1.6]];
    for (const [x, z, h] of lite ? trees.slice(0, 2) : trees) fir(clay, random, x, z, h * (0.92 + random() * 0.2), lite);
    add(clay, lump(1, random, 0.18), { c: '#f3f8fd', low: '#bcd2ea', at: [0, -0.08, 0], size: [1.05, 0.24, 0.98] });
  },

  crystals(clay, random, lite, small) {
    const count = lite ? 5 : small ? 6 : 9;
    for (let i = 0; i < count; i++) {
      const a = i * 2.4 + random() * 0.6, d = i ? 0.24 + 0.42 * (i / count) : 0, h = (i ? 1.05 - d * 0.8 : 1.75) * (0.8 + random() * 0.45), r = 0.11 + h * 0.075;
      add(clay, lathe([[r * 0.72, -0.1], [r, h * 0.7], [0, h]], 6), {
        c: '#a5ecff', low: i % 3 ? '#1790e8' : '#6a6cf5', glow: 1.1, glowLow: 1.22, flat: true,
        at: [Math.cos(a) * d, 0, Math.sin(a) * d], turn: [Math.sin(a) * d * 0.85, random() * 2, -Math.cos(a) * d * 0.85],
      });
    }
    add(clay, lump(0.86, random, 0.2), { c: '#f3f8fd', low: '#b9d0ea', at: [0, -0.06, 0], size: [1, 0.26, 1] });
  },

  igloo(clay, random, lite) {
    const R = 1.06;
    // Blocks of snow over a darker dome, that shows in the joints.
    add(clay, new THREE.SphereGeometry(R * 0.965, 16, 6, 0, TAU, 0, Math.PI / 2), { c: '#a9c8e6', low: '#7fa8d2', glow: 0.1 });
    const rows = lite ? 4 : 5;
    for (let j = 0; j < rows; j++) {
      const p0 = (j / rows) * 1.42 + 0.02, p1 = ((j + 1) / rows) * 1.42 - 0.025, count = Math.max(5, Math.round((lite ? 11 : 15) * Math.cos((p0 + p1) / 2)));
      for (let i = 0; i < count; i++) {
        const a = ((i + (j % 2) / 2) / count) * TAU, half = (TAU / count) * 0.465;
        if (j < 2 && Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < 0.44) continue;
        add(clay, block(R, a - half, a + half, p0, p1), { c: mixed('#f7fbff', '#dcebf8', random()), low: '#d4e4f4' });
      }
    }
    add(clay, new THREE.SphereGeometry(R * 1.02, 8, 2, 0, TAU, 0, 0.22), { c: '#fbfdff', low: '#e6f0fa' });
    // The way in: a short arch, warm light inside.
    const arch = 7;
    for (let i = 0; i < arch; i++) {
      const a = ((i + 0.5) / arch) * Math.PI;
      add(clay, box(0.21, 0.15, 0.52), { c: '#f7fbff', low: '#d6e6f5', at: [Math.cos(a) * 0.43, Math.sin(a) * 0.52 + 0.04, R + 0.06], turn: [0, 0, a + Math.PI / 2] });
    }
    add(clay, new THREE.CircleGeometry(0.4, 12, 0, Math.PI), { c: '#ffd596', low: '#ff9a48', glow: 0.95, at: [0, 0.02, R + 0.02], size: [1, 1.2, 1] });
    for (const s of [-1, 1]) add(clay, lump(0.3, random, 0.2), { c: '#f5fafe', low: '#c0d6ec', at: [s * 0.78, 0, R - 0.02], size: [1, 0.5, 1] });
  },

  snowman(clay, random, lite) {
    const w = lite ? 9 : 13, h = lite ? 6 : 9;
    add(clay, ball(0.44, w, h), { c: '#fbfdff', low: '#bfd3ea', at: [0, 0.36, 0], size: [1, 0.92, 1] });
    add(clay, ball(0.3, w, h), { c: '#fbfdff', low: '#cfdff0', at: [0, 0.96, 0] });
    add(clay, new THREE.TorusGeometry(0.235, 0.068, 5, 14), { c: '#d2453e', at: [0, 0.76, 0], turn: [Math.PI / 2, 0, 0] });
    add(clay, box(0.13, 0.36, 0.06), { c: '#d2453e', low: '#a92f33', at: [0.17, 0.58, 0.33], turn: [-0.22, 0.4, 0.1] });
    add(clay, rod(0.0, 0.045, 0.26, 6), { c: '#ff9d3f', at: [0, 0.96, 0.27], turn: [Math.PI / 2, 0, 0] });
    for (const s of [-1, 1]) {
      add(clay, ball(0.034, 6, 5), { c: '#25303d', at: [s * 0.1, 1.05, 0.268] });
      add(clay, tube([[s * 0.36, 0.55, 0], [s * 0.62, 0.72, 0.04], [s * 0.74, 0.92, 0.02]], 0.022, 4, 3), { c: '#6b4a35' });
    }
    // A straw hat with snow on it.
    add(clay, lathe([[0.44, 0], [0.3, 0.1], [0, 0.34]], 12), { c: '#e6d3a0', low: '#c19a5b', at: [0, 1.13, -0.02], turn: [-0.12, 0, 0.06] });
    add(clay, lathe([[0.2, 0], [0.13, 0.09], [0, 0.17]], 9), { c: '#ffffff', low: '#e6f0fa', at: [0.01, 1.32, -0.04], turn: [-0.12, 0, 0.06] });
    stone(clay, random, 0.5, 0.2, 0.2, '#f5fafe', '#c0d6ec', 0.5);
  },

  snowLamp(clay, random, lite) {
    // A little hut of snow with a candle in it.
    const g = new THREE.SphereGeometry(0.34, lite ? 9 : 12, lite ? 5 : 7, 0, TAU, 0, Math.PI / 2);
    add(clay, g, { c: '#fbfdff', low: '#c5d8ee', size: [1, 1.3, 1], glow: 0.05, glowLow: 0.24 });
    add(clay, new THREE.CircleGeometry(0.155, 10), { c: '#ffe2a0', low: '#ff8f3a', glow: 1, at: [0, 0.19, 0.327], turn: [-0.14, 0, 0], size: [1, 1.15, 1] });
    if (!lite) add(clay, new THREE.TorusGeometry(0.16, 0.042, 5, 12), { c: '#ffffff', low: '#dbe8f6', at: [0, 0.19, 0.318], turn: [-0.14, 0, 0], size: [1, 1.15, 1] });
    add(clay, lump(0.2, random, 0.2, 0), { c: '#f7fbff', low: '#c9dbef', at: [0.29, 0, 0.12], size: [1, 0.5, 1] });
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

  // -------------------------------------------------------------------------
  // Volcano

  cone(clay, random, lite) {
    const sides = lite ? 18 : 36, R = 1.55, H = 2.15;
    // From the foot to the lip, then down into the crater.
    const outline: [number, number][] = lite
      ? [[1, 0], [0.72, 0.2], [0.5, 0.46], [0.36, 0.75], [0.29, 1], [0.2, 0.9]]
      : [[1, 0], [0.86, 0.08], [0.72, 0.19], [0.6, 0.32], [0.5, 0.46], [0.42, 0.61], [0.36, 0.76], [0.315, 0.9], [0.29, 1], [0.255, 1], [0.21, 0.9]];
    const streams = [0, 1, 2].map((k) => k * 2.1 + random() * 0.9), rows = outline.length, at: number[] = [], index: number[] = [];
    for (const [r, h] of outline) for (let i = 0; i < sides; i++) {
      const a = (i / sides) * TAU, gully = 1 + 0.075 * Math.sin(a * 7 + h * 3) * (1 - h * 0.7) + 0.05 * Math.sin(a * 3 + 1);
      at.push(Math.cos(a) * r * R * gully, h * H * (1 + 0.05 * h * Math.sin(a * 3 + 2)), Math.sin(a) * r * R * gully);
    }
    for (let j = 0; j < rows - 1; j++) for (let i = 0; i < sides; i++) {
      const a = j * sides + i, b = j * sides + ((i + 1) % sides);
      index.push(a, a + sides, b, b, a + sides, b + sides);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
    g.setIndex(index);
    g.computeVertexNormals();
    add(clay, g, { c: '#6b5960', low: '#3d343d', tint: (color, x, y, z) => {
      const a = Math.atan2(z, x), h = y / H;
      color.lerp(dyes.rust, Math.max(0, h - 0.55) * 1.6);
      let hot = 0;
      for (const [k, s] of streams.entries()) {
        const way = s + Math.sin(h * 4 + k * 2) * 0.2, off = Math.abs(Math.atan2(Math.sin(a - way), Math.cos(a - way)));
        hot = Math.max(hot, (1 - THREE.MathUtils.smoothstep(off, 0.05, 0.13 + h * 0.2)) * THREE.MathUtils.smoothstep(h, 0.02 + k * 0.14, 0.12 + k * 0.14));
      }
      if (hot < 0.05) return undefined;
      color.lerp(dyes.lava, hot);
      if (h > 0.55) color.lerp(dyes.hot, hot * (h - 0.55) * 0.9);
      return 1 + hot * 0.72;
    } });
    add(clay, new THREE.CircleGeometry(0.36, 14), { c: '#ff9a34', glow: 1.85, at: [0, H * 0.91, 0], turn: [-Math.PI / 2, 0, 0] });
    for (let i = 0; i < (lite ? 3 : 7); i++) {
      const a = random() * TAU, d = 1.25 + random() * 0.4;
      stone(clay, random, Math.cos(a) * d, Math.sin(a) * d, 0.12 + random() * 0.17, '#5a4d55', '#221d26', 0.8, { flat: true });
    }
  },

  columns(clay, random, lite, small) {
    // Hexagonal basalt, as the lava left it when it cooled.
    const span = lite || small ? 1 : 2, w = span === 2 ? 0.205 : 0.27;
    for (let q = -span; q <= span; q++) for (let r = Math.max(-span, -q - span); r <= Math.min(span, -q + span); r++) {
      const x = w * Math.sqrt(3) * (q + r / 2), z = w * 1.5 * r, d = Math.hypot(x, z + 0.25);
      const h = Math.max(0.1, (1.55 - d * 1.15) * (0.72 + random() * 0.5));
      add(clay, new THREE.CylinderGeometry(w * 0.955, w * 0.975, h, 6, 1).translate(0, h / 2, 0), {
        c: mixed('#6e6470', '#8b7f86', random()), low: '#2a2530', flat: true, at: [x, 0, z], tint: (color, _x, y) => {
          if (y < 0.02) { color.copy(dyes.lava); return 1.35; }
          return undefined;
        },
      });
    }
    add(clay, new THREE.CircleGeometry(span * w * 1.95, 12), { c: '#ff7a1e', glow: 1.5, at: [0, 0.02, 0], turn: [-Math.PI / 2, 0, 0] });
    if (!lite) for (let i = 0; i < 4; i++) {
      const a = random() * TAU;
      stone(clay, random, Math.cos(a) * 0.92, Math.sin(a) * 0.92, 0.12 + random() * 0.1, '#5f535c', '#252029', 0.8, { flat: true });
    }
  },

  maple(clay, random, lite, small) {
    const tall = small ? 0.92 : 1.12;
    const bark = { c: '#8d6656', low: '#5c4440' };
    add(clay, tube([[0, -0.05, 0], [0.05, 0.5, 0.03], [-0.06, 1.0, 0], [0.06, 1.55, 0.03]], 0.1, lite ? 5 : 7, 5), { ...bark, size: tall });
    const pads: [number, number, number, number][] = [[0, 2.2, 0, 0.72], [-0.68, 1.72, 0.14, 0.56], [0.7, 1.84, -0.1, 0.58], [0.12, 1.6, 0.66, 0.5], [-0.1, 1.86, -0.62, 0.54], [0.38, 2.5, 0.2, 0.42]];
    const shades = [['#ff8a3f', '#d23a30'], ['#f55a3c', '#b8283a'], ['#ffae4c', '#e0492f']] as const;
    for (const [i, [x, y, z, r]] of (lite ? pads.slice(0, 4) : pads).entries()) {
      const [c, low] = shades[i % 3]!, list: Leaf[] = [];
      add(clay, tube([[0, 1.15, 0], [x * 0.5, (y + 1.15) / 2 - 0.05, z * 0.5], [x, y, z]], 0.045, 4, 3), { ...bark, size: tall });
      add(clay, lump(r * 0.9, random, 0.22), { c, low, at: [x * tall, y * tall, z * tall], size: [tall, tall * 0.6, tall], sway: 0.007, glowLow: 0.12, glow: 0.04 });
      // Leaves all over the cushion, so it is not a ball.
      const many = lite ? (small ? 9 : 14) : small ? 24 : 52;
      for (let k = 0; k < many; k++) {
        const up = 1 - (1.72 * (k + 0.5)) / many, a = k * 2.4 + random() * 0.5, d = r * 0.88 * Math.sqrt(1 - up * up * 0.9), long = 0.17 + random() * 0.08;
        const from: V3 = [(x + Math.cos(a) * d) * tall, (y + up * r * 0.58) * tall, (z + Math.sin(a) * d) * tall];
        list.push({ from, to: [from[0] + Math.cos(a) * long * (1.1 - Math.abs(up) * 0.5), from[1] + up * 0.1 - 0.03, from[2] + Math.sin(a) * long * (1.1 - Math.abs(up) * 0.5)], wide: 0.17 });
      }
      add(clay, leaves(list), { c: mixed(c, '#ffd36a', 0.35), low: mixed(low, c, 0.35), sway: 0.008, glowLow: 0.12, glow: 0.04 });
    }
    for (const a of [0.4, 2.5, 4.4]) add(clay, rod(0.02, 0.07, 0.34, 4), { ...bark, at: [Math.cos(a) * 0.2, -0.03, Math.sin(a) * 0.2], turn: [-Math.sin(a) * 1.05, 0, Math.cos(a) * 1.05] });
  },

  hotSpring(clay, random, lite) {
    const count = lite ? 9 : 14;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * TAU + random() * 0.12, d = 1.36 + (random() - 0.5) * 0.1;
      // Open in front: one can walk in.
      if (Math.abs(Math.atan2(Math.sin(a - Math.PI / 2), Math.cos(a - Math.PI / 2))) < 0.42) continue;
      stone(clay, random, Math.cos(a) * d, Math.sin(a) * d * 0.94, 0.2 + random() * 0.13, '#8b7d80', '#2f2830', 0.85);
    }
    // Stepping stone, bucket, spout of bamboo, yuzu that float.
    add(clay, rod(0.3, 0.33, 0.07, 7), { c: '#93888a', low: '#4a4148', at: [0, 0, 1.33] });
    add(clay, rod(0.13, 0.11, 0.2, 8), { c: '#d9a868', low: '#a6743f', at: [0.72, 0.05, 1.2] });
    add(clay, new THREE.TorusGeometry(0.128, 0.013, 4, 10), { c: '#7c5230', at: [0.72, 0.2, 1.2], turn: [Math.PI / 2, 0, 0] });
    add(clay, rod(0.05, 0.055, 0.8, 6), { c: '#b0b45c', low: '#6d7a3d', at: [-0.5, 0, -1.4] });
    add(clay, rod(0.045, 0.045, 0.75, 6), { c: '#c8cb72', at: [-0.54, 0.72, -1.5], turn: [1.3, 0.35, 0] });
    for (const [x, z] of [[0.3, 0.1], [-0.35, 0.5], [0.05, -0.45]] as const) {
      add(clay, ball(0.085, 7, 5), { c: '#ffd24d', low: '#f0a020', at: [x, 0.07, z] });
      if (!lite) add(clay, ball(0.02, 4, 3), { c: '#4f7d32', at: [x, 0.15, z] });
    }
  },

  brazier(clay, _random, lite, small) {
    for (const a of [0.5, 2.6, 4.7]) add(clay, rod(0.018, 0.022, 0.98, 4), { c: '#4b434c', low: '#231f27', at: [Math.cos(a) * 0.25, 0, Math.sin(a) * 0.25], turn: [Math.sin(a) * -0.2, 0, Math.cos(a) * 0.2] });
    const basket = lite || small ? 6 : 9;
    for (let i = 0; i < basket; i++) {
      const a = (i / basket) * TAU;
      add(clay, box(0.022, 0.28, 0.022), { c: '#3d3640', at: [Math.cos(a) * 0.17, 0.92, Math.sin(a) * 0.17], turn: [Math.sin(a) * 0.3, 0, -Math.cos(a) * 0.3] });
    }
    add(clay, new THREE.TorusGeometry(0.212, 0.018, 4, basket * 2), { c: '#574d57', at: [0, 1.05, 0], turn: [Math.PI / 2, 0, 0] });
    add(clay, ball(0.15, 7, 4), { c: '#ff8a2a', low: '#a02810', glow: 1.5, at: [0, 0.93, 0], size: [1, 0.6, 1] });
    for (const [x, z, h] of [[0, 0, 0.52], [0.07, 0.04, 0.34], [-0.06, -0.05, 0.38]] as const)
      add(clay, lathe([[0.02, 0], [0.095, h * 0.22], [0.06, h * 0.58], [0, h]], 6), { c: '#ff5a10', low: '#ffb03a', glow: 1.55, glowLow: 1.75, sway: 0.055, at: [x, 0.95, z] });
  },

  cinder(clay, random) {
    for (let i = 0; i < 3; i++) stone(clay, random, (i - 1) * 0.27, random() * 0.3, 0.11 + random() * 0.16, '#64575f', '#211c25', 0.8, { flat: true });
  },
  redGrass(clay, random, lite) {
    tuft(clay, random, 0, 0, lite ? 5 : 9, 0.42, '#f08a45', '#7a2a2c', 0.055, 0.65);
  },

  // -------------------------------------------------------------------------
  // Sea

  palms(clay, random, lite, small) {
    palm(clay, random, -0.2, 0.05, small ? 2.6 : 3.5, random() * TAU, lite);
    if (!small) palm(clay, random, 0.3, -0.15, 2.5, random() * TAU, lite);
    stone(clay, random, 0.42, 0.42, 0.24, '#d9c9ab', '#93836d', 0.7);
    tuft(clay, random, -0.5, 0.42, lite ? 5 : 9, 0.5, '#c6d07a', '#6f8f4a', 0.05, 0.6);
    add(clay, ball(0.1, 7, 5), { c: '#8a5a35', low: '#5f3b25', at: [0.1, 0.08, 0.62] });
  },

  lagoon(clay, random, lite) {
    // A vermilion torii with its feet in the water.
    const red = { c: '#e8452c', low: '#c4301f' }, sides = lite ? 7 : 10;
    for (const s of [-1, 1]) {
      add(clay, rod(0.1, 0.125, 2.05, sides), { ...red, at: [s * 0.82, 0, 0], turn: [0, 0, s * 0.035] });
      add(clay, rod(0.155, 0.17, 0.3, sides), { c: '#33303a', low: '#1f1d26', at: [s * 0.83, 0, 0] });
    }
    add(clay, box(2.1, 0.13, 0.13), { ...red, at: [0, 1.55, 0] });
    add(clay, box(0.2, 0.32, 0.09), { c: '#f0c25e', low: '#c8923c', glow: 0.25, at: [0, 1.77, 0.03] });
    add(clay, beam(2.55, 0.17, 0.2, 0.13, lite ? 6 : 10), { ...red, at: [0, 2.0, 0] });
    add(clay, beam(2.75, 0.1, 0.27, 0.15, lite ? 6 : 10), { c: '#3a3540', low: '#26222c', at: [0, 2.16, 0] });
    // Two paper lanterns, and the rocks of the shore.
    for (const s of [-1, 1]) {
      add(clay, rod(0.008, 0.008, 0.2, 3), { c: '#3a3540', at: [s * 0.52, 1.3, 0] });
      add(clay, lathe([[0.05, 0], [0.12, 0.07], [0.12, 0.2], [0.05, 0.27]], 8), { c: '#ffdf9c', low: '#ffb257', glow: 0.95, sway: 0.012, at: [s * 0.52, 1.05, 0] });
    }
    for (let i = 0; i < (lite ? 4 : 7); i++) {
      const a = i * 0.95 + random() * 0.4 + 2.4, r = 0.17 + random() * 0.17;
      stone(clay, random, Math.cos(a) * 1.52, Math.sin(a) * 1.36, r, '#c9bca6', '#6d6660', 0.72);
    }
    coral(clay, random, -1.15, -0.72, '#ff5a72', 0.5, lite);
    coral(clay, random, 1.2, -0.6, '#ff8a34', 0.42, lite);
  },

  boat(clay, random, lite) {
    // A small fishing boat pulled on the sand, its sail half full of wind.
    const steps = lite ? 6 : 9, ribs = 6, at: number[] = [], index: number[] = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps, x = (t - 0.5) * 2.1, w = 0.36 * Math.sin(Math.PI * Math.min(1, t * 0.86 + 0.14)) ** 0.62, rise = 0.32 * Math.abs(t - 0.42) ** 2 * 3.4;
      for (let j = 0; j <= ribs; j++) {
        const a = (j / ribs) * Math.PI;
        at.push(x, 0.42 + rise - Math.sin(a) ** 0.72 * (0.38 + rise * 0.35), -Math.cos(a) * w);
      }
    }
    for (let i = 0; i < steps; i++) for (let j = 0; j < ribs; j++) {
      const p = i * (ribs + 1) + j;
      index.push(p, p + ribs + 1, p + 1, p + 1, p + ribs + 1, p + ribs + 2);
    }
    const hull = new THREE.BufferGeometry();
    hull.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
    hull.setIndex(index);
    hull.computeVertexNormals();
    const tilt: V3 = [0.09, 1.0, 0.02];
    add(clay, hull, { c: '#e3ac6c', low: '#b0764a', turn: tilt });
    // A painted board along the sides.
    for (const s of [0, ribs]) add(clay, tube(Array.from({ length: steps + 1 }, (_, i): V3 => [at[(i * (ribs + 1) + s) * 3]!, at[(i * (ribs + 1) + s) * 3 + 1]! - 0.015, at[(i * (ribs + 1) + s) * 3 + 2]!]), 0.045, 4, steps), { c: '#3f8fb5', low: '#2b6d92', turn: tilt });
    const on = (x: number, y: number, z: number): V3 => {
      v.set(x, y, z).applyEuler(new THREE.Euler(...tilt));
      return [v.x, v.y, v.z];
    };
    for (const x of [-0.5, 0.1, 0.55]) add(clay, box(0.13, 0.04, 0.64), { c: '#c68f56', at: on(x, 0.36, 0), turn: tilt });
    add(clay, rod(0.022, 0.034, 1.95, 6), { c: '#c08d58', low: '#9a6e44', at: on(0.18, 0.1, 0), turn: tilt });
    add(clay, rod(0.02, 0.02, 1.2, 5).translate(0, -0.6, 0).rotateX(Math.PI / 2), { c: '#a8743f', at: on(0.2, 1.85, 0), turn: tilt });
    const sail = new THREE.PlaneGeometry(1.08, 1.2, lite ? 3 : 6, lite ? 3 : 6), p = sail.attributes.position!;
    for (let i = 0; i < p.count; i++) p.setZ(i, 0.24 * Math.cos((p.getX(i) / 1.08) * Math.PI) * Math.cos((p.getY(i) / 1.2) * Math.PI * 0.9));
    sail.rotateY(Math.PI / 2);
    sail.computeVertexNormals();
    add(clay, sail, { c: '#fff4dc', low: '#ecd6ae', glow: 0.12, sway: 0.006, at: on(0.2, 1.24, 0), turn: tilt });
    for (const s of [-1, 1]) add(clay, new THREE.CircleGeometry(0.24, 16).rotateY((s * Math.PI) / 2), { c: '#e0573f', glow: 0.1, sway: 0.006, at: on(0.435 + s * 0.014, 1.26, 0), turn: tilt });
    // Nets, a crate, shells.
    add(clay, lump(0.2, random, 0.3), { c: '#7fb4ad', low: '#3e7478', at: [-0.78, 0.06, 0.72], size: [1.2, 0.5, 1] });
    add(clay, box(0.3, 0.22, 0.24), { c: '#cb9760', low: '#96663a', at: [0.78, 0.11, 0.55], turn: [0, 0.5, 0] });
    for (const [x, z] of [[-0.62, 0.92], [-0.95, 0.5]] as const) add(clay, ball(0.07, 7, 5), { c: '#4fd0c0', low: '#1f8b8b', glow: 0.7, at: [x, 0.14, z] });
  },

  tidePool(clay, random, lite, small) {
    const R = small ? 0.95 : 1.18, colors = ['#ff5a72', '#ff8a34', '#b06af2', '#ff6fb4', '#30cdbd'];
    for (let i = 0; i < (lite ? 4 : small ? 6 : 7); i++) {
      const a = i * (small ? 1.08 : 0.93) + random() * 0.5;
      stone(clay, random, Math.cos(a) * R, Math.sin(a) * R * 0.92, 0.12 + random() * 0.15, '#cdbfa8', '#736a62', 0.72);
    }
    for (let i = 0; i < (lite ? 2 : small ? 3 : 4); i++) {
      const a = i * 1.7 + random(), d = R * (0.5 + random() * 0.35);
      coral(clay, random, Math.cos(a) * d, Math.sin(a) * d * 0.9, colors[(i + Math.floor(random() * 5)) % 5]!, 0.34 + random() * 0.16, lite);
    }
    star(clay, R * 0.82, R * 0.72, random() * 2, '#ff8a4a');
    star(clay, -R * 1.02, 0.42, random() * 2, '#e85a7a');
    shell(clay, R * 0.35, R * 1.12, random() * 6);
  },

  seaPine(clay, random, lite, small) {
    const k = small ? 0.85 : 1.1, bark = { c: '#a67c5c', low: '#765642' };
    // The wind from the sea has bent it towards the village.
    add(clay, tube([[0, -0.05, -0.1], [0.06, 0.5, -0.16], [-0.04, 1.0, 0.12], [0.1, 1.5, 0.6], [0.05, 1.78, 1.15]], 0.11, lite ? 5 : 7, 8), { ...bark, size: k });
    const pads: [number, number, number, number][] = [[0.05, 1.98, 1.2, 0.52], [0.42, 1.72, 0.62, 0.44], [-0.4, 1.62, 0.42, 0.46], [0.12, 2.0, 0.36, 0.42], [-0.12, 1.25, -0.2, 0.32]];
    for (const [x, y, z, r] of lite ? pads.slice(0, 4) : pads) {
      add(clay, lump(r, random, 0.2, lite || small ? 1 : 2), { c: '#7dbb68', low: '#2f7456', at: [x * k, y * k, z * k], size: [k * 1.15, k * 0.42, k], sway: 0.006 });
      // Needles, thick as fur on the upper side.
      const many = lite ? 0 : small ? 22 : 40;
      if (many) add(clay, leaves(Array.from({ length: many }, (_, i) => {
        const a = i * 2.4 + random() * 0.4, d = r * Math.sqrt((i + 0.5) / many) * 1.04, up = Math.sqrt(Math.max(0, 1 - (d / r / 1.06) ** 2)) * r * 0.42;
        const from: V3 = [(x + Math.cos(a) * d * 1.12) * k, (y + up * 0.9) * k, (z + Math.sin(a) * d * 0.96) * k], out = 0.09 + 0.1 * (d / r);
        return { from, to: [from[0] + Math.cos(a) * out, from[1] + 0.15 - out * 0.5, from[2] + Math.sin(a) * out], wide: 0.075 };
      })), { c: '#a2d47c', low: '#5fa05f', sway: 0.006 });
    }
    stone(clay, random, -0.34, 0.16, 0.24, '#cfc2ab', '#7d736a', 0.7);
    tuft(clay, random, 0.36, 0.3, lite ? 5 : 8, 0.42, '#cdd583', '#7c9650', 0.05, 0.6);
  },

  seaRocks(clay, random, lite) {
    // The wedded rocks, tied by a straw rope, a tiny torii on the bigger one.
    const d = lite ? 1 : 2, wet = (color: THREE.Color, _x: number, y: number) => void (y < 0.2 && color.multiplyScalar(0.55));
    add(clay, lump(0.62, random, 0.34, d), { c: '#b7aea2', low: '#5b565a', at: [-0.4, 0.36, -0.06], size: [0.9, 1.35, 0.85], tint: wet });
    add(clay, lump(0.4, random, 0.34, d), { c: '#c2b8a8', low: '#5b565a', at: [0.62, 0.22, 0.08], size: [0.85, 1.25, 0.85], tint: wet });
    add(clay, tube([[-0.5, 0.95, 0.38], [-0.12, 0.83, 0.42], [0.2, 0.62, 0.42], [0.62, 0.52, 0.38]], 0.05, 6, 9), { c: '#ecd9a2', low: '#cbb074' });
    for (const [x, y] of [[-0.16, 0.8], [0.1, 0.65], [0.36, 0.54]] as const) add(clay, box(0.09, 0.2, 0.014), { c: '#ffffff', glow: 0.12, at: [x, y - 0.1, 0.44], turn: [0, 0.2, 0.1] });
    for (const s of [-1, 1]) add(clay, rod(0.02, 0.024, 0.3, 5), { c: '#e8452c', at: [-0.42 + s * 0.12, 1.1, -0.1] });
    add(clay, box(0.4, 0.035, 0.045), { c: '#e8452c', at: [-0.42, 1.4, -0.1] });
    add(clay, box(0.3, 0.025, 0.035), { c: '#e8452c', at: [-0.42, 1.32, -0.1] });
    coral(clay, random, 0.1, 0.72, '#ff6fb4', 0.3, lite);
    star(clay, 0.75, 0.62, 0.4, '#ff8a4a');
  },

  floatLamp(clay, _random, lite, small) {
    add(clay, rod(0.035, 0.05, 1.2, 5), { c: '#b9966b', low: '#7a5d42' });
    add(clay, rod(0.024, 0.024, 0.36, 5), { c: '#b9966b', at: [-0.03, 1.13, 0], turn: [0, 0, -1.45] });
    add(clay, rod(0.01, 0.01, 0.16, 3), { c: '#e6d3a0', at: [0.27, 1.0, 0] });
    // A glass float of the fishermen in its net.
    add(clay, ball(0.15, lite || small ? 8 : 12, lite || small ? 6 : 8), { c: '#b4fff0', low: '#1fa9a6', glow: 1, at: [0.27, 0.88, 0] });
    if (!lite) for (const a of small ? [0, Math.PI / 2] : [0, Math.PI / 3, (Math.PI * 2) / 3]) add(clay, new THREE.TorusGeometry(0.154, 0.009, 3, small ? 9 : 12), { c: '#e6d3a0', at: [0.27, 0.88, 0], turn: [0, a, 0] });
    add(clay, new THREE.TorusGeometry(0.06, 0.02, 3, small ? 6 : 8), { c: '#e6d3a0', at: [0, 0.82, 0], turn: [Math.PI / 2, 0, 0] });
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

function fir(clay: Clay, random: () => number, x: number, z: number, h: number, lite: boolean) {
  const tiers = lite ? 3 : h > 2.2 ? 5 : 4, points = lite ? 7 : 9, wide = h * 0.29;
  add(clay, rod(0.05, 0.085, h * 0.3, 5), { c: '#6a4b3a', low: '#3f2d27', at: [x, 0, z] });
  for (let t = 0; t < tiers; t++) {
    const k = t / tiers, y = h * (0.13 + 0.8 * k), r = wide * (1 - k * 0.82), tall = (h * 1.12) / tiers + 0.08, spin = random() * TAU;
    // A skirt of branches with drooping tips; the snow lies on it, a little shorter.
    const skirt = (R: number, lift: number, dip: number) => {
      const at = [0, tall + lift, 0], index: number[] = [], sides = points * 2;
      for (let i = 0; i < sides; i++) {
        const a = (i / sides) * TAU, out = i % 2 ? 0.7 : 1;
        at.push(Math.cos(a) * R * 0.55 * (i % 2 ? 0.86 : 1), tall * 0.42 + lift, Math.sin(a) * R * 0.55 * (i % 2 ? 0.86 : 1));
        at.push(Math.cos(a) * R * out, lift - (i % 2 ? 0 : dip), Math.sin(a) * R * out);
      }
      for (let i = 0; i < sides; i++) {
        const a = 1 + i * 2, b = 1 + ((i + 1) % sides) * 2;
        index.push(0, b, a, a, b, a + 1, b, b + 1, a + 1);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
      g.setIndex(index);
      g.computeVertexNormals();
      return g;
    };
    add(clay, skirt(r, 0, r * 0.2), { c: '#5d9a88', low: '#2f6c5e', at: [x, y, z], turn: [0, spin, 0], sway: 0.006 });
    add(clay, skirt(r * 0.84, 0.03 + r * 0.12, r * 0.08), { c: '#ffffff', low: '#dcebf8', at: [x, y, z], turn: [0, spin, 0], sway: 0.006 });
  }
}

/** One block of the igloo: a piece of the dome, pushed out a little, with slanted sides. */
function block(R: number, a0: number, a1: number, p0: number, p1: number) {
  const at: number[] = [], out = R * 1.035;
  const point = (r: number, a: number, p: number) => at.push(Math.sin(a) * Math.cos(p) * r, Math.sin(p) * r, Math.cos(a) * Math.cos(p) * r);
  const da = (a1 - a0) * 0.09, dp = (p1 - p0) * 0.12;
  for (const [a, p] of [[a0, p0], [a1, p0], [a1, p1], [a0, p1]] as const) point(R * 0.96, a, p);
  for (const [a, p] of [[a0 + da, p0 + dp], [a1 - da, p0 + dp], [a1 - da, p1 - dp], [a0 + da, p1 - dp]] as const) point(out, a, p);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setIndex([4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7]);
  const flat = g.toNonIndexed();
  flat.computeVertexNormals();
  return flat;
}

/** The top beam of a torii: its ends rise. */
function beam(long: number, high: number, deep: number, rise: number, steps: number) {
  const g = new THREE.BoxGeometry(long, high, deep, steps, 1, 1), p = g.attributes.position!;
  for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + rise * Math.abs((p.getX(i) / long) * 2) ** 2.4);
  g.computeVertexNormals();
  return g;
}

function palm(clay: Clay, random: () => number, x: number, z: number, h: number, lean: number, lite: boolean) {
  const out = h * 0.3, cx = Math.cos(lean), cz = Math.sin(lean);
  const spine = (t: number): V3 => [x + cx * out * t ** 1.8, h * t, z + cz * out * t ** 1.8];
  const steps = lite ? 5 : 9;
  // Rings on the trunk: every joint flares a little.
  for (let i = 0; i < steps; i++) {
    const a = new THREE.Vector3(...spine(i / steps)), b = new THREE.Vector3(...spine((i + 1.12) / steps)), long = a.distanceTo(b);
    const r = 0.105 * (1 - 0.45 * (i / steps));
    const g = new THREE.CylinderGeometry(r * 1.12, r * 0.86, long, lite ? 5 : 7, 1, true).translate(0, long / 2, 0);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.sub(a).normalize()));
    add(clay, g, { c: '#d8b684', low: '#b08a60', at: [a.x, a.y, a.z], sway: 0.0045 });
  }
  const [hx, hy, hz] = spine(1), fronds = lite ? 6 : 9, joints = lite ? 5 : 8;
  for (let f = 0; f < fronds; f++) {
    const a = (f / fronds) * TAU + random() * 0.35, long = h * (0.34 + random() * 0.08), up = f % 2 ? 0.55 : 0.2, list: Leaf[] = [];
    const rib = (t: number): V3 => [hx + Math.cos(a) * long * t, hy + long * (up * t * 1.6 - t * t * (0.75 + up)), hz + Math.sin(a) * long * t];
    for (let j = 0; j < joints; j++) {
      const t = 0.12 + (j / joints) * 0.88, [px, py, pz] = rib(t), reach = 0.46 * Math.sin(Math.PI * (0.2 + t * 0.74)) + 0.06;
      for (const s of [-1, 1]) {
        const b = a + s * (1.12 - t * 0.55);
        list.push({ from: [px, py, pz], to: [px + Math.cos(b) * reach, py - reach * 0.34, pz + Math.sin(b) * reach], wide: 0.15 });
      }
    }
    const end = rib(1), near = rib(0.86);
    list.push({ from: near, to: [end[0], end[1] - 0.06, end[2]], wide: 0.12 });
    add(clay, leaves(list), { c: f % 3 ? '#9ed053' : '#c0d765', low: '#3f8a45', sway: 0.0085 });
    add(clay, tube([rib(0), rib(0.35), rib(0.7), rib(1)], 0.018, 3, 4), { c: '#c5cf74', sway: 0.0085 });
  }
  for (let i = 0; i < 3; i++) add(clay, ball(0.095, 7, 5), { c: '#8f5f38', low: '#56371f', at: [hx + Math.cos(i * 2.1) * 0.12, hy - 0.1, hz + Math.sin(i * 2.1) * 0.12], sway: 0.0045 });
}

function coral(clay: Clay, random: () => number, x: number, z: number, color: string, h: number, lite: boolean) {
  const pale = mixed(color, '#ffffff', 0.12), low = mixed(color, '#b03a6a', 0.3);
  if (random() > 0.68) {
    // A round coral, like a small brain.
    add(clay, lump(h * 0.5, random, 0.2), { c: pale, low, glow: 0.3, at: [x, h * 0.16, z], size: [1, 0.75, 1] });
    return;
  }
  for (let i = 0; i < (lite ? 3 : 5); i++) {
    const a = i * 2.4 + random(), out = h * (0.25 + random() * 0.4), up = h * (0.75 + random() * 0.5);
    add(clay, tube([[x, -0.03, z], [x + Math.cos(a) * out * 0.6, up * 0.5, z + Math.sin(a) * out * 0.6], [x + Math.cos(a + 0.4) * out, up, z + Math.sin(a + 0.4) * out]], h * 0.085, 4, 3), { c: pale, low, glow: 0.42, glowLow: 0.12 });
    add(clay, ball(h * 0.1, 5, 4), { c: mixed(color, '#ffffff', 0.5), glow: 0.45, at: [x + Math.cos(a + 0.4) * out, up, z + Math.sin(a + 0.4) * out] });
  }
}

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
  add(clay, g, { c: mixed(color, '#ffffff', 0.25), low: color, at: [x, 0.02, z], turn: [0, turn, 0] });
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
/** One of a few versions of a shape. `small`: the narrow strip of the third ring, and the many pieces of the wide one. */
export function ringShape(kind: RingPiece | Trim, version: number, lite: boolean, small: boolean): Clay {
  const key = `${kind}:${version}:${Number(lite)}:${Number(small)}`;
  let clay = made.get(key);
  if (!clay) {
    clay = new Clay();
    RAW[kind]?.(clay, seeded(`ring-shape:${kind}:${version}`), lite, small);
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
