import { GRAVITY, RULES, gripAfter, rebound, skidOf } from '@towncoded/shared';
import { clock } from './fights';
import type { Walk } from './walkers';

/**
 * How the spirits steered from other pages move in a duel. Their places arrive ten times a second and a little late: here
 * they keep going at the pace they had, bend softly towards each new place, and fly off at once when a blow throws them,
 * without waiting for their own page to say so.
 */

interface Stone { x: number; z: number; r: number }
interface Throw { x: number; y: number; z: number; vx: number; vy: number; vz: number; hurt: number; skid: number; age: number }
interface Tail {
  heard: Walk | null;
  /** When it was heard, in milliseconds. */
  at: number;
  vx: number; vy: number; vz: number;
  x: number; y: number; z: number;
  sx: number; sy: number; sz: number;
  thrown: Throw | null;
}
const tails = new Map<string, Tail>();
/** Something flew against a tree or a wall: where, which way it came off, how hard. */
type Slam = (handle: string, at: { x: number; y: number; z: number }, hard: number) => void;
const slams = new Set<Slam>();
export const onSlam = (f: Slam) => (slams.add(f), () => void slams.delete(f));
export const saySlam: Slam = (handle, at, hard) => slams.forEach((f) => f(handle, at, hard));

let stones: readonly Stone[] = [];
/** What stands on the island of this page. */
export const setStones = (s: readonly Stone[]) => void (stones = s);

/** Seconds a spirit is believed to keep going the way it went. */
const LEAD = 0.13;
/** Seconds our own idea of a throw counts, and those it takes to give way to what the page says. */
const TRUST = 0.2, YIELD = 0.35;
const BODY = 0.34;

/** Critically damped: it arrives soon and never overshoots. */
function damp(x: number, v: number, goal: number, time: number, dt: number): [number, number] {
  const w = 2 / time, k = w * dt;
  const e = 1 / (1 + k + 0.48 * k * k + 0.235 * k * k * k);
  const off = x - goal, t = (v + w * off) * dt;
  return [goal + (off + t) * e, (v - w * t) * e];
}

/** A blow throws it: it goes now. */
export function throwTail(handle: string, [x, z, up]: readonly [number, number, number], stunMs: number) {
  const t = tails.get(handle);
  if (!t) return;
  t.thrown = { x: t.x, y: t.y, z: t.z, vx: x, vy: up && t.y > -0.5 ? up : 0, vz: z, hurt: stunMs, skid: 0, age: 0 };
}
export const dropTail = (handle: string) => void tails.delete(handle);

function fly(handle: string, q: Throw, dt: number) {
  q.age += dt;
  q.skid = q.hurt > 0 ? skidOf(q) : Math.max(0, q.skid - dt * 1000);
  const grip = Math.min(1, dt * (q.hurt > 0 ? RULES.fight.drag : gripAfter(q.skid, 14)));
  q.hurt -= dt * 1000;
  q.vx -= q.vx * grip;
  q.vz -= q.vz * grip;
  q.x += q.vx * dt;
  q.z += q.vz * dt;
  for (const s of stones) {
    const d = Math.hypot(q.x - s.x, q.z - s.z), gap = s.r + BODY;
    if (d >= gap || d < 0.001) continue;
    const nx = (q.x - s.x) / d, nz = (q.z - s.z) / d;
    [q.x, q.z] = [s.x + nx * gap, s.z + nz * gap];
    const hard = rebound(q, nx, nz);
    if (hard) saySlam(handle, { x: q.x - nx * BODY, y: q.y, z: q.z - nz * BODY }, hard);
  }
  if (q.y > 0 || q.vy > 0) {
    q.vy -= GRAVITY * dt;
    q.y += q.vy * dt;
    // Where there is no ground its own page will say so: here it only comes back down.
    if (q.y <= 0) q.y = q.vy = 0;
  }
}

/** Where a spirit steered from another page is right now. */
export function follow(handle: string, walk: Walk, from: { x: number; y: number; z: number }, dtReal: number): { x: number; y: number; z: number; speed: number } {
  const now = performance.now();
  let t = tails.get(handle);
  if (!t) tails.set(handle, (t = { heard: null, at: now, vx: 0, vy: 0, vz: 0, x: from.x, y: from.y, z: from.z, sx: 0, sy: 0, sz: 0, thrown: null }));
  if (walk !== t.heard) {
    const old = t.heard;
    // Steps are sent every tenth of a second, however unevenly they arrive.
    const gap = Math.min(0.25, Math.max(0.08, (now - t.at) / 1000));
    const far = old ? Math.hypot(walk.x - old.x, walk.z - old.z) : 0;
    const known = old && far < 4;
    t.vx = known ? (walk.x - old.x) / gap : 0;
    t.vy = known ? (walk.y - old.y) / gap : 0;
    t.vz = known ? (walk.z - old.z) / gap : 0;
    t.heard = walk;
    t.at = now;
  }
  // Time stops for both of them when a blow lands.
  const dt = dtReal * clock.scale;
  const lead = Math.min(LEAD, (now - t.at) / 1000);
  let x = walk.x + t.vx * lead, z = walk.z + t.vz * lead;
  let y = walk.y + t.vy * lead;
  if (walk.y >= 0) y = Math.max(0, y);
  if (t.thrown) {
    for (let left = Math.min(dt, 0.1); left > 0 && t.thrown; left -= 1 / 90) fly(handle, t.thrown, Math.min(left, 1 / 90));
    const q = t.thrown, k = Math.min(1, Math.max(0, (q.age - TRUST) / YIELD));
    x = q.x + (x - q.x) * k;
    z = q.z + (z - q.z) * k;
    // Off the edge only its own page knows.
    y = walk.y < -0.1 ? y : q.y + (y - q.y) * k;
    if (k >= 1) t.thrown = null;
  }
  if (Math.hypot(x - t.x, z - t.z) > 5) Object.assign(t, { x, y, z, sx: 0, sy: 0, sz: 0 });
  else if (dt > 0) {
    const soft = t.thrown ? 0.05 : 0.085;
    [t.x, t.sx] = damp(t.x, t.sx, x, soft, dt);
    [t.y, t.sy] = damp(t.y, t.sy, y, 0.06, dt);
    [t.z, t.sz] = damp(t.z, t.sz, z, soft, dt);
  }
  return { x: t.x, y: t.y, z: t.z, speed: Math.hypot(t.sx, t.sz) };
}
