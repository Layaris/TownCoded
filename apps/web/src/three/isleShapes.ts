import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { seeded, type Shape } from '@towncoded/shared';
import { tenguModel } from './masterShapes';
import { pathDecor, pathHats } from './pathShapes';
import { shoreDecor } from './shoreShapes';

/**
 * Everything the games on foot need, modelled in code: the things to hide as, the hill, the ghost, the oni mask, the
 * crown, and the hats and trophies bought with tokens. Each one is a single mesh with painted vertices, so nothing has
 * to be downloaded. Sizes in tiles, feet at y = 0; hats sit in the space of the detailed spirit (see OfudaRig).
 */

export type V3 = readonly [number, number, number];
export interface Bit {
  g: THREE.BufferGeometry;
  c: string;
  /** Colour at the bottom, for a soft gradient. */
  low?: string;
  /** Shines by itself, 0 to 1. */
  glow?: number;
  at?: V3;
  turn?: V3;
  size?: V3 | number;
}

export const PI = Math.PI;
export const TAU = PI * 2;
const a = new THREE.Color(), b = new THREE.Color();
const pose = new THREE.Object3D();
const bounds = new THREE.Box3();

/** Many painted pieces as one geometry, lighter where they look up. */
export function model(bits: Bit[]): THREE.BufferGeometry {
  const parts = bits.map(({ g, c, low, glow = 0, at = [0, 0, 0], turn = [0, 0, 0], size = 1 }) => {
    const part = g.index ? g.toNonIndexed() : g.clone();
    for (const name of Object.keys(part.attributes)) if (name !== 'position' && name !== 'normal') part.deleteAttribute(name);
    const n = part.attributes.position!.count;
    bounds.setFromBufferAttribute(part.attributes.position as THREE.BufferAttribute);
    const colors = new Float32Array(n * 3);
    const light = new Float32Array(n).fill(glow);
    a.set(c);
    for (let i = 0; i < n; i++) {
      const h = (part.attributes.position!.getY(i) - bounds.min.y) / (bounds.max.y - bounds.min.y || 1);
      b.set(low ?? c).lerp(a, h);
      b.toArray(colors, i * 3);
    }
    pose.position.set(...(at as [number, number, number]));
    pose.rotation.set(...(turn as [number, number, number]));
    if (typeof size === 'number') pose.scale.setScalar(size);
    else pose.scale.set(...(size as [number, number, number]));
    pose.updateMatrix();
    part.applyMatrix4(pose.matrix);
    const up = part.attributes.normal!;
    for (let i = 0; i < n; i++) {
      const k = glow ? 1 : 0.86 + 0.14 * up.getY(i);
      for (let j = 0; j < 3; j++) colors[i * 3 + j]! *= k;
    }
    part.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    part.setAttribute('glow', new THREE.BufferAttribute(light, 1));
    return part;
  });
  const all = mergeGeometries(parts)!;
  parts.forEach((p) => p.dispose());
  all.computeBoundingSphere();
  return all;
}

