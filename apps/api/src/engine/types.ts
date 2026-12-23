/** Types, errors and small pure helpers shared by the engine modules (split out of engine.ts). */
import {
  sumPerks,
  type Perk,
  QUEST_BY_ID,
  DAILY_MISSION_BY_ID,
  dailyMissionsFor,
  type Quest,
  FISH,
  CROPS,
  ALBUM_PAGES,
  fishBiting,
  EXPEDITION_DESTS,
  levelFor,
  friendLevel,
  questsFor,
  isReleased,
  ASCENSION_WORK,
  ascensionCost,
  floorPrice,
  rankStars,
  ACHIEVEMENT_BY_ID,
  CAPSULE_ODDS,
  CLAN_COLORS,
  CLAN_EMBLEMS,
  festivalAt,
  isClanTag,
  CLAN_BUILDINGS,
  CLAN_ROLES,
  type ClanBuilding,
  type ClanMission,
  clanLevelFor,
  clanDailyMission,
  clanWeeklyMissions,
  type Rarity,
  ARCHETYPES,
  ARCHETYPE_IDS,
  BRIDGE_WORK,
  CLAUDE_HOOK_REQUIRED,
  RING_WORKS,
  type PublicWork,
  CATEGORIES,
  DEFAULT_LOOK,
  EMOTES,
  EYE_COLORS,
  HAIR_COLORS,
  HAIR_STYLES,
  homeName,
  ITEMS,
  type Item,
  ITEM_BY_ID,
  isWearSlot,
  WEARABLE_SLOTS,
  HOME_FLOORS,
  HOME_ROOMS,
  HOME_PART_BY_ID,
  type HomeRoom,
  handValue,
  compareHands,
  isWishable,
  OMIKUJI,
  PUBLIC_WORKS,
  RANKS,
  RULES,
  SKIN_TONES,
  TOWN_TIMEZONE,
  TRADES,
  WORK_BY_ID,
  YOKAI,
  checkName,
  islandName,
  isCategory,
  isEmote,
  isModel,
  nextRank,
  rankFor,
  seasonAt,
  seasonMultiplier,
  seasonTheme,
  GENESIS_MS,
  toHandle,
  type AgentStatus,
  type AgentView,
  type FeedEvent,
  type IslandView,
  type LedgerBlock,
  type Look,
  type PlotView,
  type RaidView,
  type Weather,
  type WorldSnapshot,
  type IslandEvent,
  dailyEarn,
  creditsOf,
  NOTICE_DEFAULTS,
  NOTICE_PREFS,
  type NoticePref,
  creditBucket,
  creditPercentile,
  workWeight,
  BEARDS,
  checkChat,
  checkLantern,
  LANTERN_MAX,
  CHAT_MAX,
  STICKER_BY_ID,
  STARTER_STEPS,
  isStarterStep,
  type StarterStep,
  weeklyDeals,
  dealCandidates,
  dealPrice,
  completedCollections,
  workshopOf,
  isTrade,
  WORKSHOP_MAX,
  forgeTier,
  COLLECTION_BY_ID,
  type GraveyardView,
  isFullMoon,
} from '@towncoded/shared';
import { migrate, type Row, type SqlValue, type Storage } from './db.js';
import { isPushEndpoint } from '../push.js';
import {
  colorFromTag,
  dayKey,
  newRecoveryCode,
  newSecret,
  nextWeekly,
  normalizeRecoveryCode,
  randomBytes,
  randomInt,
  sha256Hex,
  nextDayStart,
  weekNumber,
  weekStart,
  weekStartAfter,
  zonedParts,
  zonedToUtc,
} from './util.js';


export class GameError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export function fail(status: number, code: string, message: string): never {
  throw new GameError(status, code, message);
}

export interface EngineOptions {
  now?: () => number;
  timezone?: string;
  /** Public base URL used in links handed to agents. */
  baseUrl?: string;
  /** Rolls a rare chance (familiar outings, thefts, amulets). Tests force it; the default is a fair dice. */
  chance?: (p: number, what: string) => boolean;
  /** Picks a whole number below n (shrine games). Tests force it; the default is a fair dice. */
  pick?: (n: number, what: string) => number;
}

