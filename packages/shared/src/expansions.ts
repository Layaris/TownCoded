/**
 * Expansion packs. Every piece of content (items, works, badges, yokai...) can
 * belong to an expansion; it stays hidden until the expansion's release time.
 * Adding an expansion = adding content with `expansion: '<id>'` plus an entry
 * here. The engine never needs to change. See docs/EXPANSIONS.md.
 */
export interface Expansion {
  id: string;
  name: { en: string; it: string };
  summary: { en: string; it: string };
  /** UTC milliseconds. 0 = available from the start. */
  releaseAt: number;
}

export const EXPANSIONS: readonly Expansion[] = [
  {
    id: 'genesis',
    name: { en: 'Genesis', it: 'Genesi' },
    summary: { en: 'The first sky isles: homes, works, raids, market.', it: 'Le prime isole: case, opere, raid, mercato.' },
    releaseAt: 0,
  },
  {
    id: 'matsuri',
    name: { en: 'Matsuri', it: 'Matsuri' },
    summary: { en: 'Festivals, capsule toys, clans, badges and endless growth.', it: 'Festival, capsule, clan, medaglie e crescita infinita.' },
    releaseAt: 0,
  },
];

const BY_ID = new Map(EXPANSIONS.map((e) => [e.id, e]));

/** True when content of this expansion is available at `now`. Unknown ids stay hidden. */
export function isReleased(expansion: string | undefined, now: number): boolean {
  if (!expansion) return true;
  const e = BY_ID.get(expansion);
  return !!e && e.releaseAt <= now;
}
