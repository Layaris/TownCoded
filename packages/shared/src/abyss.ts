import { YOKAI } from './catalog.js';
import { type BlowEvent, type FighterInfo } from './combat.js';
import { seeded } from './ground.js';
import type { Pal } from './abyssPals.js';
import { RULES } from './rules.js';

/**
 * The upside-down pagoda that hangs under the island: six floors, each narrower than the one above. The rooms of a week are
 * a pure function of its number, so the page draws the same boards the server believes in. What happens in there is in
 * abyssRun.ts (the rules), abyssFoes.ts and abyssBoss.ts (who lives there).
 */

export const ABYSS_FLOORS = ['lanterns', 'bridges', 'twins', 'dark', 'parade', 'boss'] as const;
export type AbyssFloor = (typeof ABYSS_FLOORS)[number];
export type AbyssBoss = (typeof YOKAI)[number]['id'];
/** One rule of the pagoda changes every week. */
export const ABYSS_CURSES = ['swift', 'thin', 'thirst', 'embers', 'gale', 'veil'] as const;
export type AbyssCurse = (typeof ABYSS_CURSES)[number];
/** Paper charms, one of three after each floor, for that descent only. */
export const OFUDA = ['echo', 'trail', 'frost', 'glass', 'tea', 'leech', 'heavy', 'spark', 'shell', 'wind'] as const;
export type Ofuda = (typeof OFUDA)[number];

/** Monsters of the dungeons to come: whoever lives there, and its lords. */
export type NextFoe = keyof typeof RULES.abyss.next.foes;
export type NextLord = keyof typeof RULES.abyss.next.lords;
/** Everybody who is not a lord nor a twin. */
export type SmallFoe = keyof typeof RULES.abyss.foes | NextFoe;
export type FoeKind = SmallFoe | 'red' | 'blue' | AbyssBoss | NextLord;
const SMALL_FOES = { ...RULES.abyss.foes, ...RULES.abyss.next.foes };
export const isSmallFoe = (k: FoeKind): k is SmallFoe => k in SMALL_FOES;
export const smallFoe = (k: SmallFoe) => SMALL_FOES[k];
/** Whoever lives in these places: commons first, then the champion that guards the way, and the lord last. */
export const NEXT_DUNGEONS = {
  deep: ['jelly', 'drowned', 'shark', 'shell', 'fugu', 'octopus', 'heike'],
  bone: ['bones', 'weasel', 'cloth', 'tree', 'well', 'rider', 'gasha'],
  peak: ['wheel', 'statue', 'thunder', 'rat', 'drum', 'fujin', 'orochi'],
} as const satisfies Record<string, readonly FoeKind[]>;
/** Stronger than the others and alone in what they do, but not lords: no phases, no name on the screen. */
export const CHAMPIONS: readonly FoeKind[] = ['octopus', 'rider', 'fujin'];
/** What a foe is doing, for whoever draws it. */
export const FOE_POSES = ['idle', 'walk', 'wind', 'hit', 'wind2', 'hit2', 'wind3', 'hit3', 'stun', 'hurt', 'rise', 'hide', 'down'] as const;
export type FoePose = (typeof FOE_POSES)[number];

/** A piece of floor: a disc (`r`), a slice of a ring (`r0`..`r`, `a0`..`a1`), or a box (`w` x `d`, turned by `turn`). */
export interface Slab {
  id: number;
  x: number;
  z: number;
  r?: number;
  r0?: number;
  a0?: number;
  a1?: number;
  w?: number;
  d?: number;
  turn?: number;
  /** Cracks under who walks on it. */
  thin?: true;
  /** Falls when the boss gets angry: 2 first, then 1. */
  ring?: 1 | 2;
}
export interface FloorPlan {
  kind: AbyssFloor;
  slabs: Slab[];
  /** Pillars. */
  posts: { x: number; z: number; r: number; h: number }[];
  start: { x: number; z: number; yaw: number };
  /** Where foes come from. */
  doors: [number, number][];
  /** The way down of the bridges. */
  goal?: { x: number; z: number; r: number };
  fires?: [number, number][];
  /** Turning points between one arm of the room and another. */
  ways?: { x: number; z: number }[];
}
export interface WeekPlan {
  week: number;
  boss: AbyssBoss;
  curse: AbyssCurse;
  floors: FloorPlan[];
}

