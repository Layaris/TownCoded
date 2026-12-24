import type { FoeKind } from '@towncoded/shared';
import { dizzy, ease, eight, out, twoFeet, type FoeTime, type Pose, type SetBone, type Stance } from './foePose';

/**
 * How the monsters of the dungeons to come move: the drowned gate, the field of bones, the thunder peak. Same rules as foeMotion.ts, with one
 * difference: their arms hang from the chest, so they follow it. What they hold turns with the hand (`gripR`).
 */

const { sin, cos, abs, min, max, PI } = Math;
const pulse = (now: number, rate: number, sharp = 1) => max(0, sin(now * rate)) ** sharp;
/** A chain of bones that waves, each one a little later: `tail`, `tip`, `end` with this number. */
const wave = (set: SetBone, n: number | '', now: number, x: number, z: number, amp: number, rate = 2.2) => {
  for (const [i, b] of ['tail', 'tip', 'end'].entries()) set(`${b}${n}`, x + sin(now * rate - i * 0.8) * amp * (0.7 + i * 0.4), 0, z + cos(now * rate * 0.8 - i * 0.8) * amp * 0.6);
};
/** Pushes a spear, a staff or an anchor flat ahead: the hand turns as much as the arm has not. */
const level = (set: SetBone, body: number, arm: number, elbow: number, y = 0, tilt = 1.45) => {
  set('frontR', arm, y);
  set('frontRb', elbow);
  set('gripR', tilt - body - arm - elbow);
};

// --- The drowned gate

const jelly: Pose = (o, set, s) => {
  // It swims by closing its bell: a push, then a long drift.
  const beat = (o.now * 0.62 + o.seed * 0.3) % 1, push = beat < 0.28 ? sin((beat / 0.28) * PI) : 0, drift = o.pose === 'stun' ? 0.25 : 1;
  Object.assign(s, { y: 0.12 + sin(o.now * 1.9 + o.seed) * 0.07 + push * 0.12, wide: 1 - push * 0.09 * drift, tall: 1 + push * 0.12 * drift, lean: min(0.3, o.speed * 0.12), roll: sin(o.now * 1.1 + o.seed) * 0.06 });
  let [spread, amp, rate] = [0.1 - push * 0.35, 0.16, 2.1];
  if (o.pose === 'wind') {
    // The arms rise like a crown, trembling.
    const k = ease(o.t / 0.7);
    Object.assign(s, { y: s.y + 0.25 * k, wide: 1 + 0.16 * k, tall: 1 - 0.08 * k, lean: 0, roll: sin(o.now * 44) * 0.03 * k });
    [spread, amp, rate] = [0.1 + 0.95 * k, 0.12, 7];
  } else if (o.pose === 'hit') {
    Object.assign(s, { y: s.y + 0.2, wide: 1.12, tall: 1.04, lean: 0, roll: sin(o.now * 60) * 0.05 });
    [spread, amp, rate] = [0.75 + sin(o.now * 31) * 0.12, 0.3, 24];
  } else if (o.pose === 'stun') {
    // Empty: a wet bag on the boards.
    Object.assign(s, { y: -0.42, wide: 1.18, tall: 0.8, lean: 0.18, roll: sin(o.now * 2) * 0.08 });
    [spread, amp, rate] = [0.85, 0.05, 1.5];
  } else if (o.pose === 'down') {
    // The light goes out and the bell sinks on its own arms.
    Object.assign(s, { y: -0.62, wide: 1.3, tall: 0.62, lean: 0.1, roll: 0.24 });
    [spread, amp, rate] = [1.15, 0.02, 1];
  }
  const around = [[0.35, 0.94], [0.92, 0.4], [0.93, -0.38], [0.38, -0.92], [-0.35, 0.94], [-0.92, 0.4], [-0.93, -0.38], [-0.38, -0.92]] as const;
  around.forEach(([x, z], i) => {
    for (const [j, b] of ['tail', 'tip', 'end'].entries()) {
      const a = spread * (j ? 0.45 : 1) + sin(o.now * rate + i * 1.9 - j * 0.9) * amp * (0.5 + j * 0.45);
      set(`${b}${i + 2}`, -z * a, 0, x * a);
    }
  });
  wave(set, '', o.now, 0.05 + o.speed * 0.06, 0, 0.14);
};
const drowned: Pose = (o, set, s) => {
  // No feet: he comes on his wave.
  s.y = 0.04 + sin(o.now * 1.6 + o.seed) * 0.05;
  s.lean = min(0.16, o.speed * 0.07);
  s.roll = sin(o.now * 1.1) * 0.05;
  wave(set, '', o.now, 0.12 + min(0.35, o.speed * 0.12), 0, 0.12);
  set('head', 0.12 + sin(o.now * 0.9) * 0.05, sin(o.now * 0.5 + o.seed) * 0.2, 0.12 + sin(o.now * 0.7) * 0.05);
  set('frontR', -0.12 + sin(o.now * 1.3) * 0.05);
  set('frontL', -0.35 + sin(o.now * 1.5) * 0.12, 0, -0.1);
  set('frontLb', -0.4 + sin(o.now * 1.5 - 0.6) * 0.15);
  if (o.pose === 'wind') {
    // The ladle goes down behind him, and comes up full.
    const k = ease(o.t / 0.6);
    set('body', -0.12 * k, 0.55 * k);
    set('frontR', 0.75 * k, 0, 0.35 * k);
    set('frontRb', -0.2);
    set('gripR', -1.5 * k);
    set('frontL', -1.3 * k, 0.1);
    set('head', 0.1, -0.5 * k);
  } else if (o.pose === 'hit') {
    set('body', 0.35, -0.5);
    level(set, 0.35, -1.55, -0.1, -0.1, 1.2);
    set('frontL', 0.3, 0, -0.4);
    set('head', -0.25, 0.4);
    s.z = 0.2;
  } else if (o.pose === 'hide' || o.pose === 'rise') {
    // Into the boards like water, and out again somewhere else.
    const k = o.pose === 'hide' ? 1 - ease(o.t / 0.45) : out(o.t / 0.5);
    s.y -= (1 - k) * 1.9;
    s.wide = 1 + (1 - k) * 0.5;
    set('frontR', -2.6);
    set('gripR', 0.6);
    set('frontL', -2.8);
    set('head', -0.4);
  } else if (o.pose === 'stun') {
    dizzy(o, set);
    set('gripR', 0.9);
    s.y = -0.12;
  }
};
/** Heavy walkers: they rock from one foot to the other. */
const heavy = (o: FoeTime, set: SetBone, s: { y: number; roll: number }, swing: number, rock: number) => {
  twoFeet(o, set, s as never, swing, 0.28);
  const go = min(1, o.speed / 1.5);
  s.roll = sin(o.stride) * rock * go;
  set('body', 0.06 * go + sin(o.now * 1.5) * 0.025, sin(o.stride) * 0.14 * go);
};
const shark: Pose = (o, set, s) => {
  heavy(o, set, s, 0.8, 0.07);
  for (const [i, b] of ['tail', 'tip', 'end'].entries()) set(b, 0, sin((o.speed > 0.2 ? o.stride : o.now * 1.6) - i * 0.7) * (0.2 + i * 0.08));
  set('gripR', 0.15);
  if (o.pose === 'wind') {
    // The anchor over the shoulder.
    const k = ease(o.t / 0.55);
    set('body', -0.28 * k, 0.55 * k);
    set('frontR', -2.5 * k, 0, 0.35 * k);
    set('frontRb', -0.6 * k);
    set('gripR', -0.4 * k);
    set('frontL', -1.2 * k, 0.2);
    set('head', 0.1, -0.45 * k);
    set('backR', 0.35 * k);
  } else if (o.pose === 'hit') {
    set('body', 0.5, -0.5);
    level(set, 0.5, -1.15, 0, -0.25, 1.75);
    set('frontL', 0.45, 0, -0.3);
    set('head', -0.35, 0.35);
    set('backL', -0.5);
    s.z = 0.3;
  } else if (o.pose === 'wind2') {
    // Low, the tail beating, the mouth ahead.
    const k = ease(o.t / 0.5);
    set('body', 0.75 * k);
    set('head', -0.35 * k);
    set('frontR', 0.7 * k, 0, 0.35 * k);
    set('frontL', 0.7 * k, 0, -0.35 * k);
    set('gripR', -0.9 * k);
    set('backR', 0.3 + pulse(o.now, 12) * 0.5);
    for (const [i, b] of ['tail', 'tip', 'end'].entries()) set(b, 0.2, sin(o.now * 13 - i * 0.8) * 0.4);
    s.z = -0.25 * k;
  } else if (o.pose === 'hit2') {
    const a = sin(o.t * 27);
    set('body', 1.0, 0, a * 0.08);
    set('head', -0.6 + pulse(o.now, 22) * 0.35);
    set('backR', a);
    set('backL', -a);
    set('frontR', 0.9, 0, 0.35);
    set('frontL', 0.9, 0, -0.35);
    set('gripR', -1.1);
    for (const [i, b] of ['tail', 'tip', 'end'].entries()) set(b, -0.2, sin(o.t * 27 - i) * 0.45);
    s.y = abs(cos(o.t * 27)) * 0.12;
  } else if (o.pose === 'stun') {
    dizzy(o, set);
    set('gripR', 1.0);
  }
};
const shell: Pose = (o, set, s, f) => {
  let shut = 0;
  const go = min(1, o.speed / 1.2), a = sin(o.stride * 0.7);
  // One foot like a snail: it stretches, then gathers.
  s.tall = 1 - a * 0.06 * go;
  s.wide = 1 + a * 0.05 * go;
  s.z = a * 0.08 * go;
  set('tail', 0, sin(o.now * 1.3) * 0.12);
  set('tip', a * 0.15 * go);
  set('head', 0.03 + sin(o.now * 1.7) * 0.04, sin(o.now * 0.7 + o.seed) * 0.2);
  set('earR', sin(o.now * 2.1) * 0.14, 0, -0.1 + sin(o.now * 1.3) * 0.14);
  set('earL', sin(o.now * 1.8 + 1) * 0.14, 0, 0.1 - sin(o.now * 1.5) * 0.14);
  set('frontL', -0.25, 0.35);
  set('frontR', -0.2 + sin(o.now * 1.7) * 0.04, 0, 0.1);
  if (o.pose === 'wind') {
    const k = ease(o.t / 0.5);
    set('body', -0.1 * k, 0.5 * k);
    set('frontR', -2.3 * k, 0, 0.5 * k);
    set('frontRb', -0.5 * k);
    set('gripR', -0.35 * k);
    set('frontL', -0.5, 0.2, -0.2 * k);
    set('head', -0.1, -0.4 * k);
  } else if (o.pose === 'hit') {
    set('body', 0.3, -0.5);
    level(set, 0.3, -0.75, 0, -0.35, 1.5);
    set('head', -0.15, 0.4);
    set('earR', -0.7);
    set('earL', -0.7);
    s.z = 0.22;
  } else if (o.pose === 'down' || o.pose === 'wind2' || o.pose === 'hit2') {
    // Shut: only the shell is left, the shield is its door.
    const k = o.pose === 'hit2' ? 1 : ease(o.t / 0.3);
    shut = k;
    set('body', 0.08 * k);
    set('head', 0.3 * k);
    set('earR', 1.3 * k, 0, 0.3 * k);
    set('earL', 1.3 * k, 0, -0.3 * k);
    set('frontR', 0.5 * k, 0.9 * k, 0);
    set('gripR', -0.5 * k);
    set('frontL', -0.1, 0.8 * k, 0);
    set('frontLb', 0, 0.15 * k);
    Object.assign(s, { tall: 1 - 0.14 * k, wide: 1 + 0.05 * k });
    if (o.pose === 'wind2') s.roll = sin(o.now * 42) * 0.035 * k;
    if (o.pose === 'hit2') s.turn = o.t * 21;
  } else if (o.pose === 'stun') {
    dizzy(o, set);
    set('earR', 0.5, 0, 0.7 + sin(o.now * 5) * 0.2);
    set('earL', 0.5, 0, -0.7 + sin(o.now * 5) * 0.2);
    set('frontL', 0.2, -0.3, -0.5);
    set('gripR', 0.8);
  }
  // What goes inside gets small; it comes out slower.
  const head = f.bones.head.scale, want = 1 - 0.72 * shut;
  head.setScalar(want < head.x ? want : head.x + (want - head.x) * (1 - Math.exp(-o.dt * 9)));
};
const heike: Pose = (o, set, s) => {
  eight(o, set, 1.25, 0.42);
  s.y = 0.03 + sin(o.now * 1.6) * 0.025;
  set('body', sin(o.now * 1.6) * 0.03);
  set('earR', sin(o.now * 1.9) * 0.15, 0, sin(o.now * 1.3) * 0.15);
  set('earL', sin(o.now * 1.6 + 2) * 0.15, 0, -sin(o.now * 1.5) * 0.15);
  // The jaws of the claws open and shut by themselves.
  const jaws = (r: number, l: number) => {
    set('jawR', -r);
    set('jawL', -l);
  };
  jaws(0.1 + pulse(o.now, 1.7, 5) * 0.35, 0.1 + pulse(o.now + 1.1, 1.9, 5) * 0.35);
  set('frontR', sin(o.now * 1.4) * 0.07, sin(o.now * 0.9) * 0.08);
  set('frontL', -sin(o.now * 1.3) * 0.07, sin(o.now * 0.8) * 0.08);
  const rear = (x: number, z: number) => {
    for (const [n, side] of [[2, 1], [6, -1]] as const) {
      set(`tail${n}`, x, 0, z * side);
      set(`tip${n}`, x * 0.3);
    }
  };
  if (o.pose === 'wind') {
    // The great claw up and open.
    const k = ease(o.t / 0.5);
    set('body', -0.3 * k, 0.28 * k);
    set('frontR', -0.95 * k, 0.25 * k, 0.5 * k);
    set('frontRb', -0.5 * k);
    set('frontL', 0.1, 0.35 * k);
    jaws(0.85 * k, 0.2);
    rear(-0.35 * k, 0.25 * k);
    s.lean = -0.12 * k;
  } else if (o.pose === 'hit') {
    set('body', 0.24, -0.45);
    set('frontR', 0.35, -0.55);
    set('frontRb', 0.15, -0.2);
    set('frontL', -0.1, 0.3);
    jaws(0, 0.1);
    rear(0.15, -0.1);
    s.lean = 0.12;
    s.z = 0.35;
  } else if (o.pose === 'wind2') {
    // On the tips of its feet, both claws wide.
    const k = ease(o.t / 0.5);
    s.y = 0.22 * k + sin(o.now * 30) * 0.012 * k;
    set('frontR', -0.5 * k, 0.5 * k, 0.4 * k);
    set('frontL', -0.5 * k, -0.5 * k, -0.4 * k);
    jaws(0.8 * k, 0.8 * k);
  } else if (o.pose === 'hit2') {
    for (let i = 0; i < 8; i++) {
      const side = i < 4 ? 1 : -1, a = o.t * 34 + (i % 2) * PI + (i > 3 ? PI : 0);
      set(`tail${i + 2}`, 0, cos(a) * 0.4 * side, max(0, sin(a)) * 0.5 * side);
    }
    set('frontR', -0.2, 0.55, 0.2);
    set('frontL', -0.2, -0.55, -0.2);
    jaws(pulse(o.now, 25) * 0.7, pulse(o.now + 0.1, 25) * 0.7);
    s.roll = 0.1;
    s.y = 0.1;
  } else if (o.pose === 'wind3' || o.pose === 'hit3') {
    // Foam at the mouth, claws crossed over the head.
    const k = o.pose === 'hit3' ? 1 : ease(o.t / 0.5);
    set('body', -0.26 * k);
    set('frontR', -1.2 * k, -0.35 * k, 0.1);
    set('frontL', -1.2 * k, 0.35 * k, -0.1);
    jaws(0.6 + sin(o.now * 14) * 0.25, 0.6 - sin(o.now * 14) * 0.25);
    rear(-0.3 * k, 0.2 * k);
    s.lean = -0.1 * k;
    if (o.pose === 'hit3') s.y += abs(sin(o.t * 9)) * 0.08;
  } else if (o.pose === 'stun') {
    // On its back, all its feet in the air.
    s.lean = -PI + sin(o.now * 2.2) * 0.05;
    s.y = 1.2;
    s.roll = sin(o.now * 1.7) * 0.09;
    for (let i = 0; i < 8; i++) {
      const side = i < 4 ? 1 : -1;
      set(`tail${i + 2}`, 0, 0, (0.35 + sin(o.now * 11 + i * 1.7) * 0.3) * side);
      set(`tip${i + 2}`, 0, 0, (0.5 + sin(o.now * 9 + i) * 0.4) * side);
    }
    set('frontR', -0.2, 0.5, 0.3);
    set('frontL', -0.2, -0.5, -0.3);
    jaws(0.5, 0.5);
  }
};

