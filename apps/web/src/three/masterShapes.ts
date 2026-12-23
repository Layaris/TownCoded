import * as THREE from 'three';
import { ball, blend, cord, feather, quill, sheet, type Part, type V3 } from './gearShapes';
import { paintParts } from './painted';
import type { BoneName } from './spiritParts';
import { bokken, fan, spear } from './Weapons';

/**
 * The tengu master and the mat where he teaches, modelled in code. His face and mane follow the head of a spirit, his wings the
 * chest: they become part of the body like the hats (`wornShapes.ts`), so he costs one draw call.
 */
export type Worn = Part & { bone?: BoneName; /** See-through: a mesh of its own, with this material. */ glass?: THREE.Material; /** The far wall of something see-through: it looks inwards on purpose. */ lining?: true };

const TAU = Math.PI * 2;
const { clamp, smoothstep } = THREE.MathUtils;
const bell = (d: number, w: number) => Math.exp(-(d * d) / (w * w));
const gold = (geometry: THREE.BufferGeometry, color = '#f0bb45'): Part => ({ geometry, color, roughness: 0.28, metalness: 0.4, glow: '#8a5a12', shine: 0.35 });

/** A lock of hair: wide and flat, thin at both ends, with darker lines along it. It lies on `out`, or on a ball around `centre`. */
export function lock(points: V3[], wide: number, thick: number, out: V3, ink: (t: number) => THREE.Color, rows = 12, centre?: THREE.Vector3): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const p = new THREE.Vector3(), t = new THREE.Vector3(), up = new THREE.Vector3(...out).normalize(), side = new THREE.Vector3(), n = new THREE.Vector3();
  const tone = new THREE.Color();
  return sheet(rows, 8, (u, v) => {
    curve.getPointAt(u, p);
    curve.getTangentAt(Math.min(0.999, u), t);
    if (centre) up.copy(p).sub(centre).setY((p.y - centre.y) * (p.y > centre.y ? 1 : 0.15)).normalize();
    side.crossVectors(t, up).normalize();
    n.crossVectors(side, t).normalize();
    const w = Math.pow(Math.sin(Math.PI * (0.10 + 0.90 * u)), 0.7) * (u > 0.999 ? 0 : 1), a = v * TAU;
    p.addScaledVector(side, Math.cos(a) * wide * w).addScaledVector(n, Math.sin(a) * thick * w);
    return [p.x, p.y, p.z];
  }, (u, v) => tone.copy(ink(u)).multiplyScalar(0.90 + 0.10 * Math.cos(v * TAU * 4)));
}
/** A fluffy ball of silk threads. */
const pompon = (at: V3, r: number, color: string): Part => ({
  geometry: sheet(18, 26, (u, v) => { const a = u * Math.PI, b = v * TAU, k = r * (1 + 0.10 * Math.sin(b * 13) * Math.sin(a * 11)); return [at[0] + Math.sin(a) * Math.cos(b) * k, at[1] + Math.cos(a) * k, at[2] + Math.sin(a) * Math.sin(b) * k]; },
    (u, v) => new THREE.Color(color).multiplyScalar(0.86 + 0.16 * Math.sin(v * TAU * 13) * Math.sin(u * Math.PI * 11)), true),
  color: '#ffffff', roughness: 0.95, glow: color, shine: 0.10,
});

