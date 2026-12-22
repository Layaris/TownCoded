import * as THREE from 'three';
import { PI, TAU, ball, box, facets, keep, pipe, plate, ring, turned, type Bit } from './isleShapes';

/** The pedestal of the champion of the month, modelled in code. Feet at y = 0, the front looks along z. */

export const PLINTH = 1.02;
const light = '#c6cbc0', mid = '#a8b0a6', dark = '#838d85', gold = '#f2c14e', deep = '#a8741e';

/** A leaf of laurel. */
const leaf = () => plate((s) => {
  s.moveTo(0, 0);
  s.bezierCurveTo(0.055, 0.04, 0.05, 0.13, 0, 0.18);
  s.bezierCurveTo(-0.05, 0.13, -0.055, 0.04, 0, 0);
}, 0.014, 0.006);

const plinthBits = (): Bit[] => [
  // Three steps, the shaft with its cornice, a ring of gold on top.
  { g: facets(turned([[0.86, 0], [0.86, 0.14], [0.8, 0.18], [0, 0.18]], 8, false)), c: mid, low: dark, turn: [0, PI / 8, 0] },
  { g: facets(turned([[0.7, 0.18], [0.7, 0.29], [0.64, 0.33], [0, 0.33]], 8, false)), c: light, low: mid, turn: [0, PI / 8, 0] },
  { g: facets(turned([[0.54, 0.33], [0.49, 0.42], [0.47, 0.8], [0.55, 0.87], [0.6, 0.9], [0.6, 0.98], [0.55, 1.02], [0, 1.02]], 8, false)), c: light, low: mid, turn: [0, PI / 8, 0] },
  { g: ring(0.515, 0.022, TAU, 40), c: gold, low: deep, glow: 0.1, at: [0, PLINTH + 0.004, 0], turn: [PI / 2, 0, 0] },
  // The plaque, a chrysanthemum between two branches of laurel.
  { g: box(0.36, 0.34, 0.05, 0.02), c: '#5d4a34', low: '#43341f', at: [0, 0.6, 0.44] },
  { g: box(0.31, 0.29, 0.05, 0.015), c: gold, low: deep, glow: 0.06, at: [0, 0.6, 0.452] },
  ...Array.from({ length: 12 }, (_, i): Bit => ({
    g: ball(0.03, 9, 7), c: '#fff1bd', low: gold, glow: 0.16, at: [Math.sin((i / 12) * TAU) * 0.066, 0.6 + Math.cos((i / 12) * TAU) * 0.066, 0.482], size: [0.62, 1.25, 0.4], turn: [0, 0, -(i / 12) * TAU],
  })),
  { g: ball(0.03, 12, 9), c: '#c8423c', at: [0, 0.6, 0.487], size: [1, 1, 0.5] },
  ...[-1, 1].flatMap((s): Bit[] => [
    { g: pipe([[s * 0.03, 0.4, 0.53], [s * 0.24, 0.44, 0.53], [s * 0.33, 0.62, 0.49], [s * 0.29, 0.8, 0.47]], 0.011, 6), c: gold, low: deep },
    ...Array.from({ length: 6 }, (_, i): Bit => {
      const k = i / 5, t = -0.35 + k * 1.75;
      return { g: leaf(), c: '#ffd97a', low: gold, glow: 0.08, at: [s * (0.05 + Math.sin(0.35 + k * 1.6) * 0.27), 0.41 + k * 0.34, 0.535 - k * 0.05], turn: [0.1, 0, -s * (1.5 - t)], size: 0.72 };
    }),
  ]),
  // Moss where the rain stops, and three stones at the foot.
  ...[[0.7, 0.5, 0.11], [2.5, 0.62, 0.13], [4.1, 0.6, 0.1], [5.3, 0.72, 0.12]].map(([a, r, s]): Bit => ({ g: ball(s!, 10, 7), c: '#7fae5c', low: '#5b8a47', at: [Math.sin(a!) * (r! + 0.12), 0.18, Math.cos(a!) * (r! + 0.12)], size: [1.3, 0.35, 1] })),
];

/** What waits for the first champion: a red cushion on the pedestal, for the crown. */
const cushionBits = (): Bit[] => [
  { g: box(0.52, 0.17, 0.52, 0.08), c: '#c8423c', low: '#8e2632', at: [0, PLINTH + 0.09, 0] },
  ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]): Bit => ({ g: ball(0.04, 10, 8), c: gold, low: deep, at: [x! * 0.25, PLINTH + 0.09, z! * 0.25] })),
];

export const plinthModel = (): THREE.BufferGeometry => keep('statue-plinth', plinthBits);
export const cushionModel = (): THREE.BufferGeometry => keep('statue-cushion', cushionBits);
