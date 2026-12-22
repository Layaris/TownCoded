import { type RefObject } from 'react';
import * as THREE from 'three';
import { type FightStyle } from '@towncoded/shared';
import { ball, blend, cord, sheet, type Part, type V3 } from './gearShapes';
import { paintMaterial, paintParts } from './painted';

/**
 * What a fighting style holds, modelled in code. Every weapon is gripped at the origin and points ahead (+z), so the
 * poses of a duel only say where it aims. `far`: the same with fewer points, for the rack of the master.
 */
const TAU = Math.PI * 2;
const GOLD = '#f0bb45';
const gold = (geometry: THREE.BufferGeometry, color = GOLD): Part => ({ geometry, color, roughness: 0.28, metalness: 0.4, glow: '#8a5a12', shine: 0.35 });
const hoop = (r: number, w: number, z: number, sides = 24) => new THREE.TorusGeometry(r, w, 8, sides).translate(0, 0, z);
/** A turned piece around z: pairs of radius and place. */
const turned = (points: readonly (readonly [number, number])[], sides = 24) => new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), sides).rotateX(Math.PI / 2);

/** Thinner between two points, where the hands close: fingers must go around it. */
function slim(parts: Part[], k: number, from: number, to: number): Part[] {
  const { smoothstep } = THREE.MathUtils;
  for (const { geometry } of parts) {
    const p = geometry.attributes.position!;
    for (let i = 0; i < p.count; i++) {
      const z = p.getZ(i), w = 1 - (1 - k) * smoothstep(z, from - 0.03, from) * (1 - smoothstep(z, to - 0.02, to + 0.012));
      p.setXY(i, p.getX(i) * w, p.getY(i) * w);
    }
  }
  return parts;
}

