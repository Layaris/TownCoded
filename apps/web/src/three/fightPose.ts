import { Euler, Quaternion, type Group } from 'three';
import { RULES, type FightStyle } from '@towncoded/shared';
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
export type Memory = { act: Act | null; from: number[]; now: number[]; /** Seconds left of the way back from a move to the walk. */ left: number; /** From 0 (moving) to 1 (on its feet, waiting). */ stand: number };
export const memory = (): Memory => ({ act: null, from: [], now: [], left: 0, stand: 0 });
/** Knees and elbows, left and right: 0 is straight. For the spirits that have them. */
export interface Bends {
  knees: [number, number];
  elbows: [number, number];
}
const BACK = 0.17, MELT = 0.07;
const soft = (k: number) => k * k * (3 - 2 * k);

const arm = new Quaternion(), aim = new Quaternion(), turn = new Euler();
/** Points a weapon where the body wants it, whatever the arm is doing: `pitch` down, `yaw` to its left, `roll` on itself. */
function point(hold: Group, by: Group, pitch: number, yaw: number, roll: number) {
  arm.setFromEuler(by.rotation).invert();
  hold.quaternion.copy(arm.multiply(aim.setFromEuler(turn.set(pitch, yaw, roll, 'YXZ'))));
}
/** Writes a whole body. */
function wear(r: Rig, style: FightStyle, p: number[]): Bends {
  r.b.rotation.set(p[0]!, p[1]!, p[2]!);
  r.b.position.set(0, p[3]!, p[4]!);
  r.armL.rotation.set(p[5]!, 0, p[7]!);
  r.armR.rotation.set(p[6]!, 0, p[8]!);
  r.legL.rotation.x = p[9]!;
  r.legR.rotation.x = p[10]!;
  if (r.holdR) point(r.holdR, r.armR, p[11]!, p[12]!, p[13]!);
  if (r.holdL) style === 'beads' ? r.holdL.quaternion.identity() : point(r.holdL, r.armL, p[14]!, p[15]!, p[16]!);
  return { knees: [p[17]!, p[18]!], elbows: [p[19]!, p[20]!] };
}

/**
 * Between a move and the next: the walk moves the legs, the weapon stays ready and the hands stay up. Standing in a duel
 * (`duel`) the spirit waits on bent knees. The last move fades into this instead of being cut. Null when there is nothing to do.
 */
export function restPose(r: Rig, style: FightStyle, wave: number, seen: Memory, dt: number, { duel, moving, free, bends }: { duel: boolean; moving: boolean; /** In the air or sliding: the arms are its own. */ free: boolean; bends: Bends | null }): Bends | null {
  if (seen.now.length) {
    seen.from = whole(seen.now);
    seen.left = BACK;
    seen.now = [];
  }
  seen.act = null;
  const hands = atRest(style, wave);
  seen.stand += ((duel && !moving && !free ? 1 : 0) - seen.stand) * Math.min(1, dt * 11);
  if (!duel && !hands && seen.left <= 0) return null;
  const k = seen.stand;
  const mix = (a: number, b: number, by = k) => a + (b - a) * by;
  const { b, armL, armR, legL, legR } = r;
  const w = Math.sin(wave * 4.6);
  const p = [
    mix(b.rotation.x, 0.12), mix(b.rotation.y, 0.34), b.rotation.z, mix(b.position.y, -0.045 + w * 0.016), b.position.z,
    armL.rotation.x, armR.rotation.x, armL.rotation.z, armR.rotation.z, mix(legL.rotation.x, -0.46), mix(legR.rotation.x, 0.4),
    0, 0, 0, 0, 0, 0,
    mix(bends?.knees[0] ?? 0, 0.5 - w * 0.03), mix(bends?.knees[1] ?? 0, 0.1), bends?.elbows[0] ?? 0, bends?.elbows[1] ?? 0,
  ];
  if (!free && hands) [p[5], p[6], p[7], p[8], p[11], p[12], p[13], p[14], p[15], p[16], p[19], p[20]] = [hands.al, hands.ar, hands.sl, hands.sr, hands.pr, hands.yr, hands.rr, hands.pl, hands.yl, hands.rl, 0, 0];
  else if (!free && duel) {
    // Fists up in front of the face, a little lower while running.
    const up = 0.55 + 0.45 * k;
    [p[5], p[6], p[7], p[8]] = [mix(p[5]!, -1.05 + w * 0.05, up), mix(p[6]!, -0.75 - w * 0.05, up), mix(p[7]!, 0.22, up), mix(p[8]!, -0.18, up)];
    [p[19], p[20]] = [mix(p[19]!, 1.55, up), mix(p[20]!, 1.85, up)];
  }
  if (seen.left > 0) {
    const old = soft(seen.left / BACK);
    seen.left -= dt;
    for (let i = 0; i < p.length; i++) p[i] = p[i]! + ((seen.from[i] ?? p[i]!) - p[i]!) * old;
  }
  return wear(r, style, p);
}

