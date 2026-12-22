import type { Group } from 'three';
import type { Act } from './fights';

export interface Rig {
  b: Group;
  armL: Group;
  armR: Group;
  legL: Group;
  legR: Group;
}
type Key = readonly [at: number, value: number];

/** A value that goes through these moments, easing in and out of each. */
function through(t: number, ...keys: Key[]): number {
  let [from] = keys;
  for (const to of keys) {
    if (t <= to[0]) {
      const k = to[0] === from![0] ? 1 : Math.max(0, (t - from![0]) / (to[0] - from![0]));
      return from![1] + (to[1] - from![1]) * k * k * (3 - 2 * k);
    }
    from = to;
  }
  return from![1];
}

/** The body as it was a moment ago, so one move flows into the next. */
export type Memory = { act: Act | null; from: number[]; now: number[] };
export const memory = (): Memory => ({ act: null, from: [], now: [] });

/**
 * The body during a duel, `t` seconds after the move began: sets the joints over what walking has already done.
 * Arms: 0 hangs, -1.6 straight ahead, -3 up. Returns false when the move is over and the walk takes the body back.
 */
export function fightPose(r: Rig, act: Act, t: number, wave: number, seen: Memory): boolean {
  // lean forward, twist, roll · up, ahead · arms (swing, spread) · legs
  let lean = 0, twist = 0, roll = 0, up = 0, ahead = 0;
  let al = 0, ar = 0, sl = 0, sr = 0;
  let ll = r.legL.rotation.x, lr = r.legR.rotation.x;
  let long = 0.36;
  if (act.m === 'fast') {
    const side = act.n % 2 ? -1 : 1;
    const punch = through(t, [0, 0], [0.07, -0.55], [0.13, 1], [0.2, 1], [0.34, 0]);
    lean = 0.1 + 0.22 * Math.max(0, punch);
    twist = -0.75 * punch * side;
    ahead = 0.3 * Math.max(0, punch);
    const hit = through(t, [0, -0.6], [0.07, 1.1], [0.13, -1.75], [0.2, -1.7], [0.34, -0.5]);
    const rest = -1.25;
    [ar, al] = side > 0 ? [hit, rest] : [rest, hit];
    [sr, sl] = side > 0 ? [0.1, 0.45] : [-0.45, -0.1];
    ll = -0.45 * side;
    lr = 0.45 * side;
  } else if (act.m === 'third') {
    long = 0.56;
    twist = through(t, [0, 0], [0.08, 0.7], [0.32, -Math.PI * 2], [0.56, -Math.PI * 2]);
    up = through(t, [0, 0], [0.16, 0.42], [0.36, 0.1], [0.5, 0]);
    lr = through(t, [0, 0], [0.12, -1.75], [0.3, -1.55], [0.5, 0]);
    ll = through(t, [0, 0], [0.16, 0.5], [0.5, 0]);
    lean = through(t, [0, 0], [0.16, -0.38], [0.5, 0]);
    al = ar = -0.7;
    sl = -0.95;
    sr = 0.95;
  } else if (act.m === 'charge') {
    long = Infinity;
    const full = Math.min(1, t / 1.15);
    const tremble = Math.sin(wave * 46) * 0.018 * (0.4 + full);
    lean = 0.2 + tremble;
    twist = 0.62 * Math.min(1, t * 6);
    up = -0.07 * Math.min(1, t * 6);
    ar = through(t, [0, 0], [0.2, 1.25]);
    sr = 0.35;
    al = through(t, [0, 0], [0.2, -1.45]);
    ll = -0.5;
    lr = 0.5;
  } else if (act.m === 'strike') {
    long = 0.62;
    const blow = through(t, [0, 0], [0.05, -0.4], [0.14, 1], [0.34, 1], [0.6, 0]);
    lean = 0.42 * Math.max(0, blow);
    twist = -0.7 * blow;
    ahead = 0.45 * Math.max(0, blow);
    ar = through(t, [0, 1.25], [0.05, 1.4], [0.14, -1.8], [0.34, -1.75], [0.6, 0]);
    al = through(t, [0, -1.4], [0.14, 0.9], [0.34, 0.8], [0.6, 0]);
    sl = -0.3;
    ll = through(t, [0, -0.5], [0.14, 0.65], [0.6, 0]);
    lr = through(t, [0, 0.5], [0.14, -0.75], [0.6, 0]);
  } else if (act.m === 'guard') {
    long = Infinity;
    const k = Math.min(1, t * 9);
    lean = 0.12 * k;
    up = -0.05 * k;
    al = ar = -1.95 * k;
    sl = 0.62 * k;
    sr = -0.62 * k;
    ll = -0.28;
    lr = 0.28;
  } else if (act.m === 'special') {
    long = 1.2;
    up = through(t, [0, 0], [0.12, -0.08], [0.45, 0.75], [0.62, 0.8], [0.86, 0.2], [1.1, 0]);
    twist = through(t, [0, 0], [0.5, Math.PI * 2], [1.2, Math.PI * 2]);
    lean = through(t, [0, 0.25], [0.35, -0.24], [0.58, -0.2], [0.7, 0.45], [0.95, 0.4], [1.2, 0]);
    al = ar = through(t, [0, 0.5], [0.4, -2.85], [0.58, -2.95], [0.7, -1.62], [0.98, -1.6], [1.2, 0]);
    sl = through(t, [0, -0.2], [0.4, -0.75], [0.7, 0.16], [1.2, 0]);
    sr = -sl;
    ll = through(t, [0, 0], [0.4, 0.35], [0.7, 0.5], [1.2, 0]);
    lr = through(t, [0, 0], [0.4, -0.55], [0.7, -0.5], [1.2, 0]);
  } else if (act.m === 'hurt') {
    // Longer stuns come from harder blows: the body is thrown back further.
    const hard = Math.min(1, Math.max(0, (act.n - 0.26) / 0.44));
    long = act.n + 0.14;
    const k = through(t, [0, 0], [0.06, 1], [act.n * 0.75, 0.85], [long, 0]);
    lean = -(0.42 + 0.75 * hard) * k;
    roll = 0.14 * k * Math.sin(wave * 7);
    up = 0.22 * hard * k;
    al = ar = -(0.9 + 1.2 * hard) * k;
    sl = -(0.5 + 0.5 * hard) * k;
    sr = -sl;
    ll = -(0.3 + 0.9 * hard) * k;
    lr = -(0.1 + 0.5 * hard) * k;
  } else if (act.m === 'reel') {
    long = act.n + 0.12;
    const k = through(t, [0, 0], [0.08, 1], [act.n * 0.8, 0.7], [long, 0]);
    lean = -0.3 * k;
    roll = Math.sin(t * 13) * 0.22 * k;
    al = -2.2 * k;
    ar = -2.0 * k;
    sl = -0.9 * k;
    sr = 0.9 * k;
    ll = -0.35 * k;
    lr = 0.3 * k;
  } else if (act.m === 'ko') {
    long = Infinity;
    const k = through(t, [0, 0], [0.2, 0.55], [0.42, 1]);
    lean = -1.5 * k;
    up = through(t, [0, 0], [0.18, 0.7], [0.42, 0.3], [0.5, 0.42], [0.6, 0.3]);
    ahead = -0.35 * k;
    al = ar = -0.5 * k;
    sl = -1.25 * k;
    sr = 1.25 * k;
    ll = -0.12 * k;
    lr = 0.1 * k;
  } else {
    // Won: one arm up, a small hop.
    if (t < 0.55) return false;
    long = 4.2;
    const k = through(t, [0.55, 0], [0.75, 1], [3.8, 1], [4.2, 0]);
    up = Math.abs(Math.sin((t - 0.55) * 5.2)) * 0.26 * k;
    ar = -2.9 * k;
    al = -2.6 * k;
    sr = 0.35 * k;
    sl = -0.35 * k;
    ll = lr = 0;
  }
  if (t > long) return false;
  const pose = [lean, twist, roll, up, ahead, al, ar, sl, sr, ll, lr];
  if (seen.act !== act) {
    seen.act = act;
    seen.from = seen.now.length ? [...seen.now] : [];
    // A full turn just ended is the same as none.
    if (seen.from.length) seen.from[1] = Math.atan2(Math.sin(seen.from[1]!), Math.cos(seen.from[1]!));
  }
  const melt = Math.min(1, t / 0.06);
  if (seen.from.length && melt < 1) for (let i = 0; i < pose.length; i++) pose[i] = seen.from[i]! + (pose[i]! - seen.from[i]!) * melt;
  seen.now = pose;
  [lean, twist, roll, up, ahead, al, ar, sl, sr, ll, lr] = pose as [number, number, number, number, number, number, number, number, number, number, number];
  r.b.rotation.set(lean, twist, roll);
  r.b.position.set(0, up, ahead);
  r.armL.rotation.set(al, 0, sl);
  r.armR.rotation.set(ar, 0, sr);
  r.legL.rotation.x = ll;
  r.legR.rotation.x = lr;
  return true;
}