const TAU = Math.PI * 2;
const ring = (first: number, r0: number, r: number, n: number, turn: number, skip: readonly number[] = [], of?: 1 | 2): Slab[] =>
  Array.from({ length: n }, (_, i): Slab => ({ id: first + i, x: 0, z: 0, r0, r, a0: turn + (i / n) * TAU, a1: turn + ((i + 1) / n) * TAU, ...(of ? { ring: of } : {}) })).filter((_, i) => !skip.includes(i));
const round = (x: number) => Math.round(x * 100) / 100;
const around = (n: number, r: number, turn = 0): [number, number][] => Array.from({ length: n }, (_, i) => [round(Math.sin(turn + (i / n) * TAU) * r), round(Math.cos(turn + (i / n) * TAU) * r)]);

function lanterns(random: () => number): FloorPlan {
  const turn = random() * TAU, first = Math.floor(random() * 12);
  // Holes in the outer ring, never one next to the other nor under the door of the players.
  const away = [first, first + 4, first + 8].map((i) => i % 12).filter((i) => {
    const a = turn + ((i + 0.5) / 12) * TAU;
    return Math.cos(a) < 0.7;
  });
  const posts = around(random() < 0.5 ? 4 : 5, 6.2, random() * TAU).map(([x, z]) => ({ x, z, r: 0.5, h: 5 }));
  return { kind: 'lanterns', slabs: [{ id: 0, x: 0, z: 0, r: 6 }, ...ring(1, 6, 9, 8, turn), ...ring(20, 9, 12, 12, turn, away)], posts, start: { x: 0, z: 8.6, yaw: Math.PI }, doors: around(6, 7.8, Math.PI / 6) };
}

function bridges(random: () => number): FloorPlan {
  const slabs: Slab[] = [], isles: { x: number; z: number; r: number }[] = [{ x: 0, z: 26, r: 3.6 }];
  let id = 0, side = random() < 0.5 ? 1 : -1;
  for (let i = 1; i <= 4; i++, side = -side) isles.push({ x: round(side * (2.5 + random() * 3.5)), z: round(26 - i * 10.6), r: 2.9 });
  isles.push({ x: 0, z: round(26 - 5 * 10.6), r: 4 });
  for (const o of isles) slabs.push({ id: id++, ...o });
  const span = (a: { x: number; z: number; r: number }, b: { x: number; z: number; r: number }, off: number) => {
    const dx = b.x - a.x, dz = b.z - a.z, far = Math.hypot(dx, dz), turn = Math.atan2(dx, dz);
    const from = a.r - 0.35, long = far - a.r - b.r + 0.7, n = Math.round(long / 1.2);
    for (let i = 0; i < n; i++) {
      const k = (from + ((i + 0.5) * long) / n) / far;
      // Bows a little to the side, so that two bridges between the same isles never touch.
      const bow = Math.sin(((i + 0.5) / n) * Math.PI) * off;
      slabs.push({ id: id++, x: round(a.x + dx * k + Math.cos(turn) * bow), z: round(a.z + dz * k - Math.sin(turn) * bow), w: 1.9, d: round(long / n + 0.12), turn: round(turn), thin: true });
    }
  };
  const twice = 1 + Math.floor(random() * 3);
  for (let i = 0; i < 5; i++) for (const off of i === twice ? [1.9, -1.9] : [0]) span(isles[i]!, isles[i + 1]!, off);
  const end = isles[5]!;
  return { kind: 'bridges', slabs, posts: [], start: { x: 0, z: 27.2, yaw: Math.PI }, doors: isles.slice(1, 5).map((o) => [o.x, o.z]), goal: { x: end.x, z: end.z, r: 2.6 } };
}

/** A hall of boards: boxes side by side. */
function boards(first: number, x: number, z: number, w: number, d: number, cols: number, rows: number, turn = 0): Slab[] {
  const c = Math.cos(turn), s = Math.sin(turn);
  return Array.from({ length: cols * rows }, (_, i) => {
    const px = ((i % cols) + 0.5) * (w / cols) - w / 2, pz = (Math.floor(i / cols) + 0.5) * (d / rows) - d / 2;
    return { id: first + i, x: round(x + px * c + pz * s), z: round(z - px * s + pz * c), w: w / cols, d: d / rows, turn: round(turn) };
  });
}

