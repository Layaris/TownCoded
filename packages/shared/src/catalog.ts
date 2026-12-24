/**
 * Everything that can be bought with Ki. Purchases in the shop are burned
 * (removed from supply). Market trades move Ki between agents.
 */
import { RULES, type SeasonTheme } from './rules.js';

export type Slot = 'outfit' | 'head' | 'accessory' | 'aura' | 'trail' | 'shoes' | 'charm' | 'gadget' | 'mount' | 'home' | 'decor' | 'pet';

/** What the spirit wears (bought once, never traded): clothes, a hand item, a glow, a trail, and shoes and a charm for walking. */
export const WEARABLE_SLOTS = ['outfit', 'head', 'accessory', 'aura', 'trail', 'shoes', 'charm', 'gadget', 'mount'] as const;
export type WearSlot = (typeof WEARABLE_SLOTS)[number];
export const isWearSlot = (slot: string): slot is WearSlot => (WEARABLE_SLOTS as readonly string[]).includes(slot);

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
  /** Monthly limited drop ("YYYY-MM", Rome time): sold in the shop only in that month, then only on the market. */
  drop?: string;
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
  /** Never sold: turns up by luck while working, fishing or harvesting (RULES.stroll.findChance), once per spirit. */
  found?: boolean;
  /** Bought only with island tokens (won playing on foot), never with Ki: the price in tokens. One each. */
  tokens?: number;
  /** Given once for something done on foot (the sky course): never sold nor traded. */
  deed?: 'climb';
  /** Prize of the season path of this season (path.ts), one each: never sold, traded or found, back every year with its season. */
  path?: SeasonTheme;
  /** Bought only at the gate of the upside-down pagoda, with the seals of its masters: the price in seals. One each. */
  seals?: number;
  /** Won for good the first time this master of the pagoda is beaten. */
  mask?: string;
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

  // Auras: a glow around the spirit on the island. Trails: what it leaves behind as it walks. Bought once, kept forever.
  { id: 'aura_petals', slot: 'aura', price: 250, minLevel: 0, name: T('Sakura petal aura', 'Aura di petali di sakura'), tradable: false, color: '#ffb7c5' },
  { id: 'aura_fireflies', slot: 'aura', price: 600, minLevel: 2, name: T('Firefly aura', 'Aura di lucciole'), tradable: false, color: '#d4ff6b' },
  { id: 'aura_kitsunebi', slot: 'aura', price: 1500, minLevel: 4, name: T('Fox-fire aura', 'Aura di fuochi fatui'), tradable: false, color: '#6be3ff' },
  { id: 'aura_golden', slot: 'aura', price: 4000, minLevel: 6, name: T('Golden aura', 'Aura dorata'), tradable: false, color: '#ffd166' },
  { id: 'aura_thunder', slot: 'aura', price: 8000, minLevel: 8, name: T('Raijin thunder aura', 'Aura del tuono di Raijin'), tradable: false, color: '#9b8cff' },
  // Energy auras (2026-12-08): a flame of ki around the spirit, each with its own pulse; original designs.
  { id: 'aura_crimson', slot: 'aura', price: 2500, minLevel: 5, name: T('Crimson surge aura', 'Aura cremisi del risveglio'), tradable: false, color: '#ff3b3b' },
  { id: 'aura_azure', slot: 'aura', price: 6000, minLevel: 7, name: T('Azure spirit aura', 'Aura dello spirito azzurro'), tradable: false, color: '#3fb8ff' },
  { id: 'aura_abyss', seals: 8, slot: 'aura', price: 0, minLevel: 0, name: T('Abyssal fire aura', 'Aura del fuoco degli abissi'), tradable: false, color: '#5b7cff' },
  { id: 'aura_sovereign', slot: 'aura', price: 12000, minLevel: 9, name: T('Sovereign will aura', 'Aura della volontà sovrana'), tradable: false, color: '#b5179e' },
  // For walking on the island (numbers in RULES.stroll.gear). One of each slot at a time: shoes, a charm, a gadget, a mount.
  { id: 'waraji_wind', slot: 'shoes', price: 1500, minLevel: 3, name: T('Wind sandals', 'Sandali del vento'), tradable: false, color: '#8fd3c8' },
  { id: 'geta_thunder', slot: 'shoes', price: 6000, minLevel: 6, name: T('Thunder geta', 'Geta del tuono'), tradable: false, color: '#ffd166' },
  { id: 'charm_crane', slot: 'charm', price: 4000, minLevel: 5, name: T('Crane feather', 'Piuma di gru'), tradable: false, color: '#f7f3ea' },
  { id: 'charm_tengu', slot: 'charm', price: 0, minLevel: 0, found: true, name: T('Tengu feather', 'Piuma di tengu'), tradable: false, color: '#c1272d' },
  { id: 'umbrella_paper', slot: 'gadget', price: 5000, minLevel: 5, name: T('Paper umbrella', 'Ombrello di carta'), tradable: false, color: '#d9483b' },
  { id: 'fan_tengu', slot: 'gadget', price: 8000, minLevel: 6, name: T('Tengu fan', 'Ventaglio del tengu'), tradable: false, color: '#3f8f5b' },
  { id: 'cloud_nimbus', slot: 'mount', price: 0, minLevel: 0, found: true, name: T('Flying cloud', 'Nuvola volante'), tradable: false, color: '#fff1c9' },
  // Mounts come as an egg (RULES.mounts): prices of the first four chosen by the owner; the koi only from fishing on foot.
  { id: 'nue_abyss', seals: 15, slot: 'mount', price: 0, minLevel: 0, name: T('Nue, the night chimera', 'Nue, la chimera della notte'), tradable: false, color: '#4b3f8f' },
  { id: 'fox_celestial', slot: 'mount', price: 15000, minLevel: 0, name: T('Giant celestial fox', 'Volpe celeste gigante'), tradable: false, color: '#f08a35' },
  { id: 'lion_snow', slot: 'mount', price: 20000, minLevel: 0, name: T('Snow lion', 'Leone delle nevi'), tradable: false, color: '#b9c1d0' },
  { id: 'tiger_royal', slot: 'mount', price: 25000, minLevel: 0, name: T('Majestic tiger', 'Tigre maestosa'), tradable: false, color: '#f0962e' },
  { id: 'lion_azure', slot: 'mount', price: 30000, minLevel: 0, name: T('Blue lion', 'Leone blu'), tradable: false, color: '#2f62d0' },
  { id: 'dragon_sky', slot: 'mount', price: 50000, minLevel: 0, name: T('Sky dragon', 'Drago del cielo'), tradable: false, color: '#2a9d9a' },
  { id: 'koi_sky', slot: 'mount', price: 0, minLevel: 0, found: true, name: T('Flying koi', 'Koi volante'), tradable: false, color: '#e8482f' },
  { id: 'trail_leaves', slot: 'trail', price: 200, minLevel: 0, name: T('Autumn leaf trail', 'Scia di foglie d’autunno'), tradable: false, color: '#e76f51' },
  { id: 'trail_sparkles', slot: 'trail', price: 500, minLevel: 1, name: T('Sparkle trail', 'Scia di scintille'), tradable: false, color: '#fff3b0' },
  { id: 'trail_ink', slot: 'trail', price: 1200, minLevel: 3, name: T('Sumi ink trail', 'Scia d’inchiostro sumi'), tradable: false, color: '#2b2d42' },
  { id: 'trail_stardust', slot: 'trail', price: 3000, minLevel: 5, name: T('Stardust trail', 'Scia di polvere di stelle'), tradable: false, color: '#a5b4fc' },
  { id: 'trail_dragon', slot: 'trail', price: 7000, minLevel: 8, name: T('Sky dragon trail', 'Scia del drago del cielo'), tradable: false, color: '#4cc9f0' },

  // Homes, bought in order on the owner's plot.
  { id: 'home_hut', slot: 'home', tier: 1, price: 150, minLevel: 0, name: T('Thatched hut', 'Capanna di paglia'), tradable: false, color: '#c9a66b' },
  { id: 'home_minka', slot: 'home', tier: 2, price: 800, minLevel: 2, name: T('Minka farmhouse', 'Casa minka'), tradable: false, color: '#8d6e4a' },
  { id: 'home_machiya', slot: 'home', tier: 3, price: 2500, minLevel: 4, name: T('Machiya townhouse', 'Casa machiya'), tradable: false, color: '#6b4f3a' },
  { id: 'home_pagoda', slot: 'home', tier: 4, price: 6000, minLevel: 6, name: T('Pagoda', 'Pagoda'), tradable: false, color: '#c2412d' },
  // Endless: extra floors use the shared growth curve (see floorPrice).
  { id: 'pagoda_floor', expansion: 'matsuri', slot: 'home', price: RULES.pagodaFloorBase, minLevel: 6, name: T('Extra pagoda floor', 'Piano extra della pagoda'), tradable: false, color: '#c2412d' },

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

  // Monthly limited drops: numbered copies, in the shop only during their month, then traded on the market forever.
  { id: 'ltd_snow_lantern', drop: '2026-12', supply: 12, slot: 'decor', price: 600, minLevel: 1, name: T('Snow lantern (limited)', 'Lanterna di neve (limitata)'), tradable: true, color: '#e0f2ff' },
  { id: 'ltd_winter_camellia', drop: '2026-12', supply: 6, slot: 'decor', price: 1400, minLevel: 2, name: T('Winter camellia (limited)', 'Camelia d’inverno (limitata)'), tradable: true, color: '#d62839' },
  { id: 'ltd_snow_fox', drop: '2026-12', supply: 3, slot: 'pet', price: 2800, minLevel: 3, name: T('Snow fox (limited)', 'Volpe delle nevi (limitata)'), tradable: true, color: '#f8f9fa' },
  { id: 'ltd_kadomatsu', drop: '2027-01', supply: 12, slot: 'decor', price: 600, minLevel: 1, name: T('Kadomatsu (limited)', 'Kadomatsu (limitato)'), tradable: true, color: '#52b788' },
  { id: 'ltd_dragon_kite', drop: '2027-01', supply: 6, slot: 'decor', price: 1400, minLevel: 2, name: T('Golden dragon kite (limited)', 'Aquilone del drago d’oro (limitato)'), tradable: true, color: '#ffb703' },
  { id: 'ltd_lucky_crane', drop: '2027-01', supply: 3, slot: 'pet', price: 2800, minLevel: 3, name: T('Lucky crane (limited)', 'Gru della fortuna (limitata)'), tradable: true, color: '#ffffff' },
  { id: 'ltd_plum_tree', drop: '2027-02', supply: 12, slot: 'decor', price: 650, minLevel: 1, name: T('Plum blossom tree (limited)', 'Pruno in fiore (limitato)'), tradable: true, color: '#f4acb7' },
  { id: 'ltd_setsubun_altar', drop: '2027-02', supply: 6, slot: 'decor', price: 1500, minLevel: 2, name: T('Setsubun oni altar (limited)', 'Altare oni del Setsubun (limitato)'), tradable: true, color: '#c1121f' },
  { id: 'ltd_silver_tanuki', drop: '2027-02', supply: 3, slot: 'pet', price: 3000, minLevel: 3, name: T('Silver tanuki (limited)', 'Tanuki d’argento (limitato)'), tradable: true, color: '#c0c0c0' },
  { id: 'ltd_hina_dolls', drop: '2027-03', supply: 12, slot: 'decor', price: 650, minLevel: 1, name: T('Hina doll stand (limited)', 'Bambole hina (limitate)'), tradable: true, color: '#ff8fab' },
  { id: 'ltd_sakura_gate', drop: '2027-03', supply: 6, slot: 'decor', price: 1500, minLevel: 2, name: T('Sakura moon gate (limited)', 'Portale di sakura (limitato)'), tradable: true, color: '#ffc8dd' },
  { id: 'ltd_sakura_rabbit', drop: '2027-03', supply: 3, slot: 'pet', price: 3000, minLevel: 3, name: T('Sakura rabbit (limited)', 'Coniglio di sakura (limitato)'), tradable: true, color: '#ffe5ec' },
  { id: 'ltd_kiri_seed_chest', drop: '2027-04', ...RULES.aprilEditionTiers.seedChest, slot: 'decor', name: T('Paulownia seed chest (limited)', 'Cassetta portasemi di paulonia (limitata)'), tradable: true, color: '#ceaa78' },
  { id: 'ltd_nishijin_loom', drop: '2027-04', ...RULES.aprilEditionTiers.loom, slot: 'decor', name: T('Nishijin loom (limited)', 'Telaio di Nishijin (limitato)'), tradable: true, color: '#53649a' },
  { id: 'ltd_uguisu', drop: '2027-04', ...RULES.aprilEditionTiers.uguisu, slot: 'pet', name: T('Spring bush warbler (limited)', 'Uguisu di primavera (limitato)'), tradable: true, color: '#898b51' },

  { id: 'paired_lantern', commission: true, slot: 'decor', price: 0, minLevel: 0, name: T('Twin workshop lantern', 'Lanterna delle due botteghe'), tradable: false, color: '#edaa64' },

  // The token shop: won by playing on the island, one each, never sold for Ki nor traded. Models from scripts/isle-models.mjs.
  { id: 'isle_frog', tokens: 45, slot: 'head', price: 0, minLevel: 0, name: T('Frog hat', 'Cappello da rana'), tradable: false, color: '#6fbf5a' },
  { id: 'isle_daruma', tokens: 60, slot: 'head', price: 0, minLevel: 0, name: T('Daruma hat', 'Cappello daruma'), tradable: false, color: '#d8392f' },
  { id: 'isle_lantern', tokens: 90, slot: 'head', price: 0, minLevel: 0, name: T('Lantern hat', 'Cappello lanterna'), tradable: false, color: '#ffb35c' },
  { id: 'isle_kabuto', tokens: 160, slot: 'head', price: 0, minLevel: 0, name: T('Samurai helmet', 'Elmo da samurai'), tradable: false, color: '#3a3f5c' },
  // The upside-down pagoda: the masks of its masters, and what their seals buy.
  { id: 'abyss_mask_bakeneko', mask: 'bakeneko', slot: 'head', price: 0, minLevel: 0, name: T('Mask of the Bakeneko', 'Maschera del Bakeneko'), tradable: false, color: '#6a4c93' },
  { id: 'abyss_mask_kappa', mask: 'kappa', slot: 'head', price: 0, minLevel: 0, name: T('Mask of the Kappa', 'Maschera del Kappa'), tradable: false, color: '#52b788' },
  { id: 'abyss_mask_tengu', mask: 'tengu', slot: 'head', price: 0, minLevel: 0, name: T('Mask of the Tengu', 'Maschera del Tengu'), tradable: false, color: '#d00000' },
  { id: 'abyss_mask_nurikabe', mask: 'nurikabe', slot: 'head', price: 0, minLevel: 0, name: T('Mask of the Nurikabe', 'Maschera del Nurikabe'), tradable: false, color: '#8d99ae' },
  { id: 'abyss_mask_jorogumo', mask: 'jorogumo', slot: 'head', price: 0, minLevel: 0, name: T('Mask of the Jorogumo', 'Maschera della Jorogumo'), tradable: false, color: '#ff006e' },
  { id: 'abyss_mask_umibozu', mask: 'umibozu', slot: 'head', price: 0, minLevel: 0, name: T('Mask of the Umibozu', 'Maschera dell’Umibozu'), tradable: false, color: '#023e8a' },
  { id: 'abyss_lantern', seals: 2, slot: 'decor', price: 0, minLevel: 0, name: T('Lantern of the abyss', 'Lanterna degli abissi'), tradable: false, color: '#7d8cff' },
  { id: 'abyss_blade', seals: 5, slot: 'accessory', price: 0, minLevel: 0, name: T('Blade of the abyss', 'Lama dell’abisso'), tradable: false, color: '#5b7cff' },
  { id: 'isle_snowman', tokens: 50, slot: 'decor', price: 0, minLevel: 0, name: T('Snow spirit', 'Spirito di neve'), tradable: false, color: '#eef6ff' },
  { id: 'isle_ghost_jar', tokens: 80, slot: 'decor', price: 0, minLevel: 0, name: T('Ghost in a jar', 'Fantasma in barattolo'), tradable: false, color: '#8ff0e0' },
  { id: 'isle_hill_flag', tokens: 100, slot: 'decor', price: 0, minLevel: 0, name: T('King’s hill', 'Collina del re'), tradable: false, color: '#7fc06a' },
  { id: 'isle_cup', tokens: 140, slot: 'decor', price: 0, minLevel: 0, name: T('Island games cup', 'Coppa dei giochi'), tradable: false, color: '#ffd166' },
  // For whoever has caught every fish of the live fishing (angling.ts).
  { id: 'gyotaku_board', slot: 'decor', price: 0, minLevel: 0, found: true, name: T('Ink fish print', 'Stampa di pesce a inchiostro'), tradable: false, color: '#fff8e6' },

  // For who rings the bell on top of the sky course for the first time. Model in apps/web/src/three/skyShapes.ts.
  { id: 'sky_bell', deed: 'climb', slot: 'decor', price: 0, minLevel: 0, name: T('Bell of the clouds', 'Campana delle nuvole'), tradable: false, color: '#e2b253' },
  // The season path (path.ts): three for each season, in the order of its steps. Models in code, apps/web/src/three/pathShapes.ts.
  { id: 'path_sakura_hat', path: 'sakura', slot: 'head', price: 0, minLevel: 0, name: T('Cherry blossom crown', 'Corona di ciliegio'), tradable: false, color: '#ffb7cf' },
  { id: 'path_sakura_picnic', path: 'sakura', slot: 'decor', price: 0, minLevel: 0, name: T('Hanami picnic', 'Picnic sotto i ciliegi'), tradable: false, color: '#ff9dbb' },
  { id: 'path_sakura_tree', path: 'sakura', slot: 'decor', price: 0, minLevel: 0, name: T('Weeping cherry with lanterns', 'Ciliegio piangente con lanterne'), tradable: false, color: '#ff8fb3' },
  { id: 'path_matsuri_mask', path: 'matsuri', slot: 'head', price: 0, minLevel: 0, name: T('Festival fox mask', 'Maschera di volpe della festa'), tradable: false, color: '#fff4e6' },
  { id: 'path_matsuri_goldfish', path: 'matsuri', slot: 'decor', price: 0, minLevel: 0, name: T('Goldfish stall', 'Bancarella dei pesci rossi'), tradable: false, color: '#ff6b4a' },
  { id: 'path_matsuri_mikoshi', path: 'matsuri', slot: 'decor', price: 0, minLevel: 0, name: T('Golden mikoshi', 'Mikoshi d’oro'), tradable: false, color: '#ffd15c' },
  { id: 'path_momiji_mushroom', path: 'momiji', slot: 'head', price: 0, minLevel: 0, name: T('Mushroom hat', 'Cappello a fungo'), tradable: false, color: '#d8453b' },
  { id: 'path_momiji_moonview', path: 'momiji', slot: 'decor', price: 0, minLevel: 0, name: T('Moon-viewing table', 'Tavolino per guardare la luna'), tradable: false, color: '#ffe9a8' },
  { id: 'path_momiji_bridge', path: 'momiji', slot: 'decor', price: 0, minLevel: 0, name: T('Red maple bridge', 'Ponte rosso con l’acero'), tradable: false, color: '#e2572f' },
  { id: 'path_yuki_rabbit', path: 'yuki', slot: 'head', price: 0, minLevel: 0, name: T('Snow rabbit hat', 'Cappello coniglio di neve'), tradable: false, color: '#eef6ff' },
  { id: 'path_yuki_kotatsu', path: 'yuki', slot: 'decor', price: 0, minLevel: 0, name: T('Kotatsu with a sleeping cat', 'Kotatsu con il gatto'), tradable: false, color: '#4f7fb8' },
  { id: 'path_yuki_kamakura', path: 'yuki', slot: 'decor', price: 0, minLevel: 0, name: T('Snow house with a lantern', 'Casetta di neve con lanterna'), tradable: false, color: '#dff0ff' },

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
  return !!item && item.slot !== 'home' && !item.capsule && !item.forgedFrom && !item.album && !item.commission && !item.tokens && !item.path && !item.seals && !item.mask && !item.deed;
}

