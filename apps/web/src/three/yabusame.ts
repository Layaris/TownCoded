import { RIDE_MS, RideCount, doneAt, eyeAt, rideOf, type Arrow, type MatoHit, type Ride } from '@towncoded/shared';

/** A gallop with the bow, as the scene draws it and the screen steers it. It changes many times a second, so it lives outside React. */
export interface Loosed { at: number; from: readonly [number, number, number]; to: readonly [number, number, number]; hit: (MatoHit & { row: number; got: number }) | null }
export interface Gallop {
  ride: Ride;
  count: RideCount;
  phase: 'wait' | 'ready' | 'go' | 'over';
  /** Milliseconds since the start; below zero the drum is still counting. */
  t: number;
  /** Where the human aims, from -1 to 1 on both sides of the screen. */
  aim: { x: number; y: number };
  /** An arrow was asked for: it leaves at the next frame, from where the camera really looks. */
  loose: boolean;
  /** Time of the last arrow of the ride. */
  shot: number;
  arrows: Arrow[];
  flying: Loosed[];
  /** Targets already hit, and when. */
  down: Map<number, { at: number; ring: number }>;
}
export const COUNT_MS = 3000;
export const newGallop = (week: number): Gallop => {
  const ride = rideOf(week);
  return { ride, count: new RideCount(ride), phase: 'wait', t: -COUNT_MS, aim: { x: 0, y: 0.05 }, loose: false, shot: -1e4, arrows: [], flying: [], down: new Map() };
};
export type GallopEvent = { k: 'drum'; n: number } | { k: 'go' } | { k: 'shot'; loosed: Loosed } | { k: 'end' };
const hears = new Set<(e: GallopEvent) => void>();
export const onGallop = (f: (e: GallopEvent) => void) => (hears.add(f), () => void hears.delete(f));
export const tellGallop = (e: GallopEvent) => hears.forEach((f) => f(e));

/** Moves the time on. */
export function gallopOn(g: Gallop, ms: number) {
  if (g.phase !== 'ready' && g.phase !== 'go') return;
  const before = g.t;
  g.t += ms;
  for (let n = 3; n > 0; n--) if (before < -n * 1000 + 40 && g.t >= -n * 1000 + 40) tellGallop({ k: 'drum', n });
  if (before < 0 && g.t >= 0) {
    g.phase = 'go';
    tellGallop({ k: 'go' });
  }
  if (g.t >= RIDE_MS + 900) {
    g.phase = 'over';
    tellGallop({ k: 'end' });
  }
}
/** Lets the arrow go in a direction of the world. */
export function letGo(g: Gallop, yaw: number, pitch: number) {
  g.loose = false;
  if (g.phase !== 'go' || g.t > RIDE_MS) return;
  const arrow: Arrow = [Math.round(g.t), Math.round(yaw * 1000), Math.round(pitch * 1000)];
  g.arrows.push(arrow);
  g.shot = arrow[0];
  const eye = eyeAt(g.ride, arrow[0]), hit = g.count.shoot(arrow), rider = g.ride.at(doneAt(g.t));
  const far = hit ? Math.hypot(g.ride.targets[hit.target]!.x - eye.x, g.ride.targets[hit.target]!.y - eye.y, g.ride.targets[hit.target]!.z - eye.z) : 34;
  let [x, y, z] = [eye.x + Math.sin(yaw) * Math.cos(pitch) * far, eye.y + Math.sin(pitch) * far, eye.z + Math.cos(yaw) * Math.cos(pitch) * far];
  // An arrow lost ends in the grass.
  if (!hit && y < 0) {
    const k = eye.y / (eye.y - y);
    [x, y, z] = [eye.x + (x - eye.x) * k, 0.05, eye.z + (z - eye.z) * k];
  }
  const loosed: Loosed = { at: g.t, from: [rider.x, 2.05, rider.z], to: [x, y, z], hit };
  if (hit) g.down.set(hit.target, { at: g.t + Math.min(260, far * 7), ring: hit.ring });
  g.flying.push(loosed);
  if (g.flying.length > 12) g.flying.shift();
  tellGallop({ k: 'shot', loosed });
}
