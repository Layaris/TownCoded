import type { FoeKind, FoePose } from '@towncoded/shared';
import { foldWings } from './creature';
import type { PetFrame } from './petRig';

/**
 * How the monsters of the pagoda move. Every pose is a set of angles to reach, and the bones go there at a pace that is
 * slow while a blow is being prepared and sudden when it falls: what is about to happen must be read from the body too.
 * Right is +x, forward is +z; an arm turned by -x goes up and ahead.
 */

const { sin, cos, abs, min, max, PI } = Math;
type Angles = [number, number, number];
/** How the whole body stands: lifted, squashed, leaning ahead, on a side, turned. */
export interface Stance {
  y: number;
  z: number;
  wide: number;
  tall: number;
  lean: number;
  roll: number;
  turn: number;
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

const calm = (): Stance => ({ y: 0, z: 0, wide: 1, tall: 1, lean: 0, roll: 0, turn: 0, here: 1 });
const ease = (k: number) => { const x = max(0, min(1, k)); return x * x * (3 - 2 * x); };
const out = (k: number) => 1 - (1 - max(0, min(1, k))) ** 3;

type Bones = Map<string, { rotation: { x: number; y: number; z: number } }>;
type Pose = (o: FoeTime, set: (bone: string, x: number, y?: number, z?: number) => void, s: Stance, f: PetFrame) => void;

/** Legs, arms and head of who walks on two feet. */
const twoFeet = (o: FoeTime, set: (b: string, x: number, y?: number, z?: number) => void, s: Stance, swing = 0.7, arms = 0.4) => {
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
const dizzy = (o: FoeTime, set: (b: string, x: number, y?: number, z?: number) => void) => {
  set('head', 0.45 + sin(o.now * 5) * 0.08, cos(o.now * 5) * 0.2, sin(o.now * 5) * 0.16);
  set('body', 0.3, 0, sin(o.now * 2.4) * 0.06);
  set('frontR', 0.15, 0, 0.12);
  set('frontL', 0.15, 0, -0.12);
};
/** Eight legs named tail2..tail9: right ones first. */
const eight = (o: FoeTime, set: (b: string, x: number, y?: number, z?: number) => void, rate: number, high: number) => {
  for (let i = 0; i < 8; i++) {
    const right = i < 4 ? 1 : -1, phase = o.stride * rate + (i % 2) * PI + (i > 3 ? PI : 0), go = min(1, o.speed / 1.2);
    const up = max(0, sin(phase)) * high * go;
    set(`tail${i + 2}`, 0, cos(phase) * 0.28 * go * right, (up + 0.03 * sin(o.now * 2 + i)) * right);
    set(`tip${i + 2}`, 0, 0, -up * 0.6 * right);
  }
};

const lantern: Pose = (o, set, s) => {
  s.y = 0.34 + sin(o.now * 2.1 + o.seed) * 0.08;
  s.lean = min(0.22, o.speed * 0.07);
  s.roll = sin(o.now * 1.3 + o.seed) * 0.06;
  const talk = 0.1 + max(0, sin(o.now * 3 + o.seed)) * 0.1;
  set('head', -talk);
  set('tail', sin(o.now * 2.6) * 0.16, sin(o.now * 1.9) * 0.3);
  set('tip', sin(o.now * 2.6 - 0.8) * 0.24);
  set('frontR', -0.25 + sin(o.now * 2.2) * 0.15, 0, 0.2);
  set('frontL', -0.25 - sin(o.now * 2.2) * 0.15, 0, -0.2);
  if (o.pose === 'wind') {
    // A deep breath: it swells and leans back.
    const k = ease(o.t / 0.7);
    Object.assign(s, { lean: -0.42 * k, wide: 1 + 0.2 * k, tall: 1 + 0.08 * k, z: -0.2 * k, y: s.y + 0.18 * k });
    s.roll = sin(o.now * 46) * 0.02 * k;
    set('head', -0.12 - 0.15 * k);
    set('frontR', -1.1 * k, 0, 0.7 * k);
    set('frontL', -1.1 * k, 0, -0.7 * k);
  } else if (o.pose === 'hit') {
    Object.assign(s, { lean: 0.34, z: 0.22, wide: 0.94 });
    s.roll = sin(o.now * 38) * 0.03;
    set('head', -0.95 + sin(o.now * 30) * 0.05);
    set('tail', -0.5, sin(o.now * 20) * 0.3);
    set('frontR', 0.6, 0, 0.6);
    set('frontL', 0.6, 0, -0.6);
  } else if (o.pose === 'stun') Object.assign(s, { y: 0.16, roll: sin(o.now * 4) * 0.25 });
};
const umbrella: Pose = (o, set, s) => {
  // One leg: it hops.
  const go = min(1, o.speed / 1.2), hop = abs(sin(o.stride * 0.55));
  s.y = hop * 0.42 * go + (1 - go) * max(0, sin(o.now * 3 + o.seed)) * 0.05;
  s.tall = 1 - (1 - hop) * 0.12 * go;
  s.wide = 1 + (1 - hop) * 0.08 * go;
  s.lean = 0.14 * go;
  set('backR', sin(o.stride * 0.55) * 0.3 * go);
  set('backRb', (1 - hop) * 0.5 * go);
  set('head', 0, 0, sin(o.now * 1.6) * 0.06);
  set('tail', 0.2 + sin(o.now * 4) * 0.25, sin(o.now * 2.3) * 0.4);
  set('tip', 0.2 + sin(o.now * 4 - 1) * 0.3);
  set('frontR', -0.4 - sin(o.now * 3) * 0.2, 0, 0.5);
  set('frontL', -0.4 + sin(o.now * 3) * 0.2, 0, -0.5);
  if (o.pose === 'wind') {
    const k = ease(o.t / 0.35);
    Object.assign(s, { tall: 1 - 0.32 * k, wide: 1 + 0.2 * k, y: 0, lean: 0 });
    set('backRb', 1.1 * k);
    set('frontR', 0.5 * k, 0, 0.9 * k);
    set('frontL', 0.5 * k, 0, -0.9 * k);
  } else if (o.pose === 'hit') {
    // Wide open in the air, turning like a top.
    Object.assign(s, { y: 0, tall: 1.12, wide: 1.12, turn: o.t * 15, lean: 0 });
    set('frontR', -0.3, 0, 1.5);
    set('frontL', -0.3, 0, -1.5);
  } else if (o.pose === 'stun') {
    Object.assign(s, { y: -0.16, lean: 0, roll: sin(o.now * 7) * 0.12 * max(0.3, 1 - o.t) });
    set('head', 0, 0, sin(o.now * 9) * 0.1);
  }
};
const wisp: Pose = (o, set, s) => {
  s.y = 0.5 + sin(o.now * 3.3 + o.seed) * 0.12;
  s.lean = min(0.4, o.speed * 0.09);
  set('tail', -0.2 - min(0.7, o.speed * 0.16), sin(o.now * 5) * 0.2);
  set('tip', sin(o.now * 6) * 0.2 - 0.2);
  set('end', sin(o.now * 7) * 0.3);
  set('wingR', 0, 0, sin(o.now * 6) * 0.3);
  set('wingL', 0, 0, -sin(o.now * 6) * 0.3);
  if (o.pose === 'wind') {
    // It swells, trembling more and more.
    const k = min(1, o.t / 0.6);
    s.wide = s.tall = 1 + 0.85 * k * k;
    s.roll = sin(o.now * 60) * 0.12 * k;
    s.lean = 0;
  }
};
const armour: Pose = (o, set, s) => {
  twoFeet(o, set, s, 0.6, 0.15);
  // The shield is always up.
  set('frontL', -1.05, 0.5, -0.1);
  set('frontLb', -0.55, 0.3);
  set('frontR', -0.35 - sin(o.stride) * 0.12, 0, 0.18);
  if (o.pose === 'wind') {
    const k = ease(o.t / 0.45);
    set('body', -0.12 * k, 0.75 * k);
    set('frontR', -2.5 * k, 0, 0.5 * k);
    set('frontRb', -0.7 * k);
    set('frontL', -0.7, 0.3, -0.35 * k);
    set('head', 0, -0.6 * k);
    set('backR', 0.3 * k);
    set('backL', -0.25 * k);
  } else if (o.pose === 'hit') {
    set('body', 0.35, -0.85);
    set('frontR', -0.75, -0.7, 0.1);
    set('frontRb', -0.05);
    set('head', 0, 0.6);
    set('backL', -0.5);
    set('backR', 0.35);
    s.z = 0.25;
  } else if (o.pose === 'stun') {
    dizzy(o, set);
    set('frontL', 0.1, 0.2, -0.5);
    set('frontLb', 0);
    set('body', 0.45, 0, sin(o.now * 2.4) * 0.05);
    s.y = -0.08;
  }
};
const crow: Pose = (o, set, s, f) => {
  const beat = o.now * 11 + o.seed;
  let [open, power] = [1, 0.75];
  s.y = sin(beat) * -0.07;
  s.lean = 0.12 + min(0.35, o.speed * 0.06);
  set('backR', 0.9);
  set('backL', 0.9);
  set('tail', sin(o.now * 3) * 0.12);
  set('head', -0.12);
  if (o.pose === 'wind') {
    Object.assign(s, { lean: -0.5 });
    [open, power] = [1, 0.12];
    set('head', -0.4);
  } else if (o.pose === 'hit') {
    Object.assign(s, { lean: 0.6, z: 0.3 });
    power = 1.3;
  } else if (o.pose === 'stun' || o.pose === 'hurt') {
    // On the boards, it cannot get up.
    [open, power] = [0.5, 0.3];
    Object.assign(s, { lean: 0.2, roll: 0.35 + sin(o.now * 9) * 0.12, y: 0 });
    set('backR', 0);
    set('backL', 0);
  }
  foldWings(f, open, power, beat);
};
const spider: Pose = (o, set, s) => {
  eight(o, set, 1.5, 0.5);
  s.y = 0.02 + abs(sin(o.stride * 1.5)) * 0.03;
  set('tail', sin(o.now * 4) * 0.08);
  if (o.pose === 'wind') {
    s.lean = -0.55 * ease(o.t / 0.3);
    for (const [n, side] of [[2, 1], [6, -1]] as const) set(`tail${n}`, -0.7, 0, 0.6 * side);
  } else if (o.pose === 'hit') {
    Object.assign(s, { lean: 0.35, z: 0.45, y: 0.12 });
    for (const [n, side] of [[2, 1], [6, -1]] as const) set(`tail${n}`, 0.4, 0, -0.2 * side);
  } else if (o.pose === 'stun' || o.pose === 'hurt') Object.assign(s, { lean: -0.2, roll: sin(o.now * 14) * 0.3 });
};

const oni = (red: boolean): Pose => (o, set, s) => {
  twoFeet(o, set, s, 0.75, red ? 0.25 : 0.45);
  s.y *= 1.6;
  s.roll = sin(o.stride) * 0.05 * min(1, o.speed);
  if (o.pose === 'wind') {
    if (red) {
      // The club behind the shoulder, the other hand ahead to measure.
      const k = ease(o.t / 0.5);
      set('body', -0.28 * k, 0.45 * k);
      set('frontR', -2.75 * k, 0, 0.25 * k);
      set('frontRb', -0.75 * k);
      set('frontL', -1.25 * k, 0, -0.2);
      set('head', 0.12, -0.35 * k);
      set('backR', 0.35 * k);
      s.lean = -0.08 * k;
    } else {
      // A boulder over the head.
      const k = ease(o.t / 0.4);
      set('body', -0.3 * k);
      set('frontR', -2.7 * k, 0, 0.25);
      set('frontL', -2.7 * k, 0, -0.25);
      set('frontRb', -0.5);
      set('frontLb', -0.5);
      set('head', -0.25 * k);
    }
  } else if (o.pose === 'hit') {
    set('body', 0.55, red ? -0.4 : 0);
    set('frontR', -0.55, red ? -0.3 : 0, 0.1);
    set('frontRb', -0.1);
    set('frontL', red ? 0.35 : -0.55, 0, -0.1);
    set('head', -0.3);
    set('backL', -0.55);
    s.z = 0.3;
  } else if (o.pose === 'wind2') {
    if (red) {
      // Head down, scratching the boards like a bull.
      set('body', 0.75);
      set('head', 0.2);
      set('frontR', 0.6, 0, 0.3);
      set('frontL', 0.6, 0, -0.3);
      set('backR', 0.35 + max(0, sin(o.now * 11)) * 0.55);
      s.z = -0.2;
    } else {
      const k = ease(o.t / 0.6);
      set('backR', -1.35 * k);
      set('backRb', 1.1 * k);
      set('body', -0.22 * k, 0, -0.12 * k);
      set('frontR', -0.8 * k, 0, 0.8 * k);
      set('frontL', -0.8 * k, 0, -0.8 * k);
      s.roll = -0.12 * k;
    }
  } else if (o.pose === 'hit2') {
    if (red) {
      const a = sin(o.t * 26);
      set('body', 0.95);
      set('head', 0.1);
      set('backR', a);
      set('backL', -a);
      set('frontR', 0.9, 0, 0.35);
      set('frontL', 0.9, 0, -0.35);
      s.y = abs(cos(o.t * 26)) * 0.12;
    } else {
      set('body', 0.4);
      set('backR', -0.2);
      set('frontR', 0.3, 0, 0.6);
      set('frontL', 0.3, 0, -0.6);
      s.y = -0.1 * max(0, 1 - o.t * 2);
    }
  } else if (o.pose === 'stun') dizzy(o, set);
  else if (o.pose === 'down') {
    // On its knees, waiting for its twin.
    set('body', 0.9);
    set('head', 0.6);
    set('backR', -1.2);
    set('backL', -1.2);
    set('backRb', 1.9);
    set('backLb', 1.9);
    set('frontR', -0.5, 0, 0.2);
    set('frontL', -0.5, 0, -0.2);
    s.y = -0.55 + sin(o.now * 2) * 0.015;
  }
};

/** Kappa, bakeneko and tengu are made alike: a big head, short legs. */
const small = (o: FoeTime, set: (b: string, x: number, y?: number, z?: number) => void, s: Stance) => {
  twoFeet(o, set, s, 0.8, 0.5);
  s.roll = sin(o.stride) * 0.07 * min(1, o.speed / 2);
};
/** Left claw, then right: whichever comes now. */
const claws = (o: FoeTime, set: (b: string, x: number, y?: number, z?: number) => void, s: Stance) => {
  if (o.pose === 'wind') {
    const k = out(o.t / 0.32);
    set('frontR', -2.6 * k, 0, 0.6 * k);
    set('frontL', -2.2 * k, 0, -0.6 * k);
    set('body', -0.3 * k, 0.4 * k);
    set('head', 0.15 * k, -0.3 * k);
  } else {
    set('frontR', -0.4, -0.8);
    set('frontL', -0.4, 0.8);
    set('body', 0.45, -0.5);
    set('head', -0.2, 0.4);
    s.z = 0.35;
  }
};
const kappa: Pose = (o, set, s) => {
  small(o, set, s);
  set('tail', 0, sin(o.now * 3) * 0.3);
  if (o.pose === 'wind' || o.pose === 'hit') claws(o, set, s);
  else if (o.pose === 'wind2') {
    // Arms, legs and head inside the shell.
    const k = ease(o.t / 0.5);
    Object.assign(s, { tall: 1 - 0.36 * k, wide: 1 + 0.12 * k, roll: sin(o.now * 40) * 0.03 * k });
    set('body', 0.5 * k);
    set('head', 0.55 * k);
    set('frontR', -1.2 * k, 0, -0.5 * k);
    set('frontL', -1.2 * k, 0, 0.5 * k);
  } else if (o.pose === 'hit2') {
    Object.assign(s, { tall: 0.64, wide: 1.12, turn: o.t * 24, y: 0.1 });
    set('body', 0.5);
    set('head', 0.55);
    set('frontR', -1.2, 0, -0.5);
    set('frontL', -1.2, 0, 0.5);
  } else if (o.pose === 'wind3') {
    const k = ease(o.t / 0.45);
    s.lean = -0.3 * k;
    set('head', -0.45 * k);
    set('frontR', -0.6, 0, 0.9 * k);
    set('frontL', -0.6, 0, -0.9 * k);
  } else if (o.pose === 'hit3') {
    s.lean = 0.2;
    set('head', 0.25 + sin(o.now * 24) * 0.06);
    set('frontR', 0.5, 0, 0.6);
    set('frontL', 0.5, 0, -0.6);
  } else if (o.pose === 'stun') {
    // A deep bow: the water on its head is spilling.
    set('body', 1.05);
    set('head', 0.55 + sin(o.now * 4) * 0.05);
    set('frontR', -0.4, 0, -0.1);
    set('frontL', -0.4, 0, 0.1);
  }
};
const nurikabe: Pose = (o, set, s) => {
  const go = min(1, o.speed / 1.5);
  // A wall walks by rocking from one corner to the other.
  s.roll = sin(o.stride * 0.8) * 0.09 * go;
  s.y = abs(sin(o.stride * 0.8)) * 0.1 * go;
  set('backR', sin(o.stride * 0.8) * 0.5 * go);
  set('backL', -sin(o.stride * 0.8) * 0.5 * go);
  set('frontR', sin(o.now * 1.4) * 0.1, 0, 0.1);
  set('frontL', -sin(o.now * 1.4) * 0.1, 0, -0.1);
  if (o.pose === 'wind') {
    const k = ease(o.t / 0.8);
    s.lean = -0.3 * k;
    s.roll = sin(o.now * 30) * 0.015 * k;
    set('frontR', -2.4 * k, 0, 0.3 * k);
    set('frontL', -2.4 * k, 0, -0.3 * k);
  } else if (o.pose === 'hit' || (o.pose === 'stun' && o.t < 2.6)) {
    // Down like a door.
    s.lean = 1.38;
    set('frontR', -2.6, 0, 0.4);
    set('frontL', -2.6, 0, -0.4);
    if (o.pose === 'stun') s.lean += sin(o.now * 9) * 0.012;
  } else if (o.pose === 'wind2') {
    const k = ease(o.t / 0.5);
    set('frontR', -1.5 * k, 0, 0.2);
    set('frontL', -1.5 * k, 0, -0.2);
    s.lean = -0.1 * k;
  } else if (o.pose === 'hit2') {
    set('frontR', -1.5);
    set('frontL', -1.5);
    s.lean = 0.12;
    s.y = abs(sin(o.t * 9.5)) * 0.14;
    s.roll = sin(o.t * 9.5) * 0.08;
  } else if (o.pose === 'wind3') {
    set('frontR', -2.8);
    set('frontL', -2.8);
    s.lean = -0.12;
  } else if (o.pose === 'hit3') {
    const k = sin(o.t * 11);
    set('frontR', -1.7 + k);
    set('frontL', -1.7 - k);
    s.y = max(0, k) * 0.06;
  }
};
const bakeneko: Pose = (o, set, s) => {
  small(o, set, s);
  for (const [n, k] of [['', 1], ['2', -1]] as const) {
    set(`tail${n}`, sin(o.now * 2 + k) * 0.16, sin(o.now * 1.6) * 0.3 * k);
    set(`tip${n}`, sin(o.now * 2.4 + k) * 0.25, sin(o.now * 1.9) * 0.3 * k);
    set(`end${n}`, sin(o.now * 2.8 + k) * 0.35);
  }
  set('earR', 0, 0, max(0, sin(o.now * 1.1 + 2)) ** 12 * 0.3);
  if (o.pose === 'wind' || o.pose === 'hit') claws(o, set, s);
  else if (o.pose === 'wind2') {
    const k = ease(o.t / 0.3);
    Object.assign(s, { tall: 1 - 0.3 * k, wide: 1 + 0.12 * k, z: -0.3 * k });
    set('body', 0.55 * k);
    set('head', -0.4 * k);
    set('frontR', -0.7 * k);
    set('frontL', -0.7 * k);
    s.roll = sin(o.now * 16) * 0.05 * k;
  } else if (o.pose === 'hit2') {
    Object.assign(s, { lean: 0.8, tall: 1.12, wide: 0.94 });
    set('frontR', -2.7, 0, 0.3);
    set('frontL', -2.7, 0, -0.3);
    set('backR', 0.8);
    set('backL', 0.8);
    set('head', -0.6);
  } else if (o.pose === 'wind3' || o.pose === 'hit3') {
    // Fire between the two tails, over the head.
    s.lean = 0.12;
    for (const n of ['', '2']) {
      set(`tail${n}`, 1);
      set(`tip${n}`, 0.7);
    }
    set('frontR', -1.8 + sin(o.now * 12) * 0.2, 0, 0.6);
    set('frontL', -1.8 - sin(o.now * 12) * 0.2, 0, -0.6);
  } else if (o.pose === 'hide') {
    s.here = max(0, 1 - o.t / 0.45);
    s.turn = o.t * 12;
  } else if (o.pose === 'stun') dizzy(o, set);
};
const jorogumo: Pose = (o, set, s) => {
  eight(o, set, 0.9, 0.36);
  s.y = 0.1 + sin(o.now * 1.8) * 0.04;
  set('body', sin(o.now * 1.8) * 0.03);
  set('head', 0, sin(o.now * 0.8) * 0.2);
  set('tail', sin(o.now * 1.3) * 0.08);
  set('frontR', -0.7 + sin(o.now * 1.5) * 0.08, -0.4);
  set('frontL', -0.7 - sin(o.now * 1.5) * 0.08, 0.4);
  const legs = (x: number, z: number, more = 0) => {
    for (const [n, side] of [[2, 1], [3, 1], [6, -1], [7, -1]] as const) {
      set(`tail${n}`, x, 0, z * side);
      set(`tip${n}`, more);
    }
  };
  if (o.pose === 'wind') {
    // The four front legs over her head, one after the other.
    const k = ease(o.t / 0.4);
    s.lean = -0.25 * k;
    legs(-0.9 * k + sin(o.now * 20) * 0.04, 0.5 * k, -0.4 * k);
  } else if (o.pose === 'hit') {
    s.lean = 0.24;
    s.z = 0.3;
    legs(0.5, -0.2, 0.3);
  } else if (o.pose === 'wind2' || o.pose === 'wind3') {
    const k = ease(o.t / 0.4);
    s.y += 0.35 * k;
    set('frontR', -2.6 * k, 0, 0.5);
    set('frontL', -2.6 * k, 0, -0.5);
    set('head', -0.2 * k);
  } else if (o.pose === 'hit2' || o.pose === 'hit3') {
    set('frontR', -1.4, -0.1, 0.2);
    set('frontL', -1.4, 0.1, -0.2);
    s.lean = 0.15;
  } else if (o.pose === 'stun') {
    s.y = -0.25;
    legs(0.1, -0.3);
    set('head', 0.5, 0, sin(o.now * 4) * 0.15);
    set('frontR', 0, 0, 0.3);
    set('frontL', 0, 0, -0.3);
  }
};
const tengu: Pose = (o, set, s, f) => {
  small(o, set, s);
  let [open, power, beat] = [0.12, 0, o.now * 3];
  if (o.pose === 'wind') {
    const k = out(o.t / 0.35);
    set('frontR', -2.7 * k, 0, 0.7 * k);
    set('frontL', -0.8 * k, 0, -0.3);
    set('body', -0.2 * k, 0.6 * k);
    set('head', 0, -0.5 * k);
    open = 0.7;
  } else if (o.pose === 'hit') {
    set('frontR', -0.5, -0.9);
    set('body', 0.35, -0.7);
    set('head', 0, 0.6);
    s.z = 0.35;
    open = 1;
  } else if (o.pose === 'wind2') {
    // Up in the air.
    [open, power, beat] = [1, 1.1, o.now * 15];
    set('backR', 0.5);
    set('backL', 0.5);
    set('frontR', -0.4, 0, 0.7);
    set('frontL', -0.4, 0, -0.7);
  } else if (o.pose === 'hit2') {
    // Nose first.
    s.lean = 2.5;
    s.turn = o.t * 20;
    s.y = 0.8;
    set('frontR', 0.6);
    set('frontL', 0.6);
    open = 0.1;
  } else if (o.pose === 'stun') {
    // His nose is in the boards.
    s.lean = 1.15 + sin(o.now * 13) * 0.05;
    s.y = 0.2;
    set('frontR', -1.7 + sin(o.now * 13) * 0.2, 0, 0.7);
    set('frontL', -1.7 - sin(o.now * 13) * 0.2, 0, -0.7);
    set('backR', sin(o.now * 13) * 0.5);
    set('backL', -sin(o.now * 13) * 0.5);
    [open, power, beat] = [0.8, 0.4, o.now * 14];
  } else if (o.pose === 'wind3' || o.pose === 'hit3') {
    s.y = 0.5 + sin(o.now * 3) * 0.08;
    [open, power, beat] = [1, 0.7, o.now * 9];
    set('frontR', -2.8, 0, 0.4);
    set('frontL', -2.8, 0, -0.4);
  }
  foldWings(f, open, power, beat);
};
const umibozu: Pose = (o, set, s) => {
  s.y = -0.35 + sin(o.now * 1.1) * 0.08;
  s.roll = sin(o.now * 0.7) * 0.04;
  set('head', 0, sin(o.now * 0.5) * 0.12);
  const arms = (x: number, z: number, y = 0) => {
    for (const [n, side] of [[2, 1], [3, 1], [4, -1], [5, -1]] as const) {
      set(`tail${n}`, x + sin(o.now * 1.6 + n) * 0.1, y * side, (z + sin(o.now * 1.3 + n) * 0.12) * side);
      set(`tip${n}`, x * 0.5, 0, (z * 0.5 + sin(o.now * 1.3 + n - 0.7) * 0.2) * side);
      set(`end${n}`, 0, 0, sin(o.now * 1.3 + n - 1.4) * 0.3 * side);
    }
  };
  // The sea around him stays flat: only he leans.
  const lean = (by: number) => set('body', by);
  arms(0, 0);
  if (o.pose === 'wind') {
    arms(-0.8, 0.5);
    lean(-0.18);
    s.y += 0.3;
  } else if (o.pose === 'hit') {
    arms(0.6, -0.5, -0.4);
    lean(0.35);
  } else if (o.pose === 'wind2' || o.pose === 'wind3') {
    s.wide = 1.08;
    lean(-0.25);
    arms(-0.3, 0.7);
    set('head', -0.3);
  } else if (o.pose === 'hit2' || o.pose === 'hit3') {
    lean(0.2 + sin(o.now * 8) * 0.04);
    arms(0.2, 0.2);
    set('head', 0.2);
  } else if (o.pose === 'stun') {
    // His chin and his hands on the boards.
    lean(0.62);
    s.y = -0.7;
    arms(0.7, -0.4);
    set('head', 0.2, 0, sin(o.now * 3) * 0.1);
  } else if (o.pose === 'hide') s.y = -4 * ease(o.t / 0.6);
  else if (o.pose === 'rise') s.y = -4 * (1 - out(o.t / 0.55)) + s.y;
};

const POSES: Partial<Record<FoeKind, Pose>> = { lantern, umbrella, wisp, armour, crow, spider, red: oni(true), blue: oni(false), kappa, nurikabe, bakeneko, jorogumo, tengu, umibozu };
/** Drawn this big. */
export const FOE_SCALE: Partial<Record<FoeKind, number>> = { crow: 1.05, spider: 1.25, kappa: 1.6, nurikabe: 1.75, bakeneko: 1.6, jorogumo: 1.6, tengu: 1.65, umibozu: 2.5 };
/** How quick the body answers: blows fall, everything else flows. */
const QUICK: Partial<Record<FoePose, number>> = { hit: 26, hit2: 26, hit3: 22, wind: 12, wind2: 11, wind3: 11, hurt: 24, stun: 10 };

/** One monster, moved. */
export class FoeMind {
  private readonly bones: Bones;
  private readonly aim = new Map<string, Angles>();
  readonly stance = calm();
  constructor(private readonly frame: PetFrame, private readonly kind: FoeKind) {
    this.bones = new Map<string, never>([...Object.entries(frame.bones), ...frame.more] as [string, never][]) as Bones;
  }
  move(o: FoeTime): Stance {
    for (const a of this.aim.values()) a.fill(0);
    const s = calm();
    const set = (bone: string, x: number, y = 0, z = 0) => {
      const a = this.aim.get(bone);
      if (a) [a[0], a[1], a[2]] = [x, y, z];
      else this.aim.set(bone, [x, y, z]);
    };
    POSES[this.kind]?.(o, set, s, this.frame);
    if (o.pose === 'rise' && this.kind !== 'umibozu') {
      // Out of the boards.
      const k = out(o.t / 0.8);
      s.here = k;
      s.y -= (1 - k) * 0.6;
      s.turn += (1 - k) * 5;
    }
    // A blow throws the head and the chest back.
    if (o.hurt > 0) {
      s.lean -= o.hurt * 0.28;
      s.wide += o.hurt * 0.1;
      s.tall -= o.hurt * 0.08;
    }
    const k = 1 - Math.exp(-o.dt * (QUICK[o.pose] ?? 9));
    for (const [name, a] of this.aim) {
      const r = this.bones.get(name)?.rotation;
      if (!r) continue;
      r.x += (a[0] - r.x) * k;
      r.y += (a[1] - r.y) * k;
      r.z += (a[2] - r.z) * k;
    }
    const now = this.stance;
    // Turns that never end are followed at once.
    now.turn = s.turn;
    now.here = s.here;
    for (const key of ['y', 'z', 'wide', 'tall', 'lean', 'roll'] as const) now[key] += (s[key] - now[key]) * k;
    return now;
  }
}
