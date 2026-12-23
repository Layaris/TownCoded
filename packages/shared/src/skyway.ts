import { quietBank } from './angling.js';
import { RULES } from './rules.js';
import { ISLAND_SOLIDS } from './stroll.js';
import { ABYSS_GATE, polar, seeded, treeSpots } from './ground.js';

/**
 * The sky over an island: mushrooms that throw a walking spirit up, winds that carry it over the roofs, and the sky
 * course, platforms that climb around the great tree up to a bell. Pure functions of the island and of the week, so the
 * page draws the same places the server checks.
 */

export interface Spot {
  x: number;
  z: number;
}
const cut = (n: number) => Math.round(n * 100) / 100;
const apart = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);

/** Lamps of the square, and places where something opens: nothing may spring up there. */
const POSTS = Array.from({ length: 8 }, (_, i) => ({ ...polar(i * 45 + 22.5, 6.8), r: 0.35 }));
const BANK = { x: Math.sin(0.57) * 16.4 - 1.6, z: Math.cos(0.57) * 16.4 + 0.9, r: 1.7 };
const STANDING = [...ISLAND_SOLIDS, ...POSTS, BANK];
/** The vegetable bed of each plot and the path to its door: no mushroom grows there. */
const YARDS = Array.from({ length: RULES.plotsPerIsland }, (_, i) => (i * 360) / RULES.plotsPerIsland + 15).flatMap((deg) => [
  { ...polar(deg + 8.7, 9.94), r: 0.9 },
  { ...polar(deg, 8.6), r: 0.6 },
]);

/** How much free grass there is around a point. */
function room(at: Spot, trees: Spot[]): number {
  return Math.min(...STANDING.map((s) => apart(s, at) - s.r), ...trees.map((t) => apart(t, at) - 0.4));
}
/** Degrees between two homes: wide enough to stand there. */
const LANES = Array.from({ length: 12 }, (_, i) => i * 30);

export interface Wind {
  /** Where it starts and where it goes, in degrees around the island. */
  from: number;
  turn: number;
  r: number;
}

const smooth = (x: number) => {
  const k = Math.min(1, Math.max(0, x));
  return k * k * (3 - 2 * k);
};
/** Where the wind carries, from 0 (its mouth) to 1 (the ground on the other side). */
export function windPoint(w: Wind, k: number): { x: number; y: number; z: number } {
  // Up and out over the shore first, then around, then down again.
  const out = smooth(Math.min(k, 1 - k) / 0.24);
  const at = polar(w.from + w.turn * smooth(k * 1.06 - 0.03), w.r + (RULES.sky.wind.reach - w.r) * out);
  return { x: at.x, y: 0.35 + (RULES.sky.wind.high - 0.35) * out, z: at.z };
}

export function windsOf(island: number): Wind[] {
  const random = seeded(`winds-${island}`);
  const trees = treeSpots(`isle-${island}`);
  const r = 13.3;
  const free = LANES.filter((deg) => room(polar(deg, r), trees) > 0.55);
  // Whoever walks from the square to the gate of the pagoda must get there: no wind takes them away in front of it.
  const open = free.filter((deg) => apart(ABYSS_GATE, polar(deg, r)) > 4.5);
  const winds: Wind[] = [];
  const bank = quietBank(island);
  const quiet = (deg: number) => bank.every((q) => apart(q, polar(deg, r)) > q.r);
  const used: number[] = [];
  const far = (a: number, b: number) => Math.abs(((((a - b) % 360) + 540) % 360) - 180);
  // Neither the way up nor the way down goes through the leaves of a tree.
  const low = Array.from({ length: 26 }, (_, i) => (i < 13 ? i : 88 + i - 13) / 100);
  const clear = (w: Wind) => low.map((k) => windPoint(w, k)).every((p) => p.y > 3.6 || trees.every((t) => apart(t, p) > 0.75));
  // Two mouths and two landings, all well apart; a tight island takes what there is.
  for (const gap of [50, 25, 1])
    for (let i = 0; i < 60 && winds.length < RULES.sky.winds; i++) {
      const from = open[Math.floor(random() * open.length)];
      if (from == null) return winds;
      const turn = (random() < 0.5 ? 1 : -1) * (random() < 0.5 ? 150 : 180);
      const to = (((from + turn) % 360) + 360) % 360;
      if (!quiet(from) || !clear({ from, turn, r }) || !free.includes(to) || used.some((u) => far(u, from) < gap || far(u, to) < gap)) continue;
      used.push(from, to);
      winds.push({ from, turn, r });
    }
  return winds;
}

