import * as THREE from 'three';
import { PI, TAU, ball, box, keep, pipe, plate, ring, rod, turned, type Bit } from './isleShapes';

/**
 * The tengu master and the mat where he teaches, modelled in code like everything of the games on foot. His face, hair
 * and wings are one mesh in the space of the detailed spirit, worn as if they were a hat.
 */

const red = '#e2402f', deep = '#a82226', white = '#fbf6ea', gold = '#f2c14e';

const feather = (side: number, long: number): THREE.BufferGeometry =>
  plate((s) => {
    s.moveTo(0, 0);
    s.bezierCurveTo(side * long * 0.3, 0.16, side * long * 0.8, 0.13, side * long, -0.02);
    s.bezierCurveTo(side * long * 0.75, -0.12, side * long * 0.3, -0.12, 0, 0);
  }, 0.02, 0.008);

const tenguBits = (): Bit[] => [
  // The red face: a lacquered mask over the spirit's own, with the long nose everybody knows.
  { g: ball(0.6, 32, 22), c: red, low: '#c23428', glow: 0.12, at: [0, 1.72, 0.15], size: [0.98, 0.92, 0.84] },
  { g: new THREE.CylinderGeometry(0.052, 0.1, 0.62, 18), c: '#f0523d', low: '#c23428', glow: 0.12, at: [0, 1.74, 0.92], turn: [PI / 2 - 0.16, 0, 0] },
  { g: ball(0.066, 16, 12), c: '#ff6b50', at: [0, 1.79, 1.23] },
  { g: ball(0.13, 18, 12), c: red, low: deep, at: [0, 1.68, 0.62], size: [1.25, 0.8, 0.8] },
  ...[-1, 1].flatMap((s): Bit[] => [
    { g: ball(0.1, 18, 12), c: '#fff4c9', glow: 0.25, at: [s * 0.225, 1.84, 0.595], size: [1.15, 0.8, 0.5] },
    { g: ball(0.05, 14, 10), c: '#22181c', at: [s * 0.21, 1.835, 0.645], size: [0.9, 1.1, 0.5] },
    { g: ball(0.017, 8, 6), c: '#ffffff', glow: 0.9, at: [s * 0.21 + 0.018, 1.86, 0.668] },
    // Eyebrows like brushes, thrown back.
    { g: pipe([[s * 0.08, 1.9, 0.68], [s * 0.24, 2.01, 0.65], [s * 0.42, 2.02, 0.52], [s * 0.6, 2.14, 0.36]], 0.052, 9), c: white, low: '#d9d2c4' },
    { g: ball(0.052, 10, 8), c: white, at: [s * 0.6, 2.14, 0.36] },
    { g: pipe([[s * 0.06, 1.55, 0.66], [s * 0.2, 1.49, 0.62], [s * 0.36, 1.36, 0.55]], 0.042, 8), c: white, low: '#d9d2c4' },
    { g: ball(0.09, 12, 9), c: '#ff7a5c', at: [s * 0.36, 1.63, 0.5], size: [1, 0.7, 0.45] },
    // White hair down the sides.
    ...[0, 1, 2, 3].map((i): Bit => ({
      g: pipe([[s * (0.5 - i * 0.07), 2.12, 0.12 - i * 0.16], [s * (0.72 - i * 0.05), 1.8, 0.02 - i * 0.17], [s * (0.72 - i * 0.03), 1.4, -0.04 - i * 0.14], [s * (0.86 - i * 0.05), 1.1 - i * 0.05, -0.1 - i * 0.13]], 0.105, 8),
      c: white, low: '#ddd6c9', glow: 0.12,
    })),
    // Wings of a crow, half open behind the back.
    ...Array.from({ length: 6 }, (_, i): Bit => ({
      g: feather(s, 0.62 + i * 0.14), c: i % 2 ? '#3a3350' : '#2b2540', low: '#57487a', at: [s * 0.16, 1.3 - i * 0.045, -0.44 - i * 0.022], turn: [0, s * 0.42, s * (0.72 - i * 0.29)],
    })),
    { g: ball(0.13, 14, 10), c: '#3a3350', low: '#2b2540', at: [s * 0.2, 1.28, -0.42], size: [1.1, 0.9, 0.6] },
  ]),
  // Hair over the head, a beard, and the small black cap of the mountain monks, tied under the chin.
  { g: new THREE.SphereGeometry(0.69, 32, 18, 0, TAU, 0, PI * 0.42), c: white, low: '#e8e2d6', glow: 0.14, at: [0, 1.83, -0.06], turn: [-0.32, 0, 0] },
  { g: turned([[0, 1.02], [0.09, 1.16], [0.17, 1.34], [0.13, 1.44], [0, 1.46]], 16), c: white, low: '#e2dccf', glow: 0.12, at: [0, 0, 0.52] },
  { g: turned([[0.2, 0], [0.215, 0.05], [0.19, 0.2], [0.12, 0.27], [0, 0.29]], 8, false), c: '#2a2433', low: '#17131d', at: [0, 2.44, 0.16], turn: [0.24, 0, 0] },
  { g: ring(0.206, 0.02, TAU, 26), c: gold, glow: 0.12, at: [0, 2.46, 0.165], turn: [PI / 2 + 0.24, 0, 0] },
  // Pompoms of the mountain monks on the chest.
  ...[[-0.2, 1.08], [0.2, 1.08], [-0.17, 0.86], [0.17, 0.86]].map(([x, y]): Bit => ({ g: ball(0.085, 12, 9), c: '#ff9b3d', low: '#e2612c', at: [x!, y!, 0.36] })),
];

