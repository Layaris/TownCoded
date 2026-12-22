import * as THREE from 'three';
import { SKY_FISH_BY_ID } from '@towncoded/shared';
import { PI, TAU, ball, box, cheeks, lump, model, pipe, plate, ring, rod, turned, type Bit, type V3 } from './isleShapes';

/**
 * What is found outdoors on foot, modelled in code: the hidden chest, the mound of a hole, the ink print. One painted mesh
 * each. The fish are sculpted (`scripts/creatures/fish.py`), the stall and the float too (`scripts/scenery/tackle.py`): the ones
 * here are what is seen while those arrive.
 */
const dark = '#26202b';
/** How long each is in the hands of a spirit, in tiles: the giants are drawn smaller than they say. */
export const heldSize = (id: string) => [0.62, 0.8, 0.98, 1.45][SKY_FISH_BY_ID.get(id)?.tier ?? 0]!;

/** The stall with the baits, a carp flag flying over it. It opens towards +z. */
const stall = (): Bit[] => [
  ...[[-0.62, -0.32], [0.62, -0.32], [-0.62, 0.3], [0.62, 0.3]].map(([x, z]): Bit => ({ g: rod(0.04, 0.05, z! < 0 ? 1.62 : 1.4, 9), c: '#8a5a3c', low: '#5b3a2a', at: [x!, z! < 0 ? 0.81 : 0.7, z!] })),
  { g: box(1.42, 0.09, 0.62, 0.02), c: '#b98454', low: '#8a5a3c', at: [0, 0.62, 0.02] }, { g: box(1.3, 0.5, 0.05, 0.015), c: '#3f6d8c', low: '#2b4d66', at: [0, 0.34, 0.26] },
  ...[-0.4, 0, 0.4].map((x): Bit => ({ g: ring(0.12, 0.016, PI, 16), c: '#dff1f7', at: [x, 0.3, 0.29] })),
  ...Array.from({ length: 7 }, (_, i): Bit => ({ g: box(0.235, 0.035, 0.98, 0.012), c: i % 2 ? '#fff6e2' : '#e4574a', low: i % 2 ? '#e8dcc0' : '#c23f38', at: [(i - 3) * 0.232, 1.53, 0.04], turn: [0.2, 0, 0] })),
  // Rice balls, a jar of glow worms, golden flies on a card.
  ...[-0.5, -0.36, -0.43].map((x, i): Bit => ({ g: new THREE.ConeGeometry(0.085, 0.14, 12), c: '#ffffff', low: '#eee6d4', at: [x, 0.735 + (i === 2 ? 0.1 : 0), 0.1 - (i === 2 ? 0.02 : 0)] })),
  ...[-0.5, -0.36].map((x): Bit => ({ g: box(0.06, 0.055, 0.02, 0.008), c: '#2f3b2f', at: [x, 0.7, 0.165] })),
  { g: turned([[0.09, 0.67], [0.1, 0.72], [0.1, 0.84], [0.07, 0.88]], 18), c: '#d2f4e6', low: '#a8e4cf', glow: 0.35, at: [0, 0, 0.08] }, { g: rod(0.075, 0.075, 0.03, 16), c: '#8a5a3c', at: [0, 0.895, 0.08] },
  ...[[0.02, 0.75, 0.17], [-0.04, 0.8, 0.16], [0.05, 0.82, 0.15]].map(([x, y, z]): Bit => ({ g: ball(0.018, 8, 6), c: '#f4ff8a', glow: 1, at: [x!, y!, z!] })),
  { g: box(0.3, 0.02, 0.24, 0.008), c: '#fff6e2', at: [0.43, 0.68, 0.08] },
  ...[0.34, 0.44, 0.53].map((x): Bit => ({ g: ball(0.028, 9, 7), c: '#ffd34d', glow: 0.5, at: [x, 0.71, 0.08], size: [1, 0.8, 1.5] })),
  // Rods leaning on the side, and a bucket.
  ...[0, 0.1, 0.2].map((d): Bit => ({ g: pipe([[0.72, 0.02, 0.28 - d], [0.78, 1.0, 0.16 - d], [0.7, 1.9, -0.02 - d]], 0.016, 6), c: d ? '#c9a15c' : '#a9783f' })),
  { g: turned([[0.13, 0], [0.17, 0.05], [0.19, 0.26]], 18, false), c: '#b98454', low: '#8a5a3c', at: [-0.92, 0, 0.18] }, { g: rod(0.17, 0.17, 0.01, 18), c: '#7fd3e6', glow: 0.25, at: [-0.92, 0.22, 0.18] }, { g: ring(0.18, 0.014, TAU, 20), c: '#5b3a2a', at: [-0.92, 0.16, 0.18], turn: [PI / 2, 0, 0] },
  // The flag.
  { g: rod(0.025, 0.035, 2.5, 8), c: '#6b4a34', at: [-0.62, 1.25, -0.34] }, { g: ball(0.055, 12, 9), c: '#ffd34d', glow: 0.3, at: [-0.62, 2.53, -0.34] },
  { g: new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[-0.56, 2.32, -0.34], [-0.25, 2.3, -0.3], [0.05, 2.22, -0.36], [0.36, 2.24, -0.33]].map((p) => new THREE.Vector3(...p))), 22, 0.13, 12, false), c: '#ff6b57', low: '#fff1e0' },
  ...[-1, 1].map((s): Bit => ({ g: ball(0.05, 12, 9), c: '#ffffff', at: [-0.44, 2.35, -0.33 + s * 0.12], size: [1, 1, 0.4] })), ...[-1, 1].map((s): Bit => ({ g: ball(0.028, 9, 7), c: dark, at: [-0.45, 2.35, -0.33 + s * 0.135], size: [1, 1, 0.5] })),
  { g: plate((p) => { p.moveTo(0, 0.07); p.lineTo(0.26, 0.2); p.lineTo(0.17, 0); p.lineTo(0.26, -0.2); p.lineTo(0, -0.07); p.closePath(); }, 0.03, 0.01), c: '#ff6b57', low: '#ffb3a4', at: [0.33, 2.24, -0.33] },
];

