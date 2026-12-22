const revised = new Set(['sakura_tree', 'home_hut', 'home_minka', 'home_machiya', 'home_pagoda', 'koi_pond', 'stone_lantern', 'ltd_kiri_seed_chest',
  'waraji_wind', 'geta_thunder', 'charm_crane', 'charm_tengu', 'fan_tengu', 'umbrella_paper', 'cloud_nimbus',
  'room_engawa', 'room_tea', 'room_study', 'room_aquarium', 'room_onsen', 'room_sky',
  // Worn by the spirits sculpted again.
  'hakama', 'haori', 'happi', 'kimono', 'kitsune_robe', 'starlight_robe', 'yukata', 'cat_ears', 'festival_mask', 'hachimaki', 'halo', 'kasa', 'kitsune_mask', 'oni_horns']);

/** The pets, sculpted again. */
const sculpted = new Set(['neko', 'kitsune', 'shiba', 'tanuki', 'red_panda', 'moon_rabbit', 'baby_dragon', 'ltd_snow_fox', 'ltd_lucky_crane', 'ltd_silver_tanuki', 'ltd_sakura_rabbit', 'ltd_uguisu']);

/** Revised images get a new URL because the CDN caches these assets as immutable. */
export function shopThumbPath(id: string): string {
  if (id === 'home_hut') return '/assets/anteprime-negozio-v1/home_hut-v3.png';
  if (id === 'ltd_nishijin_loom') return '/assets/anteprime-negozio-v1/ltd_nishijin_loom-v3.png';
  if (sculpted.has(id)) return `/assets/anteprime-negozio-v1/${id}-v3.png`;
  const version = id.startsWith('aura_') || id.startsWith('trail_') ? '-v5' : id.startsWith('lion_snow') ? '-v3' : revised.has(id) ? '-v2' : '';
  return `/assets/anteprime-negozio-v1/${id}${version}.png`;
}
