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

/** Hall buildings: each gives a small daily perk to every member (see RULES.clanDojoSpeed, clanOnsenMinutes, clanPondCasts). */
export const CLAN_BUILDINGS = ['dojo', 'onsen', 'pond'] as const;
export type ClanBuilding = (typeof CLAN_BUILDINGS)[number];
export const CLAN_BUILDING_ICON: Record<ClanBuilding, string> = { dojo: '🥋', onsen: '♨️', pond: '🎏' };

/** Roles the leader can give: the vice answers join requests, the treasurer picks the hall buildings with the leader. */
export const CLAN_ROLES = ['vice', 'treasurer'] as const;
export type ClanRole = (typeof CLAN_ROLES)[number];

/**
 * Clan missions: shared goals with a progress bar. `kind` is what counts: minutes worked, fish caught, garden
 * actions (planting or harvesting), workshop pieces delivered to the island order, damage to the weekly yokai.
 */
export interface ClanMission {
  id: string;
  kind: 'minutes' | 'fish' | 'garden' | 'delivered' | 'raid';
  goal: number;
  icon: string;
}

export const CLAN_DAILY_MISSIONS: readonly ClanMission[] = [
  { id: 'd_fish', kind: 'fish', goal: 10, icon: '🎣' },
  { id: 'd_garden', kind: 'garden', goal: 5, icon: '🌱' },
  { id: 'd_hours', kind: 'minutes', goal: 600, icon: '⏱️' },
];

export const CLAN_WEEKLY_MISSIONS: readonly ClanMission[] = [
  { id: 'w_hours', kind: 'minutes', goal: 6000, icon: '⏱️' },
  { id: 'w_delivered', kind: 'delivered', goal: 30, icon: '📦' },
  { id: 'w_raid', kind: 'raid', goal: 2000, icon: '⚔️' },
  { id: 'w_fish', kind: 'fish', goal: 40, icon: '🎣' },
];

/** The clan level for a total of hours worked by its members (1 to RULES.clanLevelHours.length). */
export function clanLevelFor(hours: number, steps: readonly number[]): number {
  let level = 1;
  for (let i = 1; i < steps.length; i++) if (hours >= steps[i]!) level = i + 1;
  return level;
}

/** A small stable hash for picking missions by clan and period (same answer on every server). */
function seedOf(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Today's mission of a clan (one a day). */
export function clanDailyMission(clanId: number, day: string): ClanMission {
  return CLAN_DAILY_MISSIONS[seedOf(`${clanId}|${day}`) % CLAN_DAILY_MISSIONS.length]!;
}

/** This week's three missions of a clan (from level 3). */
export function clanWeeklyMissions(clanId: number, week: number): ClanMission[] {
  const pool = [...CLAN_WEEKLY_MISSIONS];
  const skip = seedOf(`${clanId}|w${week}`) % pool.length;
  pool.splice(skip, 1);
  return pool;
}
