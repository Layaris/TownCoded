import { type RefObject } from 'react';
import * as THREE from 'three';
import { type FightStyle } from '@towncoded/shared';
import { ball, isleMaterial, model, pipe, plate, ring, rod } from './isleShapes';

/**
 * What a fighting style holds, modelled in code. Every weapon is gripped at the origin and points ahead (+z), so the
 * poses of a duel only say where it aims. docs/MODELLI-DA-FARE.md asks the graphics AI for finer ones.
 */
type V3 = readonly [number, number, number];
const TAU = Math.PI * 2;
const AHEAD: V3 = [Math.PI / 2, 0, 0];

/** Bamboo sword: a long blade with the knots of the cane, dark cord on the grip, a round guard. */
function bokken() {
  const dark = '#6b3f2a';
  const blade = plate((s) => {
    s.moveTo(-0.03, 0);
    s.quadraticCurveTo(-0.05, 0.55, 0.075, 1.08);
    s.quadraticCurveTo(0.125, 1.09, 0.13, 1.01);
    s.quadraticCurveTo(0.03, 0.55, 0.05, 0);
  }, 0.03, 0.014).rotateX(Math.PI / 2).rotateZ(Math.PI / 2);
  return model([
    { g: blade, c: '#f3e08f', low: '#c4a548', at: [0, 0, 0.17] },
    ...[[0.3, 0.008], [0.56, 0.018], [0.8, 0.045]].map(([z, y]) => ({ g: new THREE.BoxGeometry(0.068, 0.108, 0.028), c: '#8f9a3f', at: [0, y!, 0.17 + z!] as V3 })),
    { g: rod(0.036, 0.04, 0.4), c: dark, turn: AHEAD, at: [0, 0, -0.03] },
    ...[-0.17, -0.09, -0.01, 0.07].map((z) => ({ g: ring(0.04, 0.009, TAU, 14), c: '#f2dfb8', at: [0, 0, z] as V3 })),
    { g: rod(0.105, 0.105, 0.028, 22), c: '#3a2a35', turn: AHEAD, at: [0, 0, 0.165] },
    { g: ring(0.1, 0.012), c: '#e9b949', at: [0, 0, 0.165] },
    { g: ball(0.045, 12, 8), c: '#e9b949', at: [0, 0, -0.23], size: [1, 1, 0.6] },
  ]);
}

