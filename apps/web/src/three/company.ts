import { RULES } from '@towncoded/shared';
import { shove, turn, type Body, type Steering } from './walkGround';
import { carriedBy, carrierOf, drawnAt, poseOf, strike } from './together';
import { sayWord } from './fights';
import { SHOULDERS } from './togetherPose';
import { angling, lines, reelIn } from './shore';
import { walkers } from './walkers';
import type { Seat } from './places';

/** Where the spirit stood before sitting down: it gets up there. */
let before: { x: number; z: number } | null = null;
let seated: Seat | null = null;
let carried = false;

/**
 * Sitting, or on somebody's shoulders: the body is held and the walk waits. True while it is. Called by the walk
 * before each frame, with how hard the human pushes.
 */
export function kept(b: Body, s: Steering, handle: string, push: number, dt: number): boolean {
  const by = carrierOf(handle);
  if (by) {
    const c = drawnAt(by) ?? walkers.get(by);
    if (c) Object.assign(b, { x: c.x, z: c.z, y: c.y + SHOULDERS, yaw: c.yaw, vx: 0, vy: 0, vz: 0, speed: 0, grounded: false, slide: 0 });
    s.sit = seated = null;
    if (s.jump) sayWord('{"c":"off"}');
    s.jump = s.slide = false;
    carried = true;
    return true;
  }
  // Put down: it lands on its own feet, a step behind.
  if (carried) {
    carried = false;
    if (!(b.hurt && b.hurt > 0)) shove(b, [-Math.sin(b.yaw) * 2.2, -Math.cos(b.yaw) * 2.2, 2.4], 0.3);
  }
  if (seated && s.sit !== seated) up(b);
  if (angling(handle)) {
    // Rod in hand it stands still: walking off takes the line out, a jump belongs to whoever pulls.
    if (push < 0.4 && !s.slide) {
      const { at } = lines.get(handle)!;
      s.jump = false;
      Object.assign(b, { vx: 0, vz: 0, speed: 0, yaw: turn(b.yaw, Math.atan2(at.x - b.x, at.z - b.z), 1 - Math.exp(-dt * 10)) });
      return true;
    }
    reelIn();
  }
  if (!s.sit) {
    // A gesture ends with the first step.
    if ((push > 0.1 || s.jump || s.slide) && poseOf(handle)) strike(null);
    return false;
  }
  if (!seated) {
    seated = s.sit;
    before = { x: b.x, z: b.z };
    strike(seated.pose);
  } else if (push > 0.1 || s.jump || s.slide) {
    s.sit = null;
    s.jump = s.slide = false;
    strike(null);
    up(b);
    return false;
  }
  const k = 1 - Math.exp(-dt * 12);
  Object.assign(b, { x: b.x + (seated.x - b.x) * k, z: b.z + (seated.z - b.z) * k, y: 0, vx: 0, vy: 0, vz: 0, speed: 0, grounded: true, slide: 0, yaw: turn(b.yaw, seated.yaw, k) });
  return true;
}
function up(b: Body) {
  if (before) Object.assign(b, { x: before.x, z: before.z });
  seated = before = null;
}

/** Share of the pace with somebody on the shoulders. */
export const load = (handle: string) => (carriedBy(handle) ? RULES.together.carryPace : 1);
/** The walk is over. */
export function leaveCompany() {
  seated = before = null;
  carried = false;
}
