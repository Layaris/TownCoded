import { RULES, type StrollGear, type WorldSnapshot } from '@towncoded/shared';
import { RADIUS, landUnder, reaching, turn, type Body, type Solid } from './walkGround';
import { touch } from './solids';

/** What a mount can do (RULES.mounts.skill). */
export type Skill = (typeof RULES.mounts.skill)[string];

/** The water that falls off the island, a little out from the shore: here the koi can go down and swim back up. */
export function fallsOf(world: WorldSnapshot): { x: number; z: number }[] {
  const land = landUnder(world);
  return [0.57, 3.98].map((a) => {
    let r = 13;
    while (land(Math.sin(a) * r, Math.cos(a) * r) && r < 60) r += 0.25;
    return { x: Math.sin(a) * (r + 1.3), z: Math.cos(a) * (r + 1.3) };
  });
}
export const FALLS = { r: 2.6, deep: -9 };
/** Where the end of the range begins to be felt, in tiles. */
const BRINK = 3;
/** How hard it slows down there, tiles a second each second. */
const BRAKE = 26;
/** Height of what has none written, as for who walks. */
const LOW = 1.6;

export interface Air {
  solids: Solid[];
  land: (x: number, z: number) => boolean;
  /** Tiles from the centre. */
  reach: number;
  falls: { x: number; z: number }[];
}

/**
 * One slice of flight: up while the jump is held, down while crouched, otherwise it sinks slowly. Over a roof it stays above
 * it. The koi can also go below the shore, but only along the waterfall.
 */
export function fly(b: Body, wish: { x: number; z: number }, skill: Skill & { hover?: boolean }, gear: StrollGear, air: Air, dt: number): 'jump' | 'land' | null {
  const from = { x: b.x, y: b.y, z: b.z };
  const { high = 0, rise = 3 } = skill;
  const pace = RULES.stroll.speed * gear.speed;
  const grip = reaching(5.5, dt);
  b.vx += (wish.x * pace - b.vx) * grip;
  b.vz += (wish.z * pace - b.vz) * grip;
  // The end of its range is soft: it slows down before it, and slides along it.
  const out = Math.hypot(b.x, b.z);
  if (out > air.reach - BRINK) {
    const away = (b.vx * b.x + b.vz * b.z) / out, most = Math.sqrt(2 * BRAKE * Math.max(0, air.reach - out));
    if (away > most) {
      b.vx -= (b.x / out) * (away - most);
      b.vz -= (b.z / out) * (away - most);
    }
  }
  b.x += b.vx * dt;
  b.z += b.vz * dt;
  b.slide = b.flap = 0;
  b.on = b.wind = null;
  b.glide = b.spent = false;
  b.hurt = Math.max(0, (b.hurt ?? 0) - dt);
  const far = Math.hypot(b.x, b.z);
  if (far > air.reach) {
    b.x *= air.reach / far;
    b.z *= air.reach / far;
  }
  const fall = skill.falls ? air.falls.find((f) => Math.hypot(b.x - f.x, b.z - f.z) < FALLS.r) : undefined;
  if (b.y < -0.3) {
    // Below the shore: the water holds it, and the rock stops it.
    const was = skill.falls && air.falls.find((f) => Math.hypot(from.x - f.x, from.z - f.z) < FALLS.r);
    if (was && (!fall || air.land(b.x, b.z))) {
      [b.x, b.z] = [from.x, from.z];
      b.vx *= 0.5;
      b.vz *= 0.5;
    }
  }
  let floor = fall && !air.land(b.x, b.z) ? FALLS.deep : 0;
  for (const s of air.solids) {
    const top = s.h ?? LOW;
    const wall = b.y < -0.5 ? null : touch(s, b.x, b.z, RADIUS);
    if (!wall) continue;
    // Small things are flown over, only what is large is a place to rest.
    if (b.y >= top - 0.35) floor = s.soft ? floor : Math.max(floor, top);
    else {
      b.x += wall.x * wall.deep;
      b.z += wall.z * wall.deep;
      const into = b.vx * wall.x + b.vz * wall.z;
      if (into < 0) {
        b.vx -= wall.x * into;
        b.vz -= wall.z * into;
      }
    }
  }
  // Called during a fall from the island, it picks its spirit up.
  const lost = b.y < -0.4 && !fall;
  const want = lost ? 9 : b.lift ? rise : b.crouch ? -rise * 1.3 : b.y > 0 && !skill.hover ? -1.3 : 0;
  b.vy += (want - b.vy) * reaching(lost ? 14 : 5, dt);
  b.y += b.vy * dt;
  if (b.y > high) [b.y, b.vy] = [Math.max(high, from.y - rise * dt), Math.min(b.vy, 0)];
  if (from.y < 0 && b.y > 0 && !fall && !b.lift) b.y = b.vy = 0;
  const before = b.grounded;
  if (b.y <= floor && !lost) {
    b.y = Math.min(floor, Math.max(b.y, from.y) + 6 * dt);
    b.vy = Math.max(0, b.vy);
  }
  b.grounded = floor >= 0 && b.y <= floor + 0.02 && !b.lift;
  b.speed = Math.hypot(b.vx, b.vz);
  if (b.speed > 0.4) b.yaw = turn(b.yaw, Math.atan2(b.vx, b.vz), Math.min(1, dt * 7));
  return before && !b.grounded && b.vy > 0 ? 'jump' : !before && b.grounded ? 'land' : null;
}
