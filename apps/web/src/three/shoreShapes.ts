import * as THREE from 'three';
import { SKY_FISH_BY_ID } from '@towncoded/shared';
import { PI, TAU, ball, box, cheeks, lump, model, pipe, plate, ring, rod, turned, type Bit, type V3 } from './isleShapes';

/**
 * What is found outdoors on foot, modelled in code: the fish of the live fishing, the bait stall, the hidden chest, the
 * mound of a hole. One painted mesh each. A fish looks along +z and is one tile long; `held` says how big it is in the hands.
 */
const dark = '#26202b';
/** A body turned around its length: pairs of radius and place along it, from the tail to the nose. */
const body = (points: readonly (readonly [number, number])[], c: string, low: string, flat = 0.62, tall = 1, sides = 22): Bit =>
  ({ g: turned(points, sides).rotateX(PI / 2), c, low, size: [flat, tall, 1] });
const eye = (x: number, y: number, z: number, r = 0.045, white = '#ffffff'): Bit[] => [-1, 1].flatMap((s): Bit[] => [
  { g: ball(r, 12, 9), c: white, at: [s * x, y, z], size: [0.55, 1, 1] },
  { g: ball(r * 0.62, 10, 8), c: dark, at: [s * (x + r * 0.36), y, z + r * 0.2], size: [0.5, 1, 1] },
  { g: ball(r * 0.24, 6, 5), c: '#ffffff', glow: 1, at: [s * (x + r * 0.62), y + r * 0.35, z + r * 0.4] },
]);
/** A soft fin drawn from the side: x runs along the fish, y up. */
const fin = (points: readonly (readonly [number, number])[], c: string, low = c, at: V3 = [0, 0, 0], turn: V3 = [0, 0, 0], thick = 0.018, glow = 0): Bit => ({
  g: plate((s) => {
    const [first, ...rest] = points;
    s.moveTo(...(first as [number, number]));
    s.splineThru(rest.map((p) => new THREE.Vector2(...p)));
    s.closePath();
  }, thick, 0.006).rotateY(-PI / 2),
  c, low, at, turn, glow,
});
const tail = (z: number, size: number, c: string, low = c, glow = 0): Bit => fin([[0.02, 0.035], [-0.16 * size, 0.2 * size], [-0.24 * size, 0.23 * size], [-0.17 * size, 0], [-0.24 * size, -0.23 * size], [-0.16 * size, -0.2 * size], [0.02, -0.035]], c, low, [0, 0, z], [0, 0, 0], 0.02, glow);
/** The same fin on both sides, leaning out. */
const sides = (points: readonly (readonly [number, number])[], c: string, x: number, y: number, z: number, lean = 0.9, low = c): Bit[] =>
  [-1, 1].map((s) => fin(points, c, low, [s * x, y, z], [0, s * 0.25, s * lean]));
const SIDE = [[0, 0.02], [-0.12, 0.05], [-0.2, -0.02], [-0.17, -0.1], [-0.06, -0.07]] as const;

