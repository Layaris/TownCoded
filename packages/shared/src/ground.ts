/**
 * The ground of an island: where the land ends, where trees and public works stand. Pure numbers, so the page that
 * draws the island and the server that decides who fell off it agree.
 */

/** Deterministic pseudo-random numbers from a string seed. */
export function seeded(seed: string): () => number {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Island radius in tiles. 1 tile = 1 world unit. */
export const ISLAND_R = 19;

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

/** How far out things around the island (ascension islets, distant isles) go with this many rings. */
export function islandReach(rings: number): number {
  return rings > 0 ? RINGS[Math.min(rings, RINGS.length) - 1]!.outer : ISLAND_R;
}

export const polar = (deg: number, r: number, ry?: number): Placement => {
  const a = (deg * Math.PI) / 180;
  const x = Math.cos(a) * r;
  const z = Math.sin(a) * r;
  return { x, z, ry: ry ?? Math.atan2(-x, -z) };
};

/** The champion of the month, in stone: at the edge of the square, looking out to who arrives. Off the lanes of the lantern run. */
export const STATUE = { ...polar(50, 5.75, Math.PI / 2 - (50 * Math.PI) / 180), r: 0.85, h: 3.4 };

/** The way down to the pagoda (abyss.ts), on the shore between the shrine and the arcade hall. */
export const ABYSS_GATE = { ...polar(-60, 16.4), r: 1.75 };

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
  // Taken away at the end, so the other trees stay where they have always been.
  return out.filter((t) => Math.hypot(t.x - ABYSS_GATE.x, t.z - ABYSS_GATE.z) > 3.5);
}

/** Is there land under this point? The first ring has the same jagged shore that is drawn. */
export function landOf(island: number, rings: number): (x: number, z: number) => boolean {
  if (rings) {
    const reach = islandReach(rings) - 0.6;
    return (x, z) => Math.hypot(x, z) < reach;
  }
  const coast = shoreline(ISLAND_R, seeded(`isle-${island}`));
  return (x, z) => {
    const i = (((Math.atan2(z, x) / (Math.PI * 2)) % 1) + 1) % 1 * coast.length;
    const a = coast[Math.floor(i) % coast.length]!.d;
    const b = coast[(Math.floor(i) + 1) % coast.length]!.d;
    return Math.hypot(x, z) < a + (b - a) * (i % 1);
  };
}
