import * as THREE from 'three';
import {
  ABYSS_GATE, RINGS, RULES, WORK_PLACES, islandReach, polar, quietBank, springsOf, treeSpots, windsOf, type Placement,
} from '@towncoded/shared';

// The ground itself is shared with the server.
export { ISLAND_R, RINGS, WORK_PLACES, islandReach, polar, shoreline, treeSpots, type Placement } from '@towncoded/shared';

export const PLAZA_R = 6.2;
export const FAIR_Z = 6.38;
export const PLOT_RING_R = 11;
export const PLOT_HALF = 2.6;
/** Where the ferry has its pier, around the island. */
export const DOCK_ANGLE = (196 * Math.PI) / 180;

/** The ring buildings, in the order of `RINGS[0].buildings`. */
export const RING_BUILDINGS = ['covered_market', 'order_board', 'shrine'] as const;

/** Anchor index on each ring for the plots after the first 12, skipping the building spots. */
const RING_SLOTS: { ring: number; spot: number }[] = RINGS.flatMap((r, ring) =>
  Array.from({ length: r.spots }, (_, spot) => ({ ring, spot })).filter((x) => !(r.buildings as readonly number[]).includes(x.spot)),
);

/** Where an anchor of a ring is (local +z toward the island center). */
export function ringSpot(ring: number, spot: number): Placement & { y: number } {
  const r = RINGS[ring]!;
  const a = (15 + spot * r.step) * (Math.PI / 180);
  const x = Math.cos(a) * r.radius;
  const z = Math.sin(a) * r.radius;
  return { x, z, y: r.y, ry: Math.atan2(-x, -z) };
}

export function plotPlacement(slot: number): Placement {
  if (slot >= RULES.plotsPerIsland) {
    const at = RING_SLOTS[slot - RULES.plotsPerIsland];
    if (at) {
      const p = ringSpot(at.ring, at.spot);
      return { x: p.x, z: p.z, ry: p.ry };
    }
  }
  const a = ((slot * 360) / RULES.plotsPerIsland + 15) * (Math.PI / 180);
  const x = Math.cos(a) * PLOT_RING_R;
  const z = Math.sin(a) * PLOT_RING_R;
  return { x, z, ry: Math.atan2(-x, -z) };
}

/** Converts plot-local coordinates (front = +z, toward the center) to world. */
export function plotToWorld(slot: number, lx: number, lz: number): THREE.Vector3 {
  const p = plotPlacement(slot);
  const c = Math.cos(p.ry);
  const s = Math.sin(p.ry);
  return new THREE.Vector3(p.x + lx * c + lz * s, 0, p.z - lx * s + lz * c);
}

export function worldToPlotLocal(slot: number, x: number, z: number): [number, number] {
  const p = plotPlacement(slot);
  const dx = x - p.x;
  const dz = z - p.z;
  const c = Math.cos(p.ry);
  const s = Math.sin(p.ry);
  return [dx * c - dz * s, dx * s + dz * c];
}

/** Where working spirits gather: a ring around the great tree in the plaza. */
export function workSpot(index: number, count: number): THREE.Vector3 {
  const n = Math.max(count, 6);
  // The ring widens as more spirits work, so they (and their names) do not stand on each other.
  const ring = index < 12 ? Math.min(4, 1.7 + Math.min(count, 12) * 0.19) : 5;
  const a = (index / Math.min(n, 12)) * Math.PI * 2 + (index >= 12 ? 0.25 : 0);
  return new THREE.Vector3(Math.cos(a) * ring, 0, Math.sin(a) * ring);
}

/** Where spirits waiting for a sky bridge camp. */
export function campSpot(index: number): THREE.Vector3 {
  const a = (128 + (index % 8) * 5) * (Math.PI / 180);
  const r = 15.6 + Math.floor(index / 8) * 1.2;
  return new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r);
}

export const MEMORY_STONE = polar(-112,5.43);

export const LANTERN_POSTS: Placement[] = Array.from({ length: 8 }, (_, i) => polar(i * 45 + 22.5, 6.8));

/** The stone lamps along the round path of the square. */
export const PLAZA_LIGHTS = Array.from({ length: 6 }, (_, i) => polar(i * 60, 5.5));