export const box = (w: number, h: number, d: number, r = 0.03) => new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.1, h / 2.1, d / 2.1));
export const ball = (r: number, wide = 22, high = 16) => new THREE.SphereGeometry(r, wide, high);
export const rod = (top: number, low: number, h: number, sides = 12) => new THREE.CylinderGeometry(top, low, h, sides);
export const ring = (r: number, thick: number, arc = TAU, sides = 30) => new THREE.TorusGeometry(r, thick, 8, sides, arc);
/** A turned shape: pairs of radius and height, from the bottom. */
export const turned = (points: readonly (readonly [number, number])[], sides = 26, smooth = true, from = 0, arc = TAU, rows = points.length * 5) => {
  const line = smooth ? new THREE.SplineCurve(points.map((p) => new THREE.Vector2(...p))).getPoints(rows) : points.map((p) => new THREE.Vector2(...p));
  return new THREE.LatheGeometry(line.map((p) => new THREE.Vector2(Math.max(0, p.x), p.y)), sides, from, arc);
};
export const pipe = (points: readonly V3[], r: number, sides = 7, rows = points.length * 5) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), rows, r, sides);
/** Flat faces, for cut stone. */
export const facets = (g: THREE.BufferGeometry) => {
  const flat = g.index ? g.toNonIndexed() : g;
  flat.computeVertexNormals();
  return flat;
};
export const plate = (draw: (s: THREE.Shape) => void, depth = 0.04, bevel = 0.012) => {
  const s = new THREE.Shape();
  draw(s);
  return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 14 }).translate(0, 0, -depth / 2);
};
/** A lump of earth or stone: a ball with a wavy skin. */
export function lump(r: number, seed: string, rough = 0.16, detail = 3, smooth = detail > 2) {
  let g: THREE.BufferGeometry = new THREE.IcosahedronGeometry(r, detail);
  // Few faces: cut stone. Many: a smooth skin.
  if (smooth) {
    g.deleteAttribute('uv');
    g.deleteAttribute('normal');
    g = mergeVertices(g, 1e-4);
  }
  const random = seeded(seed);
  const waves = Array.from({ length: 5 }, () => [random() * 4 - 2, random() * 4 - 2, random() * 4 - 2, random() * TAU] as const);
  const p = g.attributes.position!;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    let k = 1;
    for (const [x, y, z, t] of waves) k += (Math.sin((v.x * x + v.y * y + v.z * z) / r + t) * rough) / 2.4;
    v.multiplyScalar(k);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

/** Two dark eyes with a spark, looking along z. */
export const eyes = (x: number, y: number, z: number, r: number, color = '#26202b'): Bit[] =>
  [-1, 1].flatMap((s): Bit[] => [
    { g: ball(r, 14, 10), c: color, at: [s * x, y, z], size: [0.8, 1.15, 0.55] },
    { g: ball(r * 0.34, 8, 6), c: '#ffffff', glow: 0.9, at: [s * x + r * 0.22, y + r * 0.42, z + r * 0.46] },
  ]);
export const cheeks = (x: number, y: number, z: number, r: number): Bit[] => [-1, 1].map((s) => ({ g: ball(r, 12, 8), c: '#ff9aa5', at: [s * x, y, z], size: [1, 0.62, 0.4] }));
export const smile = (y: number, z: number, r: number, color = '#5a2430'): Bit => ({ g: ring(r, r * 0.2, PI, 14), c: color, at: [0, y, z], turn: [0, 0, PI] });

// ---------------------------------------------------------------------------
// Hide and seek: things that stand around an island

const shapes: Record<Shape, () => Bit[]> = {
  lantern: () => [
    { g: facets(turned([[0.36, 0], [0.38, 0.1], [0.3, 0.16], [0.2, 0.2]], 6, false)), c: '#a9b1a8', low: '#7d8780' },
    { g: turned([[0.15, 0.18], [0.12, 0.42], [0.13, 0.62]], 12), c: '#b4bcb2', low: '#8f9991' },
    { g: ring(0.135, 0.025), c: '#98a29a', at: [0, 0.4, 0], turn: [PI / 2, 0, 0] },
    { g: facets(turned([[0.13, 0.6], [0.31, 0.68], [0.33, 0.75], [0, 0.76]], 6, false)), c: '#b9c1b7', low: '#8f9991' },
    { g: box(0.27, 0.27, 0.27, 0.04), c: '#ffcf7a', low: '#ff9b4e', glow: 0.85, at: [0, 0.89, 0] },
    ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]): Bit => ({ g: box(0.075, 0.3, 0.075), c: '#a4ada3', low: '#8b958d', at: [x! * 0.14, 0.89, z! * 0.14] })),
    ...[0, PI / 2].map((r): Bit => ({ g: box(0.02, 0.27, 0.3, 0.008), c: '#8b958d', at: [0, 0.89, 0], turn: [0, r, 0] })),
    { g: facets(turned([[0.42, 1.0], [0.44, 1.06], [0.24, 1.2], [0.1, 1.29], [0, 1.3]], 6, false)), c: '#aeb7ad', low: '#828c85' },
    ...Array.from({ length: 6 }, (_, i): Bit => ({ g: ball(0.05, 8, 6), c: '#9aa49b', at: [Math.sin((i * PI) / 3) * 0.42, 1.09, Math.cos((i * PI) / 3) * 0.42] })),
    { g: turned([[0.07, 1.27], [0.09, 1.34], [0.03, 1.44], [0, 1.45]], 12), c: '#b9c1b7', low: '#98a29a' },
    { g: lump(0.13, 'moss-1'), c: '#7faa5c', low: '#5d8747', at: [0.2, 1.1, 0.16], size: [1.2, 0.35, 1] },
    { g: lump(0.12, 'moss-2'), c: '#7faa5c', low: '#5d8747', at: [-0.22, 0.13, 0.2], size: [1.3, 0.4, 0.9] },
  ],
  bush: () => {
    const random = seeded('camellia');
    const lumps: V3[] = [[0, 0.44, 0], [-0.3, 0.32, 0.08], [0.31, 0.34, 0.02], [0.06, 0.3, 0.3], [-0.08, 0.32, -0.29], [0.13, 0.68, -0.05], [-0.17, 0.62, 0.06]];
    return [
      { g: rod(0.1, 0.14, 0.24, 9), c: '#7a5440', at: [0, 0.1, 0] },
      ...lumps.map((at, i): Bit => ({ g: lump(i ? 0.29 : 0.42, `leaf-${i}`, 0.24), c: i % 2 ? '#6fae5b' : '#5f9e53', low: '#3d7446', at })),
      ...Array.from({ length: 11 }, (_, i): Bit[] => {
        const t = i * 2.4 + random() * 0.5, y = 0.26 + (i / 11) * 0.58;
        const r = 0.58 - Math.max(0, y - 0.42) * 0.62;
        const at: V3 = [Math.sin(t) * r, y, Math.cos(t) * r];
        return [
          { g: ball(0.075, 10, 7), c: i % 3 ? '#ff7f9c' : '#ffd9e2', low: '#d6476c', at, size: [1, 0.85, 1] },
          { g: ball(0.03, 8, 6), c: '#ffd66b', at: [at[0] * 1.1, at[1] + 0.03, at[2] * 1.1] },
        ];
      }).flat(),
    ];
  },
  barrel: () => [
    { g: turned([[0.33, 0], [0.4, 0.05], [0.44, 0.38], [0.41, 0.72], [0.36, 0.78]], 24), c: '#f1dfb5', low: '#cdb07a' },
    { g: rod(0.37, 0.37, 0.05, 24), c: '#c99a63', at: [0, 0.79, 0] },
    { g: rod(0.31, 0.31, 0.03, 24), c: '#e6c08a', at: [0, 0.815, 0] },
    ...[0.12, 0.62].flatMap((y): Bit[] => [0, 0.05].map((d) => ({ g: ring(0.425 + (y > 0.5 ? 0.006 : 0), 0.026), c: '#c69b57', low: '#9d7539', at: [0, y + d, 0], turn: [PI / 2, 0, 0] }))),
    ...Array.from({ length: 8 }, (_, i): Bit => ({ g: pipe([[0, 0.1, 0.42], [0.05, 0.38, 0.455], [0, 0.68, 0.425]], 0.016, 5), c: '#b98c4a', turn: [0, (i * PI) / 4 + 0.39, 0] })),
    { g: rod(0.2, 0.2, 0.03, 26), c: '#fff8e8', at: [0, 0.39, 0.438], turn: [PI / 2, 0, 0] },
    { g: rod(0.135, 0.135, 0.03, 26), c: '#d8453b', at: [0, 0.39, 0.447], turn: [PI / 2, 0, 0] },
    { g: plate((s) => s.absellipse(0, 0, 0.05, 0.075, 0, TAU), 0.02, 0.004), c: '#ffe7b8', at: [0, 0.39, 0.466] },
    { g: ball(0.07, 10, 8), c: '#c69b57', low: '#9d7539', at: [0, 0.87, 0], size: [1.7, 0.8, 0.8] },
  ],
  crate: () => [
    { g: box(0.8, 0.5, 0.62, 0.02), c: '#a9774a', low: '#8a5c37', at: [0, 0.27, 0] },
    ...[0.1, 0.27, 0.44].flatMap((y): Bit[] => [
      { g: box(0.86, 0.13, 0.05, 0.015), c: '#d3a066', low: '#b9824c', at: [0, y, 0.32] }, { g: box(0.86, 0.13, 0.05, 0.015), c: '#d3a066', low: '#b9824c', at: [0, y, -0.32] },
      { g: box(0.05, 0.13, 0.64, 0.015), c: '#c8945b', low: '#ab7645', at: [0.42, y, 0] }, { g: box(0.05, 0.13, 0.64, 0.015), c: '#c8945b', low: '#ab7645', at: [-0.42, y, 0] },
    ]),
    ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]): Bit => ({ g: box(0.09, 0.56, 0.09, 0.02), c: '#8d5f3b', at: [x! * 0.42, 0.28, z! * 0.33] })),
    ...[[-0.27, 0.14], [0, 0.17], [0.27, 0.13], [-0.27, -0.13], [0.01, -0.12], [0.28, -0.14], [-0.14, 0.02, 0.15], [0.14, 0.01, 0.15], [0, 0.03, 0.27]].flatMap(([x, z, y = 0], i): Bit[] => [
      { g: ball(0.145, 14, 10), c: '#ffab3d', low: '#e8772a', at: [x!, 0.56 + y, z!], size: [1, 0.88, 1] },
      { g: plate((s) => s.absellipse(0.035, 0, 0.05, 0.022, 0, TAU), 0.008, 0), c: '#5d9b4a', at: [x!, 0.69 + y, z!], turn: [-PI / 2, 0, i] },
    ]),
  ],
  rock: () => [
    { g: lump(0.47, 'boulder', 0.22, 2), c: '#a5aaa6', low: '#72797b', at: [0, 0.3, 0], size: [1.12, 0.86, 0.95] },
    { g: lump(0.25, 'boulder-2', 0.2, 2), c: '#b2b6b0', low: '#7c8283', at: [0.42, 0.14, 0.2], size: [1, 0.85, 1] },
    { g: lump(0.3, 'boulder-3', 0.16), c: '#86b161', low: '#618c4a', at: [-0.08, 0.6, 0.02], size: [1.25, 0.4, 1.05] },
    { g: lump(0.15, 'boulder-4', 0.16), c: '#86b161', low: '#618c4a', at: [0.42, 0.33, 0.2], size: [1.2, 0.4, 1] },
    { g: ring(0.462, 0.036, TAU, 40), c: '#ead9ae', low: '#c9b27b', at: [0.02, 0.36, 0.01], turn: [PI / 2 - 0.08, 0, 0], size: [1.13, 0.97, 1] },
    ...[-0.24, 0.02, 0.27].map((x): Bit => ({ g: plate((s) => {
      s.moveTo(-0.045, 0);
      s.lineTo(0.045, 0);
      s.lineTo(0.02, -0.08);
      s.lineTo(0.065, -0.085);
      s.lineTo(0.02, -0.19);
      s.lineTo(-0.05, -0.1);
      s.lineTo(-0.005, -0.09);
    }, 0.012, 0), c: '#fffdf4', at: [x, 0.34, 0.5 - Math.abs(x) * 0.35], turn: [0.12, x * 0.9, 0] })),
  ],
  bonsai: () => [
    { g: box(0.66, 0.2, 0.46, 0.05), c: '#4f86a8', low: '#376685', at: [0, 0.16, 0] },
    { g: box(0.72, 0.055, 0.52, 0.025), c: '#6ba3c2', at: [0, 0.27, 0] },
    ...[-1, 1].map((x): Bit => ({ g: box(0.12, 0.07, 0.4, 0.02), c: '#376685', at: [x * 0.22, 0.035, 0] })),
    { g: lump(0.24, 'bonsai-moss', 0.1), c: '#86b161', low: '#5d8747', at: [0, 0.28, 0], size: [1.25, 0.3, 0.85] },
    { g: pipe([[-0.06, 0.28, 0], [0.09, 0.45, 0.02], [-0.07, 0.65, 0], [0.05, 0.88, -0.02], [0, 1.03, 0]], 0.066, 9), c: '#8d6247', low: '#6b4634' },
    { g: pipe([[0.03, 0.5, 0], [0.2, 0.6, 0.04], [0.36, 0.68, 0.03]], 0.036, 7), c: '#7c543d' },
    { g: pipe([[-0.04, 0.68, 0], [-0.2, 0.76, -0.02], [-0.32, 0.8, 0]], 0.032, 7), c: '#7c543d' },
    ...([[0.36, 0.74, 0.03, 0.23], [-0.33, 0.86, 0, 0.21], [0.02, 1.1, 0, 0.29], [0.12, 0.94, 0.12, 0.17]] as const).flatMap(([x, y, z, r], i): Bit[] => [
      { g: lump(r, `pad-${i}`, 0.22), c: '#6fae5b', low: '#3f7a48', at: [x, y, z], size: [1.15, 0.5, 1.05] },
      { g: lump(r * 0.7, `pad-top-${i}`, 0.22), c: '#8cc46c', low: '#5f9e53', at: [x + 0.02, y + r * 0.3, z], size: [1.1, 0.45, 1] },
    ]),
  ],
};

