import type { SeasonTheme } from './rules.js';
import { ITEMS } from './catalog.js';

/** When a fish bites: only in this season, only at night, only in the rain (all that are set must hold). */
export interface FishWhen {
  theme?: SeasonTheme;
  night?: boolean;
  rain?: boolean;
}

/** Album entries: what you can catch at the island edge and harvest from the garden. Cosmetic, for collecting. */
export interface AlbumEntry {
  id: string;
  icon: string;
  /** Fish: the catch tier it belongs to (index in RULES.fishTable). Crops: the weight of being harvested. */
  tier: number;
  name: { en: string; it: string };
  /** Fish only: it bites only then. */
  when?: FishWhen;
}

const E = (id: string, icon: string, tier: number, en: string, it: string, when?: FishWhen): AlbumEntry => ({ id, icon, tier, name: { en, it }, ...(when ? { when } : {}) });

export const FISH: readonly AlbumEntry[] = [
  E('ebi', '🦐', 0, 'River shrimp', 'Gamberetto di fiume'),
  E('medaka', '🐟', 0, 'Medaka', 'Medaka'),
  E('sawagani', '🦀', 0, 'Stream crab', 'Granchio di ruscello'),
  E('carp', '🐠', 1, 'Carp', 'Carpa'),
  E('namazu', '🐡', 1, 'Namazu catfish', 'Pesce gatto namazu'),
  E('yamame', '🐟', 1, 'Yamame trout', 'Trota yamame'),
  E('koi', '🎏', 2, 'Big koi', 'Grosso koi'),
  E('kame', '🐢', 2, 'Sky turtle', 'Tartaruga del cielo'),
  E('dragon_koi', '🐉', 3, 'Dragon koi', 'Koi drago'),
  // Seasonal, night and rain fish.
  E('wakasagi', '🐟', 0, 'Pond smelt', 'Eperlano', { theme: 'yuki' }),
  E('ayu', '🐟', 0, 'Sweetfish', 'Pesce dolce ayu', { theme: 'matsuri' }),
  E('kajika', '🐡', 1, 'Autumn sculpin', 'Scazzone d’autunno', { theme: 'momiji' }),
  E('iwana', '🐟', 1, 'Moonlight char', 'Salmerino del chiaro di luna', { night: true }),
  E('amago', '🐠', 1, 'Rain trout', 'Trota della pioggia', { rain: true }),
  E('sakura_masu', '🌸', 2, 'Cherry salmon', 'Salmone dei ciliegi', { theme: 'sakura' }),
  E('hotaru_ika', '🦑', 2, 'Firefly squid', 'Calamaro lucciola', { night: true }),
];

/** Fish that bite in this moment (always-there fish, plus the season's, the night's and the rain's). */
export function fishBiting(tier: number, now: { theme: SeasonTheme; night: boolean; rain: boolean }): AlbumEntry[] {
  return FISH.filter(
    (f) =>
      f.tier === tier &&
      (!f.when || ((f.when.theme == null || f.when.theme === now.theme) && (!f.when.night || now.night) && (!f.when.rain || now.rain))),
  );
}

export const CROPS: readonly AlbumEntry[] = [
  E('daikon', '🥕', 30, 'Daikon', 'Daikon'),
  E('cabbage', '🥬', 25, 'Napa cabbage', 'Cavolo cinese'),
  E('cucumber', '🥒', 20, 'Cucumber', 'Cetriolo'),
  E('eggplant', '🍆', 15, 'Eggplant', 'Melanzana'),
  E('sweet_potato', '🍠', 12, 'Sweet potato', 'Patata dolce'),
  E('tomato', '🍅', 10, 'Tomato', 'Pomodoro'),
  E('corn', '🌽', 8, 'Corn', 'Mais'),
  E('strawberry', '🍓', 3, 'Golden strawberry', 'Fragola d’oro'),
];

export const ALBUM_BY_ID: ReadonlyMap<string, AlbumEntry> = new Map([...FISH, ...CROPS].map((e) => [e.id, e]));