const fish: Record<string, () => Bit[]> = {
  awa: () => [
    { g: ball(0.31, 26, 20), c: '#7fd8f0', low: '#fdf6e2', size: [0.95, 0.95, 1.05] },
    ...Array.from({ length: 15 }, (_, i): Bit => {
      const a = i * 2.4, y = 0.24 - (i / 15) * 0.4, r = Math.sqrt(Math.max(0, 0.3 ** 2 - y * y));
      return { g: new THREE.ConeGeometry(0.022, 0.1, 7), c: '#4ab3d6', at: [Math.sin(a) * r, y, Math.cos(a) * r - 0.04], turn: [Math.cos(a) * 1.4, 0, -Math.sin(a) * 1.4] };
    }),
    ...eye(0.2, 0.1, 0.22, 0.07), ...cheeks(0.19, -0.02, 0.25, 0.05),
    { g: ring(0.045, 0.02, TAU, 14), c: '#ff9aa5', at: [0, 0, 0.33] },
    tail(-0.3, 0.75, '#4ab3d6', '#2f8fb8'), ...sides(SIDE, '#4ab3d6', 0.27, 0, 0.02),
    ...[[0.24, 0.42, 0.2, 0.05], [-0.12, 0.5, 0.05, 0.035], [0.05, 0.4, 0.36, 0.03]].map(([x, y, z, r]): Bit => ({ g: ball(r!, 12, 9), c: '#e8fbff', glow: 0.5, at: [x!, y!, z!] })),
  ],
  kirisame: () => [
    body([[0, -0.4], [0.03, -0.36], [0.075, -0.15], [0.105, 0.1], [0.085, 0.32], [0.03, 0.47], [0, 0.52]], '#5d8fd6', '#e9f3ff', 0.7),
    ...[0.12, -0.02, -0.16].map((z): Bit => ({ g: ball(0.03, 10, 8), c: '#cfe6ff', glow: 0.6, at: [0, 0.055 - Math.abs(z) * 0.05, z], size: [2.1, 0.7, 1.6] })),
    ...eye(0.055, 0.02, 0.33, 0.035), tail(-0.36, 0.95, '#3c66b0', '#7fb0ef'),
    fin([[0.1, 0], [-0.02, 0.14], [-0.14, 0.13], [-0.1, 0]], '#3c66b0', '#5d8fd6', [0, 0.085, 0]), ...sides(SIDE, '#9cc4f4', 0.06, -0.03, 0.12, 0.7),
  ],
  takeuo: () => [
    ...[-0.32, -0.13, 0.06, 0.25].map((z, i): Bit => ({ g: turned([[0.085, 0], [0.098, 0.02], [0.088, 0.06], [0.088, 0.15], [0.1, 0.185]], 18).rotateX(PI / 2), c: i % 2 ? '#8cc152' : '#7ab648', low: '#5a9438', at: [0, 0, z] })),
    ...[-0.135, 0.055, 0.245].map((z): Bit => ({ g: ring(0.095, 0.014, TAU, 20), c: '#d9e8a4', at: [0, 0, z] })),
    { g: ball(0.105, 18, 14), c: '#8cc152', low: '#5a9438', at: [0, 0, 0.44], size: [1, 1, 1.1] },
    ...eye(0.075, 0.04, 0.48, 0.042), { g: ring(0.03, 0.01, PI, 10), c: '#3f6b26', at: [0, -0.02, 0.555], turn: [0, 0, PI] },
    ...[[0.5, 0.35], [0, 0.42], [-0.5, 0.35]].map(([r, l]): Bit => fin([[0, 0], [-0.12, 0.05], [-l! * 0.9, 0], [-0.12, -0.05]], '#a9d66a', '#5a9438', [0, 0, -0.31], [r!, 0, 0])),
    fin([[0.08, 0], [0.02, 0.12], [-0.12, 0.17], [-0.06, 0]], '#a9d66a', '#7ab648', [0, 0.09, 0.12]), ...sides(SIDE, '#a9d66a', 0.08, -0.02, 0.24),
  ],
  chochin: () => [
    { g: turned([[0.08, -0.3], [0.2, -0.24], [0.27, -0.1], [0.28, 0.05], [0.22, 0.2], [0.12, 0.27]], 26).rotateX(PI / 2), c: '#ff7a45', low: '#ffb35c', glow: 0.6 },
    ...[-0.2, -0.1, 0, 0.1, 0.19].map((z): Bit => ({ g: ring([0.235, 0.274, 0.286, 0.262, 0.226][Math.round((z + 0.2) * 10)] ?? 0.24, 0.011, TAU, 30), c: '#c23b2c', at: [0, 0, z] })),
    { g: rod(0.115, 0.13, 0.05, 20), c: '#3b2a2a', at: [0, 0, 0.29], turn: [PI / 2, 0, 0] }, { g: rod(0.085, 0.085, 0.05, 18), c: '#3b2a2a', at: [0, 0, -0.31], turn: [PI / 2, 0, 0] },
    { g: ball(0.1, 16, 12), c: '#ffe9c4', low: '#ffcf8a', at: [0, 0, 0.32] }, ...eye(0.085, 0.045, 0.37, 0.05),
    tail(-0.33, 0.85, '#c23b2c', '#ff7a45'), ...sides(SIDE, '#c23b2c', 0.25, 0, 0.02),
    { g: pipe([[0, 0.22, 0.1], [0, 0.42, 0.2], [0, 0.4, 0.4]], 0.012, 6), c: '#3b2a2a' }, { g: ball(0.055, 14, 10), c: '#fff3b0', glow: 1, at: [0, 0.35, 0.43] },
  ],
  raigyo: () => [
    body([[0, -0.44], [0.05, -0.38], [0.1, -0.15], [0.125, 0.12], [0.1, 0.32], [0.05, 0.46], [0, 0.55]], '#4b3f9e', '#f6e27a', 0.68),
    ...[0.17, 0.0, -0.17].flatMap((z) => [-1, 1].map((s): Bit => ({ g: plate((p) => { p.moveTo(0, 0.07); p.lineTo(0.03, 0.01); p.lineTo(0.008, 0.01); p.lineTo(0.03, -0.07); p.lineTo(-0.025, 0.0); p.lineTo(0, 0.0); p.closePath(); }, 0.012, 0.004).rotateY(PI / 2), c: '#ffe95c', glow: 0.8, at: [s * 0.083, 0.015, z] }))),
    ...eye(0.06, 0.045, 0.37, 0.04, '#ffe95c'),
    fin([[0.16, 0], [0.1, 0.16], [0.04, 0.06], [-0.03, 0.19], [-0.08, 0.06], [-0.17, 0.15], [-0.2, 0]], '#ffd93b', '#8f7bf0', [0, 0.1, 0], [0, 0, 0], 0.018, 0.35),
    tail(-0.4, 1.05, '#ffd93b', '#8f7bf0', 0.3), ...sides(SIDE, '#8f7bf0', 0.075, -0.03, 0.17, 0.7),
    ...[-1, 1].map((s): Bit => ({ g: pipe([[s * 0.04, -0.01, 0.48], [s * 0.1, -0.06, 0.42], [s * 0.15, -0.03, 0.34]], 0.007, 5), c: '#ffe95c' })),
  ],
  hanabira: () => [
    body([[0, -0.26], [0.06, -0.22], [0.2, -0.02], [0.21, 0.12], [0.1, 0.28], [0, 0.34]], '#ffb3cb', '#fff3f7', 0.42),
    ...[-0.7, -0.35, 0, 0.35, 0.7].map((r, i): Bit => fin([[0, 0], [-0.13, 0.09], [-0.27, 0.07], [-0.24, 0], [-0.27, -0.07], [-0.13, -0.09]], i % 2 ? '#ff8fb3' : '#ffc4d6', '#ff7aa5', [0, 0, -0.2], [r, 0, 0])),
    fin([[0.12, 0], [0.06, 0.18], [-0.06, 0.26], [-0.2, 0.2], [-0.14, 0]], '#ff8fb3', '#ffc4d6', [0, 0.17, 0]), fin([[0.08, 0], [0, -0.16], [-0.16, -0.18], [-0.14, 0]], '#ff8fb3', '#ffc4d6', [0, -0.17, 0]),
    ...eye(0.055, 0.05, 0.21, 0.045), ...cheeks(0.065, -0.02, 0.2, 0.035), ...sides(SIDE, '#ff8fb3', 0.08, -0.02, 0.08),
  ],
  tsukiei: () => [
    { g: plate((s) => { s.moveTo(0, 0.42); s.bezierCurveTo(0.12, 0.34, 0.3, 0.22, 0.62, -0.02); s.bezierCurveTo(0.4, -0.06, 0.2, -0.16, 0, -0.34); s.bezierCurveTo(-0.2, -0.16, -0.4, -0.06, -0.62, -0.02); s.bezierCurveTo(-0.3, 0.22, -0.12, 0.34, 0, 0.42); }, 0.012, 0.025).rotateX(PI / 2), c: '#3c4a86', low: '#dfe8ff' },
    { g: ball(0.17, 20, 14), c: '#46569a', low: '#dfe8ff', at: [0, 0.01, 0.08], size: [1, 0.5, 1.6] },
    // The moon on its back.
    { g: rod(0.1, 0.1, 0.012, 26), c: '#fff2c0', glow: 0.9, at: [0, 0.105, 0.02] }, { g: rod(0.075, 0.075, 0.016, 24), c: '#3c4a86', at: [0.035, 0.107, 0.04] },
    ...[[0.3, 0.04], [-0.28, 0.0], [0.42, -0.04], [-0.42, 0.02], [0.2, -0.1], [-0.16, 0.17]].map(([x, z]): Bit => ({ g: ball(0.014, 7, 5), c: '#fff2c0', glow: 1, at: [x!, 0.058, z!] })),
    ...eye(0.13, 0.05, 0.27, 0.035), { g: pipe([[0, 0, -0.3], [0.03, 0.02, -0.5], [-0.02, 0.05, -0.72]], 0.014, 6), c: '#2d3868' },
    ...[-1, 1].map((s): Bit => ({ g: pipe([[s * 0.07, 0, 0.36], [s * 0.1, 0.01, 0.46], [s * 0.05, 0.0, 0.52]], 0.022, 7), c: '#46569a' })),
  ],
  yukidama: () => [
    body([[0, -0.34], [0.05, -0.3], [0.16, -0.08], [0.19, 0.1], [0.14, 0.26], [0, 0.36]], '#eef7ff', '#b9d9f2', 0.75),
    ...Array.from({ length: 13 }, (_, i): Bit => {
      const a = (i / 13) * TAU;
      return { g: lump(0.075, `mane-${i}`, 0.12), c: '#ffffff', low: '#cfe6fa', at: [Math.sin(a) * 0.17, Math.cos(a) * 0.19, 0.14], size: [1, 1, 1.5] };
    }),
    { g: ball(0.14, 20, 14), c: '#f8fcff', low: '#cfe6fa', at: [0, 0, 0.26] }, ...eye(0.085, 0.045, 0.35, 0.05, '#bfe6ff'),
    { g: ball(0.03, 10, 8), c: '#5b86b8', at: [0, 0, 0.4], size: [1.2, 0.8, 0.6] }, { g: ring(0.035, 0.009, PI, 10), c: '#5b86b8', at: [0, -0.035, 0.385], turn: [0, 0, PI] },
    ...[0.13, -0.02].map((z): Bit => ({ g: new THREE.ConeGeometry(0.03, 0.13, 6), c: '#a9dcff', glow: 0.35, at: [0, 0.2 - (0.13 - z) * 0.2, z - 0.1], turn: [-0.5, 0, 0] })),
    tail(-0.3, 0.95, '#a9d4f4', '#ffffff'), ...sides(SIDE, '#a9d4f4', 0.13, -0.05, 0.02),
  ],
  kumojira: () => [
    body([[0, -0.46], [0.05, -0.4], [0.13, -0.2], [0.24, 0.05], [0.25, 0.22], [0.17, 0.38], [0, 0.46]], '#8fb3df', '#f7fbff', 0.95, 0.95, 28),
    // Clouds instead of barnacles.
    ...[[0, 0.24, 0.12, 0.13], [0.1, 0.2, 0.0, 0.1], [-0.1, 0.21, 0.02, 0.1], [0, 0.18, -0.13, 0.09], [0.06, 0.24, 0.23, 0.08]].map(([x, y, z, r], i): Bit => ({ g: lump(r!, `puff-${i}`, 0.12), c: '#ffffff', low: '#dfeaf8', at: [x!, y!, z!], size: [1.15, 0.6, 1.15] })),
    ...eye(0.2, 0.02, 0.28, 0.052), ...cheeks(0.185, -0.06, 0.32, 0.04),
    ...[-0.09, -0.045, 0, 0.045, 0.09].map((x): Bit => ({ g: pipe([[x, -0.17, 0.36], [x * 1.2, -0.235, 0.2], [x, -0.205, 0.02]], 0.006, 5), c: '#b7cbe6' })),
    { g: plate((s) => { s.moveTo(0, 0); s.bezierCurveTo(0.1, -0.02, 0.22, 0.02, 0.27, 0.13); s.bezierCurveTo(0.15, 0.12, 0.06, 0.12, 0, 0.07); s.bezierCurveTo(-0.06, 0.12, -0.15, 0.12, -0.27, 0.13); s.bezierCurveTo(-0.22, 0.02, -0.1, -0.02, 0, 0); }, 0.03, 0.012).rotateX(-PI / 2), c: '#7ba1d2', low: '#6b91c4', at: [0, 0.02, -0.42] },
    ...sides([[0.02, 0.02], [-0.14, 0.05], [-0.27, -0.04], [-0.2, -0.12], [-0.05, -0.08]], '#7ba1d2', 0.2, -0.09, 0.14, 1.1),
    ...[-1, 0, 1].map((s): Bit => ({ g: pipe([[0, 0.26, 0.2], [s * 0.03, 0.4, 0.2], [s * 0.12, 0.44, 0.2]], 0.016, 6), c: '#d6f2ff', glow: 0.5 })),
  ],
  ryugu: () => [
    { g: new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, 0.02, -0.62], [0.12, 0.05, -0.45], [-0.12, -0.02, -0.22], [0.1, 0.05, 0.02], [-0.04, 0.02, 0.24], [0, 0.07, 0.4]].map((p) => new THREE.Vector3(...p))), 48, 0.085, 12), c: '#1fa38a', low: '#f4d98a' },
    ...Array.from({ length: 11 }, (_, i): Bit => {
      const t = i / 10, x = Math.sin(t * 9.3 + 0.6) * 0.09;
      return { g: new THREE.ConeGeometry(0.03, 0.11, 6), c: '#ffb52e', low: '#e4702f', glow: 0.25, at: [x, 0.12, -0.52 + t * 0.86], turn: [-0.4, 0, 0] };
    }),
    { g: ball(0.12, 20, 14), c: '#27b89c', low: '#f4d98a', at: [0, 0.09, 0.46], size: [0.95, 0.9, 1.05] }, { g: box(0.13, 0.08, 0.16, 0.035), c: '#2cc3a6', low: '#f4d98a', at: [0, 0.065, 0.58] },
    ...eye(0.085, 0.13, 0.52, 0.042, '#ffe08a'), ...[-1, 1].map((s): Bit => ({ g: ball(0.018, 8, 6), c: '#137560', at: [s * 0.035, 0.1, 0.655] })),
    ...[-1, 1].flatMap((s): Bit[] => [
      { g: pipe([[s * 0.05, 0.17, 0.42], [s * 0.09, 0.27, 0.36], [s * 0.07, 0.35, 0.28]], 0.016, 7), c: '#fff0c4' }, { g: pipe([[s * 0.085, 0.26, 0.37], [s * 0.15, 0.3, 0.34]], 0.011, 6), c: '#fff0c4' },
      { g: pipe([[s * 0.05, 0.05, 0.65], [s * 0.18, 0.02, 0.6], [s * 0.25, 0.08, 0.46]], 0.009, 5), c: '#ffb52e', glow: 0.3 },
    ]),
    ...[-0.5, 0, 0.5].map((r): Bit => fin([[0, 0], [-0.13, 0.07], [-0.26, 0.01], [-0.12, -0.05]], '#ffb52e', '#e4702f', [0, 0.02, -0.6], [r, 0, 0], 0.018, 0.25)),
    { g: ball(0.055, 16, 12), c: '#e6fbff', glow: 0.9, at: [0.02, -0.03, 0.62] },
  ],
};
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
export const fishModel = (id: string) => keep(`fish:${id}`, fish[id] ?? fish.awa!);
export const stallModel = () => keep('stall', stall);
export const moundModel = () => keep('mound', mound);
export const chestModel = () => ({ low: keep('chest', chestLow), lid: keep('lid', chestLid) });
export const spadeModel = () => keep('spade', spade);
export const floatModel = () => keep('float', () => [
  { g: ball(0.11, 16, 12), c: '#ffffff', low: '#ffffff', at: [0, 0, 0] }, { g: new THREE.SphereGeometry(0.113, 16, 8, 0, TAU, 0, PI / 2), c: '#ef4a3c' }, { g: rod(0.014, 0.014, 0.2, 7), c: '#3b2a2a', at: [0, 0.18, 0] }, { g: ball(0.03, 8, 6), c: '#ffd34d', glow: 0.6, at: [0, 0.29, 0] },
]);
