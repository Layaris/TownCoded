import { landOf } from './ground.js';
import { RULES } from './rules.js';

/**
 * Fishing on foot, live, at the pool of the great waterfall. Everybody on the island sees the line; the server decides
 * when something bites and what it is, the player pulls at the right moment. These species live only here: the album of
 * the ordinary fishing does not know them.
 */
export const BAITS = ['rice', 'glow', 'gold'] as const;
export type Bait = (typeof BAITS)[number];
export const isBait = (x: unknown): x is Bait => (BAITS as readonly unknown[]).includes(x);
export type BaitBox = Record<Bait, number>;
export const BAIT_NAMES: Record<Bait, { icon: string; en: string; it: string }> = {
  rice: { icon: '🍙', en: 'Rice ball', it: 'Polpettina di riso' },
  glow: { icon: '✨', en: 'Glow worm', it: 'Lucciola di fiume' },
  gold: { icon: '🪰', en: 'Golden fly', it: 'Mosca dorata' },
};

export interface SkyFish {
  id: string;
  /** 0 common, 1 rare, 2 very rare, 3 legendary: also how hard it pulls. */
  tier: 0 | 1 | 2 | 3;
  /** Centimetres, from the smallest to the largest. */
  size: readonly [number, number];
  night?: true;
  name: { en: string; it: string };
}
const F = (id: string, tier: SkyFish['tier'], size: [number, number], en: string, it: string, night?: true): SkyFish => ({ id, tier, size, name: { en, it }, ...(night ? { night } : {}) });
export const SKY_FISH: readonly SkyFish[] = [
  F('awa', 0, [8, 22], 'Bubble puffer', 'Pesce bolla'),
  F('kirisame', 0, [12, 30], 'Drizzle dart', 'Freccia di pioggerella'),
  F('takeuo', 0, [25, 60], 'Bamboo fish', 'Pesce bambù'),
  F('chochin', 1, [20, 48], 'Paper-lantern fish', 'Pesce lanterna'),
  F('raigyo', 1, [40, 95], 'Thunder pike', 'Luccio del tuono'),
  F('hanabira', 1, [15, 40], 'Petal fan', 'Ventaglio di petali'),
  F('tsukiei', 2, [60, 150], 'Moon ray', 'Manta della luna', true),
  F('yukidama', 2, [30, 80], 'Snow-lion fish', 'Pesce leone di neve'),
  F('kumojira', 3, [180, 420], 'Cloud whale calf', 'Balenottera di nuvola'),
  F('ryugu', 3, [200, 600], 'Dragon of the drowned palace', 'Drago del palazzo sommerso'),
];
export const SKY_FISH_BY_ID: ReadonlyMap<string, SkyFish> = new Map(SKY_FISH.map((f) => [f.id, f]));
/** What a human can have caught at this hour, by tier. */
export const skyFishNow = (tier: number, night: boolean) => SKY_FISH.filter((f) => f.tier === tier && (night || !f.night));

/** The angle at which the great waterfall leaves the island, the one used to draw it. */
export const FALLS = 0.57;
/** The middle of the pool above the waterfall, and where to stand to fish in it. */
export function anglingSpot(island: number, rings: number): { pool: { x: number; z: number }; stand: { x: number; z: number; yaw: number } } {
  const land = landOf(island, rings);
  const [ox, oz] = [Math.sin(FALLS), Math.cos(FALLS)];
  let edge = 12;
  while (edge < 60 && land(ox * edge, oz * edge)) edge += 0.05;
  const at = (d: number) => ({ x: Math.round(ox * d * 100) / 100, z: Math.round(oz * d * 100) / 100 });
  const pool = edge - 1.85;
  return { pool: at(pool), stand: { ...at(pool - RULES.angling.stand), yaw: FALLS } };
}

/** The bait stall, on the bank of the pool: it looks at whoever comes to fish. */
export function baitStall(island: number, rings: number): { x: number; z: number; ry: number } {
  const { pool } = anglingSpot(island, rings);
  const [ox, oz] = [Math.sin(FALLS), Math.cos(FALLS)];
  return { x: pool.x - ox * 1.5 + oz * 2.75, z: pool.z - oz * 1.5 - ox * 2.75, ry: FALLS + Math.PI * 1.22 };
}
/** Where people stand still to fish on the inner island: nothing may throw them up or carry them away. */
export const quietBank = (island: number) => [{ ...anglingSpot(island, 0).stand, r: 2 }, { ...baitStall(island, 0), r: 1.4 }];

/** `cast` with a bait, `pull` when something bites, `in` to take the line out. */
export type AnglingWord = { rod: 'cast'; bait: Bait } | { rod: 'pull' | 'in' };
export function readAngling(message: unknown): AnglingWord | null {
  if (typeof message !== 'string' || message.length > 40) return null;
  const m = /^\{"f":"(cast|pull|in)"(?:,"b":"([a-z]+)")?\}$/.exec(message);
  if (!m) return null;
  if (m[1] === 'cast') return isBait(m[2]) ? { rod: 'cast', bait: m[2] } : null;
  return { rod: m[1] as 'pull' | 'in' };
}

/** What the pages looking at the island hear. `at`: where the float is, in tiles. */
export type LineMessage = { type: 'line'; handle: string } & (
  | { how: 'cast'; at: [number, number]; bait: Bait }
  | { how: 'bite'; ms: number }
  /** The fish pulls: `n` of `of`, and how long there is to pull back. */
  | { how: 'tug'; n: number; of: number; ms: number }
  /** Pulled in time, or too early or too late: how many mistakes are left. */
  | { how: 'ok' }
  | { how: 'slip'; left: number }
  | { how: 'catch'; fish: string; size: number }
  | { how: 'lost' | 'in' }
);
/** What the one who fishes hears. */
export type AnglingNews =
  | { type: 'caught'; fish: string; size: number; tokens: number; fresh: boolean; best: boolean; record: boolean; trophy: boolean; baits: BaitBox }
  | { type: 'line_no'; why: 'bait' | 'far' };

export interface AnglingView {
  baits: BaitBox;
  /** What there is to spend. */
  ki: number;
  fish: { id: string; n: number; best: number; top: { handle: string; name: string; size: number } | null }[];
  tokens: { have: number; today: number; cap: number };
}