/** Level (0-based) reached with this many catches or harvests, given the thresholds. */
export function levelFor(total: number, thresholds: readonly number[]): number {
  let level = 0;
  for (let i = 0; i < thresholds.length; i++) if (total >= thresholds[i]!) level = i;
  return level;
}

export const RODS: readonly { icon: string; name: { en: string; it: string } }[] = [
  { icon: '🎋', name: { en: 'Bamboo rod', it: 'Canna di bambù' } },
  { icon: '🪵', name: { en: 'Cedar rod', it: 'Canna di cedro' } },
  { icon: '🏮', name: { en: 'Lacquered rod', it: 'Canna laccata' } },
  { icon: '🌙', name: { en: 'Silver rod', it: 'Canna d’argento' } },
  { icon: '🐉', name: { en: 'Dragon rod', it: 'Canna del drago' } },
  { icon: '🌊', name: { en: 'Tide rod', it: 'Canna delle maree' } },
  { icon: '⚡', name: { en: 'Thunder rod', it: 'Canna del tuono' } },
  { icon: '🌸', name: { en: 'Sakura rod', it: 'Canna di sakura' } },
  { icon: '🌟', name: { en: 'Star rod', it: 'Canna delle stelle' } },
  { icon: '👑', name: { en: 'Rod of the sea king', it: 'Canna del re del mare' } },
];

export const GARDENS: readonly { icon: string; name: { en: string; it: string } }[] = [
  { icon: '🌱', name: { en: 'Simple plot', it: 'Orto semplice' } },
  { icon: '🪴', name: { en: 'Tended garden', it: 'Orto curato' } },
  { icon: '🏡', name: { en: 'Greenhouse', it: 'Serra' } },
  { icon: '⛩', name: { en: 'Temple garden', it: 'Giardino del tempio' } },
  { icon: '✨', name: { en: 'Spirit garden', it: 'Orto degli spiriti' } },
  { icon: '🎋', name: { en: 'Bamboo terraces', it: 'Terrazze di bambù' } },
  { icon: '🌸', name: { en: 'Blossom orchard', it: 'Frutteto in fiore' } },
  { icon: '🍵', name: { en: 'Tea fields', it: 'Campi di tè' } },
  { icon: '🌙', name: { en: 'Moon garden', it: 'Orto della luna' } },
  { icon: '👑', name: { en: 'Garden of the gods', it: 'Orto degli dei' } },
];

/**
 * Album pages. Fish and crops are caught and harvested; decorations and pets count once owned (any time since
 * the page opened). A completed page gives its badge, its prize decoration (Item.album) and RULES.albumReward Ki.
 * Limited editions and festival items are left out so every page can be completed.
 */
export interface AlbumPage {
  id: 'fish' | 'crops' | 'decor' | 'pets';
  icon: string;
  badge: string;
  prize: string;
  /** Album entry keys: fish and crop ids, or `item:<id>` for owned items. */
  entries: readonly string[];
}
const collectable = (slot: 'decor' | 'pet') =>
  ITEMS.filter((i) => i.slot === slot && !i.capsule && !i.forgedFrom && !i.album && !i.commission && !i.tokens && !i.path && !i.seals && !i.mask && !i.deed && !i.supply && !i.festival && !i.expansion).map((i) => `item:${i.id}`);
export const ALBUM_PAGES: readonly AlbumPage[] = [
  { id: 'fish', icon: '🎣', badge: 'fish_album', prize: 'album_aquarium', entries: FISH.map((f) => f.id) },
  { id: 'crops', icon: '🌱', badge: 'crop_album', prize: 'album_scarecrow', entries: CROPS.map((c) => c.id) },
  { id: 'decor', icon: '🏮', badge: 'decor_album', prize: 'album_cabinet', entries: collectable('decor') },
  { id: 'pets', icon: '🐾', badge: 'pet_album', prize: 'album_kennel', entries: collectable('pet') },
];