// --- The field of bones

const bones: Pose = (o, set, s) => {
  twoFeet(o, set, s, 0.75, 0.3);
  // It rattles.
  const rattle = pulse(o.now + o.seed, 0.9, 14);
  set('jaw', 0.05 + rattle * abs(sin(o.now * 26)) * 0.35);
  set('head', sin(o.now * 1.4) * 0.05, sin(o.now * 0.7 + o.seed) * 0.25, sin(o.now * 1.1) * 0.1 + rattle * sin(o.now * 40) * 0.05);
  set('tail', 0.05 + o.speed * 0.1, 0, sin(o.now * 2) * 0.08);
  set('tip', 0.05 + o.speed * 0.12, 0, sin(o.now * 2 - 0.7) * 0.12);
  if (o.pose === 'wind') {
    const k = out(o.t / 0.4);
    set('body', 0.1 * k, 0.75 * k);
    level(set, 0.1 * k, 0.35 * k, -0.7 * k, -0.5 * k, 1.45 * k);
    set('frontL', -1.25 * k, 0.1);
    set('head', 0, -0.7 * k);
    set('backR', 0.4 * k);
    set('backL', -0.35 * k);
    s.z = -0.12 * k;
  } else if (o.pose === 'hit') {
    set('body', 0.32, -0.6);
    level(set, 0.32, -1.6, 0.25, 0.5);
    set('frontL', 0.5, 0, -0.25);
    set('head', -0.2, 0.5);
    set('jaw', 0.5);
    set('backL', -0.65);
    set('backR', 0.5);
    s.z = 0.4;
  } else if (o.pose === 'down') {
    // A heap of bones, and the skull that looks at you from it.
    const k = out(o.t / 0.3);
    Object.assign(s, { y: -0.3 * k, tall: 1 - 0.38 * k, wide: 1 + 0.25 * k });
    set('body', 0.85 * k, 0, 0.3 * k);
    set('head', -0.3 * k, sin(o.now * 2) * 0.3, 0.5 * k);
    set('frontR', -0.3, 0, 1.2 * k);
    set('gripR', 0.2, 0, 0.9 * k);
    set('frontL', 0.2, 0, -1.3 * k);
    set('backR', -1.3 * k, 0, 0.5 * k);
    set('backL', 1.1 * k, 0, -0.5 * k);
    set('jaw', 0.15 + abs(sin(o.now * 18)) * 0.25 * ease((o.t - 1.6) / 1.2));
  } else if (o.pose === 'stun') {
    dizzy(o, set);
    set('jaw', 0.55);
    set('gripR', 0.5);
  }
};
const weasel: Pose = (o, set, s, _, spin) => {
  const fly = o.pose === 'hit' || o.pose === 'hit2', go = min(1, o.speed / 2);
  spin('tail2', 0, fly ? 26 : 5 + go * 5);
  s.y = 0.1 + sin(o.now * 3 + o.seed) * 0.05 + go * 0.08;
  s.lean = 0.3 * go;
  set('backR', 0.35 * go + sin(o.now * 3) * 0.08);
  set('backL', 0.35 * go - sin(o.now * 3) * 0.08);
  set('frontR', -0.15 + sin(o.now * 2.4) * 0.1, 0, 0.1);
  set('frontL', -0.15 - sin(o.now * 2.4) * 0.1, 0, -0.1);
  set('head', -0.2 * go + sin(o.now * 2) * 0.04, sin(o.now * 0.9 + o.seed) * 0.25 * (1 - go));
  wave(set, '', o.now, 0, 0, 0.16, 3);
  set('earR', 0, 0, -pulse(o.now, 1.3, 14) * 0.4);
  if (o.pose === 'wind') {
    // Crouched, arms crossed.
    const k = out(o.t / 0.3);
    Object.assign(s, { y: 0.02, tall: 1 - 0.22 * k, wide: 1 + 0.08 * k, z: -0.2 * k, lean: 0.25 * k });
    set('body', 0.2 * k);
    set('frontR', -0.6 * k, -1.0 * k);
    set('frontL', -0.6 * k, 1.0 * k);
    set('head', -0.35 * k);
  } else if (o.pose === 'hit') {
    // Gone past, arms open like wings.
    Object.assign(s, { lean: 1.0, y: 0.3, tall: 1.15, wide: 0.92 });
    set('frontR', -0.5, 0.5, 1.2);
    set('frontL', -0.5, -0.5, -1.2);
    set('head', -0.85);
    set('backR', 0.9);
    set('backL', 0.9);
    for (const b of ['tail', 'tip', 'end']) set(b, 0.35 + sin(o.now * 20) * 0.1);
  } else if (o.pose === 'wind2') {
    const k = ease(o.t / 0.4);
    s.y = 0.1 + 0.35 * k;
    set('body', 0, 0.8 * k);
    set('frontR', -0.3, 0.4 * k, 1.0 * k);
    set('frontL', -0.3, 0.9 * k, 0.2 * k);
  } else if (o.pose === 'hit2') {
    Object.assign(s, { y: 0.35, turn: -o.t * 24 });
    set('frontR', -0.4, 0, 1.35);
    set('frontL', -0.4, 0, -1.35);
    set('tail', -0.4);
    set('end', 0.8);
  } else if (o.pose === 'stun') {
    // Panting.
    dizzy(o, set);
    s.y = -0.02;
    s.tall = 1 + sin(o.now * 14) * 0.03;
    set('frontR', 0.3, 0, 0.2);
    set('frontL', 0.3, 0, -0.2);
  }
};
const cloth: Pose = (o, set, s) => {
  // Never still: the whole length of it waves.
  const flow = (x: number, amp: number, rate: number) => {
    set('body', x * 0.4 + sin(o.now * rate) * amp * 0.5, 0, sin(o.now * rate * 0.6) * amp * 0.4);
    for (const [i, b] of ['tail', 'tip', 'end'].entries()) set(b, x * (0.6 + i * 0.3) + sin(o.now * rate - 0.9 - i * 0.9) * amp * (1 + i * 0.25), sin(o.now * rate * 0.55 - i * 0.8) * amp * 0.5);
  };
  s.y = 0.2 + sin(o.now * 1.7 + o.seed) * 0.12;
  s.lean = min(0.4, o.speed * 0.09);
  s.roll = sin(o.now * 1.2 + o.seed) * 0.12;
  flow(0, 0.28, 3.4);
  set('head', -s.lean * 0.6, sin(o.now * 0.8 + o.seed) * 0.25, sin(o.now * 1.6) * 0.08);
  set('frontR', -0.3 + sin(o.now * 2.3) * 0.2, 0, 0.35);
  set('frontL', -0.3 - sin(o.now * 2.3) * 0.2, 0, -0.35);
  if (o.pose === 'wind') {
    const k = ease(o.t / 0.45);
    Object.assign(s, { lean: -0.6 * k, z: -0.2 * k });
    set('frontR', -1.4 * k, 0, 0.9 * k);
    set('frontL', -1.4 * k, 0, -0.9 * k);
    set('head', 0.3 * k);
    flow(-0.25 * k, 0.12, 9);
  } else if (o.pose === 'hit') {
    // Straight as an arrow.
    Object.assign(s, { lean: 0.5, wide: 0.92 });
    set('frontR', -1.5, -0.1);
    set('frontL', -1.5, 0.1);
    set('head', -0.5);
    flow(0.12, 0.09, 26);
  } else if (o.pose === 'hit2') {
    // Rolled around somebody.
    Object.assign(s, { turn: o.t * 16, wide: 0.86 });
    set('frontR', -1.2, -0.9);
    set('frontL', -1.2, 0.9);
    for (const b of ['tail', 'tip', 'end']) set(b, 0.1, 0.9);
  } else if (o.pose === 'stun') {
    Object.assign(s, { y: -0.42, lean: 0.9, roll: 0.2 });
    set('head', -0.5, 0, sin(o.now * 4) * 0.12);
    set('frontR', -0.6, 0, 0.8);
    set('frontL', -0.6, 0, -0.8);
    flow(-0.3, 0.05, 2);
  }
};
const tree: Pose = (o, set, s) => {
  // The roots crawl; the crown follows late.
  const go = min(1, o.speed / 0.8);
  for (let i = 0; i < 8; i++) {
    const side = i < 4 ? 1 : -1, a = o.stride * 1.1 + i * 2.4;
    set(`tail${i + 2}`, 0, sin(a) * 0.22 * go * side, max(0, cos(a)) * 0.3 * go * side);
    set(`tip${i + 2}`, 0, sin(o.now * 0.9 + i) * 0.08, sin(o.now * 0.8 + i * 1.7) * 0.05 - max(0, cos(a)) * 0.2 * go * side);
    set(`end${i + 2}`, 0, sin(o.now * 1.3 + i * 2) * 0.18);
  }
  s.roll = sin(o.now * 0.8 + o.seed) * 0.03 + sin(o.stride * 1.1) * 0.05 * go;
  set('head', sin(o.now * 0.9) * 0.03, sin(o.now * 0.5) * 0.12);
  set('earR', sin(o.now * 1.5) * 0.05, 0, sin(o.now * 1.1) * 0.05);
  set('earL', sin(o.now * 1.3 + 1) * 0.05, 0, sin(o.now * 1.2) * 0.05);
  set('jaw', 0.05 + pulse(o.now, 0.9, 4) * 0.2);
  set('frontR', sin(o.now * 1.1) * 0.1, 0, sin(o.now * 0.9) * 0.08);
  set('frontL', -sin(o.now * 1.2) * 0.1, 0, sin(o.now * 0.8) * 0.08);
  const roots = (z: number) => {
    for (const [n, side] of [[2, 1], [3, 1], [6, -1], [7, -1]] as const) {
      set(`tail${n}`, 0, 0, z * side);
      set(`end${n}`, 0, 0, -z * 1.2 * side);
    }
  };
  if (o.pose === 'wind') {
    const k = ease(o.t / 0.5);
    set('body', -0.12 * k, 0.4 * k);
    set('frontR', -1.5 * k, 0, 0.7 * k);
    set('frontRb', -0.4 * k);
    set('frontL', -0.8 * k, 0, -0.3 * k);
    set('jaw', 0.5 * k);
  } else if (o.pose === 'hit') {
    set('body', 0.24, -0.5);
    set('frontR', 0.35, -0.7, -0.2);
    set('frontRb', 0.2);
    set('jaw', 0.1);
    set('earR', 0.25);
    set('earL', 0.25);
    s.z = 0.12;
  } else if (o.pose === 'wind2') {
    // The roots go into the boards, deep.
    const k = ease(o.t / 0.5);
    Object.assign(s, { y: -0.1 * k, wide: 1 + 0.08 * k, tall: 1 - 0.05 * k, roll: sin(o.now * 34) * 0.018 * k });
    roots(-0.35 * k);
    set('frontR', 0.4 * k, 0, 0.4 * k);
    set('frontL', 0.4 * k, 0, -0.4 * k);
    set('body', 0.1 * k);
  } else if (o.pose === 'hit2') {
    roots(-0.45);
    Object.assign(s, { y: -0.12 });
    set('body', -0.14);
    set('head', -0.12);
    set('frontR', -2.1, 0, 0.5);
    set('frontL', -2.1, 0, -0.5);
    set('jaw', 0.6 + sin(o.now * 20) * 0.06);
    set('earR', 0, 0, sin(o.now * 22) * 0.08);
    set('earL', 0, 0, sin(o.now * 22 + 1) * 0.08);
  } else if (o.pose === 'stun') {
    // Bent over, the bark open: red light comes out.
    set('body', 0.42, 0, sin(o.now * 2) * 0.05);
    set('head', 0.22);
    set('jaw', 0.75);
    set('earR', 0.3);
    set('earL', 0.3);
    set('frontR', 0.1, 0, 0.1);
    set('frontL', 0.1, 0, -0.1);
  }
};
const gasha: Pose = (o, set, s) => {
  // Half of him is still under the boards: he leans on his hands.
  s.y = -0.06 + sin(o.now * 0.9) * 0.04;
  set('body', 0.06 + sin(o.now * 0.9) * 0.04, 0, sin(o.now * 0.5) * 0.04);
  set('head', 0.05, sin(o.now * 0.6 + o.seed) * 0.22, sin(o.now * 0.8) * 0.06);
  set('jaw', 0.08 + pulse(o.now, 0.7, 6) * 0.3);
  set('tail', 0, sin(o.now * 2) * 0.4);
  const hand = (side: 'R' | 'L', x: number, y: number, z: number, elbow: number, wrist: number, grip: number) => {
    const k = side === 'R' ? 1 : -1;
    set(`front${side}`, x, y * k, z * k);
    set(`front${side}b`, elbow);
    set(`hand${side}`, wrist);
    set(`grip${side}`, grip);
  };
  const crawl = o.stride * 0.5, go = min(1, o.speed / 1);
  hand('R', sin(crawl) * 0.35 * go, 0, 0, 0, max(0, cos(crawl)) * -0.3 * go, 0.1 + sin(o.now * 1.4) * 0.12);
  hand('L', -sin(crawl) * 0.35 * go, 0, 0, 0, max(0, -cos(crawl)) * -0.3 * go, 0.1 + sin(o.now * 1.2 + 1) * 0.12);
  if (o.pose === 'wind') {
    // One hand goes up, over everybody.
    const k = ease(o.t / 0.6);
    set('body', -0.16 * k, 0.25 * k);
    hand('R', -1.7 * k, 0.1, 0.3 * k, -0.5 * k, 0.3 * k, -0.3 * k);
    hand('L', 0.05, 0, 0, 0, 0, 0.2);
    set('head', -0.15 * k, 0.2 * k);
    set('jaw', 0.3 * k);
  } else if (o.pose === 'hit') {
    set('body', 0.3, -0.2);
    hand('R', -0.5, -0.12, 0, 0.15, -0.1, 0.15);
    set('head', 0.05, -0.1);
    set('jaw', 0.5);
    s.y -= 0.1;
  } else if (o.pose === 'wind2') {
    // Both arms open, the chest full of blue fire.
    const k = ease(o.t / 0.6);
    set('body', -0.22 * k);
    hand('R', -0.5 * k, 0, 1.0 * k, -0.3 * k, 0, -0.2);
    hand('L', -0.5 * k, 0, 1.0 * k, -0.3 * k, 0, -0.2);
    set('head', -0.4 * k);
    set('jaw', 0.75 * k);
    s.wide = 1 + 0.03 * k + sin(o.now * 38) * 0.006;
  } else if (o.pose === 'hit2') {
    // The mouth to the boards.
    set('body', 0.46);
    set('head', 0.12, sin(o.now * 3) * 0.3);
    set('jaw', 0.95 + sin(o.now * 24) * 0.05);
    hand('R', -0.35, 0.2, 0.5, 0, 0, 0.2);
    hand('L', -0.35, 0.2, 0.5, 0, 0, 0.2);
  } else if (o.pose === 'wind3' || o.pose === 'hit3') {
    // He calls who is still under the ground: the teeth beat.
    const k = o.pose === 'hit3' ? 1 : ease(o.t / 0.5);
    set('body', -0.18 * k);
    set('head', -0.35 * k, 0, sin(o.now * 9) * 0.05);
    set('jaw', 0.3 + abs(sin(o.now * 17)) * 0.5 * k);
    hand('R', -2.3 * k, 0, 0.35 * k, -0.2 * k, 0, 0.3 + sin(o.now * 12) * 0.2);
    hand('L', -2.3 * k, 0, 0.35 * k, -0.2 * k, 0, 0.3 - sin(o.now * 12) * 0.2);
  } else if (o.pose === 'stun') {
    // The chin on the boards, between his hands: the skull is in reach.
    set('body', 0.95);
    set('head', -0.35, sin(o.now * 1.2) * 0.15, sin(o.now * 2) * 0.1);
    set('jaw', 0.35);
    hand('R', -0.7, 0.2, 0.7, 0, -0.1, 0.1);
    hand('L', -0.7, 0.2, 0.7, 0, -0.1, 0.1);
    s.y = -0.12;
  }
};

