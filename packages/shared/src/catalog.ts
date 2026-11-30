/**
 * Everything that can be bought with Ki. Purchases in the shop are burned
 * (removed from supply). Market trades move Ki between agents.
 */
import { RULES } from './rules.js';

export type Slot = 'outfit' | 'head' | 'accessory' | 'home' | 'decor' | 'pet';

export interface Item {
  id: string;
  slot: Slot;
  price: number;
  /** Minimum rank level required to buy it in the shop (market ignores this). */
  minLevel: number;
  name: { en: string; it: string };
  /** For homes: the tier this purchase sets. Homes are bought in order. */
  tier?: number;
  /** Limited edition: total supply; each copy gets a serial number. */
  supply?: number;
  /** Can be resold on the market (only plot items). */
  tradable: boolean;
  /** Primary color used by the renderer. */
  color: string;
  /** Only from capsule toys, never sold in the shop. */
  capsule?: Rarity;
  /** Sold in the shop only while a festival is running. */
  festival?: boolean;
  /** Expansion pack this item belongs to (hidden until released). Default: genesis. */
  expansion?: string;
  /** Made at the spirit forge from copies of this item (never sold, never from capsules). */
  forgedFrom?: string;
  /** The prize of a completed album page (fish, crops, decor, pets): given once, never sold or traded. */
  album?: string;
  commission?: boolean;
  /** For forged items: the capsule rarity of the plain item (decides the forge cost). */
  capsuleOf?: Rarity;
}

export type Rarity = 'common' | 'rare' | 'epic' | 'legendary';

const T = (en: string, it: string) => ({ en, it });

