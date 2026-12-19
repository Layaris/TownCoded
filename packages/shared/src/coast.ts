import { RULES } from './rules.js';

export type Recipe = keyof typeof RULES.recipes;
export const HYBRIDS = ['dawn', 'jade', 'plum'] as const;
export type Hybrid = (typeof HYBRIDS)[number];

// Each cultivar has a family. Crosses are symmetric, even when the crops belong to the same family.
const family = new Map([
  ['daikon', 0], ['cabbage', 1], ['cucumber', 1], ['eggplant', 2],
  ['sweet_potato', 2], ['tomato', 0], ['corn', 0], ['strawberry', 2],
]);
export function cultivar(first: string, second: string): Hybrid | null {
  const a = family.get(first), b = family.get(second);
  return first !== second && a != null && b != null ? HYBRIDS[(a + b) % HYBRIDS.length]! : null;
}

export type Specimen = { grams: number; mm: number; caught: number }
export interface Larder {
  voyages?: import('./voyages.js').Voyages;
  records: Record<string, Specimen>;
  fish: number;
  portions: number;
  growing: { first: string; second: string; hybrid: Hybrid; readyAt: number } | null;
  hybrids: Partial<Record<Hybrid, number>>;
  varieties: Hybrid[];
  dishes: Partial<Record<Recipe, number>>;
}
export interface CoastView extends Larder {
  voyages: import('./voyages.js').VoyageView;
  net: { fish: number; owners: number; mine: number; complete: boolean };
  relics: { relic: import('./voyages.js').Relic; donor: string; at: number }[];
  museum: (Specimen & { species: string; first: string; discovered: number; best: string })[];
}

/** fish_last is a recharge cursor. Zero gives a single first cast, including paid skips. */
export function chargedCasts(cursor: number, now: number) {
  return cursor === 0 ? 1 : Math.max(0, Math.min(RULES.fishReserve, Math.floor((now - cursor) / (RULES.fishCooldownMinutes * 60_000))));
}
