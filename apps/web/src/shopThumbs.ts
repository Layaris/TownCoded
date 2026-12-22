const revised = new Set(['home_hut', 'home_minka', 'home_machiya', 'home_pagoda', 'koi_pond', 'stone_lantern', 'ltd_kiri_seed_chest', 'ltd_uguisu', 'lion_snow', 'lion_snow-cub', 'lion_snow-elder']);

/** Revised images get a new URL because the CDN caches these assets as immutable. */
export function shopThumbPath(id: string): string {
  if (id === 'home_hut') return '/assets/anteprime-negozio-v1/home_hut-v3.png';
  if (id === 'ltd_nishijin_loom') return '/assets/anteprime-negozio-v1/ltd_nishijin_loom-v3.png';
  const version = id.startsWith('aura_') || id.startsWith('trail_') ? '-v3' : revised.has(id) ? '-v2' : '';
  return `/assets/anteprime-negozio-v1/${id}${version}.png`;
}
