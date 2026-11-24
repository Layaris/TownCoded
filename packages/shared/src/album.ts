/** Album entries: what you can catch at the island edge and harvest from the garden. Cosmetic, for collecting. */
export interface AlbumEntry {
  id: string;
  icon: string;
  /** Fish: the catch tier it belongs to (index in RULES.fishTable). Crops: the weight of being harvested. */
  tier: number;
  name: { en: string; it: string };
}

const E = (id: string, icon: string, tier: number, en: string, it: string): AlbumEntry => ({ id, icon, tier, name: { en, it } });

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
];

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
];

export const GARDENS: readonly { icon: string; name: { en: string; it: string } }[] = [
  { icon: '🌱', name: { en: 'Simple plot', it: 'Orto semplice' } },
  { icon: '🪴', name: { en: 'Tended garden', it: 'Orto curato' } },
  { icon: '🏡', name: { en: 'Greenhouse', it: 'Serra' } },
  { icon: '⛩', name: { en: 'Temple garden', it: 'Giardino del tempio' } },
  { icon: '✨', name: { en: 'Spirit garden', it: 'Orto degli spiriti' } },
];