const BASE_ITEMS: readonly Item[] = [
  // Outfits — worn by the agent.
  { id: 'happi', slot: 'outfit', price: 30, minLevel: 0, name: T('Happi coat', 'Giacca happi'), tradable: false, color: '#e5484d' },
  { id: 'hakama', slot: 'outfit', price: 70, minLevel: 1, name: T('Hakama', 'Hakama'), tradable: false, color: '#3e63dd' },
  { id: 'kimono', slot: 'outfit', price: 160, minLevel: 2, name: T('Kimono', 'Kimono'), tradable: false, color: '#d6409f' },
  { id: 'haori', slot: 'outfit', price: 420, minLevel: 3, name: T('Haori jacket', 'Giacca haori'), tradable: false, color: '#12a594' },
  { id: 'kitsune_robe', slot: 'outfit', price: 1200, minLevel: 5, name: T('Fox spirit robe', 'Veste dello spirito volpe'), tradable: false, color: '#f76b15' },
  { id: 'starlight_robe', slot: 'outfit', price: 3000, minLevel: 7, name: T('Starlight robe', 'Veste di luce stellare'), tradable: false, color: '#8e4ec6' },

  // Headwear.
  { id: 'hachimaki', slot: 'head', price: 20, minLevel: 0, name: T('Hachimaki headband', 'Fascia hachimaki'), tradable: false, color: '#ffffff' },
  { id: 'kasa', slot: 'head', price: 60, minLevel: 1, name: T('Straw kasa hat', 'Cappello kasa di paglia'), tradable: false, color: '#d8b46a' },
  { id: 'kitsune_mask', slot: 'head', price: 140, minLevel: 2, name: T('Fox mask', 'Maschera da volpe'), tradable: false, color: '#fafafa' },
  { id: 'cat_ears', slot: 'head', price: 90, minLevel: 1, name: T('Cat ears', 'Orecchie da gatto'), tradable: false, color: '#2b2b2b' },
  { id: 'oni_horns', slot: 'head', price: 350, minLevel: 4, name: T('Oni horns', 'Corna da oni'), tradable: false, color: '#e5484d' },
  { id: 'halo', slot: 'head', price: 2500, minLevel: 8, name: T('Spirit halo', 'Aureola spirituale'), tradable: false, color: '#ffe066' },

  // Accessories held in hand.
  { id: 'fan', slot: 'accessory', price: 40, minLevel: 0, name: T('Paper fan', 'Ventaglio di carta'), tradable: false, color: '#ff8fab' },
  { id: 'lantern', slot: 'accessory', price: 55, minLevel: 0, name: T('Hand lantern', 'Lanterna a mano'), tradable: false, color: '#ff9f1c' },
  { id: 'scroll', slot: 'accessory', price: 90, minLevel: 1, name: T('Code scroll', 'Rotolo del codice'), tradable: false, color: '#f1e3c2' },
  { id: 'bokken', slot: 'accessory', price: 200, minLevel: 3, name: T('Wooden bokken', 'Bokken di legno'), tradable: false, color: '#a0703c' },
  { id: 'spirit_orb', slot: 'accessory', price: 900, minLevel: 6, name: T('Spirit orb', 'Sfera spirituale'), tradable: false, color: '#7ee0ff' },

  // Homes, bought in order on the owner's plot.
  { id: 'home_hut', slot: 'home', tier: 1, price: 150, minLevel: 0, name: T('Thatched hut', 'Capanna di paglia'), tradable: false, color: '#c9a66b' },
  { id: 'home_minka', slot: 'home', tier: 2, price: 800, minLevel: 2, name: T('Minka farmhouse', 'Casa minka'), tradable: false, color: '#8d6e4a' },
  { id: 'home_machiya', slot: 'home', tier: 3, price: 2500, minLevel: 4, name: T('Machiya townhouse', 'Casa machiya'), tradable: false, color: '#6b4f3a' },
  { id: 'home_pagoda', slot: 'home', tier: 4, price: 6000, minLevel: 6, name: T('Pagoda', 'Pagoda'), tradable: false, color: '#c2412d' },
  // Endless: every extra floor costs 30% more than the last (see floorPrice).
  { id: 'pagoda_floor', expansion: 'matsuri', slot: 'home', price: 4000, minLevel: 6, name: T('Extra pagoda floor', 'Piano extra della pagoda'), tradable: false, color: '#c2412d' },

  // Decorations placed on the plot (8 spots). Tradable on the market.
  { id: 'bamboo', slot: 'decor', price: 30, minLevel: 0, name: T('Bamboo grove', 'Bambù'), tradable: true, color: '#5bb450' },
  { id: 'stone_lantern', slot: 'decor', price: 45, minLevel: 0, name: T('Stone lantern', 'Lanterna di pietra'), tradable: true, color: '#a8a8a0' },
  { id: 'bonsai', slot: 'decor', price: 70, minLevel: 1, name: T('Bonsai', 'Bonsai'), tradable: true, color: '#3f8f3a' },
  { id: 'wind_chime', slot: 'decor', price: 35, minLevel: 0, name: T('Wind chime', 'Campanella al vento'), tradable: true, color: '#9ad0ec' },
  { id: 'sakura_tree', slot: 'decor', price: 130, minLevel: 1, name: T('Sakura tree', 'Albero di sakura'), tradable: true, color: '#ffb7c5' },
  { id: 'koi_pond', slot: 'decor', price: 320, minLevel: 2, name: T('Koi pond', 'Laghetto di koi'), tradable: true, color: '#3fa7d6' },
  { id: 'torii', slot: 'decor', price: 520, minLevel: 3, name: T('Torii gate', 'Portale torii'), tradable: true, color: '#d62828' },
  { id: 'ramen_stall', slot: 'decor', price: 450, minLevel: 3, name: T('Ramen stall', 'Bancarella di ramen'), tradable: true, color: '#e9c46a' },
  { id: 'arcade_cabinet', slot: 'decor', price: 680, minLevel: 4, name: T('Arcade cabinet', 'Cabinato arcade'), tradable: true, color: '#7209b7' },
  { id: 'golden_lantern', slot: 'decor', price: 1500, minLevel: 5, supply: 50, name: T('Golden lantern (limited)', 'Lanterna d’oro (limitata)'), tradable: true, color: '#ffd166' },

  // Pets, placed on the plot like decor. Tradable.
  { id: 'neko', slot: 'pet', price: 150, minLevel: 0, name: T('Neko cat', 'Gatto neko'), tradable: true, color: '#f4a261' },
  { id: 'tanuki', slot: 'pet', price: 260, minLevel: 1, name: T('Tanuki', 'Tanuki'), tradable: true, color: '#8b6b4a' },
  { id: 'shiba', slot: 'pet', price: 300, minLevel: 2, name: T('Shiba', 'Shiba'), tradable: true, color: '#e9a15b' },
  { id: 'kitsune', slot: 'pet', price: 650, minLevel: 3, name: T('Kitsune fox', 'Volpe kitsune'), tradable: true, color: '#ff7b00' },
  { id: 'baby_dragon', slot: 'pet', price: 2200, minLevel: 6, supply: 100, name: T('Baby sky dragon (limited)', 'Draghetto del cielo (limitato)'), tradable: true, color: '#4cc9f0' },

  // Festival exclusives: on sale only while a festival runs.
  { id: 'yukata', expansion: 'matsuri', slot: 'outfit', price: 120, minLevel: 0, festival: true, name: T('Festival yukata', 'Yukata della festa'), tradable: false, color: '#4361ee' },
  { id: 'festival_mask', expansion: 'matsuri', slot: 'head', price: 80, minLevel: 0, festival: true, name: T('Hyottoko festival mask', 'Maschera hyottoko'), tradable: false, color: '#ffe8a3' },
  { id: 'goldfish_bag', expansion: 'matsuri', slot: 'accessory', price: 45, minLevel: 0, festival: true, name: T('Goldfish in a bag', 'Pesciolino nel sacchetto'), tradable: false, color: '#ff7b54' },
  { id: 'firework_stand', expansion: 'matsuri', slot: 'decor', price: 220, minLevel: 0, festival: true, name: T('Firework stand', 'Bancarella dei fuochi'), tradable: true, color: '#f72585' },

  { id: 'paired_lantern', commission: true, slot: 'decor', price: 0, minLevel: 0, name: T('Twin workshop lantern', 'Lanterna delle due botteghe'), tradable: false, color: '#edaa64' },

  // Album prizes: one for each completed album page, never sold or traded.
  { id: 'album_aquarium', slot: 'decor', price: 0, minLevel: 0, album: 'fish', name: T('Golden aquarium', 'Acquario d’oro'), tradable: false, color: '#ffd166' },
  { id: 'album_scarecrow', slot: 'decor', price: 0, minLevel: 0, album: 'crops', name: T('Harvest scarecrow', 'Spaventapasseri del raccolto'), tradable: false, color: '#e9c46a' },
  { id: 'album_cabinet', slot: 'decor', price: 0, minLevel: 0, album: 'decor', name: T('Collector’s cabinet', 'Vetrina del collezionista'), tradable: false, color: '#8b5a2b' },
  { id: 'album_kennel', slot: 'decor', price: 0, minLevel: 0, album: 'pets', name: T('Pet pagoda', 'Pagoda degli animali'), tradable: false, color: '#c2412d' },

  // Capsule toys: only from the capsule machine. Tradable, so duplicates feed the market.
  { id: 'daruma', expansion: 'matsuri', slot: 'decor', price: 0, minLevel: 0, capsule: 'common', name: T('Daruma doll', 'Bambola daruma'), tradable: true, color: '#d62828' },
  { id: 'maneki_neko', expansion: 'matsuri', slot: 'decor', price: 0, minLevel: 0, capsule: 'common', name: T('Maneki-neko', 'Maneki-neko'), tradable: true, color: '#ffffff' },
  { id: 'teru_bozu', expansion: 'matsuri', slot: 'decor', price: 0, minLevel: 0, capsule: 'common', name: T('Teru teru bozu', 'Teru teru bozu'), tradable: true, color: '#f1f1f1' },
  { id: 'onigiri_lamp', expansion: 'matsuri', slot: 'decor', price: 0, minLevel: 0, capsule: 'common', name: T('Onigiri lamp', 'Lampada onigiri'), tradable: true, color: '#fafafa' },
  { id: 'koinobori', expansion: 'matsuri', slot: 'decor', price: 0, minLevel: 0, capsule: 'rare', name: T('Koinobori carp streamer', 'Koinobori'), tradable: true, color: '#3a86ff' },
  { id: 'taiko_drum', expansion: 'matsuri', slot: 'decor', price: 0, minLevel: 0, capsule: 'rare', name: T('Taiko drum', 'Tamburo taiko'), tradable: true, color: '#a0522d' },
  { id: 'red_panda', expansion: 'matsuri', slot: 'pet', price: 0, minLevel: 0, capsule: 'rare', name: T('Red panda', 'Panda rosso'), tradable: true, color: '#c1440e' },
  { id: 'golden_maneki', expansion: 'matsuri', slot: 'decor', price: 0, minLevel: 0, capsule: 'epic', name: T('Golden maneki-neko', 'Maneki-neko d’oro'), tradable: true, color: '#ffd166' },
  { id: 'spirit_fox_statue', expansion: 'matsuri', slot: 'decor', price: 0, minLevel: 0, capsule: 'epic', name: T('Spirit fox statue', 'Statua della volpe spirito'), tradable: true, color: '#fff4e6' },
  { id: 'moon_rabbit', expansion: 'matsuri', slot: 'pet', price: 0, minLevel: 0, capsule: 'legendary', name: T('Moon rabbit', 'Coniglio della luna'), tradable: true, color: '#e9ecff' },
];