/** A practice sword of bamboo: four staves tied together, leather on the tip and on the grip, a yellow cord down the back. */
export function bokken(far = false): Part[] {
  const parts: Part[] = [];
  const from = 0.17, to = 1.24, long = to - from;
  const cane = blend([[0, '#e2b45c'], [0.45, '#f6dc8f'], [0.8, '#eed79a'], [1, '#d9b868']]);
  const knots = [0.17, 0.39, 0.60, 0.80];
  for (let k = 0; k < 4; k++) {
    const a = Math.PI / 4 + (k * Math.PI) / 2;
    parts.push({
      geometry: sheet(far ? 16 : 46, far ? 6 : 10, (u, v) => {
        // Each stave is the outer skin of the cane: round outside, flat inside, a swelling at the knots.
        const near = Math.min(...knots.map((n) => Math.abs(u - n)));
        const swell = 1 + 0.13 * Math.exp(-near * near * 9000) - 0.05 * Math.exp(-((near - 0.018) ** 2) * 9000);
        const w = (0.041 - 0.013 * u) * swell, b = v * TAU, out = Math.max(Math.cos(b), -0.25);
        const x = Math.sin(b) * w * 0.70, y = out * w * 0.74 + w * 0.40;
        return [Math.sin(a) * y + Math.cos(a) * x, Math.cos(a) * y - Math.sin(a) * x, from + u * long];
      }, (u, v) => {
        const near = Math.min(...knots.map((n) => Math.abs(u - n)));
        return cane(u).multiplyScalar((near < 0.006 ? 0.55 : near < 0.02 ? 1.08 : 1) * (0.94 + 0.06 * Math.sin(v * 60 + k * 2)));
      }, true),
      color: '#ffffff', roughness: 0.42,
    });
  }
  const leather = (geometry: THREE.BufferGeometry, color = '#f3ead6'): Part => ({ geometry, color, roughness: 0.75 });
  // The cap on the tip, the band at two thirds, the grip with its stitches.
  parts.push(leather(turned([[0.043, 1.165], [0.046, 1.18], [0.045, 1.235], [0.036, 1.262], [0, 1.270]])));
  for (let i = 0; i < 4; i++) parts.push(leather(hoop(0.0475, 0.0062, 0.905 + i * 0.012), i % 2 ? '#fff7e6' : '#d8c7a2'));
  parts.push(leather(ball([0, 0.055, 0.923], 0.013)));
  parts.push({ geometry: cord([[0, 0.044, 1.20], [0, 0.051, 0.93], [0, 0.056, 0.5], [0, 0.062, 0.19]], 0.0052, far ? 6 : 20, far ? 4 : 6), color: '#ffc22e', roughness: 0.5 });
  parts.push(leather(turned([[0, -0.262], [0.030, -0.258], [0.040, -0.235], [0.0385, -0.1], [0.041, 0.10], [0.046, 0.145], [0, 0.146]]), '#efe4cc'));
  for (let i = 0; i < 11; i++) {
    // A dark ribbon crossed over the leather, as on a real grip.
    const z = -0.215 + i * 0.0315;
    for (const s of far ? [i % 2 ? 1 : -1] : [1, -1]) parts.push({ geometry: cord([0, 0.25, 0.5, 0.75, 1].map((t): V3 => { const a = s * t * Math.PI + (i % 2 ? Math.PI / 2 : -Math.PI / 2); return [Math.cos(a) * 0.0415, Math.sin(a) * 0.0415, z + t * 0.031]; }), far ? 0.0085 : 0.0056, far ? 5 : 8, far ? 4 : 5), color: '#27375e', roughness: 0.6 });
  }
  // The guard, with a ring of red leather that keeps it still.
  parts.push({ geometry: turned([[0.03, 0.150], [0.104, 0.150], [0.113, 0.156], [0.113, 0.168], [0.104, 0.174], [0.03, 0.174]], far ? 20 : 40), color: '#2b2030', roughness: 0.28 });
  parts.push(gold(hoop(0.1135, 0.0056, 0.162, far ? 20 : 44)));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    for (const z of far ? [0.1745] : [0.1495, 0.1745]) parts.push(gold(ball([Math.sin(a) * 0.080, Math.cos(a) * 0.080, z], 0.0105, [1, 1, 0.4], 8)));
  }
  parts.push({ geometry: hoop(0.048, 0.0115, 0.138), color: '#cf2f33', roughness: 0.6 });
  return slim(parts, 0.60, -1, 0.125);
}

