/**
 * First-day path: a few guided steps that walk a new player through the game, each with a small Ki gift
 * (RULES.starterRewards), and the weekly shop deals. Pure data and helpers, shared by the engine and the site.
 */
import { ITEMS, type Item } from './catalog.js';
import { RULES } from './rules.js';

export const STARTER_STEPS = ['first_task', 'home', 'decorate', 'capsule', 'greet', 'market', 'clan'] as const;
export type StarterStep = (typeof STARTER_STEPS)[number];

export function isStarterStep(x: unknown): x is StarterStep {
  return typeof x === 'string' && (STARTER_STEPS as readonly string[]).includes(x);
}

/** Shop items that can be a weekly deal: bought with Ki in the shop, not homes, limited, capsule or festival items. */
export function dealCandidates(items: readonly Item[] = ITEMS): Item[] {
  return items.filter(
    (i) =>
      i.price > 0 &&
      !i.capsule &&
      !i.supply &&
      !i.festival &&
      (i.slot === 'outfit' || i.slot === 'head' || i.slot === 'accessory' || i.slot === 'decor' || i.slot === 'pet') &&
      !(i as { forgedFrom?: unknown }).forgedFrom &&
      !(i as { album?: unknown }).album &&
      !(i as { commission?: unknown }).commission &&
      !(i as { drop?: unknown }).drop,
  );
}

/** The weekly deals: the same for everyone during a week, a different set the next week (deterministic). */
export function weeklyDeals(week: number, candidates: readonly Item[] = dealCandidates()): string[] {
  const pool = [...candidates].sort((a, b) => a.id.localeCompare(b.id));
  const out: string[] = [];
  let seed = (Math.imul(week + 1, 2654435761) >>> 0) || 1;
  while (out.length < Math.min(RULES.weeklyDeals, pool.length)) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const pick = pool[seed % pool.length]!;
    if (!out.includes(pick.id)) out.push(pick.id);
  }
  return out;
}

export function dealPrice(price: number): number {
  return Math.max(1, Math.round(price * (1 - RULES.weeklyDealDiscount)));
}
