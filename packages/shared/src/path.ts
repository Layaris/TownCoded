import { ITEMS, type Item } from './catalog.js';
import { GENESIS_MS, RULES, type SeasonTheme } from './rules.js';

/**
 * The season path: a prize every few active days, only by playing (never real money, no paid tier, no penalty for the
 * days missed). The numbers are in RULES.path; three prizes of each path are items of that season, which come back
 * every year with it. Pure data and helpers, shared by the engine and the site.
 */
export interface PathPrize {
  ki?: number;
  tokens?: number;
  capsules?: number;
  item?: string;
}
export interface PathView {
  season: number;
  theme: SeasonTheme;
  /** When the season ends: what is ready and not collected is then given by itself. */
  endsAt: number;
  /** Active days so far, and whether today is already one of them. */
  days: number;
  today: boolean;
  steps: { step: number; at: number; prize: PathPrize; state: 'taken' | 'ready' | 'ahead' }[];
}

/** The three items of a season, in the order they are met on the path. */
export const pathItems = (theme: SeasonTheme): Item[] => ITEMS.filter((i) => i.path === theme);

/** Every prize of the path of this season, first step first. */
export function pathPrizes(theme: SeasonTheme): PathPrize[] {
  const items = pathItems(theme);
  let n = 0;
  return RULES.path.prizes.map((p): PathPrize => ('item' in p ? { item: items[n++]!.id } : { ...p }));
}

export const PATH_STEPS = RULES.path.prizes.length;
/** Active days a step needs (steps are counted from 1). */
export const pathStepDays = (step: number): number => step * RULES.path.every;
export const PATH_DAYS = pathStepDays(PATH_STEPS);

/** From when to when a season runs. */
export function seasonSpan(season: number): { from: number; to: number } {
  const ms = RULES.seasonDays * 86_400_000;
  return { from: GENESIS_MS + (season - 1) * ms, to: GENESIS_MS + season * ms };
}