/**
 * A bigger home: upper floors (bought in order) and rooms on them. Every room adds its own interior slots, numbered
 * from `firstSlot` so they never move when another room is added; a few have a small perk. Ki burned, counted in the
 * prestige. `minHome` is the home tier needed (hut 1, minka 2, machiya 3, pagoda 4).
 */
export interface HomeFloor {
  id: string;
  floor: number;
  price: number;
  minHome: number;
  name: { en: string; it: string };
}
export interface HomeRoom {
  id: string;
  floor: number;
  price: number;
  minHome: number;
  slots: number;
  firstSlot: number;
  icon: string;
  name: { en: string; it: string };
  perk?: { en: string; it: string };
}
export const HOME_FLOORS: readonly HomeFloor[] = [
  { id: 'floor_1', floor: 1, price: 1500, minHome: 2, name: T('Upper floor', 'Primo piano') },
  { id: 'floor_2', floor: 2, price: 4000, minHome: 3, name: T('Top floor', 'Secondo piano') },
];
export const HOME_ROOMS: readonly HomeRoom[] = [
  { id: 'room_engawa', floor: 0, price: 300, minHome: 1, slots: 2, firstSlot: 100, icon: '🌿', name: T('Engawa veranda', 'Veranda engawa') },
  { id: 'room_tea', floor: 0, price: 900, minHome: 2, slots: 3, firstSlot: 110, icon: '🍵', name: T('Tea room', 'Stanza del tè') },
  { id: 'room_study', floor: 1, price: 1200, minHome: 2, slots: 3, firstSlot: 120, icon: '📜', name: T('Shoin study', 'Studio shoin') },
  {
    id: 'room_aquarium', floor: 1, price: 1600, minHome: 2, slots: 2, firstSlot: 130, icon: '🐠', name: T('Aquarium room', 'Stanza dell’acquario'),
    perk: T('The home aquarium shows 6 fish instead of 3.', 'L’acquario di casa mostra 6 pesci invece di 3.'),
  },
  {
    id: 'room_onsen', floor: 2, price: 3000, minHome: 3, slots: 4, firstSlot: 140, icon: '♨️', name: T('Indoor onsen', 'Onsen interno'),
  },
  {
    id: 'room_sky', floor: 2, price: 3500, minHome: 3, slots: 4, firstSlot: 150, icon: '🌙', name: T('Moon-viewing room', 'Stanza della luna'),
    perk: T('A lantern shines from the top window of your home at night.', 'Di notte una lanterna brilla dalla finestra più alta della casa.'),
  },
];
export const HOME_PART_BY_ID: ReadonlyMap<string, HomeFloor | HomeRoom> = new Map([...HOME_FLOORS, ...HOME_ROOMS].map((p) => [p.id, p]));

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