// --- The thunder peak

const wheel: Pose = (o, set, s, _, spin) => {
  const go = min(1, o.speed / 2);
  s.y = 0.02 + abs(sin(o.stride * 1.3)) * 0.05 * go;
  // It rolls on its side: the face looks out of the hub.
  s.twist = -1.05 * go;
  spin('tail', 0, 0, -1.2 - o.speed * 1.35);
  set('head', 0, 0.75 * go, sin(o.now * 1.4 + o.seed) * 0.14);
  set('jaw', 0.05 + pulse(o.now, 1.6, 3) * 0.25);
  s.roll = sin(o.now * 1.3 + o.seed) * 0.05;
  if (o.pose === 'wind') {
    // Spinning where it stands, faster and faster.
    const k = ease(o.t / 0.7);
    s.twist = -PI / 2 * k;
    s.roll = 0;
    s.y = abs(sin(o.now * 24)) * 0.05 * k;
    s.z = -0.25 * k;
    spin('tail', 0, 0, -4 - 28 * k);
    set('head', 0, 0.9 * k, sin(o.now * 30) * 0.05 * k);
    set('jaw', 0.6 * k);
  } else if (o.pose === 'hit') {
    s.twist = -PI / 2;
    s.y = abs(sin(o.now * 19)) * 0.1;
    s.lean = 0;
    spin('tail', 0, 0, -34);
    set('head', 0, 0.9);
    set('jaw', 0.7);
  } else if (o.pose === 'stun') {
    // Flat on the boards like a plate that has stopped turning.
    s.lean = -1.42 + sin(o.now * 9) * 0.1 * max(0, 1 - o.t * 0.8);
    s.roll = cos(o.now * 9) * 0.12 * max(0, 1 - o.t * 0.8);
    s.y = 0.16;
    spin('tail', 0, 0, -2 * max(0, 1 - o.t));
    set('head', 0, 0, sin(o.now * 3) * 0.3);
    set('jaw', 0.5);
  }
};
const statue: Pose = (o, set, s) => {
  heavy(o, set, s, 0.55, 0.1);
  s.y *= 1.4;
  const go = min(1, o.speed / 1.2);
  // Standing, it is only a stone lantern.
  set('head', 0, sin(o.now * 0.4 + o.seed) * 0.3 * (1 - go));
  if (o.pose === 'wind') {
    const k = ease(o.t / 0.7);
    set('body', -0.26 * k);
    set('frontR', -2.75 * k, 0, 0.12 * k);
    set('frontL', -2.75 * k, 0, -0.12 * k);
    set('frontRb', -0.2 * k);
    set('frontLb', -0.2 * k);
    set('head', -0.15 * k);
    s.lean = -0.05 * k;
  } else if (o.pose === 'hit') {
    set('body', 0.5);
    set('frontR', -0.85, -0.12);
    set('frontL', -0.85, 0.12);
    set('head', -0.25);
    set('backR', -0.45);
    set('backL', 0.35);
    s.z = 0.2;
    s.y = -0.04;
  } else if (o.pose === 'wind2') {
    // The light grows behind its eyes; the hands shut the lantern.
    const k = ease(o.t / 0.6);
    set('body', -0.1 * k);
    set('head', 0.2 * k);
    set('frontR', -1.5 * k, -0.6 * k);
    set('frontL', -1.5 * k, 0.6 * k);
    set('frontRb', -0.9 * k);
    set('frontLb', -0.9 * k);
    s.roll = sin(o.now * 40) * 0.012 * k;
  } else if (o.pose === 'hit2') {
    set('body', -0.04 + sin(o.now * 28) * 0.012);
    set('head', -0.08);
    set('frontR', 0.35, 0, 0.7);
    set('frontL', 0.35, 0, -0.7);
    set('backR', 0.3);
    set('backL', -0.3);
  } else if (o.pose === 'stun') {
    set('body', 0.42, 0, sin(o.now * 1.8) * 0.04);
    set('head', 0.4, 0, sin(o.now * 2.4) * 0.12);
    set('frontR', -0.4, 0, 0.05);
    set('frontL', -0.4, 0, -0.05);
    set('backR', -0.35);
    set('backRb', 0.5);
    set('backL', -0.2);
    set('backLb', 0.4);
    s.y = -0.07;
  }
};
const thunder: Pose = (o, set, s) => {
  // Four legs: a trot in pairs, a gallop when it runs.
  const go = min(1, o.speed / 2), a = o.stride * 1.15, fast = max(0, min(1, (o.speed - 3) / 2));
  const leg = (n: string, phase: number, k: number) => {
    set(n, sin(a + phase) * 0.62 * go * k);
    set(`${n}b`, max(0, cos(a + phase)) * 0.75 * go * (n.startsWith('front') ? 1 : -1) * k);
  };
  leg('frontR', 0, 1);
  leg('frontL', PI * (1 - fast * 0.75), 1);
  leg('backR', PI + fast * 0.4, 1);
  leg('backL', fast * PI * 0.8, 1);
  s.y = abs(sin(a)) * 0.07 * go;
  s.lean = sin(a * 1) * 0.07 * fast;
  set('body', sin(o.now * 2) * 0.015);
  set('head', sin(o.now * 1.6) * 0.05 - 0.05, sin(o.now * 0.7 + o.seed) * 0.3 * (1 - go));
  set('jaw', 0.06 + pulse(o.now, 2.4, 3) * 0.15);
  // The bolt it has for a tail jumps, it does not wave.
  const zap = Math.floor(o.now * 11 + o.seed);
  const jump = (k: number) => ((Math.sin((zap + k * 7) * 78.233) * 43758.5453) % 1);
  set('tail', -0.1, sin(o.now * 2) * 0.25);
  set('tip', jump(1) * 0.3, jump(2) * 0.4);
  set('end', jump(3) * 0.4, jump(4) * 0.5);
  if (o.pose === 'wind') {
    // Down on its elbows, the mane up.
    const k = out(o.t / 0.35);
    s.lean = 0.22 * k;
    s.z = -0.25 * k;
    s.y = -0.08 * k;
    set('frontR', -0.75 * k);
    set('frontRb', 0.5 * k);
    set('frontL', -0.75 * k);
    set('frontLb', 0.5 * k);
    set('backR', 0.25 * k);
    set('backL', 0.25 * k);
    set('head', -0.35 * k, sin(o.now * 40) * 0.04 * k);
    set('jaw', 0.5 * k);
  } else if (o.pose === 'hit') {
    // In the air, stretched.
    s.lean = 0.3 * cos(min(PI, o.t * 4.5));
    s.lean = -s.lean;
    s.tall = 1.05;
    set('frontR', -1.35);
    set('frontL', -1.2);
    set('frontRb', -0.2);
    set('frontLb', -0.2);
    set('backR', 1.0);
    set('backL', 1.15);
    set('head', -0.15);
    set('jaw', 0.8);
  } else if (o.pose === 'wind2' || o.pose === 'hit2') {
    // It howls, and the sky answers.
    const k = o.pose === 'hit2' ? 1 : ease(o.t / 0.45);
    s.lean = -0.16 * k;
    set('head', -0.85 * k + sin(o.now * 30) * 0.02);
    set('jaw', 0.75 * k);
    set('backR', -0.2 * k);
    set('backL', -0.2 * k);
    set('frontR', 0.16 * k);
    set('frontL', 0.16 * k);
    set('tail', -0.7 * k);
  } else if (o.pose === 'stun') {
    s.y = -0.2;
    s.roll = sin(o.now * 3) * 0.05;
    for (const side of ['R', 'L']) {
      const k = side === 'R' ? 1 : -1;
      set(`front${side}`, -0.8, 0, 0.35 * k);
      set(`front${side}b`, 0.6);
      set(`back${side}`, 0.4, 0, 0.3 * k);
      set(`back${side}b`, -0.4);
    }
    set('head', 0.5 + sin(o.now * 5) * 0.06, cos(o.now * 5) * 0.2, sin(o.now * 5) * 0.15);
    set('jaw', 0.45);
    set('tail', 0.5);
  }
};
const rat: Pose = (o, set, s) => {
  twoFeet(o, set, s, 0.8, 0.3);
  s.y *= 1.5;
  wave(set, '', o.now, 0, 0, 0.08);
  for (const [i, b] of ['tail', 'tip', 'end'].entries()) set(b, 0, sin(o.now * 1.6 - i * 0.9) * (0.25 + i * 0.1));
  set('jaw', pulse(o.now, 3.2, 4) * abs(sin(o.now * 24)) * 0.25);
  set('earR', 0, 0, -pulse(o.now + 1, 1.2, 12) * 0.35);
  set('earL', 0, 0, pulse(o.now, 1.1, 12) * 0.35);
  if (o.pose === 'wind') {
    // The staff rings: a word of the scroll is ready.
    const k = ease(o.t / 0.5);
    set('body', -0.12 * k, 0.2 * k);
    set('frontR', -1.5 * k, 0, 0.35 * k);
    set('gripR', 1.2 * k + sin(o.now * 24) * 0.1 * k);
    set('frontL', -1.2 * k, 0.3 * k);
    set('head', -0.2 * k);
    set('jaw', 0.2 + abs(sin(o.now * 20)) * 0.3);
  } else if (o.pose === 'hit') {
    set('body', 0.28, -0.35);
    level(set, 0.28, -1.25, 0, -0.1, 1.1);
    set('frontL', 0.3, 0, -0.3);
    set('head', -0.2, 0.25);
    set('jaw', 0.6);
    s.z = 0.18;
  } else if (o.pose === 'wind2' || o.pose === 'hit2') {
    // On all fours, gnawing the boards.
    const k = o.pose === 'hit2' ? 1 : ease(o.t / 0.35), gnaw = o.pose === 'hit2' ? sin(o.now * 32) : 0;
    set('body', 0.95 * k);
    set('head', 0.12 * k + gnaw * 0.12);
    set('jaw', 0.35 * k + gnaw * 0.3);
    set('frontR', -0.8 * k, 0, 0.35 * k);
    set('gripR', 0.6 * k, 0, 0.5 * k);
    set('frontL', -0.8 * k, 0, -0.2 * k);
    set('backR', -0.45 * k);
    set('backL', -0.45 * k);
    set('tail', -0.7 * k, sin(o.now * 6) * 0.25);
    s.y = -0.05 * k;
  } else if (o.pose === 'stun') {
    dizzy(o, set);
    set('gripR', 0.6);
    set('jaw', 0.4);
  }
};
/** The eight necks. Whoever strikes comes down, the others keep watch. */
const orochi: Pose = (o, set, s) => {
  s.y = sin(o.now * 0.9) * 0.03;
  set('body', 0, sin(o.now * 0.5) * 0.05 + sin(o.stride * 0.7) * 0.06 * min(1, o.speed));
  wave(set, '', o.now, 0, 0, 0.16, 1.6);
  for (let i = 0; i < 8; i++) {
    const n = i + 2, side = i < 4 ? 1 : -1, low = i === 3 || i === 7, a = o.now * (0.9 + i * 0.07) + i * 2.3;
    let neck = [sin(a) * 0.09, sin(a * 0.7) * 0.12, cos(a * 0.8) * 0.08], mid = [sin(a - 0.8) * 0.12, sin(a * 0.7 - 0.8) * 0.16, 0], head = [-sin(a - 0.8) * 0.12, sin(a * 0.6 - 1.4) * 0.28, sin(a * 0.9) * 0.1], jaw = 0.05 + pulse(o.now + i * 1.9, 0.8, 8) * 0.35;
    const reach = low ? 0.6 : 1;
    if (o.pose === 'wind' && i % 2 === 0) {
      // Four of them draw back, mouths open.
      const k = ease(o.t / 0.55);
      neck = [-0.3 * k * reach, 0, 0.05 * side];
      mid = [-0.45 * k * reach, 0, 0];
      head = [0.55 * k * reach, 0, sin(o.now * 24 + i) * 0.03];
      jaw = 0.6 * k;
    } else if (o.pose === 'hit' && i % 2 === 0) {
      neck = [0.62 * reach, -0.1 * side, 0];
      mid = [0.5 * reach, 0, 0];
      head = [-0.55 * reach, 0, 0];
      jaw = 0.1;
    } else if (o.pose === 'wind2' || o.pose === 'hit2') {
      // Breath: every mouth its own.
      const k = o.pose === 'hit2' ? 1 : ease(o.t / 0.6);
      neck = [-0.16 * k + (o.pose === 'hit2' ? 0.25 : 0), 0.12 * side * k, 0];
      mid = [(o.pose === 'hit2' ? 0.28 : -0.25) * k * reach, 0, 0];
      head = [(o.pose === 'hit2' ? 0.05 : -0.1) * k, sin(o.now * 2.4 + i) * 0.12, sin(o.now * 30 + i) * 0.02];
      jaw = 0.85 * k;
    } else if (o.pose === 'wind3' || o.pose === 'hit3') {
      // All of them to the sky, turning around each other.
      const k = o.pose === 'hit3' ? 1 : ease(o.t / 0.6), turn = o.now * 3 + i * 0.785;
      neck = [-0.12 * k + sin(turn) * 0.12 * k, 0, (-0.2 * side + cos(turn) * 0.12) * k];
      mid = [-0.1 * k, 0, -0.18 * side * k];
      head = [-0.75 * k, 0, 0];
      jaw = 0.7 * k + sin(o.now * 21 + i) * 0.08;
    } else if (o.pose === 'stun') {
      // Drunk: heads on the coils, one over the other.
      const nod = sin(o.now * 1.3 + i * 0.9) * 0.05;
      neck = [0.62 * reach + nod, 0.15 * side, -0.25 * side];
      mid = [0.75 * reach + nod, 0, -0.1 * side];
      head = [-0.5 * reach, 0.2 * side, 0.45 * side];
      jaw = 0.35;
    }
    set(`tail${n}`, neck[0]!, neck[1], neck[2]);
    set(`tip${n}`, mid[0]!, mid[1], mid[2]);
    set(`end${n}`, head[0]!, head[1], head[2]);
    set(`jaw${n}`, jaw);
  }
  if (o.pose === 'hit3') wave(set, '', o.now, -0.5, 0, 0.35, 9);
};

