import { RULES, treeSpots, type WorldSnapshot } from '@towncoded/shared';
import { WORK_PLACES } from './layout';
import type { Body, Solid, StepEvent } from './walkGround';

/**
 * The grappling hook: roofs, trees and torii of the island can be hooked while walking. The rope pulls the spirit up to
 * the hold and throws it past it; in the air the next one can be hooked at once. Free for everybody, and not there in
 * the runs, duels, games and in the sky course, where everyone is equal.
 */
export interface Anchor {
  x: number;
  /** Where the claw bites. */
  y: number;
  z: number;
  /** Over the void: the throw goes back towards the island. */
  back?: boolean;
  /** Piece of a player's course. */
  id?: number;
}

/** Height of the bar of the great torii, that stands on the water past the shore. */
const TORII = 7.1;
/** Around the crown of the great tree. */
const BOUGHS = Array.from({ length: 6 }, (_, i) => ({ x: Math.sin(i * 1.047) * 4.6, y: 6, z: Math.cos(i * 1.047) * 4.6 }));

export function anchorsOf(world: WorldSnapshot, solids: Solid[]): Anchor[] {
  const out: Anchor[] = [...BOUGHS];
  // Everything with a roof, but the trunk of the great tree.
  for (const s of solids) if ((s.h ?? 0) >= 1.7 && s.r > 0.8 && Math.hypot(s.x, s.z) > 1) out.push({ x: s.x, y: s.h!, z: s.z });
  for (const t of treeSpots(`isle-${world.island.id}`)) out.push({ x: t.x, y: (t.kind === 'pine' ? 2.9 : 2.5) * t.s, z: t.z });
  if (world.island.completed.includes('great_torii')) {
    const at = WORK_PLACES.great_torii!;
    for (const side of [-1.4, 1.4]) out.push({ x: at.x + side, y: TORII, z: at.z, back: true });
  }
  return out;
}

/** The hold the human is looking at: in front of the view, near enough. `yaw` is that of the camera. */
export function pickAnchor(all: Anchor[], b: { x: number; y: number; z: number }, yaw: number): Anchor | null {
  const { reach, near, aim } = RULES.hook;
  let best: Anchor | null = null, least = Infinity;
  for (const a of all) {
    const dx = a.x - b.x, dy = a.y - b.y, dz = a.z - b.z;
    const flat = Math.hypot(dx, dz), far = Math.hypot(flat, dy);
    if (far > reach || flat < near || dy < -2.5) continue;
    const off = Math.abs(Math.atan2(Math.sin(Math.atan2(-dx, -dz) - yaw), Math.cos(Math.atan2(-dx, -dz) - yaw)));
    const cost = off * 9 + far * 0.4;
    if (off < aim && cost < least) [best, least] = [a, cost];
  }
  return best;
}

export interface Rope {
  from: { x: number; y: number; z: number };
  to: Anchor;
  /** Seconds since the claw was thrown, and how long the pull lasts. */
  t: number;
  pull: number;
}
export function throwHook(b: Body, to: Anchor): boolean {
  if (b.hook || (b.calmHook ?? 0) > 0 || (b.hurt ?? 0) > 0) return false;
  const far = Math.hypot(to.x - b.x, to.y - b.y, to.z - b.z);
  b.hook = { from: { x: b.x, y: b.y, z: b.z }, to, t: 0, pull: Math.max(0.28, far / RULES.hook.speed) };
  Object.assign(b, { slide: 0, on: null, wind: null, yaw: Math.atan2(to.x - b.x, to.z - b.z) });
  return true;
}

/** Along the rope: the claw flies for a moment, then the pull, an arc that comes in over the hold; at its end, or with a jump, the throw. */
export function reel(b: Body, jump: boolean, dt: number): StepEvent {
  const h = b.hook!;
  const r = RULES.hook;
  h.t += dt;
  b.flap = 0;
  b.glide = false;
  b.grounded = false;
  if (h.t < r.claw) {
    [b.vx, b.vy, b.vz, b.speed] = [0, 0, 0, 0];
    return null;
  }
  const k = Math.min(1, (h.t - r.claw) / h.pull);
  const p = k ** 1.35, q = 1 - p;
  const top = h.to.y + r.over;
  const high = Math.max(h.from.y, top) + 0.7;
  const before = { x: b.x, y: b.y, z: b.z };
  b.x = h.from.x + (h.to.x - h.from.x) * p;
  b.z = h.from.z + (h.to.z - h.from.z) * p;
  b.y = q * q * h.from.y + 2 * q * p * high + p * p * top;
  [b.vx, b.vy, b.vz] = [(b.x - before.x) / dt, (b.y - before.y) / dt, (b.z - before.z) / dt];
  b.speed = Math.hypot(b.vx, b.vz);
  if (k < 1 && !(jump && k > 0.15)) return null;
  const dx = h.to.x - h.from.x, dz = h.to.z - h.from.z, long = Math.hypot(dx, dz) || 1;
  const out = h.to.back && h.to.x * dx + h.to.z * dz > 0 ? -1 : 1;
  Object.assign(b, { hook: null, calmHook: r.restMs / 1000, vx: (dx / long) * r.throw[0]! * out, vz: (dz / long) * r.throw[0]! * out, vy: r.throw[1]!, spent: false, fling: 1.6, late: 0, early: 0 });
  return 'fling';
}

/** What the scene draws: the hold in sight of who walks on this page, and every hold of the island (for the ropes of the others). */
export const grapple: { target: Anchor | null; all: Anchor[]; used: number } = { target: null, all: [], used: 0 };