/** How far the mask is from the middle of the head: `a` around (0 ahead), `y` up. */
function maskAt(a: number, y: number) {
  const x = Math.sin(a) * 0.55, s = Math.abs(x);
  const k = clamp((y - 1.74) / 0.66, -1, 1);
  let r = 0.585 * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(k), 2.6)), 0.42) + 0.012;
  if (y < 1.62) r = Math.max(r, 0.50 - (1.62 - y) * 0.16);
  r *= (1 - 0.26 * smoothstep(y, 1.98, 2.24)) * (1 - 0.24 * Math.sin(a) ** 2 * (1 - smoothstep(y, 1.22, 1.66)));
  const ahead = Math.max(0, Math.cos(a));
  // Brows like a roof, deep eyes, strong cheeks, two folds from the nose to the mouth, a chin that sticks out.
  r += ahead * (0.075 * bell(y - (1.895 + s * 0.30), 0.045) * smoothstep(s, 0.02, 0.10) * (1 - smoothstep(s, 0.36, 0.46)) * smoothstep(y, 1.8, 1.9)
    - 0.060 * bell(s - 0.205, 0.095) * bell(y - 1.79, 0.075)
    + 0.060 * bell(s - 0.30, 0.10) * bell(y - 1.635, 0.075)
    + 0.050 * bell(s, 0.09) * bell(y - 1.72, 0.12)
    - 0.022 * bell(s - (0.14 + (1.66 - y) * 0.55), 0.022) * bell(y - 1.58, 0.09)
    + 0.055 * bell(s, 0.13) * bell(y - 1.30, 0.07)
    - 0.050 * bell(y - (1.445 + s * s * 1.1), 0.032) * (1 - smoothstep(s, 0.17, 0.23))
    + 0.030 * bell(y - (1.495 + s * s * 1.1), 0.022) * (1 - smoothstep(s, 0.18, 0.25))
    + 0.032 * bell(y - (1.385 + s * s * 1.0), 0.026) * (1 - smoothstep(s, 0.15, 0.22))
    + 0.008 * Math.sin((y - 1.98 - s * 0.25) * 95) * bell(y - 2.05, 0.09) * (1 - smoothstep(s, 0.14, 0.26)));
  return r;
}
const onMask = (a: number, y: number, lift = 0): V3 => { const r = maskAt(a, y) + lift; return [Math.sin(a) * r, y, -0.03 + Math.cos(a) * r]; };