// ---------------------------------------------------------------------------
// The hill, the ghost, the signs over a head

export const gold = '#ffd15c', deep = '#d99a2b', red = '#d8453b';

/** A firework shell in striped paper, with a rope around it and a fuse on top. Its middle is at y = 0. */
const bombBits = (): Bit[] => [
  { g: ball(0.36, 30, 22), c: '#e9564a', low: '#a82638', glow: 0.12 },
  ...[0, 1, 2, 3, 4, 5].map((i): Bit => ({ g: new THREE.SphereGeometry(0.364, 6, 20, (i * TAU) / 6, TAU / 14), c: '#fff1cf', low: '#e9cf9c', glow: 0.12 })),
  { g: ring(0.37, 0.026, TAU, 34), c: '#ffd782', low: '#c79243', glow: 0.1, turn: [PI / 2, 0, 0] },
  { g: ring(0.37, 0.026, TAU, 34), c: '#ffd782', low: '#c79243', glow: 0.1 },
  { g: turned([[0.15, 0.32], [0.16, 0.37], [0.1, 0.42], [0, 0.43]], 18), c: gold, low: deep, glow: 0.2 },
  { g: pipe([[0, 0.42, 0], [0.02, 0.5, 0], [0.1, 0.56, 0.01], [0.17, 0.62, 0]], 0.028, 7), c: '#f3e3bd', low: '#b99a62' },
  // The seal of the maker, on both sides.
  ...[-1, 1].flatMap((s): Bit[] => [
    { g: rod(0.15, 0.15, 0.03, 26), c: '#fff8e6', glow: 0.2, at: [0, 0.02, s * 0.352], turn: [PI / 2, 0, 0] },
    ...Array.from({ length: 8 }, (_, i): Bit => ({ g: box(0.022, 0.072, 0.02, 0.006), c: red, glow: 0.2, at: [Math.sin((i * TAU) / 8) * 0.085, 0.02 + Math.cos((i * TAU) / 8) * 0.085, s * 0.37], turn: [0, 0, (-i * TAU) / 8] })),
    { g: rod(0.028, 0.028, 0.03, 12), c: red, glow: 0.2, at: [0, 0.02, s * 0.366], turn: [PI / 2, 0, 0] },
  ]),
];
/** A paper lantern with an iron hook over it, hanging in the sky: the middle of the hook is at y = 0. */
const holdBits = (): Bit[] => [
  { g: ring(0.2, 0.045, TAU, 26), c: '#ffd782', low: '#c79243', glow: 0.35 },
  { g: rod(0.03, 0.03, 0.16, 8), c: '#59616b', low: '#363c45', at: [0, -0.27, 0] },
  { g: turned([[0, -0.34], [0.17, -0.36], [0.27, -0.46], [0.31, -0.62], [0.27, -0.78], [0.17, -0.88], [0, -0.9]], 24), c: '#ff8a5c', low: '#e0483b', glow: 0.55 },
  ...[-0.44, -0.62, -0.8].map((y): Bit => ({ g: ring(y === -0.62 ? 0.312 : 0.262, 0.012, TAU, 26), c: '#b5322d', turn: [PI / 2, 0, 0], at: [0, y, 0] })),
  { g: rod(0.18, 0.18, 0.05, 20), c: '#3a2a35', at: [0, -0.36, 0] },
  { g: rod(0.18, 0.18, 0.05, 20), c: '#3a2a35', at: [0, -0.89, 0] },
  { g: rod(0.02, 0.05, 0.26, 8), c: gold, low: deep, at: [0, -1.04, 0] },
];
/** The start of a player's course: a round stone on the grass, a pole and a pennant. */
const flagBits = (): Bit[] => [
  { g: rod(1.18, 1.26, 0.07, 34), c: '#d9d3c3', low: '#a89f8c', at: [0, 0.03, 0] },
  { g: ring(1.02, 0.05, TAU, 40), c: '#e9564a', low: '#b53a3a', at: [0, 0.07, 0], turn: [PI / 2, 0, 0], size: [1, 1, 0.5] },
  { g: rod(0.045, 0.055, 2.5, 10), c: '#f3e3bd', low: '#b99a62', at: [0, 1.28, -1.02] },
  { g: ball(0.1, 14, 10), c: gold, low: deep, glow: 0.3, at: [0, 2.58, -1.02] },
  { g: plate((s) => {
    s.moveTo(0, 0);
    s.quadraticCurveTo(0.5, 0.1, 1.05, -0.32);
    s.quadraticCurveTo(0.5, -0.5, 0, -0.68);
  }, 0.03), c: '#e9564a', low: '#c23a3f', glow: 0.18, at: [0.04, 2.42, -1.03] },
  { g: ring(0.13, 0.035, TAU, 20), c: '#fff6dc', glow: 0.3, at: [0.36, 2.09, -0.99] },
];
/** The iron claw of the grappling hook: three teeth, the rope comes from below. */
const clawBits = (): Bit[] => [
  { g: rod(0.035, 0.05, 0.2, 10), c: '#59616b', low: '#363c45', at: [0, -0.06, 0] },
  { g: ring(0.055, 0.018), c: '#aab3bd', low: '#6d7680', at: [0, -0.2, 0] },
  { g: ball(0.062, 12, 9), c: '#d8453b', low: '#97322f', at: [0, 0.05, 0] },
  ...[0, 1, 2].map((i): Bit => ({ g: pipe([[0, 0.03, 0], [0.09, 0.15, 0], [0.21, 0.12, 0], [0.25, -0.02, 0]], 0.026, 7), c: '#c3ccd5', low: '#77808b', turn: [0, (i * TAU) / 3, 0] })),
];
const kingFlag = (y: number, tall = 1.9): Bit[] => [
  { g: rod(0.035, 0.045, tall, 10), c: '#8b5a3c', low: '#6f452e', at: [0, y + tall / 2, 0] },
  { g: ball(0.075, 12, 9), c: gold, glow: 0.25, at: [0, y + tall + 0.04, 0] },
  { g: rod(0.018, 0.018, 0.5, 7), c: '#8b5a3c', at: [0.25, y + tall - 0.09, 0], turn: [0, 0, PI / 2] },
  { g: plate((s) => {
    s.moveTo(0.05, -0.02);
    s.lineTo(0.47, -0.02);
    s.bezierCurveTo(0.5, -0.45, 0.44, -0.75, 0.48, -1.12);
    s.lineTo(0.26, -1.02);
    s.lineTo(0.05, -1.12);
    s.closePath();
  }, 0.018, 0.004), c: red, low: '#a92c33', at: [0, y + tall - 0.08, 0] },
  ...[-1, 1].map((s): Bit => ({ g: plate(crownShape, 0.012, 0.003), c: '#ffe08a', at: [0.265, y + tall - 0.66, s * 0.016], size: 0.62 })),
];
function crownShape(s: THREE.Shape) {
  s.moveTo(-0.2, 0);
  s.lineTo(0.2, 0);
  s.lineTo(0.24, 0.24);
  s.lineTo(0.11, 0.13);
  s.lineTo(0, 0.3);
  s.lineTo(-0.11, 0.13);
  s.lineTo(-0.24, 0.24);
  s.closePath();
}