export function springsOf(island: number): Spot[] {
  const random = seeded(`springs-${island}`);
  const trees = treeSpots(`isle-${island}`);
  const mouths = windsOf(island).flatMap((w) => [polar(w.from, w.r), polar(w.from + w.turn, w.r)]);
  const bank = quietBank(island);
  const out: Spot[] = [];
  const spots = (radii: number[], turns: number[]) =>
    radii.flatMap((r) => LANES.flatMap((deg) => turns.map((more) => ({ deg: deg + more, r, k: random() })))).sort((a, b) => a.k - b.k);
  const all = spots([8.7, 12.9, 13.7, 14.6], [-5, 0, 5]);
  const { r } = RULES.sky.spring;
  const grow = (list: typeof all, gap: number) => {
    for (const c of list) {
      if (out.length >= RULES.sky.springs) break;
      const { x, z } = polar(c.deg, c.r);
      const at = { x: cut(x), z: cut(z) };
      if (room(at, trees) < r + 0.25 || bank.some((q) => apart(q, at) < q.r) || YARDS.some((y) => apart(y, at) < y.r + r) || mouths.some((m) => apart(m, at) < 3.2) || out.some((o) => apart(o, at) < gap)) continue;
      out.push(at);
    }
  };
  for (const gap of [9, 6, 3.5]) grow(all, gap);
  // A tight island: look between the usual places too.
  if (out.length < RULES.sky.springs) grow(spots([7.9, 8.3, 9.1, 12.5, 13.3, 14.1, 15], [-10, -7, -2, 2, 7, 10]), 3.5);
  return out;
}

// ---------------------------------------------------------------------------
// The sky course

export type StepKind = 'stone' | 'small' | 'swing' | 'crumble' | 'spring' | 'top';
export interface Step {
  kind: StepKind;
  x: number;
  y: number;
  z: number;
  r: number;
  /** A lantern stands here: a fall comes back to it. */
  lantern?: boolean;
  /** For the ones that swing: start of the swing, 0 to 1. */
  phase?: number;
}

const WIDE: Record<StepKind, number> = { stone: 0.95, small: 0.68, swing: 0.9, crumble: 0.85, spring: 0.85, top: 2.5 };
/**
 * What may stand between two lanterns, harder and harder. A mushroom never comes right before a lantern (it could throw
 * past it) nor before a step that swings.
 */
const LEGS: StepKind[][][] = [
  [['stone', 'small', 'stone'], ['small', 'stone', 'stone'], ['stone', 'stone', 'small']],
  [['swing', 'spring', 'small'], ['spring', 'small', 'swing']],
  [['crumble', 'small', 'swing'], ['swing', 'crumble', 'small'], ['small', 'swing', 'crumble']],
  [['swing', 'spring', 'crumble'], ['spring', 'crumble', 'swing']],
  [['small', 'crumble', 'small'], ['crumble', 'small', 'small'], ['small', 'small', 'crumble']],
];

/** Every spirit of the town climbs the same course in the same week; islands have their own. */
export function climbCourse(week: number, island: number): Step[] {
  const { steps, lanterns } = RULES.sky;
  const random = seeded(`climb-${island}-${week}`);
  const kinds: StepKind[] = ['stone'];
  for (const ways of LEGS) kinds.push(...ways[Math.floor(random() * ways.length)]!, 'stone');
  kinds.length = steps;
  const side = random() < 0.5 ? 1 : -1;
  const springs = springsOf(island);
  const rise = kinds.map(() => 0.86 + random() * 0.12);
  const stride = kinds.map(() => 2.45 + random() * 0.3);
  const wave = random() * 6;
  const lay = (from: number): Step[] => {
    const out: Step[] = [];
    let deg = from, y = 0.92;
    for (let i = 0; i < steps; i++) {
      const last = out.at(-1);
      const kind = kinds[i]!;
      // The last ones come in over the leaves of the great tree.
      const r = i >= steps - 3 ? [6.5, 5.5, 4.4][i - steps + 3]! : 7.5 + Math.sin(i * 0.9 + wave) * 0.45;
      if (last) {
        y += last.kind === 'spring' ? 2.9 : rise[i]!;
        const far = stride[i]! + (last.kind === 'spring' ? 0.5 : 0) - (kind === 'small' ? 0.1 : 0);
        const before = Math.hypot(last.x, last.z);
        // The turn that puts it `far` away from the one before.
        const c = (before * before + r * r - far * far) / (2 * before * r);
        deg += (side * Math.acos(Math.min(1, Math.max(-1, c))) * 180) / Math.PI;
      }
      const at = polar(deg, r);
      out.push({ kind, x: cut(at.x), y: cut(y), z: cut(at.z), r: i ? (lanterns.includes(i) ? 1.15 : WIDE[kind]) : 1.35, ...(lanterns.includes(i) ? { lantern: true } : {}), ...(kind === 'swing' ? { phase: cut(random()) } : {}) });
    }
    out.push({ kind: 'top', x: 0, y: cut(y + 0.9), z: 0, r: WIDE.top });
    return out;
  };
  // The first steps are low: they keep clear of the fair, the well, the lamps and the mushrooms.
  const start = Math.floor(random() * 72);
  let best: Step[] | null = null, most = -Infinity;
  for (let i = 0; i < 72; i++) {
    const course = lay(((start + i) % 72) * 5);
    const low = Math.min(...course.filter((s) => s.y < 3.2).flatMap((s) => [...STANDING.map((o) => apart(o, s) - o.r - s.r), ...springs.map((o) => apart(o, s) - 1.1 - s.r)]));
    if (low > 0.15) return course;
    if (low > most) [best, most] = [course, low];
  }
  return best!;
}