/** What the master wears instead of a hat. Same space as the body of the spirits. */
export function tenguParts(): Worn[] {
  const parts: Worn[] = [];
  const lacquer = blend([[0, '#8f1420'], [0.35, '#d22a26'], [0.7, '#f04a34'], [1, '#c8261f']]), tone = new THREE.Color(), black = new THREE.Color('#2a0a10'), warm = new THREE.Color('#ff7a4c');
  parts.push({
    geometry: sheet(66, 72, (u, v) => onMask((v - 0.5) * 3.7, 1.19 + u * 1.12), (u, v) => {
      const a = (v - 0.5) * 3.7, y = 1.19 + u * 1.12, s = Math.abs(Math.sin(a) * 0.55);
      tone.copy(lacquer(u));
      if (Math.cos(a) > 0) {
        tone.lerp(warm, 0.55 * bell(s - 0.30, 0.10) * bell(y - 1.65, 0.07) + 0.35 * bell(y - (1.93 + s * 0.30), 0.03) * (1 - smoothstep(s, 0.34, 0.44)));
        tone.lerp(black, clamp(0.85 * bell(s - 0.205, 0.105) * bell(y - 1.79, 0.070) + 0.6 * bell(s - (0.14 + (1.66 - y) * 0.55), 0.016) * bell(y - 1.58, 0.08) + 1.2 * bell(y - (1.445 + s * s * 1.1), 0.030) * (1 - smoothstep(s, 0.17, 0.21)), 0, 1));
      }
      return tone;
    }, true),
    color: '#ffffff', roughness: 0.26, glow: '#7a1410', shine: 0.18,
  });
  // The long nose, with its knots and a round tip.
  parts.push({ geometry: cord([[0, 1.72, 0.50], [0, 1.735, 0.66], [0, 1.77, 0.86], [0, 1.815, 1.06], [0, 1.85, 1.20]], (t) => 0.118 * Math.pow(1 - t, 0.9) + 0.052 + 0.020 * bell(t - 0.93, 0.10) + 0.006 * Math.sin(t * 40), 34, 22, false, (t) => tone.copy(lacquer(0.45 + 0.25 * t)).lerp(warm, 0.8 * smoothstep(t, 0.72, 1))), color: '#ffffff', roughness: 0.22, glow: '#8a1a12', shine: 0.2 });
  for (const s of [-1, 1]) {
    parts.push({ geometry: ball([s * 0.088, 1.655, 0.555], 0.062, [1.1, 0.85, 1.1], 16), color: '#dd3428', roughness: 0.26, glow: '#7a1410', shine: 0.2 });
    // Eyes of gold with a black pupil, that glare from under the brow.
    const eye = onMask(s * 0.385, 1.785, -0.030);
    parts.push({ geometry: ball([0, 0, 0], 0.088, [1.12, 0.92, 0.75], 24).rotateY(s * 0.36).translate(...eye), color: '#ffd23e', roughness: 0.12, glow: '#ffb81a', shine: 0.55 });
    const pupil = onMask(s * 0.350, 1.78, 0.031);
    parts.push({ geometry: ball([0, 0, 0], 0.036, [0.9, 1.1, 0.5], 16).rotateY(s * 0.36).translate(...pupil), color: '#140a0e', roughness: 0.1 });
    parts.push({ geometry: ball([pupil[0] - 0.012, pupil[1] + 0.018, pupil[2] + 0.015], 0.011, [1, 1, 0.6], 8), color: '#ffffff', glow: '#ffffff', shine: 0.9 });
    // The lids: a dark rim that cuts the eye.
    parts.push({ geometry: cord([-0.17, -0.09, 0, 0.09, 0.17].map((d) => onMask(s * 0.385 + s * d, 1.828 + d * 0.30 - d * d * 0.5, 0.030)), (t) => 0.021 * Math.sin(Math.PI * (0.1 + 0.8 * t)), 14, 8), color: '#5a0c14', roughness: 0.3 });
    // Golden fangs.
    parts.push(gold(new THREE.ConeGeometry(0.019, 0.075, 10).rotateX(Math.PI).rotateY(0).translate(...onMask(s * 0.225, 1.440, 0.012))));
  }
  for (let i = -3; i <= 3; i++) parts.push({ geometry: ball(onMask(i * 0.056, 1.462 + i * i * 0.0012, -0.014), 0.017, [0.95, 1.15, 0.6], 8), color: '#fff3d6', roughness: 0.25 });

  const white = blend([[0, '#d8d3cf'], [0.25, '#fffdf6'], [0.75, '#fff9ec'], [1, '#dcd6de']]);
  const hair = (geometry: THREE.BufferGeometry, bone?: BoneName): Worn => ({ geometry, color: '#ffffff', roughness: 0.55, glow: '#8f8a94', shine: 0.16, bone });
  // Brows like brushes thrown up, a moustache, a beard down to the chest.
  for (const s of [-1, 1]) {
    for (let i = 0; i < 8; i++) {
      const k = i / 7, root = onMask(s * (0.10 + k * 0.50), 1.915 + k * 0.10, 0.012);
      parts.push(hair(lock([root, [root[0] + s * (0.06 + k * 0.05), root[1] + 0.055 + 0.02 * k, root[2] + 0.070 - k * 0.02], [root[0] + s * (0.15 + k * 0.08), root[1] + 0.13 + k * 0.05, root[2] + 0.055 - k * 0.05], [root[0] + s * (0.22 + k * 0.12), root[1] + 0.25 + k * 0.06, root[2] - 0.01 - k * 0.09]], 0.044, 0.022, [0, 0.4, 1], white, 9)));
    }
    for (let i = 0; i < 5; i++) {
      const k = i / 4, root = onMask(s * (0.05 + k * 0.13), 1.545 - k * 0.012, 0.012);
      parts.push(hair(lock([root, [root[0] + s * 0.09, root[1] - 0.015 - k * 0.012, root[2] + 0.050], [root[0] + s * (0.19 + k * 0.03), root[1] - 0.10 - k * 0.02, root[2] + 0.025], [root[0] + s * (0.25 + k * 0.05), root[1] - 0.25 + k * 0.05, root[2] + 0.01]], 0.032, 0.018, [0, 0.3, 1], white, 9)));
    }
  }
  for (let r = 0; r < 3; r++) for (let i = 0; i < 9 - r * 2; i++) {
    const k = (i / (8 - r * 2)) * 2 - 1, root = onMask(k * (0.40 - r * 0.09), 1.315 - (1 - k * k) * 0.04 + r * 0.018, 0.004 + r * 0.014), l = (0.50 - 0.20 * k * k) * (1 - r * 0.22);
    parts.push(hair(lock([root, [root[0] * 1.04, root[1] - l * 0.30, root[2] + 0.055], [root[0] * 0.80, root[1] - l * 0.68, root[2] + 0.045 + r * 0.02], [root[0] * 0.40 + 0.02 * Math.sin(i * 2.3), root[1] - l, root[2] + 0.02 + r * 0.03]], 0.058, 0.032, [0, 0, 1], white, 10)));
  }
  const skull = new THREE.Vector3(0, 1.80, -0.075);
  // The mane: a cap, then locks that fall in layers from the crown.
  parts.push(hair(sheet(16, 36, (u, v) => { const a = v * TAU, t = u * (1.72 - 0.80 * Math.pow(Math.max(0, Math.cos(a)), 0.6) + 0.16 * bell(Math.sin(a), 0.12) * Math.max(0, Math.cos(a))), r = 0.640 + 0.008 * Math.sin(a * 22); return [Math.sin(a) * Math.sin(t) * r, 1.80 + Math.cos(t) * 0.60, -0.075 + Math.cos(a) * Math.sin(t) * r]; }, (_, v) => tone.copy(white(0.5)).multiplyScalar(0.90 + 0.08 * Math.sin(v * TAU * 22)))));
  for (let layer = 0; layer < 3; layer++) for (let i = 0; i < 15 - layer; i++) {
    const n = 14 - layer, a = Math.PI + ((i / n) * 2 - 1) * (2.02 - layer * 0.06) + layer * 0.05, s = Math.sin(a), c = Math.cos(a), front = clamp((Math.cos(a) + 0.5) * 1.2, 0, 1);
    const top = 0.30 + layer * 0.13, long = 1.05 - layer * 0.18 - front * 0.10 + 0.07 * Math.sin(i * 2.9 + layer), r = 0.630 + layer * 0.012 - layer * layer * 0.004;
    const y0 = 1.80 + Math.sqrt(Math.max(0, 1 - top * top)) * 0.60;
    const tip = 2.30 - long, down = (k: number) => 2.02 - layer * 0.04 + (tip - 2.02 + layer * 0.04) * k;
    parts.push(hair(lock([[s * top * r, y0, -0.075 + c * top * r], [s * r * 0.97, down(0), -0.07 + c * r * 0.95], [s * (r + 0.045), down(0.36), -0.07 + c * (r + 0.02)], [s * (r + 0.005), down(0.72), -0.07 + c * (r - 0.01)], [s * (r + 0.10 + 0.03 * Math.sin(i * 1.7)), tip, -0.09 + c * (r + 0.06)]], 0.125 - layer * 0.010, 0.042, [s, 0.15, c], white, 16, skull)));
  }
  // The small black cap of the mountain monks, tied under the chin with a red cord.
  const cap = (geometry: THREE.BufferGeometry): Part => ({ geometry: geometry.rotateX(0.30).translate(0, 2.345, 0.155), color: '#1d1a2a', roughness: 0.22, glow: '#26224a', shine: 0.2 });
  const side = new THREE.CylinderGeometry(0.150, 0.185, 0.185, 12, 1).toNonIndexed(), lid = new THREE.CylinderGeometry(0.028, 0.150, 0.080, 12, 1).toNonIndexed().translate(0, 0.132, 0);
  for (const g of [side, lid]) { g.computeVertexNormals(); parts.push(cap(g)); }
  for (let i = 0; i < 12; i++) { const a = ((i + 0.5) / 12) * TAU; parts.push(cap(cord([[Math.sin(a) * 0.182, -0.085, Math.cos(a) * 0.182], [Math.sin(a) * 0.150, 0.092, Math.cos(a) * 0.150], [Math.sin(a) * 0.03, 0.168, Math.cos(a) * 0.03]], 0.0075, 6, 5))); }
  for (const [r, y, w] of [[0.189, -0.082, 0.017], [0.155, 0.090, 0.011]] as const) parts.push(gold(new THREE.TorusGeometry(r, w, 8, 36).rotateX(Math.PI / 2 + 0.30).translate(0, 2.345 + y * 0.955, 0.155 + y * 0.295)));
  parts.push(gold(ball([0, 2.345 + 0.180 * 0.955, 0.155 + 0.18 * 0.295], 0.034, [1, 0.8, 1])));
  for (const s of [-1, 1]) parts.push({ geometry: cord([[s * 0.17, 2.31, 0.17], [s * 0.42, 2.14, 0.27], [s * 0.585, 1.80, 0.12], [s * 0.53, 1.45, 0.17], [s * 0.26, 1.21, 0.36], [s * 0.03, 1.16, 0.48]], 0.0165, 34, 7), color: '#d8263a', roughness: 0.6 });

  // The sash with the pompoms, on the chest.
  for (const s of [-1, 1]) {
    parts.push({ bone: 'chest', geometry: sheet(14, 4, (u, v) => { const x = s * (0.225 - 0.055 * u + (v - 0.5) * 0.085), y = 1.255 - u * 0.36; return [x, y, 0.232 + 0.085 * Math.sin(Math.min(1, u * 1.5 + 0.12) * Math.PI * 0.5) + 0.008 * Math.cos((v - 0.5) * Math.PI)]; }, (_, v) => tone.set(v < 0.2 || v > 0.8 ? '#f0bb45' : '#5a2a86'), s < 0), color: '#ffffff', roughness: 0.6 });
    for (const [y, x, z] of [[1.135, 0.205, 0.405], [0.965, 0.182, 0.422]] as const) parts.push({ ...pompon([s * x, y, z], 0.072, '#ff8a2e'), bone: 'chest' });
  }
  // Crow wings, half open: long feathers, then two rows of shorter ones over their roots.
  const ink = (seed: number) => { const f = blend([[0, '#17132a'], [0.5, '#2c2650'], [0.85, seed % 3 ? '#41408a' : '#3a5a96'], [1, '#6a5fc0']]); return (t: number, k: number) => f(t).multiplyScalar(0.92 + 0.08 * Math.sin((t * 34 - Math.abs(k) * 4) * 2)); };
  for (const s of [-1, 1]) {
    for (const [row, n, long, wide, lift] of [[0, 8, 1.00, 0.135, 0], [1, 7, 0.60, 0.120, 0.030], [2, 6, 0.36, 0.100, 0.055]] as const) for (let i = 0; i < n; i++) {
      const k = i / (n - 1), l = long * (1 - 0.38 * k), lean = -s * (0.55 + k * 1.55), at: V3 = [s * (0.10 + (1 - k) * 0.13), 1.20 + (1 - k) * 0.07 - k * 0.16, -0.315 - i * 0.006 - lift];
      for (const g of [...feather(l, wide * (row ? 1 : 1 - k * 0.2), -s * 0.16, ink(i + row), i, row ? 9 : 22, 4), ...(row ? [] : [quill(l, -s * 0.16, -0.05, 0.009)])]) {
        parts.push({ bone: 'chest', geometry: g.rotateY(Math.PI).rotateX(-0.10 - row * 0.05).rotateZ(lean).rotateY(s * 0.42).translate(...at), color: g.hasAttribute('color') ? '#ffffff' : '#5a55a8', roughness: 0.4, glow: '#3a3590', shine: 0.12 });
      }
    }
    parts.push({ bone: 'chest', geometry: cord([[s * 0.06, 1.05, -0.30], [s * 0.14, 1.18, -0.36], [s * 0.26, 1.29, -0.42], [s * 0.38, 1.34, -0.47]], (t) => 0.058 * (1 - t * 0.55), 14, 10), color: '#221c3c', roughness: 0.55, glow: '#2c2860', shine: 0.15 });
  }
  return parts;
}