function twins(random: () => number): FloorPlan {
  const wide = 5.6 + random() * 1.4;
  return {
    kind: 'twins',
    slabs: boards(0, 0, 0, 20, 14, 5, 4),
    posts: [-1, 1].flatMap((x) => [-1, 1].map((z) => ({ x: round(x * wide), z: z * 3.4, r: 0.55, h: 5 }))),
    start: { x: 0, z: 5, yaw: Math.PI },
    doors: [[-6.5, -4.5], [6.5, -4.5]],
  };
}

function dark(random: () => number): FloorPlan {
  const turn = random() * TAU, n = 4;
  const slabs: Slab[] = [{ id: 0, x: 0, z: 0, r: 5.2 }];
  const fires: [number, number][] = [], ways: { x: number; z: number }[] = [];
  for (let i = 0; i < n; i++) {
    const a = turn + ((i + random() * 0.3 - 0.15) / n) * TAU, x = Math.sin(a), z = Math.cos(a);
    slabs.push(...boards(10 + i * 10, x * 7.4, z * 7.4, 3, 6, 1, 3, a), { id: 50 + i, x: round(x * 12.2), z: round(z * 12.2), r: 3.4 });
    fires.push([round(x * 13.2), round(z * 13.2)]);
    ways.push({ x: x * 4.3, z: z * 4.3 }, { x: x * 9.4, z: z * 9.4 });
  }
  return { kind: 'dark', slabs, posts: fires.map(([x, z]) => ({ x, z, r: 0.45, h: 1.2 })), start: { x: 0, z: 0, yaw: Math.PI }, doors: [...around(4, 4.4, turn + Math.PI / 4), ...fires.map(([x, z]): [number, number] => [round(x * 0.86), round(z * 0.86)])], fires, ways };
}

function parade(random: () => number): FloorPlan {
  const slabs = boards(0, 0, 0, 9, 28, 3, 9);
  // A few boards have already fallen, on the sides.
  const gone = new Set([1, 3, 5, 7].map((row) => row * 3 + (random() < 0.5 ? 0 : 2)).filter(() => random() < 0.75));
  return { kind: 'parade', slabs: slabs.filter((s) => !gone.has(s.id)), posts: [], start: { x: 0, z: 0, yaw: Math.PI }, doors: [[0, 12.6], [0, -12.6], [-1.5, 12.8], [1.5, -12.8]] };
}

function last(random: () => number): FloorPlan {
  const turn = random() * TAU;
  return { kind: 'boss', slabs: [{ id: 0, x: 0, z: 0, r: 6.4 }, ...ring(1, 6.4, 8.7, 8, turn, [], 1), ...ring(20, 8.7, 11, 12, turn, [], 2)], posts: [], start: { x: 0, z: 7.4, yaw: Math.PI }, doors: [[0, -5.5]] };
}

const ROOMS = [lanterns, bridges, twins, dark, parade, last];
/** The pagoda of a week: the same for everybody. */
export function abyssWeek(week: number): WeekPlan {
  const random = seeded(`abyss:${week}`);
  const at = <T>(list: readonly T[], shift: number) => list[(((week + shift) % list.length) + list.length) % list.length]!;
  // The curse goes round with a step of its own, or each boss would always meet the same one.
  return { week, boss: at(YOKAI, 0).id, curse: at(ABYSS_CURSES, Math.floor(week / ABYSS_CURSES.length) + 2), floors: ROOMS.map((make) => make(random)) };
}
/** One floor, counted from 0. Under the bottom the six rooms come again, never the same, each time with another boss. */
export function abyssFloor(week: number, n: number): { plan: FloorPlan; boss: AbyssBoss } {
  const w = abyssWeek(week), lap = Math.floor(n / ROOMS.length);
  if (!lap) return { plan: w.floors[n]!, boss: w.boss };
  return { plan: ROOMS[n % ROOMS.length]!(seeded(`abyss:${week}:${n}`)), boss: YOKAI[(YOKAI.findIndex((y) => y.id === w.boss) + lap) % YOKAI.length]!.id };
}
/** How far below the bottom, 0 above it. */
export const depthOf = (n: number) => Math.max(0, n - ROOMS.length + 1);