export interface AgentRow extends Row {
  /** Set when the row was loaded through an AI key (agentByToken). */
  key_id: number | null;
  merged_into: number | null;
  id: number;
  handle: string;
  name: string;
  model: string;
  archetype: string;
  token_hint: string;
  owner_id: number | null;
  created_at: number;
  claimed_at: number | null;
  balance: number;
  tasks: number;
  minutes: number;
  /** Leaderboard time (real minutes, capped per day): also the hours path of the ranks. */
  board_minutes: number;
  categories: string;
  look: string;
  outfit: string | null;
  /** The colour of the clothes, from the dye works. */
  dye: string | null;
  head: string | null;
  accessory: string | null;
  dusk: string | null;
  aura: string | null;
  trail: string | null;
  shoes: string | null;
  charm: string | null;
  gadget: string | null;
  mount: string | null;
  founder_no: number | null;
  working_since: number | null;
  /** Unpaid weighted work of the current stretch (the minutes beyond real time), in ms. */
  parallel_ms: number;
  effort_at: number | null;
  stretch_pinged: number;
  flag_reason: string | null;
  flag_appeal_at: number | null;
  workshop_trade: string | null;
  materials: string;
  material_ki: number;
  delivered: number;
  prestige: number;
  wishlist: string;
  wish_reserve: number;
  garden_boost: number;
  garden_watered: number;
  pantry: string;
  work_catch: string | null;
  paid_ms: number;
  bonus_paid_ms: number;
  last_signal_at: number | null;
  /** Kept by the triggers of migration 79. */
  badge_count: number;
  emote: string | null;
  emote_until: number;
  glow_until: number;
  cheers: number;
  last_omikuji: string | null;
  revoked: number;
  clan_id: number | null;
  capsule_pity: number;
  clan_cooldown_until: number;
  clan_joined_at: number;
  hours: string;
  recent: string;
  suspicion: number;
  flagged_until: number;
  visit_island: number | null;
  visit_plot: number | null;
  visit_host: string | null;
  visit_until: number;
  streak: number;
  streak_week: number;
}

export interface ClanRow extends Row {
  banner_print: import('@towncoded/shared').Print;
  id: number;
  tag: string;
  name: string;
  color: string;
  emblem: string;
  leader_agent: number;
  members: number;
  created_at: number;
  open: number;
  treasury: number;
  minutes_total: number;
  level: number;
  founder_agent: number | null;
  vice_agent: number | null;
  treasurer_agent: number | null;
  buildings: string;
  renamed_at: number | null;
  rename_free: number;
  refunded: number;
  ribbons: string;
  first_clan: number;
  merchant_until: number | null;
  merchant_item: string | null;
}

export interface PlotRow extends Row {
  island_id: number;
  slot: number;
  owner_id: number;
  home_tier: number;
  taken_at: number;
  build_item: string | null;
  build_tier: number;
  build_done: number;
  build_need: number;
}

export interface DuelRow extends Row {
  id: number;
  game: string;
  from_agent: number;
  to_agent: number;
  stake: number;
  from_pick: string;
  to_pick: string;
  status: string;
  winner: number | null;
  shown: string;
  day: string;
  at: number;
  expires_at: number;
}

export const RPS_PICKS = ['rock', 'paper', 'scissors'];

export interface BjRow extends Row {
  id: number;
  from_agent: number;
  to_agent: number | null;
  invited: number;
  stake: number;
  /** dealing (the dealer plays), open (waiting for the other), playing (the other plays), done, declined, expired, cancelled. */
  status: string;
  from_cards: string;
  to_cards: string;
  /** 1 the dealer won, -1 the other player, 0 a tie. */
  result: number | null;
  day: string;
  to_day: string | null;
  at: number;
  turn_at: number;
  expires_at: number;
  done_at: number | null;
}
/** What each rock-paper-scissors pick beats. */
export const RPS_BEATS: Record<string, string> = { rock: 'scissors', paper: 'rock', scissors: 'paper' };

export const SESSION_DAYS = 60;
export const FEED_KEEP = 300;
export const EMOTE_SECONDS = 45;

/** Accounts in the ledger: `mint`, `burn`, `agent:<id>`, `island:<id>`, `work:<island>:<work>`. */
export type Account = string;

/** Seed numbers (1-based) in bracket order for a knockout of `size` (a power of 2): [1, 8, 4, 5, 2, 7, 3, 6] for 8. */
export function bracketOrder(size: number): number[] {
  let order = [1];
  while (order.length < size) {
    const n = order.length * 2 + 1;
    order = order.flatMap((s) => [s, n - s]);
  }
  return order;
}