/** Pieces of a weapon put somewhere else: lifted from the hand to the rack. */
const placed = (parts: Part[], m: THREE.Matrix4) => parts.map((p) => ({ ...p, geometry: p.geometry.applyMatrix4(m) }));
const stand = (x: number, y: number, z: number, lean: number, size: number, turn = 0) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2 - 0.05, 0, turn)).premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), lean)), new THREE.Vector3(size, size, size));

/** A bar with rounded edges between two points, square section. */
function beam(from: V3, to: V3, w: number, h: number, bow = 0) {
  const a = new THREE.Vector3(...from), d = new THREE.Vector3(...to).sub(a), up = Math.abs(d.y) > d.length() * 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
  const side = new THREE.Vector3().crossVectors(d, up).normalize(), top = new THREE.Vector3().crossVectors(side, d).normalize(), p = new THREE.Vector3();
  const rows = [0, 0, 0.012, 0.25, 0.5, 0.75, 0.988, 1, 1];
  return sheet(8, 16, (_, v, row) => {
    const u = rows[row]!, b = v * TAU, end = row === 0 || row === 8 ? 0 : row === 1 || row === 7 ? 0.86 : 1;
    const f = (k: number) => Math.sign(k) * Math.pow(Math.abs(k), 0.32);
    p.copy(a).addScaledVector(d, u).addScaledVector(side, (f(Math.cos(b)) * w * end) / 2).addScaledVector(top, (f(Math.sin(b)) * h * end) / 2 + bow * (2 * u - 1) ** 2);
    return [p.x, p.y, p.z];
  });
}

