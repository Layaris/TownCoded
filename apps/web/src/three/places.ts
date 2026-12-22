import { RULES, landOf, usableOf, type SpiritPose, type WorldSnapshot } from '@towncoded/shared';
import { BENCHES, WORK_PLACES, plotToWorld } from './layout';
import { DECOR_SPOTS } from './models';
import type { Door } from './walkGround';
import { walkers } from './walkers';

/** A place to sit: where, how high, and which way the spirit looks. */
export interface Seat {
  pose: Extract<SpiritPose, 'seat' | 'edge' | 'soak'>;
  x: number;
  z: number;
  yaw: number;
}

/** Where the great waterfall leaves the island: the angle used to draw it. */
const FALLS = 0.57;
/** Beside the water, on both sides: tiles from its middle. */
const BANKS = [-3.1, -2.1, 2.1, 3.1];

/** The benches of the fair, the brink beside the waterfall, the hot spring once it is built. */
export function restDoors(world: WorldSnapshot): Door[] {
  const out: Door[] = [];
  const beside = (p: { x: number; z: number; ry: number }, side: number, ahead: number, pose: Seat['pose']): Seat => ({
    pose,
    x: p.x + side * Math.cos(p.ry) + ahead * Math.sin(p.ry),
    z: p.z - side * Math.sin(p.ry) + ahead * Math.cos(p.ry),
    yaw: p.ry,
  });
  if (world.island.fair) BENCHES.forEach((p, i) => out.push({ id: `bench-${i}`, kind: 'sit', x: p.x, z: p.z, r: 1.5, seats: [-0.48, 0.48].map((side) => beside(p, side, 0.03, 'seat')) }));
  const land = landOf(world.island.id, world.island.rings ?? 0);
  const [ox, oz] = [Math.sin(FALLS), Math.cos(FALLS)];
  const brink = BANKS.map((side): Seat => {
    let d = 12;
    while (d < 60 && land(ox * d + oz * side, oz * d - ox * side)) d += 0.05;
    d -= 0.3;
    return { pose: 'edge', x: ox * d + oz * side, z: oz * d - ox * side, yaw: FALLS };
  });
  for (const pair of [brink.slice(0, 2), brink.slice(2)])
    out.push({ id: `brink-${out.length}`, kind: 'sit', x: (pair[0]!.x + pair[1]!.x) / 2 - ox * 0.5, z: (pair[0]!.z + pair[1]!.z) / 2 - oz * 0.5, r: 1.7, seats: pair });
  if (world.island.completed.includes('onsen')) {
    const p = WORK_PLACES.onsen!;
    out.push({ id: 'onsen', kind: 'sit', x: p.x, z: p.z, r: 3.2, seats: [-0.62, 0.62, 0].map((side) => beside(p, side, side ? -0.12 : -0.42, 'soak')) });
  }
  return out;
}

/** Decorations that can be played, rung, fed: standing before them is enough. */
export function usableDoors(world: WorldSnapshot): Door[] {
  return world.plots.flatMap((p) =>
    p.decor.flatMap((d): Door[] => {
      const what = usableOf(d.item);
      if (!what || d.spot >= RULES.islet.firstSpot) return [];
      const [x, z] = DECOR_SPOTS[d.spot] ?? DECOR_SPOTS[0]!;
      const at = plotToWorld(p.slot, x, z);
      return [{ id: `use-${p.slot}-${d.spot}`, kind: 'use', x: at.x, z: at.z, r: 1.45, use: { what, slot: p.slot, spot: d.spot } }];
    }),
  );
}

/** The free seat nearest to the spirit, or null when everybody is already there. */
export function freeSeat(door: Door, from: { x: number; z: number }, me: string): Seat | null {
  const free = (door.seats ?? []).filter((s) => [...walkers].every(([who, w]) => who === me || Math.hypot(w.x - s.x, w.z - s.z) > 0.4));
  return free.sort((a, b) => Math.hypot(a.x - from.x, a.z - from.z) - Math.hypot(b.x - from.x, b.z - from.z))[0] ?? null;
}
