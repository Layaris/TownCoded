import * as THREE from 'three';
import type { Part } from './voxel';

/**
 * Boxes written in code, dressed like the models of `scripts/homes`: soft edges and the grain of what they are made of (`matter.ts`).
 * For what changes shape with the home (corridor, stairs, sliding doors) and so cannot be a file. Drawn with `paintMaterial(side, true)`.
 */
export type Matter = 'wood' | 'straw' | 'plaster' | 'cloth' | 'stone' | 'glaze' | 'washi';
/** Order on the picture and tiles covered by one repeat, as in `scripts/homes/kit.py`; the rest is roughness and own light. */
const KINDS: Record<Matter, { layer: number; span: number; rough: number; light?: number }> = {
  wood: { layer: 1, span: 0.62, rough: 0.8 },
  straw: { layer: 2, span: 0.42, rough: 0.9 },
  plaster: { layer: 4, span: 0.56, rough: 0.92 },
  cloth: { layer: 5, span: 0.2, rough: 0.9 },
  stone: { layer: 6, span: 0.8, rough: 0.8 },
  glaze: { layer: 7, span: 0.5, rough: 0.42 },
  washi: { layer: 8, span: 0.6, rough: 0.9, light: 0.16 },
};

/** Twelve edges and eight corners join the vertices of the six faces: every face keeps its own four. */
const FACES = [0, 1, 2].flatMap((axis) => [-1, 1].map((side) => ({ axis, side })));
/** Vertex of face `f` in the corner with these signs. */
const at = (axis: number, sign: readonly number[]) => (axis * 2 + (sign[axis]! > 0 ? 1 : 0)) * 4 + (sign[(axis + 1) % 3]! > 0 ? 1 : 0) + (sign[(axis + 2) % 3]! > 0 ? 2 : 0);
const CORNERS = [-1, 1].flatMap((x) => [-1, 1].flatMap((y) => [-1, 1].map((z) => [x, y, z] as const)));
const INDEX = (() => {
  const out: number[] = [];
  const quad = (a: number, b: number, c: number, d: number) => out.push(a, b, c, a, c, d);
  for (const { axis, side } of FACES) {
    const f = (axis * 2 + (side > 0 ? 1 : 0)) * 4;
    if (side > 0) quad(f, f + 1, f + 3, f + 2);
    else quad(f, f + 2, f + 3, f + 1);
  }
  for (let a = 0; a < 3; a++) for (const sb of [-1, 1]) for (const sc of [-1, 1]) {
    // The edge along `a`, between the faces of the other two axes.
    const b = (a + 1) % 3, c = (a + 2) % 3;
    const sign = (s: number) => { const v = [0, 0, 0]; v[a] = s; v[b] = sb; v[c] = sc; return v; };
    const [p, q, r, s] = [at(b, sign(-1)), at(b, sign(1)), at(c, sign(1)), at(c, sign(-1))];
    if (sb * sc > 0) quad(p, s, r, q);
    else quad(p, q, r, s);
  }
  for (const sign of CORNERS) {
    const [x, y, z] = [at(0, sign), at(1, sign), at(2, sign)];
    if (sign[0] * sign[1] * sign[2] > 0) out.push(x, y, z);
    else out.push(x, z, y);
  }
  return out;
})();

export function boardGeometry(parts: readonly Part[], matterOf: (color: string) => Matter, scale = 1, soft = 0.022): THREE.BufferGeometry {
  const many = parts.length * 24;
  const position = new Float32Array(many * 3), normal = new Int8Array(many * 4), grain = new Int16Array(many * 4);
  const paint = new Uint16Array(many * 4), glow = new Uint16Array(many * 4);
  const index = new Uint32Array(parts.length * INDEX.length);
  const tone = new THREE.Color();
  parts.forEach((part, n) => {
    const size = [part[3], part[4], part[5]];
    const kind = KINDS[matterOf(part[6])];
    const bevel = Math.min(soft, Math.min(...size) * 0.32);
    // The grain runs along the longest side; no two boards show the same piece of it.
    const long = size.indexOf(Math.max(...size));
    const shift = [(n * 0.377) % 1, (n * 0.613) % 1];
    tone.set(part[6]);
    // Boards of the same colour are never quite alike.
    const alike = kind.layer === 1 ? 0.93 + ((n * 0.7548) % 1) * 0.14 : 1;
    for (const { axis, side } of FACES) for (let k = 0; k < 4; k++) {
      const v = n * 24 + (axis * 2 + (side > 0 ? 1 : 0)) * 4 + k;
      const from = [0, 0, 0];
      from[axis] = (side * size[axis]!) / 2;
      from[(axis + 1) % 3] = (k & 1 ? 1 : -1) * (size[(axis + 1) % 3]! / 2 - bevel);
      from[(axis + 2) % 3] = (k & 2 ? 1 : -1) * (size[(axis + 2) % 3]! / 2 - bevel);
      for (let i = 0; i < 3; i++) position[v * 3 + i] = (part[i] as number) + size[i]! / 2 + from[i]!;
      normal[v * 4 + axis] = side * 127;
      const along = long === axis ? (axis + 1) % 3 : long, across = 3 - axis - along;
      const step = 1000 / (kind.span * scale);
      const uv = [from[along]! * step + shift[0]! * 1000, (from[across]! + axis * 0.37) * step + shift[1]! * 1000];
      grain.set(kind.layer === 2 ? [uv[1]!, uv[0]!, kind.layer] : [uv[0]!, uv[1]!, kind.layer], v * 4);
      const dark = long === axis && kind.layer === 1 ? 0.7 : 1;
      paint.set([tone.r, tone.g, tone.b].map((c) => Math.min(1, c * alike * dark) * 65535).concat(kind.rough * 65535), v * 4);
      if (kind.light) glow.set([tone.r, tone.g, tone.b].map((c) => c * kind.light! * 65535), v * 4);
    }
    for (let i = 0; i < INDEX.length; i++) index[n * INDEX.length + i] = n * 24 + INDEX[i]!;
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 4, true));
  geometry.setAttribute('paint', new THREE.BufferAttribute(paint, 4, true));
  geometry.setAttribute('glow', new THREE.BufferAttribute(glow, 4, true));
  geometry.setAttribute('grain', new THREE.BufferAttribute(grain, 4));
  geometry.setIndex(new THREE.BufferAttribute(index, 1));
  geometry.computeBoundingSphere();
  return geometry;
}