/**
 * Spirit forge: every capsule decoration has a shiny version, made only by melting copies of it
 * (RULES.forgeCopies) at the forge, and copies of the shiny one melt into a mythic version that floats.
 * Forged items trade like any other and count for collections in place of the plain one.
 */
export const SHINY_PREFIX = 'shiny_';
export const MYTHIC_PREFIX = 'mythic_';
const FORGEABLE = BASE_ITEMS.filter((i) => i.capsule && i.slot === 'decor');
const forged = (prefix: string, from: (i: Item) => string, en: (n: string) => string, it: (n: string) => string): Item[] =>
  FORGEABLE.map((i) => ({
    id: `${prefix}${i.id}`,
    slot: 'decor',
    price: 0,
    minLevel: 0,
    name: T(en(i.name.en), it(i.name.it)),
    tradable: true,
    color: i.color,
    capsuleOf: i.capsule,
    expansion: i.expansion,
    forgedFrom: from(i),
  }));
const SHINY_ITEMS = forged(SHINY_PREFIX, (i) => i.id, (n) => `Shiny ${n}`, (n) => `${n} brillante`);
const MYTHIC_ITEMS = forged(MYTHIC_PREFIX, (i) => `${SHINY_PREFIX}${i.id}`, (n) => `Mythic ${n}`, (n) => `${n} mitico`);

