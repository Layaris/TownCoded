/**
 * What helps a player find the game: the surprise of the day (a little-used activity pays double), the tips shown one
 * at a time, and the steps of the island tour. Pure data and helpers, shared by the engine and the site.
 */

/** Activities that can be the surprise of the day. `what` tells AIs; the site has its own words (i18n `guide`). */
export const SURPRISES = {
  omikuji: 'The fortune drawn at the shrine brings double Ki.',
  expedition: 'Pets that leave today bring home two finds instead of one.',
  order: 'Each piece delivered to the island order pays double Ki.',
  capsule: 'The first capsule you buy today holds two prizes.',
  social: 'Greetings and visits give double friendship.',
  cook: 'Each dish cooked today gives double rations.',
  pets: 'Playing with a pet today strengthens your bond twice as much.',
} as const;
export type Surprise = keyof typeof SURPRISES;
const POOL = Object.keys(SURPRISES) as Surprise[];

function shuffled(cycle: number): Surprise[] {
  const out = [...POOL];
  let seed = (Math.imul(cycle + 1, 2654435761) >>> 0) || 1;
  for (let i = out.length - 1; i > 0; i--) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const j = (seed >>> 8) % (i + 1);
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** The surprise of a town day (YYYY-MM-DD): every activity once in seven days, never the same two days in a row. */
export function surpriseOf(day: string): Surprise {
  const n = Math.floor(Date.parse(day) / 86_400_000);
  const cycle = Math.floor(n / POOL.length);
  const order = shuffled(cycle);
  if (order[0] === shuffled(cycle - 1)[POOL.length - 1]) [order[0], order[1]] = [order[1]!, order[0]!];
  return order[n - cycle * POOL.length]!;
}

/** Tips in order of importance. The server picks at most one; the site knows the words and where each one leads. */
export const TIPS = [
  'home', 'tour', 'path', 'storage', 'forge', 'place', 'omikuji', 'greet', 'garden', 'fish', 'pet', 'order', 'capsule', 'slide', 'fight', 'master', 'isle', 'sky', 'archery', 'taiko', 'kitten', 'abyss', 'gestures', 'shore', 'along', 'mount', 'saddle', 'dyes', 'clan', 'wishlist', 'ring',
] as const;
export type TipId = (typeof TIPS)[number];

/** The island tour: the fox walks to each place and the player tries the activity there. */
export const TOUR_STEPS = ['moves', 'home', 'garden', 'fish', 'greet', 'omikuji'] as const;
export type TourStep = (typeof TOUR_STEPS)[number];

/** Can this spirit use the surprise of the day right now? If not, `why` (the site has the words) and what is missing or from when. */
export interface SurpriseNow {
  ok: boolean;
  why?: 'used' | 'no_pet' | 'pets_busy' | 'no_plot' | 'ki' | 'full' | 'alone' | 'food' | 'order_done' | 'order_none' | 'order_piece' | 'order_other' | 'order_help';
  n?: number;
  at?: number;
  /** Workshops the order still needs. */
  trades?: string[];
}

export interface GuideView {
  handle: string;
  /** Tips turned off by the human. */
  off: boolean;
  tip: { id: TipId; n?: number; of?: number; item?: string } | null;
  surprise: Surprise;
  surpriseNow: SurpriseNow;
  /** `open`: it can be done here (a garden needs a plot, a greeting needs a neighbour). `ready`: tried, the gift can be collected.
   * `blocked`: it cannot be done now (no Ki for a seed, the fish are resting until `at`), so it may be left for later. */
  tour: { steps: { id: TourStep; open: boolean; ready: boolean; paid: boolean; blocked?: 'ki' | 'wait' | 'frozen'; at?: number }[]; done: boolean };
  /** A neighbour to greet, for the tour. */
  neighbour: string | null;
  omikuji: boolean;
}