/** How high the hill lifts whoever stands at this distance from its middle. The ground of the game stays flat. */
export const HILL = 0.72;
const slope = (d: number, r: number) => HILL * (1 - THREE.MathUtils.smoothstep(d, r * 0.62, r * 1.28));
export const hillRise = slope;

function hillModel(r: number, snowy: boolean, flag = true): Bit[] {
  // A disc of rings, raised: the edge melts into the lawn.
  const rings = 18, sides = 56, at: number[] = [], index: number[] = [];
  const random = seeded('hill');
  const wave = [random() * TAU, random() * TAU];
  for (let i = 0; i <= rings; i++)
    for (let j = 0; j < sides; j++) {
      const t = (j / sides) * TAU, d = (i / rings) * r * 1.34;
      const edge = 1 + (i / rings) * 0.03 * Math.sin(t * 5 + wave[0]!) + (i / rings) * 0.02 * Math.sin(t * 9 + wave[1]!);
      at.push(Math.sin(t) * d * edge, slope(d, r) + 0.015, Math.cos(t) * d * edge);
      if (i) index.push((i - 1) * sides + j, i * sides + j, i * sides + ((j + 1) % sides), (i - 1) * sides + j, i * sides + ((j + 1) % sides), (i - 1) * sides + ((j + 1) % sides));
    }
  const mound = new THREE.BufferGeometry();
  mound.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  mound.setIndex(index);
  mound.computeVertexNormals();
  const tufts = Array.from({ length: 26 }, (_, i): Bit => {
    const t = random() * TAU, d = r * (0.72 + random() * 0.5);
    return { g: new THREE.ConeGeometry(0.035, 0.17 + random() * 0.1, 5), c: snowy ? '#ffffff' : i % 3 ? '#9ccf6e' : '#7ab457', at: [Math.sin(t) * d, slope(d, r) + 0.07, Math.cos(t) * d], turn: [random() * 0.5 - 0.25, 0, random() * 0.5 - 0.25] };
  });
  return [
    { g: mound, c: snowy ? '#f6fbff' : '#96cf6b', low: snowy ? '#cfe0ee' : '#6aa552' },
    // Flat stones mark the top.
    ...Array.from({ length: 14 }, (_, i): Bit => {
      const t = (i / 14) * TAU + 0.1;
      return { g: lump(0.13, `step-${i}`, 0.2, 2), c: i % 2 ? '#d8d2c4' : '#c7c4ba', low: '#9b988f', at: [Math.sin(t) * r * 0.7, slope(r * 0.7, r) + 0.02, Math.cos(t) * r * 0.7], size: [1.25, 0.42, 1] };
    }),
    ...tufts,
    ...(snowy ? [] : Array.from({ length: 9 }, (_, i): Bit => {
      const t = i * 2.2, d = r * (0.8 + (i % 3) * 0.13);
      return { g: ball(0.05, 8, 6), c: i % 2 ? '#fff6fb' : '#ffd66b', at: [Math.sin(t) * d, slope(d, r) + 0.09, Math.cos(t) * d], size: [1, 0.6, 1] };
    })),
    ...(flag ? kingFlag(HILL, 2.35) : []),
  ];
}

/** The body of the little ghost, face included: a drop with a wavy hem. */
function ghostBits(): Bit[] {
  const body = turned([[0.05, 0.1], [0.42, 0.2], [0.45, 0.55], [0.44, 0.95], [0.36, 1.22], [0.18, 1.38], [0, 1.41]], 40);
  const p = body.attributes.position!;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    if (y > 0.5) continue;
    const t = Math.atan2(p.getX(i), p.getZ(i)), k = (0.5 - y) / 0.4;
    const w = 1 + Math.sin(t * 6) * 0.13 * k;
    p.setXYZ(i, p.getX(i) * w, y + Math.sin(t * 6 + 1.2) * 0.07 * k, p.getZ(i) * w - k * 0.16);
  }
  body.computeVertexNormals();
  return [
    { g: body, c: '#ffffff', low: '#9fe3ff', glow: 0.42 },
    ...eyes(0.15, 1.02, 0.385, 0.062),
    { g: ball(0.055, 12, 9), c: '#7a3550', at: [0, 0.89, 0.425], size: [0.8, 1.1, 0.4] },
    ...cheeks(0.265, 0.93, 0.36, 0.062),
    // The hands of all Japanese ghosts, hanging in front.
    ...[-1, 1].flatMap((s): Bit[] => [
      { g: pipe([[s * 0.36, 0.78, 0.12], [s * 0.36, 0.86, 0.36], [s * 0.3, 0.82, 0.52]], 0.085, 10), c: '#ffffff', low: '#d2f2ff', glow: 0.42 },
      { g: ball(0.1, 12, 9), c: '#f4fbff', low: '#c3ecff', glow: 0.42, at: [s * 0.29, 0.75, 0.55], size: [0.85, 1.3, 0.8] },
    ]),
    // The white triangle on the forehead.
    { g: ring(0.374, 0.017, TAU, 36), c: '#dfeaf8', at: [0, 1.19, 0], turn: [PI / 2 + 0.05, 0, 0] },
    { g: plate((s) => {
      s.moveTo(-0.13, 0);
      s.lineTo(0.13, 0);
      s.lineTo(0, 0.24);
      s.closePath();
    }, 0.025, 0.012), c: '#ffffff', low: '#d9e6f5', at: [0, 1.17, 0.385], turn: [-0.18, 0, 0] },
  ];
}