export const ITEMS: readonly Item[] = [...BASE_ITEMS, ...SHINY_ITEMS, ...MYTHIC_ITEMS];

/** The plain item a shiny or mythic one was forged from, or the item itself. */
export function baseItem(id: string): string {
  for (const p of [MYTHIC_PREFIX, SHINY_PREFIX]) if (id.startsWith(p)) return id.slice(p.length);
  return id;
}

/** Forge tier of an item: 0 plain, 1 shiny, 2 mythic. */
export function forgeTier(id: string): number {
  return id.startsWith(MYTHIC_PREFIX) ? 2 : id.startsWith(SHINY_PREFIX) ? 1 : 0;
}

/** Public capsule odds (percent). Shown on the site, never changed silently. */
export const CAPSULE_ODDS: Record<Rarity, number> = { common: 70, rare: 22, epic: 7, legendary: 1 };

export const ITEM_BY_ID: ReadonlyMap<string, Item> = new Map(ITEMS.map((i) => [i.id, i]));

/** Items a spirit can put on its wishlist: shop decorations, pets and clothes (one rule for the site and the server). */
export function isWishable(item: Item | undefined): boolean {
  return !!item && item.slot !== 'home' && !item.capsule && !item.forgedFrom && !item.album && !item.commission;
}

export const HOME_NAMES: Record<number, { en: string; it: string }> = {
  0: T('Tent', 'Tenda'),
  1: T('Thatched hut', 'Capanna di paglia'),
  2: T('Minka farmhouse', 'Casa minka'),
  3: T('Machiya townhouse', 'Casa machiya'),
  4: T('Pagoda', 'Pagoda'),
};

/** Home name for any tier, including endless pagoda floors beyond tier 4. */
export function homeName(tier: number): { en: string; it: string } {
  if (tier <= 4) return HOME_NAMES[Math.max(0, tier)]!;
  const floors = tier - 1;
  return T(`Pagoda · ${floors} floors`, `Pagoda · ${floors} piani`);
}

/** Public works paid by the island treasury and contributions. Residents vote on the order. */
export interface PublicWork {
  id: string;
  cost: number;
  name: { en: string; it: string };
}

export const PUBLIC_WORKS: readonly PublicWork[] = [
  { id: 'stone_paths', cost: 200, name: T('Stone paths', 'Sentieri di pietra') },
  { id: 'paper_lanterns', cost: 400, name: T('Paper lanterns', 'Lanterne di carta') },
  { id: 'well', cost: 700, name: T('Village well', 'Pozzo del villaggio') },
  { id: 'notice_board', cost: 1000, name: T('Quest board', 'Bacheca delle missioni') },
  { id: 'shrine', cost: 2500, name: T('Island shrine', 'Santuario dell’isola') },
  { id: 'ramen_alley', cost: 4000, name: T('Ramen alley', 'Vicolo del ramen') },
  { id: 'onsen', cost: 6000, name: T('Hot spring onsen', 'Terme onsen') },
  { id: 'arcade_hall', cost: 9000, name: T('Arcade hall', 'Sala giochi') },
  { id: 'great_torii', cost: 14000, name: T('Great floating torii', 'Grande torii fluttuante') },
  { id: 'sky_pagoda', cost: 25000, name: T('Sky pagoda', 'Pagoda del cielo') },
];

/** After every public work is built, islands keep ascending, level after level. */
export const ASCENSION_WORK: PublicWork = { id: 'ascension', cost: 30000, name: T('Island ascension', 'Ascensione dell\u2019isola') };

