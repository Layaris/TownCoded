const revised = new Set(['home_hut', 'home_minka', 'home_machiya', 'home_pagoda', 'koi_pond', 'stone_lantern', 'ltd_nishijin_loom']);

/** Revised images get a new URL because the CDN caches these assets as immutable. */
export function shopThumbPath(id: string): string {
  const version = id.startsWith('aura_') || id.startsWith('trail_') ? '-v3' : revised.has(id) ? '-v2' : '';
  return `/assets/anteprime-negozio-v1/${id}${version}.png`;
}
