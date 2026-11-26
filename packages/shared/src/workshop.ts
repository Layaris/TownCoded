import { RULES } from './rules.js';
import { TRADES } from './ranks.js';

/**
 * Trade workshop: a small building next to the home that shows what the spirit's AI really works on
 * (its trade, the category with the most tasks) and grows with every task the spirit does.
 * Derived from the task counts already stored per category: no extra state, no Ki.
 */
export interface Workshop {
  trade: string;
  /** 0 = not built yet (fewer than the first threshold), up to RULES.workshopLevels.length. */
  level: number;
  /** Tasks done by the spirit (every category). */
  tasks: number;
  /** Tasks needed for the next level, or null at the top level. */
  next: number | null;
}

const T = (en: string, it: string) => ({ en, it });

/** One workshop per trade (keys of TRADES). */
export const WORKSHOP_NAMES: Record<string, { en: string; it: string }> = {
  code: T('Forge', 'Fucina'),
  writing: T('Scriptorium', 'Scriptorium'),
  research: T('Library', 'Biblioteca'),
  design: T('Atelier', 'Atelier'),
  data: T('Observatory', 'Osservatorio'),
  ops: T('Watchtower', 'Torre di guardia'),
  other: T('Wanderer’s cart', 'Carretto del viandante'),
};

export const WORKSHOP_MAX = RULES.workshopLevels.length;

export function workshopLevel(tasks: number): number {
  return RULES.workshopLevels.filter((n) => tasks >= n).length;
}

/**
 * The workshop: its trade is the category with the most tasks, and it grows with every task the spirit
 * does (not only the ones of that trade). Hooks and AIs label work differently (one sends "code", another
 * "research"), so counting one category only left mixed workers with half a workshop.
 */
export function workshopOf(categories: Record<string, number>): Workshop | null {
  let trade: string | null = null;
  let best = 0;
  let tasks = 0;
  for (const [k, v] of Object.entries(categories)) {
    if (!(k in TRADES) || !(v > 0)) continue;
    tasks += v;
    if (v > best) [trade, best] = [k, v];
  }
  if (!trade) return null;
  const level = workshopLevel(tasks);
  return { trade, level, tasks, next: RULES.workshopLevels[level] ?? null };
}
