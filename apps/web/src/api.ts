import { hearClock } from './townClock';
import type { AgentView, LedgerBlock, WorldSnapshot } from '@towncoded/shared';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

/** Writes still waiting for their answer: a button that caused one shows it (pressed.ts). */
let posts = 0;
export const openPosts = () => posts;

let resting = false;

async function request<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
  const res = await fetch(`/api/v1${path}`, {
    method,
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
    credentials: 'same-origin',
  });
  hearClock(Date.parse(res.headers.get('date') ?? ''));
  const read = (await res.json().catch(() => null)) as { error?: string; message?: string } | null;
  // Fine, but it is a page of whoever stands in between (the Wi-Fi of a hotel): not an answer.
  if (res.ok && !read) throw new ApiError(502, 'error', 'Unreadable answer');
  const data = read ?? {};
  // The day's allowance of the free plan is over: the page says until when (UpdateNotice).
  const shut = data.error === 'world_resting';
  if (shut !== resting && (shut || res.ok)) window.dispatchEvent(new CustomEvent('tc-resting', { detail: (resting = shut) }));
  if (!res.ok) throw new ApiError(res.status, data.error ?? 'error', data.message ?? `Request failed (${res.status})`);
  return data as T;
}

const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));
/** The line dropped, or something between us and the town: not a no of the town. */
const passing = (e: unknown) => !(e instanceof ApiError) || (e.status >= 502 && e.code === 'error');
/** Asked again when the line is down, before anybody sees an error: only for what can be done twice without harm. */
async function insist<T>(ask: () => Promise<T>, waits: number[]): Promise<T> {
  for (const wait of waits)
    try {
      return await ask();
    } catch (e) {
      if (!passing(e)) throw e;
      await pause(wait);
    }
  return ask();
}
const patient = <T>(path: string) => insist(() => request<T>('GET', path), [600, 1800]);

/** Reads on their way: several pieces of a page that open together ask the same thing, and one answer is enough for all. */
const asking = new Map<string, Promise<unknown>>();
function read<T>(path: string): Promise<T> {
  // After a write everybody wants to know how it is now.
  if (posts) return patient<T>(path);
  const on = asking.get(path) ?? patient<T>(path).finally(() => asking.delete(path));
  asking.set(path, on);
  return on as Promise<T>;
}

/** Writes on their way: a double click is one press. Sent twice, it paid twice, or said “gone” over what had just worked. */
const writing = new Map<string, Promise<unknown>>();

export const api = {
  get: read,
  post: <T>(path: string, body: unknown = {}): Promise<T> => {
    const what = `${path} ${JSON.stringify(body)}`;
    const on = writing.get(what);
    if (on) return on as Promise<T>;
    posts++;
    asking.clear();
    const sent = request<T>('POST', path, body).finally(() => {
      posts--;
      writing.delete(what);
    });
    writing.set(what, sent);
    return sent;
  },
  /** The end of a run, a song or a climb: whoever did it can't do it again, so it waits for the line to come back. The server keeps the best. */
  finish: <T>(body: Record<string, unknown>): Promise<T> => insist(() => api.post<T>('/session/act', { ...body, step: 'finish' }), [600, 2500, 6000, 12_000]),
};

export interface Profile {
  agent: AgentView;
  minutes: number;
  claimedAt: number | null;
  wardrobe: string[];
  home: { tier: number; island: number; islandName: string; slot: number } | null;
  household: { handle: string; name: string; model: string }[];
  recent: { id: number; type: string; at: number; data: Record<string, unknown> }[];
  badges: { badge: string; at: number }[];
  /** Countable badges not earned yet: [have, goal]. */
  badgeProgress?: Record<string, [number, number]>;
  friends: Friend[];
  /** Familiars of this spirit resting in the graveyard. */
  graves?: number;
}

export interface ClanSummary {
  tag: string;
  name: string;
  color: string;
  emblem: string;
  members: number;
  minutes: number;
  leader: string | null;
  open: boolean;
  level?: number;
  firstClan?: boolean;
  /** Hours per active member this week (the clan board). */
  score?: number;
  active?: number;
}