/** War fan, open: iron guards inlaid with gold, dark ribs, pleated paper painted with a red sun and its rays. Flat, ahead of the hand. */
export function fan(far = false, cherry = false): Part[] {
  const parts: Part[] = [];
  const long = 0.60, from = 0.21, half = 1.20, folds = 26;
  const sun = new THREE.Color('#d41f33'), paper = new THREE.Color(cherry ? '#fff1f6' : '#fff3d8'), ray = new THREE.Color(cherry ? '#ff7fa9' : '#f7a23a'), rim = new THREE.Color(cherry ? '#ff6f9e' : '#ffca4e'), c = new THREE.Color();
  const cx = 0, cz = 0.405;
  for (const face of [1, -1]) parts.push({
    geometry: sheet(far ? 16 : 30, folds * (far ? 2 : 3), (u, v) => {
      const a = -half + v * half * 2, r = from + (long - from) * u;
      // Soft pleats, deeper at the edge.
      const fold = Math.cos(v * folds * Math.PI) * (0.007 + 0.013 * u);
      return [Math.sin(a) * r, fold + face * 0.0022, Math.cos(a) * r];
    }, (u, v) => {
      const a = -half + v * half * 2, r = from + (long - from) * u, x = Math.sin(a) * r - cx, z = Math.cos(a) * r - cz, d = Math.hypot(x, z);
      const beam = Math.cos(Math.atan2(x, z) * 10);
      if (cherry) c.copy(paper).lerp(ray, 0.15 + 0.75 * u * u);
      else c.copy(paper).lerp(ray, d < 0.112 ? 0 : (beam > 0.25 ? 0.85 : 0) * Math.max(0, 1 - (d - 0.112) / 0.30));
      if (d < 0.112 && !cherry) c.copy(sun);
      if (u > 0.93 || u < 0.05) c.copy(rim);
      return c.multiplyScalar(0.93 + 0.07 * Math.cos(v * folds * Math.PI));
    }, face < 0),
    color: '#ffffff', roughness: 0.7, glow: '#5a3a18', shine: 0.25,
  });
  // A thread of gold on the edge.
  parts.push(gold(cord(Array.from({ length: folds * 2 + 1 }, (_, i): V3 => { const a = -half + (i / (folds * 2)) * half * 2; return [Math.sin(a) * long, Math.cos((i / 2) * Math.PI) * 0.020, Math.cos(a) * long]; }), 0.0058, far ? 52 : 110, far ? 4 : 5)));
  for (let i = 0; i < 14; i++) {
    const a = -half + (i / 13) * half * 2, edge = i === 0 || i === 13;
    // Ribs run from the pin to the edge, thin where they enter the paper.
    const rib = sheet(far ? 3 : 10, far ? 6 : 8, (u, v) => {
      const b = v * TAU, w = edge ? 0.021 + 0.013 * u : 0.0125 * (1 - 0.45 * u), h = edge ? 0.0125 : 0.0075;
      return [Math.sign(Math.sin(b)) * Math.pow(Math.abs(Math.sin(b)), 0.6) * w, Math.cos(b) * h, -0.05 + u * (edge ? long + 0.07 : from + 0.09)];
    }, undefined, true);
    parts.push({ geometry: rib.rotateY(a), color: cherry ? (edge ? '#a8683a' : '#d9a566') : edge ? '#33303f' : '#54302a', roughness: edge ? 0.3 : 0.45, metalness: edge ? 0.35 : 0 });
    if (edge) for (let k = 0; k < 7; k++) for (const y of [0.0125, -0.0125]) parts.push(gold(ball([0, y, 0.10 + k * 0.075], 0.0105, [0.8, 0.35, 1.5], 8).rotateY(a)));
  }
  for (const y of [0.016, -0.016]) parts.push(gold(ball([0, y, 0], 0.026, [1, 0.5, 1], 14)));
  // The cord: a knot, a pearl of jade, a tassel of many threads.
  const red = (geometry: THREE.BufferGeometry, color = '#cf2230'): Part => ({ geometry, color, roughness: 0.65 });
  parts.push(red(cord([[0, 0, -0.04], [0.022, -0.02, -0.075], [0.010, -0.055, -0.095], [0, -0.075, -0.100]], 0.0072, 12, 6)));
  for (const s of [-1, 1]) parts.push(red(cord([[0, -0.075, -0.1], [s * 0.034, -0.062, -0.104], [s * 0.040, -0.092, -0.1], [0, -0.088, -0.1]], 0.0066, 12, 6)));
  parts.push({ geometry: ball([0, -0.118, -0.101], 0.021), color: '#4fd0a0', roughness: 0.2, glow: '#1c7a58', shine: 0.5 });
  parts.push(gold(new THREE.TorusGeometry(0.0145, 0.0052, 6, 14).rotateX(Math.PI / 2).translate(0, -0.142, -0.101)));
  for (let i = 0; i < 11; i++) {
    const a = i * 2.4, r = 0.016 * Math.sqrt((i + 0.5) / 11);
    parts.push(red(cord([[Math.sin(a) * r * 0.6, -0.142, -0.101 + Math.cos(a) * r * 0.6], [Math.sin(a) * r * 1.4, -0.20, -0.101 + Math.cos(a) * r * 1.4], [Math.sin(a) * r * 2, -0.262 - 0.012 * (i % 3), -0.101 + Math.cos(a) * r * 2]], 0.0048, 6, 5), i % 3 ? '#cf2230' : '#e94a4a'));
  }
  return parts;
}