const dojoBits = (): Bit[] => {
  const straw = ['#cfd08a', '#c3c67c'];
  return [
    // Four straw mats with a dark hem on a low wooden floor.
    { g: box(2.5, 0.07, 2.5, 0.03), c: '#8a5a35', low: '#6b4226', at: [0, 0.035, 0] },
    ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].flatMap(([x, z], i): Bit[] => [
      { g: box(1.12, 0.05, 1.12, 0.02), c: straw[i % 2 ? 0 : 1]!, low: '#a9ab66', at: [x! * 0.58, 0.085, z! * 0.58] },
      ...[-1, 1].map((s): Bit => ({ g: box(1.12, 0.012, 0.09, 0.005), c: '#2f5a52', at: [x! * 0.58, 0.113, z! * 0.58 + s * 0.515] })),
    ]),
    // The rack behind him: a wooden sword, a spear and a practice blade, and a war fan hung in the middle.
    ...[-1, 1].flatMap((s): Bit[] => [
      { g: box(0.11, 1.35, 0.11, 0.02), c: '#a4472f', low: '#7c2f22', at: [s * 0.86, 0.67, -1.36] },
      { g: turned([[0.09, 0], [0.1, 0.04], [0, 0.12]], 10), c: gold, low: '#a8741e', at: [s * 0.86, 1.35, -1.36] },
      { g: box(0.24, 0.1, 0.34, 0.03), c: '#6b4226', at: [s * 0.86, 0.05, -1.36] },
    ]),
    ...[0.42, 1.14].map((y): Bit => ({ g: box(1.9, 0.08, 0.09, 0.02), c: '#b5543a', low: '#8a3a28', at: [0, y, -1.36] })),
    { g: rod(0.028, 0.034, 1.75, 10), c: '#c99a5b', low: '#8f6536', at: [-0.56, 0.9, -1.27], turn: [-0.05, 0, 0.05] },
    { g: rod(0.03, 0.03, 2.15, 10), c: '#c8423c', low: '#8e2632', at: [0.36, 1.08, -1.27], turn: [-0.05, 0, -0.04] },
    { g: new THREE.ConeGeometry(0.06, 0.3, 4), c: '#eef4f8', low: '#a9b7c4', at: [0.4, 2.28, -1.325], turn: [-0.05, 0, -0.04], size: [1, 1, 0.4] },
    { g: ball(0.07, 10, 8), c: gold, at: [0.395, 2.12, -1.32] },
    { g: rod(0.026, 0.03, 1.55, 10), c: '#8f6a3e', low: '#5f4326', at: [0.62, 0.8, -1.27], turn: [-0.05, 0, -0.07] },
    { g: plate((p) => {
      p.moveTo(0, -0.05);
      p.absarc(0, 0, 0.36, PI * 0.12, PI * 0.88, false);
      p.closePath();
    }, 0.02, 0.006), c: '#f7efdc', low: '#e4573d', at: [-0.08, 0.98, -1.29] },
    { g: ball(0.035, 10, 8), c: '#2a2433', at: [-0.08, 0.97, -1.26] },
    // Two paper lanterns at the front corners, soft at night.
    ...[-1, 1].flatMap((s): Bit[] => [
      { g: rod(0.1, 0.12, 0.05, 10), c: '#5a3a24', at: [s * 1.12, 0.12, 1.12] },
      { g: turned([[0.09, 0], [0.15, 0.08], [0.16, 0.2], [0.09, 0.3]], 16), c: '#ffe2a6', low: '#ffb35c', glow: 0.7, at: [s * 1.12, 0.14, 1.12] },
      { g: rod(0.095, 0.095, 0.03, 12), c: '#5a3a24', at: [s * 1.12, 0.45, 1.12] },
    ]),
  ];
};

export const tenguModel = () => keep('tengu', tenguBits);
export const dojoModel = () => keep('dojo', dojoBits);