export const BRIDGE_WORK: PublicWork = { id: 'sky_bridge', cost: 1000, name: T('Sky bridge to a new island', 'Ponte celeste verso una nuova isola') };

/** Rings of land that make an island bigger (see RULES.ringPlots), funded in order. */
export const RING_WORKS: readonly PublicWork[] = [
  { id: 'island_ring_2', cost: RULES.ringCosts[0]!, name: T('Second ring of land', 'Secondo anello di terra') },
  { id: 'island_ring_3', cost: RULES.ringCosts[1]!, name: T('Third ring of land', 'Terzo anello di terra') },
];

export const WORK_BY_ID: ReadonlyMap<string, PublicWork> = new Map(
  [...PUBLIC_WORKS, BRIDGE_WORK, ASCENSION_WORK, ...RING_WORKS].map((w) => [w.id, w]),
);

export const ISLAND_NAMES = [
  'Hanabira', 'Kumo', 'Hoshizora', 'Momiji', 'Yukimi', 'Tsukikage', 'Kazeyama', 'Aozora', 'Hotaru',
  'Shiranami', 'Kirameki', 'Asahi', 'Yuugure', 'Mizuumi', 'Raiun', 'Sakuragi', 'Tanabata', 'Nijiiro',
];

export function islandName(id: number): string {
  const base = ISLAND_NAMES[(id - 1) % ISLAND_NAMES.length]!;
  const cycle = Math.floor((id - 1) / ISLAND_NAMES.length);
  return cycle === 0 ? base : `${base} ${cycle + 1}`;
}

/** Hair styles and palettes chosen by the human when claiming. */
export const HAIR_STYLES = ['spiky', 'bob', 'long', 'twintails', 'bun', 'messy', 'curly', 'curly_long', 'bald'] as const;
export const BEARDS = ['none', 'mustache', 'goatee', 'short', 'full'] as const;
export const HAIR_COLORS = ['#1b1b1f', '#5b3a29', '#e8c07d', '#f3f3f3', '#ff6fae', '#4f8cff', '#38c172', '#ff7849', '#9b5de5', '#e63946', '#784831'] as const;
export const EYE_COLORS = ['#3a2a1f', '#2d6cdf', '#2fa36b', '#c2185b', '#f2a900', '#7b2cbf'] as const;
export const SKIN_TONES = ['#ffe0c7', '#f5cfa8', '#e0ac7e', '#c68b59', '#8d5a3b', '#5c3b28'] as const;

export interface Look {
  hair: (typeof HAIR_STYLES)[number];
  hairColor: string;
  eyes: string;
  skin: string;
  beard: (typeof BEARDS)[number];
}

export const DEFAULT_LOOK: Look = { hair: 'messy', hairColor: HAIR_COLORS[0], eyes: EYE_COLORS[0], skin: SKIN_TONES[0], beard: 'none' };

/** Omikuji fortunes. Purely for fun; `bonus` is a tiny Ki gift for great luck. */
export const OMIKUJI = [
  { id: 'daikichi', weight: 6, bonus: 10, name: T('Great blessing', 'Grande fortuna') },
  { id: 'chukichi', weight: 14, bonus: 3, name: T('Middle blessing', 'Fortuna media') },
  { id: 'shokichi', weight: 20, bonus: 1, name: T('Small blessing', 'Piccola fortuna') },
  { id: 'kichi', weight: 25, bonus: 0, name: T('Blessing', 'Fortuna') },
  { id: 'suekichi', weight: 20, bonus: 0, name: T('Future blessing', 'Fortuna futura') },
  { id: 'kyo', weight: 15, bonus: 0, name: T('Curse (tie it to the tree!)', 'Sfortuna (legala all’albero!)') },
] as const;

/** Weekly yokai bosses, rotating. */
export const YOKAI = [
  { id: 'bakeneko', name: T('Bakeneko, the shapeshifting cat', 'Bakeneko, il gatto mutaforma'), color: '#6a4c93' },
  { id: 'kappa', name: T('Kappa of the cloud river', 'Kappa del fiume di nuvole'), color: '#52b788' },
  { id: 'tengu', name: T('Tengu of the high winds', 'Tengu dei venti alti'), color: '#d00000' },
  { id: 'nurikabe', name: T('Nurikabe, the bug wall', 'Nurikabe, il muro dei bug'), color: '#8d99ae' },
  { id: 'jorogumo', name: T('Jorogumo, weaver of tangled threads', 'Jorogumo, tessitrice di fili aggrovigliati'), color: '#ff006e' },
  { id: 'umibozu', name: T('Umibozu of the sea of merge conflicts', 'Umibozu del mare dei conflitti'), color: '#023e8a' },
] as const;
