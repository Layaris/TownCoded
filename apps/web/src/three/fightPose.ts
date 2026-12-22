import { Euler, Quaternion, type Group } from 'three';
import { type FightStyle } from '@towncoded/shared';
import type { Act } from './fights';
import { armed, atRest, through, type Pose } from './stylePose';

export interface Rig {
  b: Group;
  armL: Group;
  armR: Group;
  legL: Group;
  legR: Group;
  /** What the hands hold, when there is something. */
  holdL?: Group | null;
  holdR?: Group | null;
}

/** The body as it was a moment ago, so one move flows into the next. */
export type Memory = { act: Act | null; from: number[]; now: number[] };
export const memory = (): Memory => ({ act: null, from: [], now: [] });

const arm = new Quaternion(), aim = new Quaternion(), turn = new Euler();
/** Points a weapon where the body wants it, whatever the arm is doing: `pitch` down, `yaw` to its left, `roll` on itself. */
function point(hold: Group, by: Group, pitch: number, yaw: number, roll: number) {
  arm.setFromEuler(by.rotation).invert();
  hold.quaternion.copy(arm.multiply(aim.setFromEuler(turn.set(pitch, yaw, roll, 'YXZ'))));
}
/** Between a move and the next: the walk moves the legs, the weapon stays ready. */
export function holdReady(r: Rig, style: FightStyle, wave: number): void {
  const p = atRest(style, wave);
  if (!p) return;
  r.armR.rotation.set(p.ar, 0, p.sr);
  r.armL.rotation.set(p.al, 0, p.sl);
  if (r.holdR) point(r.holdR, r.armR, p.pr, p.yr, p.rr);
  if (r.holdL) style === 'beads' ? r.holdL.quaternion.identity() : point(r.holdL, r.armL, p.pl, p.yl, p.rl);
}

/**
 * The body during a duel, `t` seconds after the move began: sets the joints over what walking has already done.
 * Arms: 0 hangs, -1.6 straight ahead, -3 up. Returns false when the move is over and the walk takes the body back.
 */
export function fightPose(r: Rig, act: Act, t: number, wave: number, seen: Memory, style: FightStyle = 'fists'): boolean {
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
  } else if (act.m === 'aura') {
    // Feet planted, fists low and wide, the whole body shaking with what it gathers.
    long = Infinity;
    const k = through(t, [0, 0], [0.1, 1.35], [0.24, 1]);
    const shake = Math.sin(wave * 52) * 0.016 + Math.sin(wave * 31) * 0.012;
    lean = -0.1 * k + shake;
    roll = shake * 0.8;
    up = -0.11 * k + Math.abs(shake) * 0.5;
    al = ar = 0.32 * k + shake * 2;
    sl = -0.78 * k;
    sr = 0.78 * k;
    ll = -0.34 * k;
    lr = 0.34 * k;
  } else if (act.m === 'gather') {
    // Both hands at the hip, around the ball that grows.
    long = Infinity;
    const k = Math.min(1, t * 8);
    const shake = Math.sin(wave * 48) * 0.02 * Math.min(1, t * 1.6);
    lean = 0.16 * k + shake;
    twist = -0.95 * k;
    up = -0.1 * k;
    ar = 0.25 * k;
    al = -0.85 * k;
    sr = 0.1;
    sl = 0.95 * k;
    ll = -0.55 * k;
    lr = 0.5 * k;
  } else if (act.m === 'bolt') {
    long = 0.32;
    const k = through(t, [0, -0.4], [0.05, -0.7], [0.1, 1], [0.18, 0.92], [0.32, 0]);
    lean = 0.14 * Math.max(0, k);
    twist = -0.6 * k;
    ahead = 0.1 * Math.max(0, k);
    ar = through(t, [0, -0.6], [0.05, 0.5], [0.1, -1.66], [0.18, -1.6], [0.32, -0.6]);
    al = -0.7;
    sl = -0.25;
    ll = 0.3 * k;
    lr = -0.3 * k;
  } else if (act.m === 'blast') {
    long = 0.62;
    const k = through(t, [0, -0.9], [0.1, -1.05], [0.2, 1], [0.44, 0.9], [0.62, 0]);
    const kick = through(t, [0.18, 0], [0.24, 1], [0.6, 0]);
    lean = 0.34 * Math.max(0, k) - 0.18 * kick;
    twist = k < 0 ? 0.95 * k : 0;
    ahead = 0.34 * Math.max(0, k) - 0.3 * kick;
    ar = through(t, [0, 0.25], [0.1, 0.5], [0.2, -1.62], [0.44, -1.58], [0.62, 0]);
    al = through(t, [0, -0.85], [0.1, -0.6], [0.2, -1.62], [0.44, -1.58], [0.62, 0]);
    sr = -0.2;
    sl = 0.2;
    ll = 0.65 * Math.max(0, k);
    lr = -0.6 * Math.max(0, k);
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
  // Other hands, same timing: a style draws its own way of doing the move over the bare hands.
  const own = armed(style, act, t, wave);
  if (t > long) return false;
  const p: Pose = { ...(atRest(style, wave) ?? { pr: 0, yr: 0, rr: 0, pl: 0, yl: 0, rl: 0 }), lean, twist, roll, up, ahead, al, ar, sl, sr, ll, lr, ...own };
  const pose = [p.lean, p.twist, p.roll, p.up, p.ahead, p.al, p.ar, p.sl, p.sr, p.ll, p.lr, p.pr, p.yr, p.rr, p.pl, p.yl, p.rl];
  if (seen.act !== act) {
    seen.act = act;
    seen.from = seen.now.length ? [...seen.now] : [];
    // A full turn just ended is the same as none.
    for (const i of TURNS) if (seen.from.length) seen.from[i] = Math.atan2(Math.sin(seen.from[i]!), Math.cos(seen.from[i]!));
  }
  const melt = Math.min(1, t / 0.06);
  if (seen.from.length && melt < 1) for (let i = 0; i < pose.length; i++) pose[i] = seen.from[i]! + (pose[i]! - seen.from[i]!) * melt;
  seen.now = pose;
  r.b.rotation.set(pose[0]!, pose[1]!, pose[2]!);
  r.b.position.set(0, pose[3]!, pose[4]!);
  r.armL.rotation.set(pose[5]!, 0, pose[7]!);
  r.armR.rotation.set(pose[6]!, 0, pose[8]!);
  r.legL.rotation.x = pose[9]!;
  r.legR.rotation.x = pose[10]!;
  if (r.holdR) point(r.holdR, r.armR, pose[11]!, pose[12]!, pose[13]!);
  if (r.holdL) style === 'beads' ? r.holdL.quaternion.identity() : point(r.holdL, r.armL, pose[14]!, pose[15]!, pose[16]!);
  return true;
}
/** Angles that may go all the way round: the body and what the hands hold. */
const TURNS = [1, 11, 12, 13, 14, 15, 16];