/** War fan, open: dark ribs, folded paper with the red sun, gold edge. It opens ahead of the hand, flat. */
function fan() {
  const long = 0.56, from = 0.2, half = 1.18, folds = 22;
  const paper = (r0: number, r1: number, lift: number) => {
    const at: number[] = [];
    const point = (i: number, r: number): V3 => {
      const a = -half + (i / folds) * half * 2;
      return [Math.sin(a) * r, (i % 2 ? 0.014 : -0.014) + lift, Math.cos(a) * r];
    };
    for (let i = 0; i < folds; i++) {
      const [p, q, u, w] = [point(i, r0), point(i + 1, r0), point(i, r1), point(i + 1, r1)];
      // Both faces: a fan is seen from every side.
      at.push(...p, ...u, ...q, ...q, ...u, ...w, ...p, ...q, ...u, ...q, ...w, ...u);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
    g.computeVertexNormals();
    return g;
  };
  const disc = new THREE.CylinderGeometry(0.115, 0.115, 0.036, 26);
  return model([
    { g: paper(from, long, 0), c: '#fff4dc', glow: 0.12 },
    { g: paper(long - 0.045, long + 0.006, 0), c: '#e9b949', glow: 0.25, size: [1, 1.35, 1] },
    { g: paper(from - 0.004, from + 0.03, 0), c: '#e9b949', size: [1, 1.35, 1] },
    { g: disc, c: '#d8323a', glow: 0.2, at: [0, 0, 0.385] },
    ...Array.from({ length: 9 }, (_, i) => {
      const a = -half + (i / 8) * half * 2;
      const edge = i === 0 || i === 8;
      const r = edge ? long : from + 0.05;
      return { g: rod(edge ? 0.013 : 0.009, 0.013, r, 6), c: '#2d2230', at: [Math.sin(a) * r * 0.5, 0, Math.cos(a) * r * 0.5] as V3, turn: [Math.PI / 2, 0, -a] as V3 };
    }),
    { g: ball(0.03, 12, 8), c: '#e9b949' },
    { g: pipe([[0, 0, -0.02], [0.03, -0.05, -0.09], [0.01, -0.13, -0.12]], 0.011), c: '#c1272d' },
    { g: rod(0.012, 0.032, 0.11, 8), c: '#c1272d', at: [0.008, -0.18, -0.12] },
  ]);
}

/** Spear: red lacquer pole held near its middle, a steel leaf with two short wings, a tassel. */
function spear() {
  const leaf = plate((s) => {
    s.moveTo(0, 0.4);
    s.quadraticCurveTo(0.085, 0.2, 0.04, 0.03);
    s.lineTo(0.15, 0.075);
    s.lineTo(0.05, -0.02);
    s.lineTo(-0.05, -0.02);
    s.lineTo(-0.15, 0.075);
    s.lineTo(-0.04, 0.03);
    s.quadraticCurveTo(-0.085, 0.2, 0, 0.4);
  }, 0.012, 0.014);
  const top = 0.98, tail = -0.82;
  return model([
    { g: rod(0.026, 0.03, top - tail, 10), c: '#c23330', low: '#7f1d27', turn: AHEAD, at: [0, 0, (top + tail) / 2] },
    ...[-0.6, -0.22, 0.2, 0.62].map((z) => ({ g: rod(0.034, 0.034, 0.05, 12), c: '#e9b949', turn: AHEAD, at: [0, 0, z] as V3 })),
    { g: leaf, c: '#f7fbff', low: '#a9bccb', glow: 0.18, turn: AHEAD, at: [0, 0, top + 0.02] },
    { g: rod(0.05, 0.036, 0.09, 12), c: '#e9b949', turn: AHEAD, at: [0, 0, top - 0.03] },
    ...Array.from({ length: 9 }, (_, i) => ({ g: rod(0.004, 0.02, 0.24, 6), c: '#fff1d2', low: '#ffcf83', at: [Math.sin((i / 9) * TAU) * 0.06, Math.cos((i / 9) * TAU) * 0.06, top - 0.18] as V3, turn: [Math.PI / 2 - Math.cos((i / 9) * TAU) * 0.35, 0, Math.sin((i / 9) * TAU) * 0.35] as V3 })),
    { g: ball(0.04, 12, 8), c: '#e9b949', at: [0, 0, tail] },
  ]);
}

/** Prayer beads: a long loop that swings from the hand, big amber beads, a jade one at the end with its tassel. */
function beads() {
  const n = 24, long = 0.44, wide = 0.2;
  const loop = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * TAU;
    return [Math.sin(a) * wide * (1 - 0.25 * Math.cos(a)), 0, long - Math.cos(a) * long] as V3;
  });
  return model([
    ...loop.map((at, i) => ({ g: ball(i % 6 ? 0.047 : 0.062, 12, 9), c: i % 6 ? '#a8432c' : '#ffd36b', low: i % 6 ? '#6b2119' : '#e39a2c', glow: i % 6 ? 0.08 : 0.35, at })),
    { g: ball(0.085, 16, 12), c: '#7fe3c0', low: '#2c9d86', glow: 0.35, at: [0, 0, long * 2 + 0.06] },
    { g: rod(0.02, 0.055, 0.2, 10), c: '#c1272d', low: '#7f1520', turn: [-Math.PI / 2, 0, 0], at: [0, 0, long * 2 + 0.22] },
  ]);
}
/** The short string around the other wrist. */
const cuff = () => model(Array.from({ length: 11 }, (_, i) => ({ g: ball(0.036, 10, 8), c: i ? '#a8432c' : '#ffd36b', glow: i ? 0.08 : 0.35, at: [Math.sin((i / 11) * TAU) * 0.105, 0.03, Math.cos((i / 11) * TAU) * 0.105] as V3 })));

const made = new Map<string, THREE.BufferGeometry>();
const once = (key: string, make: () => THREE.BufferGeometry) => made.get(key) ?? made.set(key, make()).get(key)!;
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
      {shape && <mesh geometry={shape} material={isleMaterial()} castShadow dispose={null} raycast={() => null} />}
    </group>
  );
}