const oniMask = (): Bit[] => [
  { g: ball(0.3, 24, 18), c: '#ee4b3f', low: '#b52634', glow: 0.18, size: [1, 1.02, 0.5] },
  ...[-1, 1].flatMap((s): Bit[] => [
    { g: new THREE.ConeGeometry(0.075, 0.27, 12), c: '#ffe9a8', low: '#f0b440', glow: 0.25, at: [s * 0.15, 0.36, 0], turn: [0, 0, -s * 0.28] },
    { g: ball(0.072, 14, 10), c: '#fffbe6', glow: 0.3, at: [s * 0.115, 0.05, 0.13], size: [1, 0.8, 0.5] },
    { g: ball(0.034, 10, 8), c: '#2a1720', at: [s * 0.1, 0.045, 0.168] },
    { g: box(0.17, 0.05, 0.05, 0.02), c: '#4a1a22', at: [s * 0.115, 0.135, 0.125], turn: [0, 0, s * 0.42] },
    { g: new THREE.ConeGeometry(0.026, 0.085, 8), c: '#fffdf0', at: [s * 0.07, -0.13, 0.145] },
    { g: ball(0.06, 10, 8), c: '#ff7a5c', at: [s * 0.18, -0.06, 0.1], size: [1, 0.8, 0.5] },
  ]),
  { g: ball(0.055, 12, 9), c: '#ff6a55', at: [0, -0.03, 0.165] },
  { g: box(0.2, 0.035, 0.05, 0.015), c: '#4a1a22', at: [0, -0.165, 0.12] },
];

const crownBits = (): Bit[] => {
  const n = 7;
  return [
    { g: turned([[0.21, 0], [0.225, 0.02], [0.215, 0.05], [0.225, 0.075], [0.21, 0.095]], 32), c: gold, low: deep, glow: 0.12 },
    { g: turned([[0.19, 0.09], [0.185, 0], [0, 0.01]], 24, false), c: '#b02f43', at: [0, 0.01, 0] },
    ...Array.from({ length: n }, (_, i): Bit[] => {
      const t = (i / n) * TAU;
      return [
        { g: new THREE.ConeGeometry(0.066, 0.17, 4), c: '#ffe08a', low: deep, glow: 0.12, at: [Math.sin(t) * 0.212, 0.165, Math.cos(t) * 0.212], turn: [0, t + PI / 4, 0], size: [1, i ? 1 : 1.35, 0.55] },
        { g: ball(0.028, 10, 8), c: '#fff3c0', glow: 0.35, at: [Math.sin(t) * 0.216, i ? 0.262 : 0.29, Math.cos(t) * 0.216] },
        { g: ball(0.025, 10, 8), c: i % 2 ? '#5fd0e8' : '#f04b5f', glow: 0.35, at: [Math.sin(t) * 0.226, 0.05, Math.cos(t) * 0.226] },
      ];
    }).flat(),
  ];
};

// ---------------------------------------------------------------------------
// Hats of the token shop. The head is a ball of 0.6 around y 1.86, the top of the hair is at 2.4, the face looks along z.

const HEAD: V3 = [0, 1.9, -0.03];
/** Part of a ball around the head, open on the face. */
export const hood = (r: number, down: number) => new THREE.SphereGeometry(r, 34, 20, 0, TAU, 0, down);

