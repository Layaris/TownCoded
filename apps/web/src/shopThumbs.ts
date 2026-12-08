const revised = new Set(['home_hut', 'home_minka', 'home_machiya', 'home_pagoda', 'koi_pond', 'stone_lantern', 'aura_golden', 'aura_thunder']);

/** Revised images get a new URL because the CDN caches these assets as immutable. */
export function shopThumbPath(id: string): string {
  return `/assets/anteprime-negozio-v1/${id}${revised.has(id) ? '-v2' : ''}.png`;
}
