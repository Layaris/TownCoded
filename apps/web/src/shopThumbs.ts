import { light } from './light';

const revised = new Set(['sakura_tree', 'arcade_cabinet', 'bamboo', 'bonsai', 'firework_stand', 'golden_lantern', 'ltd_dragon_kite', 'ltd_hina_dolls', 'ltd_kadomatsu', 'ltd_plum_tree', 'ltd_sakura_gate', 'ltd_setsubun_altar',
  'ltd_snow_lantern', 'ltd_winter_camellia', 'ramen_stall', 'torii', 'wind_chime', 'floor_1', 'floor_2', 'pagoda_floor', 'ltd_uguisu',
  'isle_snowman', 'isle_ghost_jar', 'isle_hill_flag', 'isle_cup', 'gyotaku_board', 'sky_bell', 'path_sakura_picnic',
  'path_sakura_tree', 'path_matsuri_goldfish', 'path_matsuri_mikoshi', 'path_momiji_bridge', 'path_momiji_moonview', 'path_yuki_kamakura', 'path_yuki_kotatsu',
  'waraji_wind', 'geta_thunder', 'charm_crane', 'charm_tengu', 'fan_tengu', 'umbrella_paper', 'cloud_nimbus',
  'room_engawa', 'room_tea', 'room_study', 'room_aquarium', 'room_onsen', 'room_sky',
  // Worn by the spirits sculpted again.
  'hakama', 'haori', 'happi', 'kimono', 'kitsune_robe', 'starlight_robe', 'yukata']);
/** Hats, masks and things in the hand, drawn again for the new body. */
const worn = new Set(['cat_ears', 'festival_mask', 'hachimaki', 'halo', 'kasa', 'kitsune_mask', 'oni_horns', 'isle_frog', 'isle_daruma', 'isle_lantern', 'isle_kabuto',
  'path_sakura_hat', 'path_matsuri_mask', 'path_momiji_mushroom', 'path_yuki_rabbit', 'fan', 'lantern', 'scroll', 'bokken', 'spirit_orb', 'goldfish_bag']);

/** The pets, sculpted again. */
const sculpted = new Set(['neko', 'kitsune', 'shiba', 'tanuki', 'red_panda', 'moon_rabbit', 'baby_dragon', 'ltd_snow_fox', 'ltd_lucky_crane', 'ltd_silver_tanuki', 'ltd_sakura_rabbit', 'ltd_uguisu']);

/** Trees and bushes with leaves cut out of a picture. */
const leafy = new Set(['sakura_tree', 'bonsai', 'ltd_plum_tree', 'ltd_sakura_gate', 'ltd_winter_camellia', 'path_sakura_picnic', 'path_sakura_tree', 'path_momiji_bridge']);

/** Photographed again with gold and lacquer that mirror the light, and auras that move inside. */
const polished = new Set(['golden_maneki', 'maneki_neko', 'daruma', 'golden_lantern', 'taiko_drum', 'sky_bell', 'spirit_fox_statue', 'path_matsuri_mikoshi', 'isle_cup', 'arcade_cabinet',
  'aura_crimson', 'aura_azure', 'aura_sovereign', 'aura_abyss', 'aura_golden', 'aura_thunder', 'trail_sparkles', 'hachimaki', 'geta_thunder', 'spirit_orb', 'scroll', 'bokken', 'fan', 'lantern', 'umbrella_paper', 'halo',
  'isle_kabuto', 'isle_daruma', 'isle_frog', 'isle_lantern', 'kitsune_mask', 'festival_mask', 'path_matsuri_mask', 'path_momiji_mushroom', 'oni_horns', 'cat_ears', 'charm_crane', 'charm_tengu', 'fan_tengu',
  'kimono', 'kitsune_robe', 'starlight_robe', 'haori', 'happi', 'hakama', 'yukata',
  'neko', 'kitsune', 'shiba', 'tanuki', 'red_panda', 'moon_rabbit', 'baby_dragon', 'ltd_snow_fox', 'ltd_lucky_crane', 'ltd_silver_tanuki', 'ltd_sakura_rabbit', 'ltd_uguisu']);
const isPolished = (id: string) => polished.has(id) || id.startsWith('shiny_') || id.startsWith('mythic_');

/** With the new faces of the spirits, and the pets that smile. Auras and trails are worn by a spirit too. */
const faced = new Set(['hakama', 'haori', 'happi', 'kimono', 'kitsune_robe', 'starlight_robe', 'yukata',
  'neko', 'kitsune', 'shiba', 'tanuki', 'red_panda', 'moon_rabbit', 'baby_dragon', 'ltd_snow_fox', 'ltd_silver_tanuki', 'ltd_sakura_rabbit']);
const isFaced = (id: string) => faced.has(id) || id.startsWith('aura_') || id.startsWith('trail_');

/** Drawn again more than once. */
const again: Readonly<Record<string, string | undefined>> = { home_hut: '-v4', koi_pond: '-v3', stone_lantern: '-v3', ltd_kiri_seed_chest: '-v3', ltd_nishijin_loom: '-v4', goldfish_bag: '-v4', spirit_orb: '-v4', teru_bozu: '-v4', shiny_teru_bozu: '-v4', mythic_teru_bozu: '-v4', isle_hill_flag: '-v3' };

/** Revised images get a new URL because the CDN caches these assets as immutable. */
export function shopThumbPath(id: string): string {
  const version = (isFaced(id) ? '-v7' : isPolished(id) ? '-v6' : null) ?? again[id] ?? (sculpted.has(id) || worn.has(id) || leafy.has(id) ? '-v3' : null) ?? (id.startsWith('home_') || id.startsWith('lion_snow') ? '-v3' : revised.has(id) ? '-v2' : '');
  return light(`/assets/anteprime-negozio-v1/${id}${version}.png`);
}