/** The masts of a festival, right behind those lamps: who walks is already stopped there. */
export const FESTIVAL_MASTS = Array.from({ length: 6 }, (_, i) => polar(i * 60, 5.68));

/** The two benches of the fair, facing the great tree. */
export const BENCHES = [polar(-60, 6.35), polar(31, 6.35)];

/** The scaffold of the work being funded is shown here. */
export function workPlace(id: string, rings = 0): Placement & { y?: number } {
  if (id === 'paper_lanterns') return polar(22.5, 6.8);
  // A ring being built: the scaffold stands where the new land will join.
  if (id === 'island_ring_2') return polar(120, 17.6);
  if (id === 'island_ring_3') return polar(120, 29.8);
  if (id === 'sky_bridge' && rings > 0) return { ...WORK_PLACES.sky_bridge!, x: islandReach(rings) - 1.5 };
  if (id === 'stone_paths') return { x: 0, z: 5.5, ry: 0 };
  return WORK_PLACES[id] ?? { x: 0, z: 6, ry: 0 };
}

/**
 * Where a home's flying islet floats, in plot-local coordinates: behind the home, shifted sideways when a public
 * work (built now or later) stands too close, so the two never overlap.
 */
export function isletLocal(slot: number): [number, number] {
  const places = [...Object.values(WORK_PLACES).filter((w) => !w.y), ABYSS_GATE];
  let best: [number, number] = [0, -4.9];
  let bestGap = -1;
  for (const lx of [0, 1.5, -1.5, 2.5, -2.5]) {
    const at = plotToWorld(slot, lx, -4.9);
    const gap = Math.min(...places.map((w) => Math.hypot(at.x - w.x, at.z - w.z)));
    if (gap >= 3.5) return [lx, -4.9];
    if (gap > bestGap) [best, bestGap] = [[lx, -4.9], gap];
  }
  return best;
}

/**
 * Where the stable of a plot stands, in plot-local coordinates: behind the home and to one side, where the trees of the shore
 * and the public works leave most room.
 */
export function stableLocal(slot: number, seed: string): [number, number] {
  const key = `${seed}:${slot}`;
  let best = stables.get(key);
  if (best) return best;
  const trees = treeSpots(seed), places = [...Object.values(WORK_PLACES).filter((w) => !w.y), ABYSS_GATE];
  // Whoever goes to the stable must not be thrown up by a mushroom or taken away by a wind.
  const island = Number(seed.replace('isle-', ''));
  const ways = [...springsOf(island), ...windsOf(island).flatMap((w) => [polar(w.from, w.r), polar(w.from + w.turn, w.r)]), ...quietBank(island)];
  let most = -Infinity;
  for (const lx of [2.4, -2.4, 1.9, -1.9, 2.9, -2.9, 1.2, -1.2, 0]) {
    const at = plotToWorld(slot, lx, STABLE_Z);
    const room = (list: readonly { x: number; z: number }[]) => Math.min(...list.map((o) => Math.hypot(o.x - at.x, o.z - at.z)));
    // Half hidden behind the home it is still there, but it is a pity.
    const score = Math.min(room(trees) - 1.6, room(places) - 3, room(ways) - 2.7, 1) + (Math.abs(lx) < 1.5 ? -0.5 : 0);
    if (score > most) [best, most] = [[lx, STABLE_Z], score];
  }
  stables.set(key, best!);
  return best!;
}
const STABLE_Z = -3.6;
const stables = new Map<string, [number, number]>();

/** Is this tile on a path from the plaza to a plot? */
export function onPath(x: number, z: number): boolean {
  const d = Math.hypot(x, z);
  if (d < PLAZA_R - 0.5 || d > PLOT_RING_R - PLOT_HALF + 0.4) return false;
  const a = (Math.atan2(z, x) * 180) / Math.PI;
  const step = 360 / RULES.plotsPerIsland;
  const rel = (((a - 15) % step) + step) % step;
  const off = Math.min(rel, step - rel);
  return off * (Math.PI / 180) * d < 0.8;
}

export function hash01(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return ((h >>> 0) % 10000) / 10000;
}

/** The small islet that floats beside the north shore: near enough to stand between a walker and the camera. */
export const SHORE_ISLET = { x: 7, y: 2, z: -24, r: 3.4 };