/** Where a step is at this moment: the ones that swing go in and out, the same for everybody. */
export function stepAt(s: Step, now: number): Spot {
  if (s.kind !== 'swing') return s;
  const { far, ms } = RULES.sky.swing;
  const long = Math.hypot(s.x, s.z) || 1;
  const k = (Math.sin(((now % ms) / ms + (s.phase ?? 0)) * Math.PI * 2) * far) / long;
  return { x: s.x * (1 + k), z: s.z * (1 + k) };
}

/** The week of the town (Monday to Sunday, Rome time): the same number the server uses. */
export function townWeek(now: number): number {
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome' }).format(now);
  return Math.floor((Date.parse(day) / 86_400_000 + 3) / 7) - 1;
}

export interface ClimbRow {
  handle: string;
  name: string;
  ms: number;
}
export interface ClimbView {
  week: number;
  island: number;
  board: ClimbRow[];
  me: ClimbRow | null;
  /** Tokens still to be won this week: what the best medal gives, less what was paid. */
  tokens: { paid: number; all: number };
  /** Has rung the bell at least once, any week. */
  ever: boolean;
}
export interface ClimbResult extends ClimbView {
  best: boolean;
  medal: Medal;
  got: number;
  /** Tokens of the medal that did not fit in the cap of the day: the next climb of the week pays them. */
  later: number;
  /** The trophy, the first time ever. */
  trophy: string | null;
}
export type Medal = 'finish' | 'silver' | 'gold';
export const medalOf = (ms: number): Medal => (ms <= RULES.sky.goldMs ? 'gold' : ms <= RULES.sky.silverMs ? 'silver' : 'finish');
/** Tokens of a medal, with those of the lesser ones. */
export function medalTokens(m: Medal): number {
  const { finish, silver, gold } = RULES.sky.tokens;
  return finish + (m === 'finish' ? 0 : silver) + (m === 'gold' ? gold : 0);
}

/** The way climbed, one point every `sampleMs`: tenths of a tile, two letters a number, so that eight minutes fit in a request. */
const SHIFT = 648;
export const packPoint = (x: number, y: number, z: number) =>
  [x, y, z].map((n) => (Math.min(1295, Math.max(0, Math.round(n * 10) + SHIFT))).toString(36).padStart(2, '0')).join('');

/** A climb is accepted only if it lasts what it says, moves like a spirit and passes every lantern in order up to the bell. */
export function validClimb(course: Step[], ms: unknown, trace: unknown): trace is string {
  const r = RULES.sky;
  if (typeof ms !== 'number' || !Number.isInteger(ms) || ms < r.minMs || ms > r.maxMs) return false;
  if (typeof trace !== 'string' || trace.length % 6 || !/^[0-9a-z]*$/.test(trace) || Math.abs(trace.length / 6 - ms / r.sampleMs) > 4) return false;
  const at = (i: number) => parseInt(trace.slice(i * 2, i * 2 + 2), 36) - SHIFT;
  const goals = course.filter((s) => s.lantern || s.kind === 'top');
  // Tenths of a tile between two samples, with room for a slow frame. A fall comes back to a lantern already passed.
  const t = r.sampleMs / 1000;
  const wide = RULES.stroll.speed * t * 10 * 1.7;
  const up = (Math.sqrt(34 * r.lift.held) * t - 8.5 * t * t) * 10 * 1.35;
  // On it, or just jumped from it: never below.
  const near = (s: Step, x: number, y: number, z: number, more: number) => Math.hypot(x - s.x * 10, z - s.z * 10) <= s.r * 10 + more && Math.abs(y - s.y * 10 - 6) <= 9;
  let back = course[0]!;
  let next = 0;
  for (let i = 0; i < trace.length / 2; i += 3) {
    const [x, y, z] = [at(i), at(i + 1), at(i + 2)];
    if (!i && !near(back, x, y, z, 12)) return false;
    if (i && (Math.hypot(x - at(i - 3), z - at(i - 1)) > wide || y - at(i - 2) > up) && !near(back, x, y, z, wide)) return false;
    while (next < goals.length && near(goals[next]!, x, y, z, 5)) back = goals[next++]!;
  }
  return next === goals.length;
}
