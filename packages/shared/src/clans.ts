/** Clan banners use fixed colors and emblems: no user-uploaded images or text beyond a checked name and tag. */
export const CLAN_COLORS = ['#e5484d', '#f76b15', '#ffd166', '#30a46c', '#12a594', '#3e63dd', '#8e4ec6', '#d6409f', '#f3f3f3', '#2b2d42'] as const;
export const CLAN_EMBLEMS = ['sakura', 'wave', 'moon', 'fox', 'crane', 'dragon', 'torii', 'fan', 'koi', 'star'] as const;
export type ClanEmblem = (typeof CLAN_EMBLEMS)[number];

export const EMBLEM_ICON: Record<ClanEmblem, string> = {
  sakura: '🌸',
  wave: '🌊',
  moon: '🌙',
  fox: '🦊',
  crane: '🕊',
  dragon: '🐉',
  torii: '⛩',
  fan: '🪭',
  koi: '🎏',
  star: '⭐',
};

/** Clan tags: 2-4 capital letters or digits. */
export function isClanTag(v: unknown): v is string {
  return typeof v === 'string' && /^[A-Z0-9]{2,4}$/.test(v);
}