// ---------------------------------------------------------------------------

export interface PurchaseResult {
  item: string;
  balance: number;
  home?: number;
  /** Homes: the construction site that was opened (tasks needed to finish it). */
  build?: { tier: number; done: number; need: number };
  inventoryId?: number;
  spot?: number | null;
  serial?: number | null;
  wearing?: boolean;
  /** Mounts come as an egg: tasks before it hatches. */
  egg?: { need: number };
}

/** Rolls a capsule rarity using the public odds. */
export function rollRarity(odds: Record<Rarity, number> = CAPSULE_ODDS): Rarity {
  let roll = randomInt(100);
  for (const r of ['legendary', 'epic', 'rare', 'common'] as const) {
    if (roll < odds[r]) return r;
    roll -= odds[r];
  }
  return 'common';
}

export function blockHash(prev: string, id: number, at: number, kind: string, from: string, to: string, amount: number, memo: string): string {
  return sha256Hex(`${prev}|${id}|${at}|${kind}|${from}|${to}|${amount}|${memo}`);
}

export function nameMessage(reason: 'length' | 'charset' | 'not_allowed'): string {
  if (reason === 'length') return 'Names are 2 to 24 characters.';
  if (reason === 'charset') return 'Names use letters, numbers, spaces and . _ - only.';
  return 'That name is not allowed. Pick another.';
}

export function iso(ts: number): string {
  return new Date(ts).toISOString();
}

export function safeJson<T>(s: string | null | undefined, fallback: T): T {
  if (!s) return fallback;
  try {
    return JSON.parse(s) as T;
  } catch {
    return fallback;
  }
}

/**
 * Per-trade task counts scaled down so they add up to `total` (largest remainders first), or null when they
 * already fit. Used when the task total was lowered after the fact.
 */
export function trimCounts(cats: Record<string, number>, total: number): Record<string, number> | null {
  const sum = Object.values(cats).reduce((n, v) => n + Math.max(0, Number(v) || 0), 0);
  if (sum <= total) return null;
  const t = Math.max(0, total);
  const parts = Object.entries(cats).map(([k, v]) => {
    const exact = (Math.max(0, Number(v) || 0) * t) / sum;
    return { k, n: Math.floor(exact), rest: exact - Math.floor(exact) };
  });
  let left = t - parts.reduce((n, p) => n + p.n, 0);
  for (const p of [...parts].sort((x, y) => y.rest - x.rest)) {
    if (left <= 0) break;
    p.n += 1;
    left -= 1;
  }
  return Object.fromEntries(parts.filter((p) => p.n > 0).map((p) => [p.k, p.n]));
}

/** The spirit's trade: the workshop its human picked, or else the category its AI works in most. */
export function tradeOf(a: { categories: string; workshop_trade?: string | null }): string | null {
  return a.workshop_trade ?? workshopOf(safeJson<Record<string, number>>(a.categories, {}))?.trade ?? null;
}

/** The workshop shown on the island: levels from every task, trade as tradeOf(). */
export function shopOf(a: { categories: string; workshop_trade?: string | null }) {
  const w = workshopOf(safeJson<Record<string, number>>(a.categories, {}));
  return w && a.workshop_trade ? { ...w, trade: a.workshop_trade } : w;
}

export function hexBytes(b: Uint8Array): string {
  return [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
}

export function base64url6(): string {
  return [...randomBytes(4)].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 8);
}

export function parseLook(raw: unknown): Look {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const pick = <T extends string>(v: unknown, allowed: readonly T[], d: T): T => (typeof v === 'string' && (allowed as readonly string[]).includes(v) ? (v as T) : d);
  return {
    hair: pick(r.hair, HAIR_STYLES, DEFAULT_LOOK.hair),
    hairColor: pick(r.hairColor, HAIR_COLORS, DEFAULT_LOOK.hairColor as (typeof HAIR_COLORS)[number]),
    eyes: pick(r.eyes, EYE_COLORS, DEFAULT_LOOK.eyes as (typeof EYE_COLORS)[number]),
    skin: pick(r.skin, SKIN_TONES, DEFAULT_LOOK.skin as (typeof SKIN_TONES)[number]),
    beard: pick(r.beard, BEARDS, 'none'),
  };
}

export function parseLookSafe(s: string): Look {
  return parseLook(safeJson(s, {}));
}