const hats: Record<string, () => Bit[]> = {
  isle_frog: () => [
    { g: hood(0.7, PI * 0.5), c: '#8fd66a', low: '#5fae4b', at: [HEAD[0], 1.97, HEAD[2] - 0.02], turn: [-0.3, 0, 0], size: [1, 0.94, 1] },
    { g: ring(0.695, 0.045, TAU, 44), c: '#4f9b43', at: [0, 1.97, -0.05], turn: [PI / 2 - 0.3, 0, 0] },
    ...[-1, 1].flatMap((s): Bit[] => [
      { g: ball(0.2, 20, 14), c: '#8fd66a', low: '#66b651', at: [s * 0.33, 2.52, 0.14] },
      { g: ball(0.142, 18, 12), c: '#fffef2', at: [s * 0.335, 2.54, 0.24] },
      { g: ball(0.082, 14, 10), c: '#26202b', at: [s * 0.32, 2.545, 0.335], size: [0.9, 1.1, 0.6] },
      { g: ball(0.028, 8, 6), c: '#ffffff', glow: 0.9, at: [s * 0.32 + 0.035, 2.585, 0.375] },
    ]),
    ...cheeks(0.36, 2.29, 0.5, 0.07),
    { g: ring(0.17, 0.018, PI, 18), c: '#3a6b35', at: [0, 2.37, 0.585], turn: [-0.35, 0, PI], size: [1, 0.55, 1] },
    ...[-1, 1].map((s): Bit => ({ g: ball(0.016, 8, 6), c: '#3a6b35', at: [s * 0.05, 2.42, 0.545] })),
  ],
  isle_daruma: () => [
    { g: turned([[0.36, 2.28], [0.52, 2.38], [0.545, 2.62], [0.45, 2.92], [0.22, 3.07], [0, 3.09]], 32), c: '#ea4b3d', low: '#b42a30' },
    { g: ring(0.4, 0.05, TAU, 32), c: '#9c2230', at: [0, 2.31, 0], turn: [PI / 2, 0, 0] },
    { g: ball(0.33, 24, 16), c: '#fff3dc', low: '#f3dcb8', at: [0, 2.7, 0.325], size: [1.02, 0.8, 0.86] },
    ...[-1, 1].flatMap((s): Bit[] => [
      { g: ball(0.088, 16, 12), c: '#ffffff', at: [s * 0.13, 2.72, 0.565], size: [1, 1, 0.5] },
      { g: ball(0.043, 12, 9), c: '#231a22', at: [s * 0.13, 2.72, 0.605] },
      { g: pipe([[s * 0.05, 2.83, 0.6], [s * 0.15, 2.89, 0.56], [s * 0.26, 2.84, 0.5]], 0.027, 7), c: '#2b1d22' },
      { g: pipe([[s * 0.03, 2.63, 0.615], [s * 0.12, 2.58, 0.585], [s * 0.2, 2.62, 0.54]], 0.017, 6), c: '#2b1d22' },
      { g: pipe([[s * 0.32, 2.42, 0.43], [s * 0.46, 2.5, 0.31], [s * 0.45, 2.66, 0.32], [s * 0.36, 2.58, 0.43]], 0.026, 6), c: gold, glow: 0.12 },
    ]),
    { g: ring(0.045, 0.014, PI, 12), c: '#c43a3d', at: [0, 2.575, 0.605], turn: [0, 0, PI] },
    { g: pipe([[-0.11, 2.45, 0.53], [0, 2.37, 0.525], [0.11, 2.45, 0.53]], 0.026, 6), c: gold, glow: 0.12 },
  ],
  isle_lantern: () => [
    { g: turned([[0.24, 2.4], [0.42, 2.48], [0.5, 2.68], [0.5, 2.8], [0.42, 3.0], [0.24, 3.08]], 30), c: '#ff8f4a', low: '#f2543f', glow: 0.55 },
    ...[2.49, 2.58, 2.69, 2.8, 2.9, 2.99].map((y): Bit => ({ g: ring(0.505 - ((y - 2.74) / 0.36) ** 2 * 0.17, 0.011, TAU, 34), c: '#b93a30', at: [0, y, 0], turn: [PI / 2, 0, 0] })),
    ...[2.39, 3.09].map((y): Bit => ({ g: rod(0.27, 0.27, 0.075, 28), c: '#2d2430', at: [0, y, 0] })),
    ...[2.35, 3.125].map((y): Bit => ({ g: ring(0.265, 0.018, TAU, 30), c: gold, glow: 0.15, at: [0, y, 0], turn: [PI / 2, 0, 0] })),
    { g: ring(0.1, 0.017, PI, 14), c: '#2d2430', at: [0, 3.13, 0] },
    // The word on the paper is only strokes: a lucky mark that is no letter.
    { g: rod(0.17, 0.17, 0.02, 26), c: '#fff4d6', glow: 0.55, at: [0, 2.74, 0.5], turn: [PI / 2, 0, 0] },
    { g: plate(crownShape, 0.014, 0.004), c: '#b93a30', at: [0, 2.68, 0.516], size: 0.46 },
    ...[-1, 1].flatMap((s): Bit[] => [
      { g: pipe([[s * 0.24, 2.38, 0], [s * 0.6, 2.2, 0.02], [s * 0.63, 1.9, 0.04]], 0.018, 6), c: '#b93a30' },
      { g: ball(0.045, 10, 8), c: gold, glow: 0.15, at: [s * 0.63, 1.87, 0.04] },
      { g: new THREE.ConeGeometry(0.05, 0.16, 10), c: '#ff8f4a', low: '#d8453b', at: [s * 0.63, 1.76, 0.04] },
    ]),
  ],
  isle_kabuto: () => {
    const bowl = 0.71;
    const plates = [[2.0, 0.72, 0.83], [1.86, 0.8, 0.91], [1.72, 0.88, 0.99]] as const;
    return [
      { g: hood(bowl, PI * 0.5), c: '#4d557c', low: '#2c3150', at: [0, 2.05, -0.04], size: [1, 0.9, 1] },
      ...Array.from({ length: 13 }, (_, i): Bit => {
        const t = -PI / 2 + ((i + 0.5) / 13) * PI;
        return { g: ring(bowl * 0.995, 0.012, PI, 28), c: gold, low: deep, at: [0, 2.05, -0.04], turn: [0, t, 0], size: [1, 0.905, 1] };
      }),
      { g: turned([[0.1, 2.67], [0.085, 2.72], [0.05, 2.74], [0.045, 2.79], [0, 2.8]], 16), c: gold, low: deep, glow: 0.1 },
      { g: ring(bowl, 0.035, TAU, 44), c: gold, low: deep, at: [0, 2.05, -0.04], turn: [PI / 2, 0, 0] },
      // The peak over the eyes and the plates that guard the neck.
      { g: new THREE.CylinderGeometry(0.72, 0.9, 0.12, 30, 1, true, -0.95, 1.9), c: '#3a4166', low: '#232844', at: [0, 2.02, -0.04] },
      ...plates.flatMap(([y, top, low], i): Bit[] => [
        { g: new THREE.CylinderGeometry(top, low, 0.15, 36, 1, true, 1.12, TAU - 2.24), c: i % 2 ? '#c8423c' : '#d9524a', low: '#8e2632', at: [0, y, -0.04] },
        { g: ring(low, 0.018, TAU - 2.24, 40), c: gold, low: deep, at: [0, y - 0.075, -0.04], turn: [PI / 2, 0, PI / 2 + 1.12 - PI + PI] },
      ]),
      ...[-1, 1].flatMap((s): Bit[] => [
        { g: plate((p) => {
          p.moveTo(0, -0.13);
          p.bezierCurveTo(s * 0.2, -0.13, s * 0.27, 0.02, s * 0.22, 0.18);
          p.bezierCurveTo(s * 0.12, 0.17, 0, 0.12, 0, 0.1);
          p.closePath();
        }, 0.03, 0.01), c: '#d9524a', low: '#a8323a', at: [s * 0.66, 2.03, 0.33], turn: [0, -s * 0.5, 0] },
        { g: ball(0.036, 10, 8), c: gold, glow: 0.12, at: [s * 0.77, 2.06, 0.42] },
      ]),
      // The great golden crescent.
      { g: plate((p) => {
        p.moveTo(-0.62, 0.62);
        p.bezierCurveTo(-0.6, 0.12, -0.3, -0.1, 0, -0.1);
        p.bezierCurveTo(0.3, -0.1, 0.6, 0.12, 0.62, 0.62);
        p.bezierCurveTo(0.46, 0.26, 0.24, 0.12, 0, 0.12);
        p.bezierCurveTo(-0.24, 0.12, -0.46, 0.26, -0.62, 0.62);
      }, 0.025, 0.012), c: '#ffe38f', low: '#e6a635', glow: 0.16, at: [0, 2.28, 0.66], turn: [-0.14, 0, 0] },
      { g: rod(0.1, 0.1, 0.05, 24), c: red, at: [0, 2.3, 0.69], turn: [PI / 2 - 0.14, 0, 0] },
      { g: ring(0.1, 0.018, TAU, 24), c: gold, glow: 0.12, at: [0, 2.3, 0.71], turn: [-0.14, 0, 0] },
      ...[-1, 1].map((s): Bit => ({ g: pipe([[s * 0.6, 1.98, 0.26], [s * 0.56, 1.72, 0.32], [s * 0.3, 1.5, 0.42]], 0.02, 6), c: '#fff2d0' })),
    ];
  },
};

// ---------------------------------------------------------------------------
// Trophies for the garden