// --- One more common and a champion for each dungeon

/** Arms or tentacles tail2..tail9, right ones first, front to back: which way each one points. */
const AROUND = [[0.35, 0.94], [0.92, 0.4], [0.93, -0.38], [0.38, -0.92], [-0.35, 0.94], [-0.92, 0.4], [-0.93, -0.38], [-0.38, -0.92]] as const;

const fugu: Pose = (o, set, s) => {
  // In the air as in the water: it rows with two small fins and pretends to have somewhere to go.
  Object.assign(s, { y: 0.1 + sin(o.now * 2.1 + o.seed) * 0.08, wide: 0.84, tall: 0.86, roll: sin(o.now * 1.3 + o.seed) * 0.08, lean: min(0.22, o.speed * 0.09) });
  let [fin, rate] = [0.32, 13 + o.speed * 4];
  set('head', 0, sin(o.now * 0.8) * 0.06);
  for (const [i, b] of ['tail', 'tip', 'end'].entries()) set(b, 0, sin(o.now * (5 + o.speed * 3) - i * 0.9) * (0.2 + i * 0.12));
  set('jaw', pulse(o.now, 1.7, 6) * 0.3);
  if (o.pose === 'wind') {
    // It swallows all the air there is.
    const k = ease(o.t / 0.8), shake = sin(o.now * 47) * 0.02 * k;
    Object.assign(s, { y: s.y + 0.22 * k, wide: 0.84 + 0.36 * k + shake, tall: 0.86 + 0.34 * k - shake, lean: -0.2 * k, roll: 0 });
    set('jaw', 0.65 * (1 - k * 0.7));
    [fin, rate] = [0.55, 34];
  } else if (o.pose === 'hit') {
    // Round as a bell, spines everywhere, slowly turning.
    const pop = max(0, 1 - o.t / 0.35);
    Object.assign(s, { y: s.y + 0.2, wide: 1.26 + pop * 0.16, tall: 1.24 + pop * 0.12, lean: 0, turn: o.t * 2.6, roll: sin(o.now * 3) * 0.1 });
    set('jaw', 0.05);
    [fin, rate] = [0.7, 40];
  } else if (o.pose === 'stun') {
    // No air left: a purse on the boards.
    Object.assign(s, { y: -0.2 + sin(o.now * 2) * 0.01, wide: 0.92, tall: 0.56, lean: 0.12, roll: 0.28 + sin(o.now * 9) * 0.04 });
    set('jaw', 0.5 + sin(o.now * 9) * 0.15);
    [fin, rate] = [0.18, 7];
  }
  set('wingR', 0, sin(o.now * rate) * fin, 0.12);
  set('wingL', 0, -sin(o.now * rate) * fin, -0.12);
  set('wingRb', 0, sin(o.now * rate - 0.9) * fin);
  set('wingLb', 0, -sin(o.now * rate - 0.9) * fin);
};
const octopus: Pose = (o, set, s) => {
  // The bag breathes; the arms go ahead one after the other and pull the rest.
  const breath = sin(o.now * 1.5), go = min(1, o.speed / 1.5);
  Object.assign(s, { y: 0.02 + abs(sin(o.stride)) * 0.05 * go, wide: 1 + breath * 0.015, tall: 1 - breath * 0.02, roll: sin(o.stride) * 0.04 * go });
  const arm: [number, number, number][] = AROUND.map((_, i) => {
    const a = o.now * 1.3 + i * 1.7, step = max(0, sin(o.stride + (i % 2) * PI)) * go;
    return i % 4 ? [sin(a) * 0.05 + step * 0.35, sin(a - 0.9) * 0.10 - step * 0.2, sin(a - 1.8) * 0.2] : [sin(a) * 0.08, sin(a - 0.9) * 0.14, sin(a - 1.8) * 0.28];
  });
  set('head', 0.03 + breath * 0.02, sin(o.now * 0.6 + o.seed) * 0.16 * (1 - go));
  set('tail', breath * 0.05 + go * 0.1, 0, sin(o.now * 0.9) * 0.05);
  set('tip', breath * 0.05, 0, sin(o.now * 0.9 - 0.8) * 0.07);
  if (o.pose === 'wind') {
    // Four arms as high as the gate it wears.
    const k = ease(o.t / 0.65);
    for (const i of [0, 1, 4, 5]) arm[i] = [(i % 4 ? 1.15 : 0.75) * k, 0.3 * k + sin(o.now * 26 + i) * 0.03, -0.45 * k];
    set('head', -0.22 * k);
    set('tail', -0.2 * k);
    s.lean = -0.08 * k;
    s.y = 0.12 * k;
  } else if (o.pose === 'hit') {
    for (const i of [0, 1, 4, 5]) arm[i] = i % 4 ? [-0.1, 0.02, -0.25] : [-0.42, -0.55, -0.35];
    set('head', 0.3);
    set('tail', 0.22);
    s.lean = 0.1;
    s.y = -0.05;
  } else if (o.pose === 'wind2') {
    // Everything twists to one side, like a towel.
    const k = ease(o.t / 0.7);
    s.twist = -0.9 * k;
    s.y = -0.06 * k;
    for (let i = 0; i < 8; i++) arm[i] = [0.12 * k, -0.1 * k, 0.65 * k];
    set('head', 0.12 * k, 0.6 * k);
    set('tail', 0, 0, 0.2 * k);
  } else if (o.pose === 'hit2') {
    s.turn = o.t * 5.2;
    s.y = 0.06;
    for (let i = 0; i < 8; i++) arm[i] = [0.1 + sin(o.now * 9 + i * 2) * 0.06, -0.06, -0.35];
    set('tail', -0.25);
    set('tip', -0.2);
  } else if (o.pose === 'wind3') {
    // It fills itself with ink.
    const k = ease(o.t / 0.6);
    Object.assign(s, { wide: 1 + 0.12 * k + sin(o.now * 40) * 0.008 * k, tall: 1 + 0.08 * k, lean: -0.16 * k });
    set('head', -0.2 * k);
    set('tail', -0.25 * k);
    set('jaw', 0, 0.4 * k);
    for (let i = 0; i < 8; i++) arm[i] = [0.25 * k, 0.2 * k, 0.5 * k];
  } else if (o.pose === 'hit3') {
    const push = pulse(o.now, 12);
    Object.assign(s, { wide: 0.95 + push * 0.06, tall: 1.02 - push * 0.05, lean: 0.14 });
    set('head', 0.2 + push * 0.08);
    set('tail', 0.2);
    set('jaw', 0.3 * push, -0.3);
    for (let i = 0; i < 8; i++) arm[i] = [0.05 + push * 0.1, 0.1, 0.3];
  } else if (o.pose === 'stun' || o.pose === 'down') {
    // Without ink and without pride: a red carpet with two eyes.
    Object.assign(s, { y: -0.1, wide: 1.08, tall: 0.8, lean: 0.06, roll: sin(o.now * 1.8) * 0.04 });
    set('head', 0.2, sin(o.now * 2.2) * 0.2, 0.15 + sin(o.now * 2.2) * 0.06);
    set('tail', 0.35, 0, 0.3);
    set('tip', 0.35, 0, 0.3);
    for (let i = 0; i < 8; i++) arm[i] = [i % 4 ? -0.02 : -0.5, i % 4 ? 0 : -0.5, -0.35 + sin(o.now * 2 + i) * 0.06];
  }
  AROUND.forEach(([x, z], i) => {
    for (const [j, b] of ['tail', 'tip', 'end'].entries()) set(`${b}${i + 2}`, -z * arm[i]![j]!, 0, x * arm[i]![j]!);
  });
};
const well: Pose = (o, set, s) => {
  // Nobody saw it move: it hops, stones and all, and the stones knock.
  const go = min(1, o.speed / 0.9);
  s.y = abs(sin(o.stride * 1.6)) * 0.14 * go;
  s.roll = sin(o.stride * 1.6) * 0.07 * go;
  s.tall = 1 - max(0, cos(o.stride * 3.2)) * 0.03 * go;
  set('body', 0.06 + sin(o.now * 1.1) * 0.04, sin(o.now * 0.5 + o.seed) * 0.14, sin(o.now * 0.8) * 0.04);
  set('head', 0.12 + sin(o.now * 0.9) * 0.05, sin(o.now * 0.5 + o.seed) * 0.2, 0.2 + sin(o.now * 0.7) * 0.07);
  wave(set, '', o.now, 0.03, 0, 0.05, 1.5);
  set('frontR', sin(o.now * 1.3) * 0.08);
  set('frontRb', -0.1 + sin(o.now * 2.6) * 0.07);
  set('frontL', sin(o.now * 1.3 + 1) * 0.07);
  set('frontLb', sin(o.now * 1.9) * 0.05);
  if (o.pose === 'wind') {
    // Each number, one plate.
    const k = ease(o.t / 0.2);
    set('body', -0.12 * k, 0.45 * k);
    set('frontL', -0.7 * k, 0, -0.55 * k);
    set('frontLb', -0.9 * k);
    set('head', 0.05, -0.3 * k, 0.1);
  } else if (o.pose === 'hit') {
    set('body', 0.3, -0.42);
    set('frontL', -0.55, -0.3, -0.1);
    set('frontLb', 0.5);
    set('head', -0.18, 0.25, 0.1);
  } else if (o.pose === 'wind2') {
    // Nine. She bends back, slowly, further than a back can.
    const k = ease(o.t / 0.75);
    set('body', -0.42 * k, 0, sin(o.now * 33) * 0.02 * k);
    set('head', -0.6 * k, 0, sin(o.now * 37) * 0.05 * k);
    set('frontR', -0.4 * k, 0, 0.8 * k);
    set('frontL', -0.4 * k, 0, -0.8 * k);
    set('frontRb', -0.6 * k);
    set('frontLb', -0.6 * k);
  } else if (o.pose === 'hit2') {
    set('body', 0.34 + sin(o.now * 30) * 0.03);
    set('head', -0.32, sin(o.now * 41) * 0.1, sin(o.now * 34) * 0.08);
    set('frontR', -0.15, 0, 1.0);
    set('frontL', -0.15, 0, -1.0);
    // The hair stands behind her as in a storm.
    for (const [i, b] of ['tail', 'tip', 'end'].entries()) set(b, 0.75 - i * 0.1 + sin(o.now * 17 - i) * 0.15, 0, sin(o.now * 13 - i) * 0.15);
  } else if (o.pose === 'stun') {
    // Over the edge, crying in her hair.
    set('body', 0.62 + sin(o.now * 7) * 0.03);
    set('head', 0.55 + sin(o.now * 7) * 0.05, 0, 0.1);
    set('frontR', 0.35, 0, -0.1);
    set('frontL', 0.35, 0, 0.1);
    set('frontRb', 0.3);
    set('frontLb', 0.3);
  }
};
const rider: Pose = (o, set, s) => {
  // The horse as a horse; above it he sits still, as he was taught.
  const go = min(1, o.speed / 2), fast = max(0, min(1, (o.speed - 3) / 3)), a = o.stride * 1.05;
  const leg = (n: string, phase: number) => {
    const front = n.startsWith('front');
    set(n, sin(a + phase) * (0.5 + fast * 0.35) * go);
    set(`${n}b`, max(0, cos(a + phase)) * (front ? 0.85 : -0.75) * go);
  };
  leg('frontR', 0);
  leg('frontL', PI * (1 - fast * 0.75));
  leg('backR', PI + fast * 0.4);
  leg('backL', fast * PI * 0.8);
  s.y = abs(sin(a)) * 0.08 * go;
  s.lean = sin(a) * 0.08 * fast;
  set('body', sin(o.now * 1.6) * 0.012);
  set('head', 0.05 + sin(o.now * 1.6) * 0.05 + sin(a) * 0.1 * go, sin(o.now * 0.7 + o.seed) * 0.14 * (1 - go));
  set('jaw', 0.05 + pulse(o.now, 1.9, 5) * 0.2);
  if (go < 0.1 && pulse(o.now, 0.9, 10) > 0.05) set('frontL', -0.5 * pulse(o.now, 0.9, 10)), set('frontLb', 0.9 * pulse(o.now, 0.9, 10));
  wave(set, '', o.now, 0.1 + go * 0.3, 0, 0.12, 2.6);
  set('rider', 0.02 - sin(a) * 0.05 * go, sin(o.now * 0.6) * 0.05);
  set('armR', sin(o.now * 1.3) * 0.03);
  set('armL', 0);
  // The head looks where he goes. The rest cannot.
  set('lost', 0, sin(o.now * 0.8 + o.seed) * 0.35, sin(o.now * 0.5) * 0.06);
  const rear = (k: number) => {
    s.lean = -0.42 * k;
    s.y = 0.12 * k;
    s.z = -0.1 * k;
    set('frontR', -0.95 * k + sin(o.now * 13) * 0.15 * k);
    set('frontRb', 1.25 * k);
    set('frontL', -0.7 * k - sin(o.now * 13) * 0.15 * k);
    set('frontLb', 1.35 * k);
    set('backR', 0.42 * k);
    set('backL', 0.32 * k);
    set('head', -0.25 * k);
    set('jaw', 0.6 * k);
  };
  if (o.pose === 'wind') {
    // Up on two legs, the blade to the sky.
    const k = ease(o.t / 0.5);
    rear(k);
    set('rider', 0.3 * k);
    set('armR', -0.9 * k);
    set('gripR', -0.3 * k);
  } else if (o.pose === 'hit') {
    set('rider', 0.42);
    set('armR', 0.1);
    set('elbowR', 0.25);
    set('gripR', 0.35);
    set('head', 0.28);
    set('jaw', 0.5);
    set('tail', 0.85);
    set('tip', 0.35);
  } else if (o.pose === 'wind2') {
    const k = ease(o.t / 0.5);
    set('rider', -0.05 * k, -0.95 * k, -0.12 * k);
    set('armR', -0.5 * k, 0, 0.6 * k);
    set('elbowR', -0.4 * k);
    set('gripR', 0.7 * k);
    set('head', 0.1, 0.3 * k);
  } else if (o.pose === 'hit2') {
    set('rider', 0.3, 1.05, 0.15);
    set('armR', 0.1, 0.35, 0.25);
    set('elbowR', 0.2);
    set('gripR', 0.95);
    set('head', -0.1, -0.2);
    s.z = 0.15;
  } else if (o.pose === 'wind3') {
    // One arm back, with himself in the hand.
    const k = ease(o.t / 0.5);
    set('rider', -0.2 * k, 0.75 * k);
    set('armL', 0.9 * k, 0, -0.7 * k);
    set('elbowL', -0.7 * k);
    set('lost', 0, o.t * 9);
    set('head', -0.2 * k);
  } else if (o.pose === 'hit3') {
    set('rider', 0.3, -0.7);
    set('armL', -1.25, 0, -0.1);
    set('elbowL', 0.35);
    set('lost', o.now * 14);
    set('head', 0.15);
  } else if (o.pose === 'stun') {
    // The horse on its knees, he bent over: which way is up?
    s.y = -0.24;
    s.lean = 0.16;
    s.roll = sin(o.now * 2) * 0.03;
    for (const side of ['R', 'L']) {
      set(`front${side}`, -0.95, 0, side === 'R' ? 0.15 : -0.15);
      set(`front${side}b`, 1.7);
      set(`back${side}`, 0.12);
      set(`back${side}b`, -0.25);
    }
    set('head', 0.45 + sin(o.now * 2.4) * 0.05, 0, sin(o.now * 2.4) * 0.08);
    set('rider', 0.5 + sin(o.now * 2) * 0.05, 0, 0.2);
    set('armR', 0.45, 0, 0.1);
    set('gripR', -0.2);
    set('armL', 0.3);
    set('lost', 0, sin(o.now * 6) * 0.5, sin(o.now * 6) * 0.3);
  }
};
const drum: Pose = (o, set, s) => {
  // It cannot stand still: a foot that keeps the time, the sticks that answer.
  twoFeet(o, set, s, 0.75, 0.1);
  const go = min(1, o.speed / 1.5), beat = (o.now * 1.7 + o.seed) % 1, tap = beat < 0.3 ? sin((beat / 0.3) * PI) : 0, half = (o.now * 0.85 + o.seed) % 1 < 0.5;
  s.roll = sin(o.stride) * 0.09 * go;
  s.tall = 1 - tap * 0.035;
  s.wide = 1 + tap * 0.02;
  set('frontR', half ? 0.1 - tap * 0.3 : 0.1);
  set('frontL', half ? 0.1 : 0.1 - tap * 0.3);
  // The drum is all head: it does not nod by itself.
  set('head', 0);
  set('eyes', sin(o.now * 0.9) * 0.06, sin(o.now * 0.7 + o.seed) * 0.14);
  set('frontRb', 0);
  set('frontLb', 0);
  set('jaw', 0.02 + tap * 0.05);
  if (o.pose === 'wind') {
    // Sticks up, everybody holds their breath.
    const k = ease(o.t / 0.3);
    set('body', -0.18 * k);
    set('frontR', -1.35 * k, 0, 0.35 * k);
    set('frontL', -1.35 * k, 0, -0.35 * k);
    set('frontRb', -0.35 * k);
    set('frontLb', -0.35 * k);
    set('jaw', 0.18 * k);
    s.y = 0.16 * out(o.t / 0.3);
    s.tall = 1 + 0.06 * k;
  } else if (o.pose === 'hit') {
    // Both on its own skin, and the skin answers.
    const ring = Math.exp(-o.t * 7);
    set('body', 0.24);
    set('frontR', 0.15, -0.75);
    set('frontL', 0.15, 0.75);
    set('frontRb', 0.25);
    set('frontLb', 0.25);
    set('jaw', 0.3);
    s.wide = 1 + ring * 0.14 * cos(o.t * 42);
    s.tall = 1 - ring * 0.12 * cos(o.t * 42);
    s.y = -0.03;
  } else if (o.pose === 'wind2') {
    const k = ease(o.t / 0.5);
    set('body', -0.22 * k, 0.5 * k);
    set('frontR', -2.2 * k, 0, 0.4 * k);
    set('frontRb', -0.4 * k);
    set('frontL', -0.5 * k, 0, -0.3 * k);
    set('jaw', 0.12 * k);
    set('backR', 0.3 * k);
  } else if (o.pose === 'hit2') {
    set('body', 0.42, -0.45);
    set('frontR', -0.35, -0.3);
    set('frontRb', 0.55);
    set('gripR', 0.7);
    set('frontL', 0.4, 0, -0.4);
    set('jaw', 0.32);
    set('backL', -0.45);
    s.z = 0.25;
  } else if (o.pose === 'stun') {
    dizzy(o, set);
    set('head', 0, 0, sin(o.now * 5) * 0.12);
    set('eyes', cos(o.now * 6) * 0.2, sin(o.now * 6) * 0.2);
    s.wide = 1 + sin(o.now * 11) * 0.015;
    set('jaw', 0.2);
    set('frontR', 0.45, 0, 0.15);
    set('frontL', 0.45, 0, -0.15);
  }
};
const fujin: Pose = (o, set, s) => {
  // He walks a hand above the boards. The bag pulls him, he holds it.
  const go = min(1, o.speed / 1.6), pull = sin(o.now * 1.9);
  Object.assign(s, { y: 0.12 + sin(o.now * 1.7) * 0.07, lean: 0.18 * go, roll: sin(o.now * 1.1) * 0.05 });
  set('backR', 0.1 + sin(o.stride) * 0.35 * go, 0, 0.05);
  set('backL', -0.2 - sin(o.stride) * 0.35 * go, 0, -0.05);
  set('backRb', 0.35 + 0.2 * go);
  set('backLb', 0.2 + 0.2 * go);
  set('body', sin(o.now * 1.7) * 0.03, sin(o.now * 0.8) * 0.08);
  set('head', 0.05, sin(o.now * 0.7 + o.seed) * 0.2, sin(o.now * 0.9) * 0.05);
  set('jaw', 0.05 + pulse(o.now, 1.4, 4) * 0.25);
  set('sack', pull * 0.05, sin(o.now * 1.2) * 0.05, cos(o.now * 1.4) * 0.04);
  set('frontR', pull * 0.05);
  set('frontL', -pull * 0.05);
  wave(set, '', o.now, 0.25 + go * 0.4, 0, 0.24, 4.2);
  if (o.pose === 'wind') {
    // The bag breathes in; so does he.
    const k = ease(o.t / 0.8);
    set('body', -0.42 * k);
    set('sack', -0.28 * k, 0, sin(o.now * 31) * 0.015 * k);
    set('head', 0.2 * k);
    set('jaw', 0.1);
    set('backR', 0.45 * k);
    set('backL', -0.5 * k);
    Object.assign(s, { y: 0.12 + 0.3 * k, z: -0.25 * k, wide: 1 + 0.05 * k, lean: 0 });
  } else if (o.pose === 'hit') {
    set('body', 0.55 + sin(o.now * 38) * 0.012);
    set('sack', 0.42, 0, sin(o.now * 26) * 0.03);
    set('frontR', -0.2);
    set('frontL', -0.2);
    set('head', -0.42);
    set('jaw', 0.75);
    set('backR', 0.75);
    set('backL', 0.45);
    wave(set, '', o.now, 1.1, 0, 0.35, 19);
    Object.assign(s, { y: 0.24, z: 0.15, lean: 0.08 });
  } else if (o.pose === 'wind2') {
    const k = ease(o.t / 0.45);
    s.twist = -0.8 * k;
    set('body', 0.12 * k, 0, 0.22 * k);
    set('sack', 0, 0, 0.15 * k);
    set('backRb', 0.9 * k);
  } else if (o.pose === 'hit2') {
    // He dances, and where he looks the air turns.
    Object.assign(s, { turn: o.t * 7.5, y: 0.45 + sin(o.now * 5) * 0.1 });
    set('body', 0.1, 0, sin(o.now * 5) * 0.2);
    set('sack', 0, 0, sin(o.now * 5 - 0.6) * 0.18);
    set('backR', -0.7);
    set('backRb', 1.25);
    set('backL', 0.25);
    set('jaw', 0.6);
    wave(set, '', o.now, 1.2, 0, 0.3, 11);
  } else if (o.pose === 'wind3') {
    // Up, with all of them inside.
    const k = ease(o.t / 0.9);
    Object.assign(s, { y: 0.12 + 0.75 * k, wide: 1 + 0.06 * k + sin(o.now * 44) * 0.01 * k, tall: 1 + 0.04 * k });
    set('body', -0.3 * k);
    set('sack', -0.2 * k);
    set('head', -0.25 * k);
    set('backR', -0.8 * k);
    set('backL', -0.8 * k);
    set('backRb', 1.3 * k);
    set('backLb', 1.3 * k);
  } else if (o.pose === 'hit3') {
    set('body', 0.4);
    set('sack', 0.35, 0, sin(o.now * 30) * 0.04);
    set('head', -0.3);
    set('jaw', 0.85);
    set('backR', 0.2, 0, 0.35);
    set('backL', 0.2, 0, -0.35);
    wave(set, '', o.now, 1.3, 0, 0.3, 17);
    s.y = 0.12 + 0.6 * max(0, 1 - o.t / 0.22);
  } else if (o.pose === 'stun') {
    // The bag is empty and hangs on his head.
    Object.assign(s, { y: -0.05, roll: sin(o.now * 2) * 0.05 });
    set('body', 0.35, 0, sin(o.now * 2) * 0.06);
    set('sack', 0.5, 0, 0.12);
    set('head', 0.35 + sin(o.now * 5) * 0.06, cos(o.now * 5) * 0.16, sin(o.now * 5) * 0.12);
    set('jaw', 0.5 + sin(o.now * 8) * 0.12);
    set('backR', -0.3);
    set('backL', -0.3);
    set('backRb', 0.7);
    set('backLb', 0.7);
    wave(set, '', o.now, -0.1, 0, 0.04, 1);
  }
};