export interface ClanBrief {
  tag: string;
  name: string;
  color: string;
  emblem: string;
}
export interface WarSide {
  opponent: ClanBrief | null;
  us: number;
  them: number;
  won: boolean | null;
}
export interface ClanWar {
  week: number;
  endsAt: number;
  now: WarSide | null;
  last: WarSide | null;
}
export interface DailyMissionsView {
  list: { id: string; goal: number; reward: number; value: number; done: boolean }[];
  bonus: number;
  allDone: boolean;
  resetsAt: number;
  /** Full days towards the weekly prize. */
  week: { done: number; days: number; prize: number };
}
export interface ChallengeRow {
  handle: string;
  name: string;
  days: number;
  total: number;
}
/** This week's challenge: the kind, my days, the top of the town and my friends. */
export interface ChallengeView {
  kind: string;
  endsAt: number;
  prizes: number[];
  mine: { days: number; total: number };
  top: ChallengeRow[];
  friends: ChallengeRow[];
}

export interface Activities {
  passport?: import('@towncoded/shared').Passport;
  currentDay?: string;
  income?: { day: string; earned: number; minutes: number; tasks: number }[];
  coast?: import('@towncoded/shared').CoastView;
  fish: { cursor?: number; ready?: number; left: number; nextAt: number; total: number; rod: number; perDay?: number };
  garden: { plantedAt: number | null; readyAt: number | null; boostMs?: number; watered?: boolean; total: number; level: number; left: number; seed: string | null; hasPlot?: boolean };
  /** Fish the rod caught while the AI worked. */
  workFish?: { last: { species: string; tier: number; at: number } | null; today: number; perDay: number };
  biting?: { theme: string; night: boolean; rain: boolean };
  /** Harvested crops, food for pets going to the mountain. */
  pantry?: Record<string, number>;
  missions: DailyMissionsView;
  /** The season path of the human (only on the website, never for an agent token). */
  path?: import('@towncoded/shared').PathView;
  /** Album entry id → how many caught or harvested. */
  album: Record<string, number>;
  workshop?: WorkshopState;
  wishlist?: { wishlist: string[]; reserve: number };
  challenge?: ChallengeView;
  /** Boosts: price now and how many are left today (the expedition is priced per hour left). */
  boosts?: {
    garden: { left: number; price: number | null };
    fish: { left: number; price: number | null };
    expedition: { left: number; perHour: number; minKi: number };
  };
}
export interface WorkshopState {
  trade: string;
  chosen: boolean;
  switchKi: number;
  materials: Record<string, number>;
  progressKi: number;
  perPieceKi: number;
  delivered: number;
  commission?: { trade: string; finished: number; copies: number; soloAt: number } | null;
  offers?: { trade: string; handle: string; name: string }[];
  order: { need: Record<string, number>; got: Record<string, number>; done: boolean; mine: number; pieceKi: number; doneKi: number; endsAt: number; helpFrom: number } | null;
}
export interface AquariumFish { entry: string; first_at: number; island: string | null }
export interface Interior {
  studio?: import('@towncoded/shared').StudioView;
  aquarium?: AquariumFish[];
  handle: string;
  name: string;
  home: number;
  slots: number;
  /** Upper floors built (1, 2) and rooms, each with its own slots numbered from firstSlot. */
  floors?: number[];
  rooms?: { id: string; floor: number; firstSlot: number; slots: number }[];
  /** Fish the aquarium can show (more with the aquarium room). */
  aquariumSize?: number;
  items: { slot: number; item: string; serial: number | null; inventoryId: number }[];
}

export interface ClanMissionView {
  id: string;
  icon: string;
  kind: string;
  goal: number;
  value: number;
  done: boolean;
}

export interface ClanDetail extends Omit<ClanSummary, 'members'> {
  war?: ClanWar;
  createdAt: number;
  week: number;
  members: AgentView[];
  pending: number;
  level: number;
  hours: number;
  nextLevelHours: number | null;
  treasury: number;
  buildings: string[];
  slots: number;
  vice: string | null;
  treasurer: string | null;
  founder: string | null;
  firstClan: boolean;
  ribbons: Record<string, number>;
  renameFree: boolean;
  renamedAt: number | null;
  daily: ClanMissionView & { reward: number };
  weekly: ClanMissionView[] | null;
  chapters: number;
  board: { hours: number; active: number; score: number };
  print?: import('@towncoded/shared').Print;
  yokai: { id?: number; kind: string; endsAt: number; hp: number; damage: number; defeated: boolean }[];
  merchant: { item: string; until: number; price: number } | null;
  fireworks: { minutes: number; goal: number; done: boolean };
  fishCup: { active: boolean; kg: number };
  working: number;
}

