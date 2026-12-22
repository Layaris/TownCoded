import { rocksOf } from './combat.js';
import { anglingSpot } from './angling.js';
import { WORK_PLACES, landOf, polar, seeded } from './ground.js';
import type { Bait } from './angling.js';
import { RULES } from './rules.js';

/**
 * The hidden treasure of the day. The page never knows where it is: it gets a clue, hears how close each dig was, and a
 * pet that follows points its nose. The seed comes from the server and has its secret in it.
 */
export type Landmark = 'tree' | 'well' | 'board' | 'stone' | 'fair' | 'falls' | `home:${number}`;
export interface TreasureClue {
  /** The nearest thing everybody knows, and whether the treasure is right beside it or some steps away. */
  by: Landmark;
  close: boolean;
}
export interface TreasureView {
  clue: TreasureClue;
  /** Already found today by this human. */
  found: boolean;
  /** The first one of the island today. */
  first: { handle: string; name: string } | null;
}

const LANDMARKS = (island: number, rings: number): [Landmark, { x: number; z: number }][] => [
  ['tree', { x: 0, z: 0 }], ['well', WORK_PLACES.well!], ['board', WORK_PLACES.notice_board!], ['stone', polar(-112, 5.43)], ['fair', { x: 0, z: 6.38 }],
  ['falls', anglingSpot(island, rings).pool],
  ...Array.from({ length: RULES.plotsPerIsland }, (_, i): [Landmark, { x: number; z: number }] => [`home:${i}`, polar((i * 360) / RULES.plotsPerIsland + 15, 11.4)]),
];

/** Inside the first ring, on free ground. `homes`: the plots with somebody living there, good for a clue. */
export function treasureSpot(seed: string, island: number, rings: number, homes: readonly number[]): { x: number; z: number; clue: TreasureClue } {
  const random = seeded(seed);
  const land = landOf(island, rings);
  const rocks = [...rocksOf(island), { ...anglingSpot(island, rings).pool, r: 2.4 }];
  let at = { x: 7.8, z: 0 };
  for (let i = 0; i < 400; i++) {
    const a = random() * Math.PI * 2, d = 3.2 + random() * 12.6;
    const p = { x: Math.round(Math.cos(a) * d * 100) / 100, z: Math.round(Math.sin(a) * d * 100) / 100 };
    const out = (d + 1.2) / d;
    if (!land(p.x * out, p.z * out) || rocks.some((s) => Math.hypot(s.x - p.x, s.z - p.z) < s.r + 0.6)) continue;
    at = p;
    break;
  }
  const [by, dist] = LANDMARKS(island, rings)
    .filter(([id]) => !id.startsWith('home:') || homes.includes(Number(id.slice(5))))
    .map(([id, p]) => [id, Math.hypot(p.x - at.x, p.z - at.z)] as const)
    .sort((a, b) => a[1] - b[1])[0]!;
  return { ...at, clue: { by, close: dist < 3.6 } };
}

export const isDig = (message: unknown) => message === '{"dig":1}';
/** For everybody on the island: a spirit digs here; then, if it was the right place, the chest. */
export type DigMessage = { type: 'dig'; handle: string; at: [number, number]; chest?: true };
export type Warmth = 'found' | 'hot' | 'warm' | 'cold' | 'done';
/** For the one who digs, and the way the pet points when it smells something (heading, in radians). */
export type TreasureNews =
  | { type: 'dug'; how: Warmth; clue: TreasureClue; tokens?: number; bait?: Bait; first?: boolean }
  | { type: 'sniff'; yaw: number; near: boolean };