/** A blade with a ridge down the middle: `edge` is the outline of one side, pairs of half width and place. */
function blade(edge: readonly (readonly [number, number])[], thick: number) {
  const n = edge.length - 1, steel = blend([[0, '#f4f9ff'], [0.62, '#cfdce8'], [0.80, '#8fa5b8'], [1, '#b5c6d4']]);
  const g = sheet(n * 4, 8, (u, v) => {
    const f = u * n, i = Math.min(n - 1, Math.floor(f)), k = f - i;
    const w = THREE.MathUtils.lerp(edge[i]![0], edge[i + 1]![0], k), y = THREE.MathUtils.lerp(edge[i]![1], edge[i + 1]![1], k);
    // Diamond: edge, slope, ridge, slope, edge.
    const t = v * 4, side = t < 2 ? t - 1 : 3 - t, up = t < 2 ? 1 : -1;
    return [side * w, up * (1 - Math.abs(side)) * thick * Math.min(1, w / 0.02), y];
  }, (_, v) => { const t = v * 4, side = Math.abs(t < 2 ? t - 1 : 3 - t); return steel(1 - side); });
  // Cut faces, not a soft cushion.
  const flat = g.toNonIndexed();
  flat.computeVertexNormals();
  g.dispose();
  return flat;
}

/** Spear with a cross blade: red lacquer with bands of gold and pearl, a grip of cord, a mane of white hair under the steel. */
export function spear(far = false): Part[] {
  const parts: Part[] = [];
  const top = 0.98, tail = -0.84;
  const lacquer = blend([[0, '#5d1020'], [0.3, '#a81c28'], [0.7, '#d63a34'], [1, '#c02a2c']]);
  parts.push({ geometry: sheet(far ? 12 : 60, far ? 8 : 14, (u, v) => { const a = v * TAU, r = 0.0285 - 0.003 * u; return [Math.sin(a) * r, Math.cos(a) * r, tail + (top - tail) * u]; }, (u, v) => lacquer(u).multiplyScalar(0.96 + 0.05 * Math.sin(v * TAU * 2)), true), color: '#ffffff', roughness: 0.24 });
  for (const z of [-0.66, -0.30, 0.28, 0.66, 0.86]) {
    parts.push(gold(turned([[0.026, z - 0.032], [0.034, z - 0.028], [0.0335, z + 0.028], [0.026, z + 0.032]], 18)));
    for (const s of [-1, 1]) parts.push(gold(hoop(0.0345, 0.0042, z + s * 0.022, 18), '#ffe08a'));
  }
  // Scales of mother-of-pearl in a spiral.
  for (let i = 0; i < (far ? 0 : 26); i++) {
    const a = i * 0.95, z = 0.335 + i * 0.0112;
    parts.push({ geometry: ball([0, 0.0275, 0], 0.0078, [1, 0.35, 1.3], 7).rotateZ(a).translate(0, 0, z), color: '#d9f4f2', roughness: 0.15, glow: '#5fa8b0', shine: 0.35 });
  }
  for (let i = 0; i < (far ? 9 : 24); i++) parts.push({ geometry: hoop(0.0318, far ? 0.0135 : 0.0062, -0.235 + i * (far ? 0.031 : 0.0118), far ? 10 : 14).rotateX(i % 2 ? 0.06 : -0.06), color: i % 2 ? '#243356' : '#31466f', roughness: 0.75 });
  // The mane, hair by hair, blown back.
  for (let i = 0; i < (far ? 18 : 34); i++) {
    const a = i * 2.399, r = 0.024 + 0.014 * ((i % 5) / 5), out = 0.070 + 0.045 * ((i % 7) / 7), l = 0.26 + 0.09 * ((i % 4) / 4), s = Math.sin(a), q = Math.cos(a);
    parts.push({ geometry: cord([[s * r, q * r, top - 0.035], [s * out, q * out, top - 0.075], [s * out * 1.12, q * out * 1.12, top - 0.02 - l * 0.6], [s * out * 0.72 + 0.012 * Math.sin(i), q * out * 0.72, top - l]], (t) => (far ? 0.019 : 0.0125) * (1 - t * 0.86), far ? 6 : 9, far ? 4 : 5), color: i % 4 === 0 ? '#ffd9a0' : i % 3 ? '#fffaf0' : '#efe2cc', roughness: 0.85, glow: '#554433', shine: 0.2 });
  }
  parts.push(gold(turned([[0.030, top - 0.055], [0.047, top - 0.048], [0.050, top - 0.025], [0.040, top - 0.008], [0.044, top + 0.012], [0.026, top + 0.040], [0, top + 0.044]], 20)));
  const steel = (geometry: THREE.BufferGeometry): Part => ({ geometry, color: '#ffffff', roughness: 0.18, metalness: 0.25, glow: '#7e93a8', shine: 0.22 });
  parts.push(steel(blade([[0.026, 0], [0.034, 0.04], [0.045, 0.14], [0.052, 0.22], [0.043, 0.32], [0.022, 0.40], [0, 0.445]], 0.020).translate(0, 0, top + 0.03)));
  // The two horns of the cross, bent towards the tip.
  for (const s of [-1, 1]) parts.push(steel(blade([[0.024, 0], [0.026, 0.05], [0.024, 0.11], [0.013, 0.165], [0, 0.20]], 0.014).applyMatrix4(new THREE.Matrix4()).rotateY(s * 1.12).translate(s * 0.012, 0, top + 0.055)));
  parts.push({ geometry: ball([0, 0.021, top + 0.085], 0.019, [1, 0.5, 1]), color: '#d6263a', roughness: 0.15, glow: '#a0101e', shine: 0.5 });
  parts.push({ geometry: ball([0, -0.021, top + 0.085], 0.019, [1, 0.5, 1]), color: '#d6263a', roughness: 0.15, glow: '#a0101e', shine: 0.5 });
  parts.push(gold(turned([[0, tail - 0.075], [0.014, tail - 0.055], [0.034, tail - 0.010], [0.036, tail + 0.03], [0.030, tail + 0.045]], far ? 10 : 18)));
  return slim(parts, 0.76, -0.27, 0.25);
}

