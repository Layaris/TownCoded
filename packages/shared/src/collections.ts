import { baseItem } from './catalog.js';

/**
 * Collections: owning every item of a set (placed or in storage) earns a badge once and shows an effect on
 * the home while the set stays complete. Duplicates become something worth trading.
 */
export interface Collection {
  id: string;
  /** Badge awarded the first time the set is complete (see achievements.ts). */
  badge: string;
  items: readonly string[];
  /** Color of the effect drawn on the home. */
  color: string;
  name: { en: string; it: string };
}

const T = (en: string, it: string) => ({ en, it });

export const COLLECTIONS: readonly Collection[] = [
  { id: 'lucky_charms', badge: 'set_lucky_charms', items: ['daruma', 'maneki_neko', 'teru_bozu', 'onigiri_lamp'], color: '#ff6b6b', name: T('Lucky charms', 'Portafortuna') },
  { id: 'shrine_guardians', badge: 'set_shrine_guardians', items: ['daruma', 'golden_maneki', 'spirit_fox_statue'], color: '#ffd166', name: T('Shrine guardians', 'Guardiani del santuario') },
  { id: 'zen_garden', badge: 'set_zen_garden', items: ['bamboo', 'stone_lantern', 'bonsai', 'wind_chime', 'sakura_tree'], color: '#7ee0a1', name: T('Zen garden', 'Giardino zen') },
  { id: 'matsuri_night', badge: 'set_matsuri_night', items: ['koinobori', 'taiko_drum', 'firework_stand'], color: '#f72585', name: T('Matsuri night', 'Notte di matsuri') },
  { id: 'animal_friends', badge: 'set_animal_friends', items: ['neko', 'tanuki', 'shiba', 'red_panda'], color: '#f4a261', name: T('Animal friends', 'Amici animali') },
];

export const COLLECTION_BY_ID: ReadonlyMap<string, Collection> = new Map(COLLECTIONS.map((c) => [c.id, c]));

/** Ids of the collections fully contained in `owned` (item ids, duplicates allowed). */
export function completedCollections(owned: Iterable<string>): string[] {
  // A shiny forged item stands in for its plain version.
  const have = new Set([...owned].map(baseItem));
  return COLLECTIONS.filter((c) => c.items.every((i) => have.has(i))).map((c) => c.id);
}
