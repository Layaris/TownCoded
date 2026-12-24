import type { FoePose } from '@towncoded/shared';
import type { PetFrame } from './petRig';

/** What the movements of every monster are made of: foeMotion.ts has those of the pagoda, dreadMotion.ts those of the dungeons to come. */

const { sin, cos, abs, min, max, PI } = Math;
export type Angles = [number, number, number];
/** How the whole body stands: lifted, squashed, leaning ahead, on a side, turned. */
export interface Stance {
  y: number;
  z: number;
  wide: number;
  tall: number;
  lean: number;
  roll: number;
  turn: number;
  /** Turned too, but it gets there slowly. */
  twist: number;
  /** 0..1: how much of it is there. */
  here: number;
}
export interface FoeTime {
  pose: FoePose;
  /** Seconds in this pose, seconds of its life. */
  t: number;
  now: number;
  dt: number;
  /** Tiles a second, and the steps made. */
  speed: number;
  stride: number;
  /** 1 just struck, fading. */
  hurt: number;
  seed: number;
}

export const calm = (): Stance => ({ y: 0, z: 0, wide: 1, tall: 1, lean: 0, roll: 0, turn: 0, twist: 0, here: 1 });
export const ease = (k: number) => { const x = max(0, min(1, k)); return x * x * (3 - 2 * x); };
export const out = (k: number) => 1 - (1 - max(0, min(1, k))) ** 3;

export type Bones = Map<string, { rotation: { x: number; y: number; z: number } }>;
export type SetBone = (bone: string, x: number, y?: number, z?: number) => void;
export type Pose = (o: FoeTime, set: SetBone, s: Stance, f: PetFrame, /** Turns a bone without end, at these radians a second. */ spin: SetBone) => void;

/** Legs, arms and head of who walks on two feet. */
export const twoFeet = (o: FoeTime, set: SetBone, s: Stance, swing = 0.7, arms = 0.4) => {
  const a = sin(o.stride), go = min(1, o.speed / 1.5);
  set('backR', a * swing * go);
  set('backL', -a * swing * go);
  set('backRb', max(0, -a) * swing * 0.9 * go);
  set('backLb', max(0, a) * swing * 0.9 * go);
  set('frontR', -a * arms * go - 0.06, 0, 0.08 + sin(o.now * 1.7) * 0.03);
  set('frontL', a * arms * go - 0.06, 0, -0.08 - sin(o.now * 1.7) * 0.03);
  set('frontRb', -0.25);
  set('frontLb', -0.25);
  set('body', 0.05 * go + sin(o.now * 1.7) * 0.02, sin(o.stride) * 0.08 * go);
  set('head', sin(o.now * 1.7 + 1) * 0.03, sin(o.now * 0.6 + o.seed) * 0.18 * (1 - go));
  s.y = abs(cos(o.stride)) * 0.06 * go;
};
export const dizzy = (o: FoeTime, set: SetBone) => {
  set('head', 0.45 + sin(o.now * 5) * 0.08, cos(o.now * 5) * 0.2, sin(o.now * 5) * 0.16);
  set('body', 0.3, 0, sin(o.now * 2.4) * 0.06);
  set('frontR', 0.15, 0, 0.12);
  set('frontL', 0.15, 0, -0.12);
};
/** Eight legs named tail2..tail9: right ones first. */
export const eight = (o: FoeTime, set: SetBone, rate: number, high: number) => {
  for (let i = 0; i < 8; i++) {
    const right = i < 4 ? 1 : -1, phase = o.stride * rate + (i % 2) * PI + (i > 3 ? PI : 0), go = min(1, o.speed / 1.2);
    const up = max(0, sin(phase)) * high * go;
    set(`tail${i + 2}`, 0, cos(phase) * 0.28 * go * right, (up + 0.03 * sin(o.now * 2 + i)) * right);
    set(`tip${i + 2}`, 0, 0, -up * 0.6 * right);
  }
};