/** One bead: turned wood with its grain, a light on it, a hole with the cord inside. */
const bead = (at: V3, r: number, dark: boolean): Part[] => [{
  geometry: sheet(10, 14, (u, v) => { const a = u * Math.PI, b = v * TAU; return [at[0] + Math.sin(a) * Math.cos(b) * r, at[1] + Math.cos(a) * r, at[2] + Math.sin(a) * Math.sin(b) * r]; },
    (u, v) => new THREE.Color(dark ? '#7d2417' : '#a83a20').multiplyScalar(0.82 + 0.30 * Math.abs(Math.sin(u * 9 + Math.sin(v * TAU) * 1.4))), true),
  color: '#ffffff', roughness: 0.22, glow: '#7a2410', shine: 0.16,
}];

/** Prayer beads: a long loop that swings from the hand, four beads of amber, one of jade carved with gold and two tassels. */
export function beads(): Part[] {
  const parts: Part[] = [];
  const n = 26, long = 0.44, wide = 0.2;
  const place = (t: number): V3 => { const a = t * TAU; return [Math.sin(a) * wide * (1 - 0.25 * Math.cos(a)), 0, long - Math.cos(a) * long]; };
  parts.push({ geometry: cord(Array.from({ length: 22 }, (_, i) => place(i / 22)), 0.0085, 66, 5, true), color: '#e8b64a', roughness: 0.6 });
  for (let i = 0; i < n; i++) {
    const at = place(i / n);
    if (i === 0) continue;
    if (i % 6 === 3 && i < 24) {
      parts.push({ geometry: ball(at, 0.060, [1, 1, 1], 18), color: '#ffb02e', roughness: 0.12, glow: '#ff8a1a', shine: 0.5 });
      for (const s of [-1, 1]) parts.push(gold(ball([at[0], at[1] + s * 0.056, at[2]], 0.021, [1, 0.45, 1], 10)));
    } else parts.push(...bead(at, 0.046, i % 2 === 0));
  }
  const end = long * 2 + 0.07;
  parts.push({ geometry: ball([0, 0, end], 0.088, [1, 1, 1], 24), color: '#3fd0a0', roughness: 0.12, glow: '#19a47c', shine: 0.55 });
  // A thin net of gold around the jade.
  for (let i = 0; i < 3; i++) parts.push(gold(new THREE.TorusGeometry(0.0895, 0.0048, 6, 34).rotateY((i / 3) * Math.PI).translate(0, 0, end)));
  for (const s of [-1, 1]) parts.push(gold(ball([0, 0, end + s * 0.088], 0.030, [1, 1, 0.5], 12)));
  for (const s of [-1, 1]) {
    const x = s * 0.040;
    parts.push({ geometry: cord([[0, 0, end + 0.09], [x * 0.7, 0, end + 0.13], [x, 0, end + 0.16]], 0.0072, 8, 6), color: '#c81f30', roughness: 0.6 });
    parts.push(gold(ball([x, 0, end + 0.175], 0.024, [1, 1, 1], 12)));
    for (let i = 0; i < 12; i++) {
      const a = i * 2.4, r = 0.019 * Math.sqrt((i + 0.5) / 12);
      parts.push({ geometry: cord([[x + Math.sin(a) * r * 0.6, Math.cos(a) * r * 0.6, end + 0.185], [x + Math.sin(a) * r * 1.5, Math.cos(a) * r * 1.5, end + 0.25], [x * 1.15 + Math.sin(a) * r * 1.9, Math.cos(a) * r * 1.9, end + 0.335 + 0.012 * (i % 3)]], 0.0056, 6, 5), color: i % 3 ? '#c81f30' : '#e84a48', roughness: 0.7 });
    }
  }
  return parts;
}
/** The short string around the other wrist. */
export function cuff(): Part[] {
  const at = (i: number, k: number): V3 => [Math.sin((i / k) * TAU) * 0.105, 0.03, Math.cos((i / k) * TAU) * 0.105];
  const parts: Part[] = [];
  for (let i = 0; i < 12; i++) {
    if (i) parts.push(...bead(at(i, 12), 0.033, i % 2 === 0));
    else parts.push({ geometry: ball(at(0, 12), 0.041, [1, 1, 1], 16), color: '#3fd0a0', roughness: 0.12, glow: '#19a47c', shine: 0.55 });
  }
  return parts;
}

const made = new Map<string, THREE.BufferGeometry>();
const once = (key: string, make: () => Part[]) => made.get(key) ?? made.set(key, paintParts(make())).get(key)!;
const RIGHT = { bokken, fan, spear, beads };
export const weaponModel = (style: FightStyle, left = false) =>
  style === 'fists' ? null : left ? (style === 'fan' ? once('fan', fan) : style === 'beads' ? once('cuff', cuff) : null) : once(style, RIGHT[style]);

/** Larger than life, to be read from the camera of a duel. */
const BIG = 1.3;
/** In a hand: `hold` is turned by the pose of the duel. */
export function Weapon({ style, left, hold, size = 1 }: { style: FightStyle; left?: boolean; hold: RefObject<THREE.Group | null>; size?: number }) {
  const shape = weaponModel(style, left);
  return (
    <group ref={hold} scale={size * BIG}>
      {shape && <mesh geometry={shape} material={paintMaterial()} castShadow dispose={null} raycast={() => null} />}
    </group>
  );
}