const mound = (): Bit[] => [
  { g: ring(0.3, 0.12, TAU, 22), c: '#8a5f42', low: '#5f3f2d', at: [0, 0.02, 0], turn: [PI / 2, 0, 0], size: [1, 1, 0.75] },
  { g: rod(0.25, 0.2, 0.03, 20), c: '#3b271d', at: [0, 0.015, 0] },
  ...[0.3, 1.4, 2.6, 3.7, 5.2].map((t, i): Bit => ({ g: lump(0.07 + (i % 3) * 0.02, `clod-${i}`, 0.2, 1), c: '#9b6d4c', low: '#6b4833', at: [Math.cos(t) * 0.42, 0.04, Math.sin(t) * 0.42] })),
];
const chestLow = (): Bit[] => [
  { g: box(0.74, 0.36, 0.5, 0.03), c: '#a5653a', low: '#6d3f26', at: [0, 0.19, 0] },
  ...[-0.27, 0.27].map((x): Bit => ({ g: box(0.09, 0.39, 0.54, 0.015), c: '#ffd166', low: '#c98f2e', at: [x, 0.2, 0] })), { g: box(0.78, 0.05, 0.54, 0.015), c: '#ffd166', low: '#c98f2e', at: [0, 0.37, 0] },
  ...Array.from({ length: 16 }, (_, i): Bit => ({ g: rod(0.075, 0.075, 0.022, 16), c: i % 3 ? '#ffe08a' : '#8fe0c8', low: i % 3 ? '#e8a93a' : '#5bbd9f', glow: 0.35, at: [Math.sin(i * 2.4) * 0.24 * Math.sqrt(i / 16), 0.4 + (16 - i) * 0.006, Math.cos(i * 2.4) * 0.15 * Math.sqrt(i / 16)], turn: [Math.sin(i) * 0.4, 0, Math.cos(i * 1.7) * 0.4] })),
];
/** Hinged at the back: it turns around x. */
const chestLid = (): Bit[] => [
  { g: new THREE.CylinderGeometry(0.25, 0.25, 0.74, 20, 1, false, 0, PI).rotateZ(PI / 2).rotateX(0), c: '#b8733f', low: '#8a5230', at: [0, 0, 0.25] },
  ...[-0.27, 0.27].map((x): Bit => ({ g: new THREE.CylinderGeometry(0.268, 0.268, 0.09, 20, 1, false, 0, PI).rotateZ(PI / 2), c: '#ffd166', low: '#c98f2e', at: [x, 0, 0.25] })),
  { g: box(0.13, 0.15, 0.05, 0.02), c: '#ffe08a', low: '#d9a03a', glow: 0.2, at: [0, 0.01, 0.52] },
];
const spade = (): Bit[] => [
  { g: rod(0.022, 0.026, 0.82, 9), c: '#b98454', low: '#8a5a3c', at: [0, 0.35, 0] }, { g: rod(0.02, 0.02, 0.2, 8), c: '#8a5a3c', at: [0, 0.77, 0], turn: [0, 0, PI / 2] },
  { g: plate((s) => { s.moveTo(-0.11, 0.1); s.lineTo(0.11, 0.1); s.lineTo(0.1, -0.1); s.quadraticCurveTo(0, -0.24, -0.1, -0.1); s.closePath(); }, 0.02, 0.01), c: '#dfe8ee', low: '#9fb2bf', at: [0, -0.12, 0] },
];
/** The ink print of the largest catch, in its frame: for whoever has caught them all. */
const gyotaku = (): Bit[] => [
  ...[-0.62, 0.62].map((x): Bit => ({ g: box(0.09, 1.5, 0.09, 0.02), c: '#5b3a2a', low: '#3f281e', at: [x, 0.75, 0] })),
  ...[0.42, 1.38].map((y): Bit => ({ g: box(1.5, 0.09, 0.11, 0.02), c: '#6d4632', low: '#4a2f22', at: [0, y, 0] })), { g: box(1.72, 0.07, 0.26, 0.02), c: '#a33a32', low: '#7d2a28', at: [0, 1.51, 0] },
  { g: box(1.16, 0.88, 0.03, 0.01), c: '#fff8e6', low: '#f0e2c2', at: [0, 0.9, 0] },
  { g: plate((s) => { s.moveTo(0.44, 0.02); s.bezierCurveTo(0.3, 0.2, 0.02, 0.24, -0.2, 0.07); s.lineTo(-0.42, 0.21); s.quadraticCurveTo(-0.34, 0.02, -0.42, -0.17); s.lineTo(-0.2, -0.05); s.bezierCurveTo(0.02, -0.2, 0.3, -0.16, 0.44, 0.02); }, 0.012, 0.003), c: '#2a2f3a', at: [0, 0.93, 0.024] },
  ...[-0.02, 0.08, 0.18].map((x): Bit => ({ g: ring(0.06, 0.008, PI, 12), c: '#fff8e6', at: [x, 0.93, 0.034], turn: [0, 0, PI / 2] })), { g: ball(0.022, 9, 7), c: '#fff8e6', at: [0.32, 0.97, 0.034], size: [1, 1, 0.4] },
  { g: box(0.1, 0.1, 0.012, 0.01), c: '#d8392f', at: [0.44, 0.58, 0.022] }, { g: ball(0.05, 12, 9), c: '#ffd166', glow: 0.35, at: [-0.7, 1.6, 0] }, { g: ball(0.05, 12, 9), c: '#ffd166', glow: 0.35, at: [0.7, 1.6, 0] },
];
export const shoreDecor: Record<string, () => Bit[]> = { gyotaku_board: gyotaku };

const made = new Map<string, THREE.BufferGeometry>();
const keep = (key: string, bits: () => Bit[]) => {
  let g = made.get(key);
  if (!g) made.set(key, (g = model(bits())));
  return g;
};
export const stallModel = () => keep('stall', stall);
export const moundModel = () => keep('mound', mound);
export const chestModel = () => ({ low: keep('chest', chestLow), lid: keep('lid', chestLid) });
export const spadeModel = () => keep('spade', spade);
export const floatModel = () => keep('float', () => [
  { g: ball(0.11, 16, 12), c: '#ffffff', low: '#ffffff', at: [0, 0, 0] }, { g: new THREE.SphereGeometry(0.113, 16, 8, 0, TAU, 0, PI / 2), c: '#ef4a3c' }, { g: rod(0.014, 0.014, 0.2, 7), c: '#3b2a2a', at: [0, 0.18, 0] }, { g: ball(0.03, 8, 6), c: '#ffd34d', glow: 0.6, at: [0, 0.29, 0] },
]);