/** A temple bell hanging from its frame, as wide as a small step. `swings`: only what moves, around the point where it hangs. */
export const bellPivot = 1.5;
export function bellBits(part: 'frame' | 'bell' | 'all' = 'all'): Bit[] {
  const wood = '#d2503f', dark = '#8f2f30', bronze = '#d9b25a', old = '#6f8f6d';
  const y = part === 'bell' ? -bellPivot : 0;
  const bell: Bit[] = [
    { g: turned([[0.31, 0.62], [0.32, 0.68], [0.275, 0.78], [0.262, 1.0], [0.24, 1.18], [0.15, 1.31], [0, 1.35]], 32), c: bronze, low: old, glow: 0.06, at: [0, y, 0] },
    { g: turned([[0.29, 0.64], [0.2, 0.9], [0, 1.0]], 24), c: '#3d4a3c', at: [0, y, 0] },
    ...[0.7, 0.93, 1.16].map((h, i): Bit => ({ g: ring([0.306, 0.268, 0.246][i]!, 0.014, TAU, 34), c: '#f0d283', at: [0, y + h, 0], turn: [PI / 2, 0, 0] })),
    ...Array.from({ length: 12 }, (_, i): Bit => ({ g: ball(0.021, 8, 6), c: '#f0d283', at: [Math.sin((i * TAU) / 12) * 0.262, y + 1.05, Math.cos((i * TAU) / 12) * 0.262] })),
    { g: rod(0.07, 0.07, 0.03, 18), c: '#ffe9a8', glow: 0.15, at: [0, y + 0.82, 0.276], turn: [PI / 2 - 0.1, 0, 0] },
    { g: ring(0.055, 0.02, TAU, 14), c: '#f0d283', at: [0, y + 1.39, 0] },
  ];
  if (part === 'bell') return bell;
  return [
    { g: box(1.3, 0.1, 0.8, 0.03), c: '#c3bfb4', low: '#8e8b84', at: [0, 0.05, 0] },
    ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].flatMap(([x, z]): Bit[] => [
      { g: rod(0.045, 0.055, 1.52, 12), c: wood, low: dark, at: [x! * 0.5, 0.83, z! * 0.27], turn: [-z! * 0.07, 0, x! * 0.06] },
      { g: rod(0.075, 0.085, 0.1, 12), c: '#3b3440', at: [x! * 0.54, 0.13, z! * 0.32] },
    ]),
    ...[-0.24, 0.24].map((z): Bit => ({ g: box(1.16, 0.075, 0.07, 0.02), c: wood, low: dark, at: [0, 1.5, z] })),
    { g: box(0.08, 0.09, 0.62, 0.02), c: dark, at: [0, 1.52, 0] },
    // The roof: two slopes with turned-up corners.
    ...[-1, 1].map((s): Bit => ({ g: plate((p) => {
      p.moveTo(-0.86, -0.02);
      p.quadraticCurveTo(0, 0.09, 0.86, -0.02);
      p.lineTo(0.66, 0.52);
      p.lineTo(-0.66, 0.52);
      p.closePath();
    }, 0.05, 0.014), c: '#5b7f8f', low: '#3f5f70', at: [0, 1.6, s * 0.46], turn: [-s * 1.02, s < 0 ? PI : 0, 0] })),
    { g: box(1.4, 0.09, 0.1, 0.035), c: '#7fa5b3', low: '#4d7182', at: [0, 1.9, 0] },
    ...[-1, 1].map((s): Bit => ({ g: ball(0.06, 10, 8), c: gold, glow: 0.12, at: [s * 0.7, 1.92, 0] })),
    // The log that strikes it.
    { g: rod(0.05, 0.05, 0.4, 12), c: '#b98352', low: '#8d5f3b', at: [0.48, 0.82, 0], turn: [0, 0, PI / 2] },
    ...[0.38, 0.6].map((x): Bit => ({ g: rod(0.009, 0.009, 0.66, 5), c: '#ead9ae', at: [x, 1.16, 0] })),
    ...(part === 'all' ? bell : []),
  ];
}