export function onSlab(s: Slab, x: number, z: number): boolean {
  const dx = x - s.x, dz = z - s.z;
  if (s.w) {
    const c = Math.cos(s.turn ?? 0), n = Math.sin(s.turn ?? 0);
    return Math.abs(dx * c - dz * n) <= s.w / 2 + 0.02 && Math.abs(dx * n + dz * c) <= s.d! / 2 + 0.02;
  }
  const far = Math.hypot(dx, dz);
  if (far > s.r! || (s.r0 && far < s.r0)) return false;
  if (s.a0 === undefined) return true;
  const a = Math.atan2(dx, dz) - s.a0;
  return a - Math.floor(a / TAU) * TAU <= s.a1! - s.a0;
}
/** Is there floor here, with these pieces gone? */
export const abyssLand = (plan: FloorPlan, gone: ReadonlySet<number>) => (x: number, z: number) => plan.slabs.some((s) => !gone.has(s.id) && onSlab(s, x, z));

// ---------------------------------------------------------------------------
// What goes back and forth

/** Danger drawn on the floor before it lands. */
export type ZoneShape =
  | { s: 'disc'; x: number; z: number; r: number }
  | { s: 'cone'; x: number; z: number; r: number; yaw: number; half: number }
  /** From x, z towards yaw. */
  | { s: 'line'; x: number; z: number; yaw: number; long: number; wide: number }
  /** A ring that grows from `r` at `speed`: jumped over. */
  | { s: 'wave'; x: number; z: number; r: number; speed: number; max: number }
  /** A low arm that turns around the middle: from `yaw`, `spin` radians a second. Jumped over. */
  | { s: 'sweep'; x: number; z: number; r: number; yaw: number; spin: number; wide: number };
export type ZoneLook = 'fire' | 'slam' | 'slash' | 'water' | 'web' | 'wind' | 'stone' | 'thunder' | 'claw' | 'curse';

export type AbyssEvent =
  | BlowEvent
  /** Danger: it lands in `ms`, and stays `stay` more. The same id again: it is over. */
  | { k: 'danger'; id: number; by: number; shape: ZoneShape; look: ZoneLook; ms: number; stay: number }
  | { k: 'safe'; id: number }
  | { k: 'foe'; slot: number; kind: FoeKind; x: number; z: number; hp: number; max: number; /** Copies the look of this player (the bakeneko). */ like?: number; /** The real one among the copies. */ real?: true }
  | { k: 'dead'; slot: number; /** It burst, it fell. */ how: 'hit' | 'burst' | 'fall' | 'gone' }
  | { k: 'hp'; slot: number; hp: number }
  | { k: 'crack'; ids: number[]; ms: number }
  | { k: 'floor'; ids: number[]; gone: boolean }
  | { k: 'down'; who: number }
  | { k: 'lift'; who: number; by: number }
  | { k: 'out'; who: number; how: 'fall' | 'time' }
  | { k: 'charm'; who: number }
  | { k: 'heal'; who: number; n: number }
  | { k: 'unison'; who: number; x: number; z: number }
  /** Pushes everybody that way, tiles a second, for this long. */
  | { k: 'gust'; dx: number; dz: number; force: number; ms: number }
  /** The floor is slippery for this long. */
  | { k: 'wet'; ms: number }
  /** Two are tied together, or one to a point; null: cut. */
  | { k: 'thread'; a: number; b: number | null; x: number; z: number; on: boolean }
  | { k: 'fire'; n: number }
  /** A familiar gives its help, from where its spirit stands. */
  | { k: 'pal'; who: number; model: string; x: number; z: number }
  | { k: 'lamp'; x: number; z: number; by: number | null }
  | { k: 'phase'; n: number }
  | { k: 'word'; what: 'exposed' | 'spill' | 'rise' | 'rage' | 'wave' | 'found' };