/**
 * The body during a duel, `t` seconds after the move began: sets the joints over what walking has already done.
 * Arms: 0 hangs, -1.6 straight ahead, -3 up. Returns null when the move is over and the walk takes the body back.
 */
export function fightPose(r: Rig, act: Act, t: number, wave: number, seen: Memory, style: FightStyle = 'fists'): Bends | null {
  // lean forward, twist, roll · up, ahead · arms (swing, spread) · legs
  let lean = 0, twist = 0, roll = 0, up = 0, ahead = 0;
  let al = 0, ar = 0, sl = 0, sr = 0;
  let ll = r.legL.rotation.x, lr = r.legR.rotation.x;
  /** Knees and elbows. */
  let kl = 0.15, kr = 0.15, el = 0.3, er = 0.3;
  let long = 0.36;
  if (act.m === 'fast') {
    const side = act.n % 2 ? -1 : 1;
    const punch = through(t, [0, 0], [0.07, -0.55], [0.13, 1], [0.2, 1], [0.34, 0]);
    lean = 0.1 + 0.22 * Math.max(0, punch);
    twist = -0.75 * punch * side;
    ahead = 0.3 * Math.max(0, punch);
    const hit = through(t, [0, -0.6], [0.07, 1.1], [0.13, -1.75], [0.2, -1.7], [0.34, -0.5]);
    const rest = -0.95;
    const reach = through(t, [0, 1.7], [0.07, 2.05], [0.13, 0.06], [0.2, 0.12], [0.34, 1.4]);
    [er, el] = side > 0 ? [reach, 1.75] : [1.75, reach];
    [kl, kr] = side > 0 ? [0.5, 0.05] : [0.05, 0.5];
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
    kr = through(t, [0, 0.2], [0.08, 1.5], [0.16, 0.05], [0.3, 0.1], [0.42, 0.9], [0.54, 0.3]);
    kl = 0.35;
    el = er = 1.1;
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
    er = through(t, [0, 0.3], [0.2, 1.8]);
    el = 0.35;
    [kl, kr] = [0.6, 0.1];
    ar = through(t, [0, 0], [0.2, 1.05]);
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
    er = through(t, [0, 1.8], [0.05, 2], [0.14, 0.05], [0.34, 0.1], [0.6, 1.2]);
    el = 0.9;
    kl = through(t, [0, 0.6], [0.14, 0.05]);
    kr = through(t, [0, 0.1], [0.14, 0.8], [0.34, 0.75], [0.6, 0.2]);
    sl = -0.3;
    ll = through(t, [0, -0.5], [0.14, 0.65], [0.6, 0]);
    lr = through(t, [0, 0.5], [0.14, -0.75], [0.6, 0]);
  } else if (act.m === 'guard') {
    long = Infinity;
    const k = Math.min(1, t * 9);
    lean = 0.12 * k;
    up = -0.05 * k;
    [kl, kr] = [0.4 * k, 0.08];
    el = er = 1.25 * k;
    al = ar = -1.4 * k;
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
    [kl, kr] = [0.55 * k, 0.1];
    el = er = 1.45 * k;
    al = ar = 0.4 * k + shake * 2;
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
    [kl, kr] = [0.7 * k, 0.1];
    [el, er] = [0.7 * k, 1.35 * k];
    ar = 0.35 * k;
    al = -0.75 * k;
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
    er = through(t, [0, 1.2], [0.05, 1.8], [0.1, 0.05], [0.18, 0.1], [0.32, 1.2]);
    el = 1.6;
    kr = 0.4;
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
    el = er = through(t, [0, 1], [0.1, 1.2], [0.2, 0.08], [0.44, 0.15], [0.62, 0.9]);
    kr = 0.65 * Math.max(0, k);
    kl = 0.08;
    sr = -0.2;
    sl = 0.2;
    ll = 0.65 * Math.max(0, k);
    lr = -0.6 * Math.max(0, k);
  } else if (act.m === 'special') {
    long = 1.2;
    kl = kr = through(t, [0, 0.3], [0.12, 0.8], [0.4, 0.95], [0.62, 0.7], [0.75, 0.35], [1.2, 0.2]);
    el = er = through(t, [0, 1.2], [0.4, 0.15], [0.7, 0.05], [1.2, 0.8]);
    up = through(t, [0, 0], [0.12, -0.08], [0.45, 0.75], [0.62, 0.8], [0.86, 0.2], [1.1, 0]);
    twist = through(t, [0, 0], [0.5, Math.PI * 2], [1.2, Math.PI * 2]);
    lean = through(t, [0, 0.25], [0.35, -0.24], [0.58, -0.2], [0.7, 0.45], [0.95, 0.4], [1.2, 0]);
    al = ar = through(t, [0, 0.5], [0.4, -2.85], [0.58, -2.95], [0.7, -1.62], [0.98, -1.6], [1.2, 0]);
    sl = through(t, [0, -0.2], [0.4, -0.75], [0.7, 0.16], [1.2, 0]);
    sr = -sl;
    ll = through(t, [0, 0], [0.4, 0.35], [0.7, 0.5], [1.2, 0]);
    lr = through(t, [0, 0], [0.4, -0.55], [0.7, -0.5], [1.2, 0]);
  } else if (act.m === 'dodge') {
    // Low and stretched into the way it goes, arms trailing: it springs up again with the hands ready.
    long = RULES.stroll.slide.seconds + 0.02;
    const k = through(t, [0, 0], [0.05, 1], [0.34, 0.92], [long, 0]);
    lean = 0.98 * k;
    twist = 0.3 * k;
    roll = -0.12 * k;
    up = -0.3 * k;
    ahead = 0.12 * k;
    [al, ar] = [1.05 * k, 0.8 * k];
    [sl, sr] = [-0.42 * k, 0.5 * k];
    [el, er] = [0.35 * k, 0.5 * k];
    [ll, lr] = [-1.5 * k, 0.05 * k];
    [kl, kr] = [1.5 * k, 0.7 * k];
  } else if (act.m === 'hurt') {
    // Longer stuns come from harder blows: the body is thrown back further.
    const hard = Math.min(1, Math.max(0, (act.n - 0.26) / 0.44));
    long = act.n + 0.14;
    const k = through(t, [0, 0], [0.06, 1], [act.n * 0.75, 0.85], [long, 0]);
    [kl, kr] = [(0.3 + 0.8 * hard) * k, (0.2 + 0.5 * hard) * k];
    el = er = (0.7 - 0.2 * hard) * k;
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
    [kl, kr] = [0.4 * k, 0.3 * k];
    el = er = 0.5 * k;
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
    if (t < 0.55) return null;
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
  if (t > long) return null;
  const p: Pose = { ...(atRest(style, wave) ?? { pr: 0, yr: 0, rr: 0, pl: 0, yl: 0, rl: 0 }), lean, twist, roll, up, ahead, al, ar, sl, sr, ll, lr, ...own };
  // A weapon is held by straight arms: the grips were drawn for them.
  if (style !== 'fists') el = er = 0;
  const pose = [p.lean, p.twist, p.roll, p.up, p.ahead, p.al, p.ar, p.sl, p.sr, p.ll, p.lr, p.pr, p.yr, p.rr, p.pl, p.yl, p.rl, kl, kr, el, er];
  if (seen.act !== act) {
    // From the last move, or from the walk as the last frame drew it.
    seen.act = act;
    seen.from = seen.now.length ? whole(seen.now) : [];
    seen.left = 0;
  }
  const melt = t / MELT;
  if (seen.from.length && melt < 1) for (let i = 0; i < pose.length; i++) pose[i] = seen.from[i]! + (pose[i]! - seen.from[i]!) * soft(Math.max(0, melt));
  seen.now = pose;
  return wear(r, style, pose);
}
/** A full turn just ended is the same as none. */
function whole(p: number[]): number[] {
  const from = [...p];
  for (const i of TURNS) from[i] = Math.atan2(Math.sin(from[i]!), Math.cos(from[i]!));
  return from;
}
/** Angles that may go all the way round: the body and what the hands hold. */
const TURNS = [1, 11, 12, 13, 14, 15, 16];