const decor: Record<string, () => Bit[]> = {
  // The prize of the sky course: the bell on a small cloud.
  sky_bell: () => [
    ...([[0, 0.17, 0, 0.36], [-0.4, 0.15, 0.1, 0.27], [0.42, 0.14, 0.06, 0.26], [0.16, 0.14, 0.3, 0.26], [-0.18, 0.13, -0.28, 0.26], [0.24, 0.14, -0.26, 0.24], [-0.2, 0.13, 0.32, 0.22]] as const).map(([x, h, z, r], i): Bit => ({ g: lump(r, `bell-cloud-${i}`, 0.1), c: '#ffffff', low: '#bcd6f2', glow: 0.1, at: [x, h, z], size: [1.15, 0.62, 1.1] })),
    ...bellBits().map((b) => shrink(b, 0.86, [0, 0.27, 0])),
  ],
  isle_snowman: () => [
    { g: lump(0.46, 'snow-low', 0.05), c: '#ffffff', low: '#c8dcf0', at: [0, 0.38, 0], size: [1, 0.86, 1] },
    { g: ball(0.33, 26, 18), c: '#ffffff', low: '#d8e8f6', at: [0, 0.94, 0], size: [1, 0.94, 1] },
    { g: ring(0.26, 0.07, TAU, 26), c: '#e4574a', low: '#b8363c', at: [0, 0.72, 0], turn: [PI / 2, 0, 0] },
    { g: box(0.13, 0.32, 0.06, 0.025), c: '#e4574a', low: '#b8363c', at: [0.17, 0.55, 0.36], turn: [-0.35, 0, 0.12] },
    { g: box(0.135, 0.05, 0.065, 0.02), c: '#ffe08a', at: [0.185, 0.45, 0.4], turn: [-0.35, 0, 0.12] },
    ...eyes(0.12, 1.0, 0.29, 0.04),
    ...cheeks(0.21, 0.92, 0.25, 0.05),
    { g: new THREE.ConeGeometry(0.045, 0.22, 10), c: '#ff9c3f', low: '#ff9c3f', at: [0, 0.94, 0.41], turn: [PI / 2, 0, 0] },
    smile(0.88, 0.3, 0.075),
    { g: new THREE.ConeGeometry(0.52, 0.26, 30), c: '#e9c987', low: '#bd9048', at: [0, 1.32, -0.01], turn: [0.05, 0, 0.07] },
    { g: ball(0.05, 10, 8), c: '#bd9048', at: [-0.01, 1.45, -0.01] },
    { g: lump(0.24, 'snow-hat', 0.14), c: '#ffffff', low: '#dbe9f6', at: [0.06, 1.37, 0.02], size: [1.1, 0.32, 1] },
    ...[-1, 1].flatMap((s): Bit[] => [
      { g: pipe([[s * 0.38, 0.52, 0.05], [s * 0.58, 0.68, 0.1], [s * 0.72, 0.86, 0.12]], 0.024, 6), c: '#7a5440' },
      { g: pipe([[s * 0.6, 0.71, 0.1], [s * 0.72, 0.7, 0.16]], 0.018, 6), c: '#7a5440' },
    ]),
    // A small lantern on one arm.
    { g: rod(0.008, 0.008, 0.16, 6), c: '#3b2a2a', at: [0.7, 0.76, 0.12] },
    { g: turned([[0.05, 0.47], [0.1, 0.51], [0.115, 0.57], [0.1, 0.64], [0.05, 0.67]], 16), c: '#ffc266', low: '#ff8a4c', glow: 0.75, at: [0.7, 0, 0.12] },
    ...[0.465, 0.675].map((y): Bit => ({ g: rod(0.055, 0.055, 0.025, 14), c: '#3b2a2a', at: [0.7, y, 0.12] })),
    ...[0.2, 0.38].map((y): Bit => ({ g: ball(0.035, 10, 8), c: '#3b3440', at: [-0.02, y + 0.06, 0.45 - (y - 0.2) * 0.08] })),
  ],
  isle_ghost_jar: () => [
    { g: turned([[0.4, 0], [0.44, 0.05], [0.42, 0.11], [0.36, 0.13]], 30), c: '#8a5a44', low: '#5f3a2f' },
    { g: turned([[0.36, 0.12], [0.41, 0.16], [0.42, 0.2]], 30), c: '#d8f6ff', low: '#8fd6ea', glow: 0.25 },
    { g: rod(0.38, 0.38, 0.03, 30), c: '#bfeef8', glow: 0.3, at: [0, 0.14, 0] },
    // The glass is its far side, the edges and two reflections, so the ghost inside is seen well.
    { g: turned([[0.4, 0.18], [0.43, 0.35], [0.43, 0.75], [0.36, 0.98]], 24, true, 1.35, TAU - 2.7), c: '#bdeefa', low: '#7fcfe6', glow: 0.22 },
    ...[0.2, 0.98].map((y): Bit => ({ g: ring(y < 0.5 ? 0.42 : 0.36, 0.02, TAU, 34), c: '#e6fbff', glow: 0.35, at: [0, y, 0], turn: [PI / 2, 0, 0] })),
    ...[0.7, 2.44, 3.85, 5.58].map((t): Bit => ({ g: pipe([[0, 0.2, 0.42], [0, 0.45, 0.445], [0, 0.75, 0.435], [0, 0.97, 0.36]], 0.012, 6), c: '#e6fbff', glow: 0.35, turn: [0, t, 0] })),
    { g: rod(0.37, 0.36, 0.06, 30), c: '#c7463f', low: '#992f38', at: [0, 1.02, 0] },
    { g: turned([[0.43, 0.97], [0.4, 1.03], [0.33, 1.1], [0.2, 1.16], [0, 1.18]], 30), c: '#e05a4b', low: '#b8363c' },
    { g: ring(0.375, 0.03, TAU, 30), c: '#f3dfae', low: '#cbb077', at: [0, 1.0, 0], turn: [PI / 2, 0, 0] },
    ...[-1, 1].map((s): Bit => ({ g: ring(0.07, 0.02, TAU, 16), c: '#f3dfae', at: [s * 0.08, 0.98, 0.42], turn: [0.1, s * 0.3, 0], size: [1.2, 0.8, 1] })),
    { g: box(0.13, 0.27, 0.012, 0.005), c: '#fff6da', at: [0, 0.99, 0.445], turn: [-0.05, 0, 0.04] },
    { g: box(0.025, 0.17, 0.016, 0.004), c: '#d8453b', at: [0, 0.99, 0.449], turn: [-0.05, 0, 0.04] },
    ...ghostBits().map((bit): Bit => shrink(bit, 0.46, [0, 0.2, -0.02])),
    ...[0, 1, 2].map((i): Bit => ({ g: ball(0.028, 8, 6), c: '#8ff0ff', glow: 1, at: [Math.sin(i * 2.3 + 1) * 0.28, 0.4 + i * 0.18, Math.cos(i * 2.3 + 1) * 0.24] })),
  ],
  isle_hill_flag: () => [
    ...hillModel(2.35, false, false).map((bit): Bit => shrink(bit, 0.24, [0, 0, 0])),
    ...kingFlag(HILL * 0.4).map((bit): Bit => shrink(bit, 0.62, [0, 0, 0])),
  ],
  isle_cup: () => [
    { g: box(0.72, 0.14, 0.56, 0.03), c: '#33232c', at: [0, 0.07, 0] },
    { g: box(0.6, 0.18, 0.46, 0.03), c: '#4a2f3a', low: '#33232c', at: [0, 0.22, 0] },
    { g: box(0.34, 0.1, 0.02, 0.008), c: '#ffe08a', low: '#e0a53a', glow: 0.1, at: [0, 0.22, 0.235] },
    { g: turned([[0.22, 0.31], [0.23, 0.35], [0.1, 0.41], [0.06, 0.52], [0.1, 0.58], [0.06, 0.62]], 28), c: gold, low: deep, glow: 0.1 },
    { g: turned([[0.06, 0.6], [0.22, 0.68], [0.34, 0.86], [0.36, 1.12], [0.4, 1.18], [0.37, 1.2], [0.33, 1.12], [0.3, 0.88], [0, 0.72]], 34), c: '#ffdf80', low: deep, glow: 0.1 },
    ...[-1, 1].flatMap((s): Bit[] => [
      { g: pipe([[s * 0.34, 1.08, 0], [s * 0.54, 1.1, 0], [s * 0.57, 0.9, 0], [s * 0.42, 0.78, 0], [s * 0.26, 0.76, 0]], 0.032, 9), c: gold, low: deep, glow: 0.1 },
      { g: pipe([[s * 0.3, 0.72, 0.13], [s * 0.36, 0.5, 0.2], [s * 0.3, 0.3, 0.27]], 0.025, 6), c: s < 0 ? '#e4574a' : '#fff4dc' },
    ]),
    { g: plate(crownShape, 0.03, 0.01), c: '#fff0b8', glow: 0.18, at: [0, 0.88, 0.345], turn: [-0.12, 0, 0], size: 0.62 },
    // The prize inside: tokens.
    ...[[0, 0.02, 0], [0.15, 0, 0.7], [-0.14, 0.01, 1.4], [0.03, 0.07, 2.2], [-0.05, 0.09, 0.4]].map(([x, y, t], i): Bit => ({ g: rod(0.11, 0.11, 0.03, 22), c: i % 2 ? '#ff8fae' : '#8fe0c8', low: i % 2 ? '#e0607f' : '#5bbd9f', at: [x!, 1.13 + y!, (i % 3) * 0.08 - 0.08], turn: [0.35 + i * 0.12, t!, 0.2] })),
    { g: star5(), c: '#fff3b8', low: '#ffc94d', glow: 0.45, at: [0, 1.36, 0], size: 0.8 },
  ],
};
function star5() {
  return plate((s) => {
    for (let i = 0; i < 10; i++) {
      const t = (i / 10) * TAU, r = i % 2 ? 0.085 : 0.19;
      if (i) s.lineTo(Math.sin(t) * r, Math.cos(t) * r);
      else s.moveTo(0, r);
    }
    s.closePath();
  }, 0.045, 0.016);
}
/** The same piece in a smaller model. */
export function shrink(bit: Bit, k: number, [x, y, z]: V3): Bit {
  const [px, py, pz] = bit.at ?? [0, 0, 0];
  const size = bit.size ?? 1;
  return { ...bit, at: [px * k + x, py * k + y, pz * k + z], size: typeof size === 'number' ? size * k : [size[0] * k, size[1] * k, size[2] * k] };
}

// ---------------------------------------------------------------------------

const made = new Map<string, THREE.BufferGeometry>();
export const keep = (key: string, bits: () => Bit[]) => {
  let g = made.get(key);
  if (!g) made.set(key, (g = model(bits())));
  return g;
};
export const shapeBits = (shape: Shape) => shapes[shape]();
export const shapeModel = (shape: Shape) => keep(`shape:${shape}`, shapes[shape]);
export const hillMesh = (r: number, snowy: boolean) => keep(`hill:${r}:${snowy}`, () => hillModel(r, snowy));
export const ghostModel = () => keep('ghost', ghostBits);
export const bombModel = () => keep('bomb', bombBits);
export const clawModel = () => keep('claw', clawBits);
export const holdModel = () => keep('hold', holdBits);
export const flagModel = () => keep('flag', flagBits);
export const oniModel = () => keep('oni', oniMask);
export const crownModel = () => keep('crown', crownBits);
export const hatModel = (id: string | null | undefined) => {
  // Not an item: the face of the master of the duels.
  if (id === 'master_tengu') return tenguModel();
  const bits = id ? hats[id] ?? pathHats[id] : null;
  return bits ? keep(id!, bits) : null;
};
/** A trophy of the token shop or a prize of the season path, for a model key of the gardens such as `decor:isle_cup:yuki`. */
export const trophyModel = (key: string) => {
  const id = key.startsWith('decor:') ? key.split(':')[1]! : '';
  const bits = decor[id] ?? pathDecor[id] ?? shoreDecor[id];
  return bits ? keep(id, bits) : null;
};

let paint: THREE.MeshStandardMaterial | undefined;
/** One material for all of them: painted vertices, some of which shine. */
export function isleMaterial(): THREE.MeshStandardMaterial {
  if (paint) return paint;
  paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide });
  return shine(paint);
}
export function shine<T extends THREE.Material>(m: T): T {
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float glow; varying float vGlow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = glow;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vGlow;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * vGlow;');
  };
  return m;
}
