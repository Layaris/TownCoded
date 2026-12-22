import * as THREE from 'three';
import { RULES } from '@towncoded/shared';
import { seeded } from './voxel';

/** Island radius in tiles. 1 tile = 1 world unit. */
export const ISLAND_R = 19;
export const PLAZA_R = 6.2;
export const FAIR_Z = 6.38;
export const PLOT_RING_R = 11;
export const PLOT_HALF = 2.6;

/** The jagged edge shared by the island mesh and the district map. */
export function shoreline(radius: number, random: () => number) {
  return Array.from({ length: 48 }, (_, i) => {
    const a = (Math.PI * 2 * i) / 48;
    const bump = Math.cos(3 * a + .4) * .039 + Math.cos(7 * a + 1.1) * .022;
    return { a, d: radius * (1 + bump + (random() - .5) * .052) };
  });
}

export interface Placement {
  x: number;
  z: number;
  /** Rotation around Y so that local +z faces the island center. */
  ry: number;
}

/**
 * The rings of land around the island (models by the graphics AI: `ambiente/island_ring_2|3`). Their lot anchors
 * sit at these radii, every `step` degrees from 15°; on ring 2 three anchors hold the ring's public buildings.
 */
export const RINGS = [
  { radius: 25, lane: 20.8, step: 22.5, spots: 16, inner: 17.13, outer: 30.42, y: -0.045, buildings: [2, 7, 12] },
  { radius: 37.45, lane: 33.2, step: 15, spots: 24, inner: 29.35, outer: 43.3, y: -0.09, buildings: [] as number[] },
] as const;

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

/** How far out things around the island (ascension islets, distant isles) go with this many rings. */
export function islandReach(rings: number): number {
  return rings > 0 ? RINGS[Math.min(rings, RINGS.length) - 1]!.outer : ISLAND_R;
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

export const polar = (deg: number, r: number, ry?: number): Placement => {
  const a = (deg * Math.PI) / 180;
  const x = Math.cos(a) * r;
  const z = Math.sin(a) * r;
  return { x, z, ry: ry ?? Math.atan2(-x, -z) };
};

export const MEMORY_STONE = polar(-112,5.43);

/** Fixed spots of public works. */
export const WORK_PLACES: Record<string, Placement & { y?: number }> = {
  well: { x: 4.8, z: -2.4, ry: -Math.PI / 2 },
  notice_board: { x: -4.6, z: 2.6, ry: Math.PI / 2 + 0.4 },
  shrine: polar(-90, 16.2),
  ramen_alley: polar(150, 16, Math.PI / 2 - (150 * Math.PI) / 180 + Math.PI),
  onsen: polar(210, 15.8),
  arcade_hall: polar(-30, 16.2),
  great_torii: { ...polar(90, 21.5), y: 2.5 },
  sky_pagoda: polar(-140, 16.4),
  sky_bridge: { x: ISLAND_R - 1.5, z: 0, ry: Math.PI / 2 },
};

export const LANTERN_POSTS: Placement[] = Array.from({ length: 8 }, (_, i) => polar(i * 45 + 22.5, 6.8));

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
  const places = Object.values(WORK_PLACES).filter((w) => !w.y);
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

/** The trees near the shore: drawn by the scenery, solid for a walking spirit. */
export function treeSpots(seed: string) {
  const r = seeded(`${seed}-trees`);
  const out: { x: number; z: number; kind: 'pine' | 'round' | 'sakura'; s: number }[] = [];
  const avoid = Object.values(WORK_PLACES).map((w) => [w.x, w.z] as const);
  for (let i = 0; i < 60 && out.length < 22; i++) {
    const a = r() * Math.PI * 2;
    const d = 14.2 + r() * (ISLAND_R - 15.5);
    const x = Math.cos(a) * d;
    const z = Math.sin(a) * d;
    if (avoid.some(([ax, az]) => Math.hypot(ax - x, az - z) < 4.5)) continue;
    if (out.some((t) => Math.hypot(t.x - x, t.z - z) < 2.2)) continue;
    out.push({ x, z, kind: r() > 0.55 ? 'pine' : r() > 0.4 ? 'round' : 'sakura', s: 0.8 + r() * 0.5 });
  }
  return out;
}