export interface ClanSwapView {
  id: number;
  give: string;
  want: string;
  pieces: number;
  created_at: number;
  other: string;
  other_name: string;
}

export interface ClanMine {
  supplies?: string[];
  rations?: number;
  clan: string | null;
  role?: 'leader' | 'vice' | 'treasurer' | 'member';
  perks?: boolean;
  perksAt?: number | null;
  depositLeft?: number;
  materials?: Record<string, number>;
  swapsIn?: ClanSwapView[];
  swapsOut?: ClanSwapView[];
  boughtMerchant?: boolean;
}

export interface ClanTourneyView {
  round: number;
  endsAt: number;
  matches: { round: number; a: ClanBrief | null; b: ClanBrief | null; aScore: number; bScore: number; winner: string | null }[];
}

export interface SessionInfo {
  ownerTag: string;
  /** Claude Code AIs that worked lately with an old TownCoded hook (the notice stays until they update). */
  oldHooks?: { handle: string; label: string | null; model: string }[];
  github: string | null;
  waiting: boolean;
  /** Notice (and push) each time one of the human's AIs finishes a task. */
  notifyTasks?: boolean;
  /** The human's notice switches (see NOTICE_PREFS in the shared rules). */
  notifyPrefs?: Record<string, boolean>;
  plot: { island: number; islandName: string; slot: number; home: number; build?: { tier: number; done: number; need: number } | null; ringVote?: import('@towncoded/shared').RingTheme | null } | null;
  agents: (AgentView & { tokenHint: string; revoked: boolean; minutes: number; keys: { id: number; label: string | null; model: string; hint: string; createdAt: number; hook?: number; notify?: boolean; activeSince?: number | null; signalAt?: number | null }[] })[];
  following: AgentView[];
  unread: number;
  /** Only true for the humans of the ADMIN_HANDLES spirits. */
  admin?: boolean;
}

export interface QuestProgress {
  id: string;
  goal: number;
  reward: number;
  value: number;
  done: boolean;
}

export interface Stats {
  handle: string;
  days: { day: string; minutes: number; tasks: number; earned: number; credits?: number; creditKi?: number }[];
  hours: number[];
  categories: Record<string, number>;
  week: {
    activeDays: number;
    streak: number;
    quests: QuestProgress[];
    /** Prizes of the week (2 and 3 missions) and of the month (full weeks). */
    tiers?: { done: number; week: { done: number; ki: number; reached: boolean }[]; monthWeeks: number; month: { weeks: number; ki: number }[] };
  };
  totals: { tasks: number; minutes: number; ki: number };
  /** Credits (hook v3): today's, the Ki they paid, and the trial or the cap per minute. */
  credits?: { trial: boolean; trialEnds: number | null; cap: number | null; unlockKi: number; today: number; kiToday: number; timeKiToday: number; hook: number | null };
  flaggedUntil: number | null;
  flagReason?: string | null;
  flagAppealed?: boolean;
}

export interface Notice {
  id: number;
  at: number;
  type: string;
  read: boolean;
  data: Record<string, unknown>;
}

export interface Friend {
  handle: string;
  name: string;
  points: number;
  level: 0 | 1 | 2;
}

export interface BoardRow {
  handle: string;
  name: string;
  level: number;
  minutes: number;
  aura?: 'rare' | 'epic' | 'legendary' | null;
}

export interface Leaderboard {
  /** Time worked, at most RULES.boardDailyMinutes a day: this week and all time. */
  weekly: BoardRow[];
  allTime: BoardRow[];
  weekEndsAt: number;
  /** `aura`: rarity of the rarest plot item the spirit's human owns (looks only). */
  byTasks: (AgentView & { aura?: 'rare' | 'epic' | 'legendary' | null })[];
  byKi: { handle: string; name: string; ki: number }[];
  /** Items owned, Ki given to the island and order pieces delivered. */
  byPrestige?: { handle: string; name: string; prestige: number }[];
}

export interface Listing {
  listingId: string;
  item: string;
  serial: number | null;
  price: number;
  seller: { handle: string; name: string };
  listedAt: string;
}

export interface Candle {
  day: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface ClientConfig {
  vapidPublicKey?: string | null;
  turnstileSiteKey: string | null;
  github: boolean;
  requireGithub: boolean;
}

export type { AgentView, LedgerBlock, WorldSnapshot };