function dojoParts(): Part[] {
  const parts: Part[] = [];
  const wood = (geometry: THREE.BufferGeometry, color = '#7a4a2a'): Part => ({ geometry, color, roughness: 0.55 });
  const red = (geometry: THREE.BufferGeometry, color = '#c5322c'): Part => ({ geometry, color, roughness: 0.28, glow: '#4a0c0c', shine: 0.15 });
  // The low floor: planks at the edge, joined at the corners by brass.
  parts.push(wood(new THREE.BoxGeometry(2.36, 0.05, 2.36).translate(0, 0.03, 0), '#4e2f1c'));
  for (const s of [-1, 1]) {
    parts.push(wood(beam([-1.26, 0.045, s * 1.205], [1.26, 0.045, s * 1.205], 0.10, 0.09), '#8a5530'), wood(beam([s * 1.205, 0.045, -1.16], [s * 1.205, 0.045, 1.16], 0.10, 0.09), '#8a5530'));
    for (const q of [-1, 1]) {
      parts.push(gold(new THREE.BoxGeometry(0.135, 0.075, 0.135).translate(s * 1.205, 0.058, q * 1.205), '#d9a238'));
      parts.push(gold(ball([s * 1.205, 0.098, q * 1.205], 0.030, [1, 0.5, 1]), '#ffe08a'));
    }
  }
  // Four mats of rush: threads side by side, a slight cushion, a hem of green silk with gold flowers.
  const rush = new THREE.Color(), pale = ['#d6d79a', '#c6cb84'];
  for (const [x, z, i] of [[-1, -1, 0], [1, -1, 1], [-1, 1, 1], [1, 1, 0]] as const) {
    const cx = x * 0.575, cz = z * 0.575, half = 0.560, along = i === 0;
    parts.push({ geometry: sheet([0, 0.07, 0.5, 0.93, 1], 84, (u, v) => {
      const edge = Math.min(u, 1 - u, v, 1 - v), y = 0.108 + 0.010 * Math.min(1, edge * 14), a = (u * 2 - 1) * half, b = (v * 2 - 1) * half;
      return along ? [cx + a, y, cz - b] : [cx + b, y, cz + a];
    }, (u, v) => rush.set(pale[i]!).multiplyScalar((Math.round(v * 84) % 2 ? 0.84 : 1.03) * (0.97 + 0.05 * Math.sin(u * 50 + Math.round(v * 84) * 1.7)))), color: '#ffffff', roughness: 0.9 });
    parts.push({ geometry: new THREE.BoxGeometry(half * 2, 0.05, half * 2).translate(cx, 0.082, cz), color: '#a5a865', roughness: 0.9 });
    for (const s of [-1, 1]) {
      const hem = new THREE.BoxGeometry(along ? half * 2 : 0.078, 0.014, along ? 0.078 : half * 2);
      const off = s * (half - 0.039);
      parts.push({ geometry: hem.translate(cx + (along ? 0 : off), 0.116, cz + (along ? off : 0)), color: '#1f5a4c', roughness: 0.5, glow: '#0c3a30', shine: 0.15 });
      for (let k = 0; k < 9; k++) {
        const q = (k / 8 - 0.5) * 1.0;
        parts.push(gold(new THREE.CylinderGeometry(0.019, 0.019, 0.006, k % 2 ? 4 : 6).translate(cx + (along ? q : off), 0.1245, cz + (along ? off : q)), '#ffd470'));
      }
    }
  }
  // The rack behind him, lacquered, with a top beam turned up like the roof of a gate.
  for (const s of [-1, 1]) {
    parts.push(red(beam([s * 0.86, 0.05, -1.36], [s * 0.84, 1.42, -1.36], 0.115, 0.115)));
    parts.push(wood(beam([s * 0.87, 0.055, -1.60], [s * 0.87, 0.055, -1.12], 0.15, 0.11), '#33222a'));
    for (const y of [0.17, 1.30]) parts.push(gold(new THREE.BoxGeometry(0.133, 0.055, 0.133).translate(s * 0.86, y, -1.36)));
  }
  parts.push(red(beam([-1.06, 1.50, -1.36], [1.06, 1.50, -1.36], 0.15, 0.10, 0.085)), { ...wood(beam([-1.12, 1.566, -1.36], [1.12, 1.566, -1.36], 0.19, 0.045, 0.092), '#26202e'), roughness: 0.3 });
  for (const s of [-1, 1]) parts.push(gold(ball([s * 1.115, 1.655, -1.36], 0.045, [1, 0.8, 1.6])));
  for (const y of [0.42, 1.10]) parts.push(red(beam([-0.84, y, -1.36], [0.84, y, -1.36], 0.075, 0.085), '#a8262a'));
  for (const x of [-0.58, 0.36, 0.64]) for (const s of [-1, 1]) parts.push(gold(cord([[x + s * 0.062, 1.10, -1.33], [x + s * 0.066, 1.10, -1.245], [x + s * 0.050, 1.125, -1.215]], 0.0115, 8, 6)));
  parts.push(...placed(bokken(true), stand(-0.58, 0.48, -1.255, 0.04, 1.12)), ...placed(spear(true), stand(0.36, 0.98, -1.255, -0.035, 0.98)), ...placed(bokken(true), stand(0.64, 0.40, -1.255, -0.05, 0.95)));
  // The war fan hung in the middle, open, its sun facing the mat.
  parts.push(...placed(fan(true), new THREE.Matrix4().compose(new THREE.Vector3(-0.12, 0.62, -1.27), new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0)), new THREE.Vector3(0.95, 0.95, 0.95))));
  // Two paper lanterns at the front corners, soft at night.
  for (const s of [-1, 1]) {
    const x = s * 1.12, z = 1.12;
    parts.push(wood(new THREE.CylinderGeometry(0.095, 0.115, 0.035, 20).translate(x, 0.122, z), '#2c2028'), wood(new THREE.CylinderGeometry(0.085, 0.095, 0.04, 20).translate(x, 0.475, z), '#2c2028'));
    const paper = blend([[0, '#ff9a3c'], [0.5, '#ffe7a8'], [1, '#ffb254']]);
    parts.push({ geometry: sheet(40, 16, (u, v) => { const a = v * TAU, r = 0.082 + 0.078 * Math.pow(Math.sin(Math.PI * u), 0.7) + 0.0045 * Math.cos(u * TAU * 10); return [x + Math.sin(a) * r, 0.14 + u * 0.32, z + Math.cos(a) * r]; }, (u) => paper(u).multiplyScalar(0.92 + 0.08 * Math.cos(u * TAU * 10)), true), color: '#ffffff', roughness: 0.8, glow: '#ffb050', shine: 0.62 });
    parts.push(gold(new THREE.TorusGeometry(0.086, 0.008, 6, 26).rotateX(Math.PI / 2).translate(x, 0.458, z)), gold(new THREE.TorusGeometry(0.05, 0.007, 6, 18, Math.PI).translate(x, 0.495, z)));
    // The mark of the school: a red feather painted on the paper.
    for (const g of feather(0.19, 0.036, 0.1, () => tint.set('#c9262c'), 1, 10, 4)) parts.push({ geometry: g.rotateY(0).translate(x - 0.008, 0.205, z + 0.150), color: '#ffffff', roughness: 0.8, glow: '#80100c', shine: 0.4 });
  }
  return parts;
}
const tint = new THREE.Color();

const made = new Map<string, THREE.BufferGeometry>();
const once = (key: string, parts: () => Part[]) => made.get(key) ?? made.set(key, paintParts(parts())).get(key)!;
/** The face alone, for its picture: in the game it is part of his body. */
export const tenguModel = () => once('tengu', tenguParts);
export const dojoModel = () => once('dojo', dojoParts);