/** How each goes down for good. The body starts from its helpless pose, with nothing left that holds it up. */
const FALLS: Partial<Record<FoeKind, (k: number, set: SetBone, s: Stance) => void>> = {
  drowned: (k, set, s) => {
    Object.assign(s, { y: -0.1 * k, lean: 1.25 * k, roll: 0.15 });
    set('head', -0.5 * k, 0.6 * k);
    set('frontL', -2.4 * k, 0, 0.3);
    set('frontR', -2 * k, 0, -0.4);
  },
  shark: (k, set, s) => {
    Object.assign(s, { y: 0.34 * k, lean: -1.4 * k, roll: 0.12 });
    set('head', -0.35 * k, 0.4 * k);
    set('jaw', 0.5);
    set('frontL', -0.5, 0, 1.1 * k);
    set('frontR', -0.5, 0, -1.1 * k);
    set('backL', -0.7 * k);
    set('backR', -0.4 * k);
  },
  heike: (k, _, s) => void Object.assign(s, { y: 0.75 * k - 0.1, roll: 2.7 * k }),
  cloth: (k, _, s) => void Object.assign(s, { y: -0.2 * k, lean: 1.45 * k, wide: 1 + 0.2 * k, tall: 1 - 0.1 * k }),
  tree: (k, set, s) => {
    Object.assign(s, { y: 0.25 * k, lean: -1.3 * k * k, roll: 0.2 * k });
    set('frontL', -2.2 * k, 0, 0.5);
    set('frontR', -1.7 * k, 0, -0.5);
  },
  gasha: (k, set, s) => {
    Object.assign(s, { y: -0.75 * k, lean: 0.35 * k, roll: 0.22 * k });
    set('head', 0.5 * k, 0.5 * k, 0.55 * k);
    set('jaw', 0.75 * k);
  },
  statue: (k, _, s) => void Object.assign(s, { y: 0.22 * k, lean: 1.45 * k * k * k, roll: 0.05 }),
  thunder: (k, set, s) => {
    Object.assign(s, { y: 0.28 * k, roll: 1.42 * k });
    set('head', 0.1, 0, -0.3 * k);
    for (const [leg, a] of [['frontL', -0.7], ['frontR', -0.3], ['backL', 0.6], ['backR', 0.3]] as const) set(leg, a * k);
  },
  rat: (k, set, s) => {
    Object.assign(s, { y: 0.2 * k, lean: -1.42 * k, roll: 0.1 });
    set('frontL', -1.3 * k, 0, 0.7);
    set('frontR', -1.1 * k, 0, -0.7);
    set('backL', -1.2 * k);
    set('backR', -0.9 * k);
    set('head', -0.4 * k);
  },
  orochi: (k, set, s) => {
    // The necks go down one after the other.
    Object.assign(s, { y: -0.3 * k, tall: 1 - 0.14 * k, wide: 1 + 0.08 * k });
    for (let n = 2; n < 10; n++) {
      const j = min(1, max(0, k * 1.8 - (n % 4) * 0.22)), way = n % 2 ? 1 : -1;
      set(`tail${n}`, 0.95 * j, 0, way * 0.35 * j);
      set(`tip${n}`, 0.5 * j, way * 0.4 * j);
      set(`end${n}`, -0.75 * j, way * 0.3);
      set(`jaw${n}`, 0.4 * j);
    }
  },
};
const MORE_FALLS: typeof FALLS = {
  // Turned over, like every fish.
  fugu: (k, set, s) => {
    Object.assign(s, { y: 0.1 + 0.55 * k, roll: 2.9 * k, wide: 0.9, tall: 0.62 });
    set('jaw', 0.6);
  },
  octopus: (k, set, s) => {
    Object.assign(s, { y: -0.12 * k, wide: 1.06 + 0.12 * k, tall: 0.85 - 0.25 * k, roll: 0.1 * k });
    set('head', 0.4 * k, 0.3 * k, 0.4 * k);
    set('tail', 0.6 * k, 0, 0.35 * k);
  },
  // She goes back where she came from, last of all a hand.
  well: (k, set, s) => {
    Object.assign(s, { y: -0.08 * k, lean: -0.12 * k, roll: 0.16 * k });
    set('body', -0.95 * k, 0.5 * k);
    set('head', -0.5 * k);
    set('frontR', -1.5 * k, 0, 0.3);
    set('frontL', 0.7 * k, 0, -0.3);
  },
  rider: (k, set, s) => {
    Object.assign(s, { y: 0.32 * k - 0.1, roll: 1.35 * k, lean: 0.1 });
    for (const [leg, a] of [['frontL', -0.6], ['frontR', -0.2], ['backL', 0.5], ['backR', 0.2]] as const) set(leg, a * k);
    set('head', 0.3 * k);
    set('rider', 0.2, 0.3 * k, -0.45 * k);
    set('armL', -0.9 * k, 0, -0.6 * k);
  },
  drum: (k, set, s) => {
    // On its back, and it rolls a little.
    Object.assign(s, { y: 0.32 * k, lean: -1.4 * k, roll: 0.35 * k });
    set('frontL', -0.3, 0, -1 * k);
    set('frontR', -0.3, 0, 1 * k);
    set('backL', -1.1 * k);
    set('backR', -0.7 * k);
    set('jaw', 0.25);
  },
  fujin: (k, set, s) => {
    Object.assign(s, { y: 0.2 * k - 0.05, lean: 1.3 * k, roll: 0.12 * k });
    set('body', 0.1);
    set('head', -0.55 * k, 0.4 * k);
    set('sack', 0.35 * k);
    set('backR', 0.2 * k);
    set('backL', 0.1);
  },
};
const falling = (kind: FoeKind, pose: Pose): Pose => {
  const fall = FALLS[kind] ?? MORE_FALLS[kind];
  return fall ? (o, set, s, f, spin) => (o.pose === 'down' ? (pose({ ...o, pose: 'stun', now: o.now * 0.2 }, set, s, f, spin), fall(ease(o.t / 0.55), set, s)) : pose(o, set, s, f, spin)) : pose;
};
export const DREAD_POSES = Object.fromEntries(Object.entries({ jelly, drowned, shark, shell, heike, bones, weasel, cloth, tree, gasha, wheel, statue, thunder, rat, orochi, fugu, octopus, well, rider, drum, fujin }).map(([kind, pose]) => [kind, falling(kind as FoeKind, pose)])) as Partial<Record<FoeKind, Pose>>;
/** Drawn this big. */
export const DREAD_SCALE = { jelly: 1, drowned: 1.05, shark: 1.2, shell: 1.05, heike: 1.7, weasel: 0.95, cloth: 1.05, tree: 1.35, gasha: 2.5, wheel: 0.95, statue: 1.3, thunder: 1.15, rat: 1, orochi: 2.1, fugu: 0.9, octopus: 1.35, well: 1.05, rider: 1.3, drum: 1.1, fujin: 1.3 } as Partial<Record<FoeKind, number>>;
/** Whose arms are not legs: they hang from the chest. */
export const ARMS_ON_CHEST: readonly string[] = ['drowned', 'shark', 'shell', 'heike', 'bones', 'weasel', 'cloth', 'tree', 'gasha', 'statue', 'rat', 'well', 'drum', 'fujin'];