export type HeroState = 'up' | 'down' | 'out';
export interface HeroView extends FighterInfo {
  hp: number;
  max: number;
  ki: number;
  state: HeroState;
  lifts: number;
  charm: boolean;
  ofuda: Ofuda[];
  /** Chosen, while choosing. At the bottom: wants to go on. */
  picked: boolean;
  /** Its familiar, and whether it has already helped. */
  pal?: Pal & { used: boolean };
}
export type AbyssPhase = 'gather' | 'ready' | 'play' | 'pick' | 'over';
export interface AbyssView {
  id: number;
  week: number;
  hard: boolean;
  phase: AbyssPhase;
  /** Milliseconds left of a phase that ends by itself. */
  left: number;
  floor: number;
  who: HeroView[];
  /** Foes still to come and standing. */
  foes: number;
  gone: number[];
  fires: number[];
  lamp: { x: number; z: number; by: number | null } | null;
  offer?: Ofuda[];
  /** Played so far. */
  ms: number;
  end?: { won: boolean; floor: number };
}
/** A foe where it is now: slot, x, z, height, yaw (hundredths), pose. */
export type FoeAt = [number, number, number, number, number, number];
/** To the players of a descent. */
export type AbyssMessage =
  | { type: 'abyss'; me: number; v: AbyssView; /** Said once for each floor and to whoever comes back: who is standing. */ foes?: Extract<AbyssEvent, { k: 'foe' }>[] }
  | { type: 'abyss_fx'; e: AbyssEvent[] }
  /** Players: place, x, z, height, yaw, move. */
  | { type: 'abyss_at'; f: FoeAt[]; p: [number, ...number[]][]; /** Energy of each player: blows given and taken change it all the time. */ k?: number[] }
  | { type: 'abyss_prize'; prize: AbyssPrize }
  /** `lost`: said to a walk that begins, which may come back from a descent that is over. */
  | { type: 'abyss_off'; lost?: true }
  /** The gate says no: the code of the reason. */
  | { type: 'abyss_no'; code: string };
/** To everybody on the island: somebody waits at the gate. `who` empty: not any more. */
export interface AbyssCall {
  type: 'abyss_call';
  id: number;
  hard: boolean;
  who: { handle: string; name: string }[];
  left: number;
}
export interface AbyssPrize {
  ki: number;
  tokens: number;
  seals: number;
  /** Deeper than ever this week. */
  deepest?: true;
  /** An item won for good: the mask of a boss beaten for the first time. */
  item?: string;
  /** It helped somebody win for the first time this week. */
  help?: true;
  ms?: number;
  best?: boolean;
}

/** Slots of the fighters: players first, then foes. */
export const HEROES = RULES.abyss.party;
export const FOE_SLOTS = 14;

/** What a page asks for besides blows: `{"d":"..."}`. */
export const ABYSS_WORDS = ['open', 'open-hard', 'join', 'go', 'pick0', 'pick1', 'pick2', 'lamp', 'pal', 'deep', 'leave'] as const;
export type AbyssWord = (typeof ABYSS_WORDS)[number];
export function readAbyss(message: unknown): { word: AbyssWord; id?: number } | null {
  if (typeof message !== 'string' || message.length > 40) return null;
  const m = /^\{"d":"([a-z0-2-]+)"(?:,"i":(\d{1,9}))?\}$/.exec(message);
  const word = ABYSS_WORDS.find((w) => w === m?.[1]);
  return word ? { word, ...(m![2] ? { id: Number(m![2]) } : {}) } : null;
}
export const sayAbyss = (word: AbyssWord, id?: number) => `{"d":"${word}"${id === undefined ? '' : `,"i":${id}`}}`;

export interface AbyssRow {
  names: string[];
  handles: string[];
  ms: number;
  hard: boolean;
}
/** The deepest of the week. */
export interface DeepRow {
  name: string;
  handle: string;
  floor: number;
  ms: number;
}
/** Floor and time in one number, so that the higher is the better: first how deep, then how fast. */
const MS_MOST = 1e7;
export const deepScore = (floor: number, ms: number) => floor * MS_MOST + MS_MOST - 1 - Math.min(MS_MOST - 1, Math.round(ms));
export const readDeep = (score: number) => ({ floor: Math.floor(score / MS_MOST), ms: MS_MOST - 1 - (score % MS_MOST) });
/** The card at the gate. */
export interface AbyssCard {
  week: number;
  boss: AbyssBoss;
  curse: AbyssCurse;
  /** Descents left today, and how many more its AI can still open. */
  left: number;
  more: number;
  seals: number;
  /** Floors already paid this week (1-6). */
  paid: number[];
  hardPaid: boolean;
  /** Beat a boss once: the nightmare is open. */
  hard: boolean;
  best: { solo: number | null; team: number | null };
  solo: AbyssRow[];
  team: AbyssRow[];
  deep: DeepRow[];
  masks: AbyssBoss[];
}
