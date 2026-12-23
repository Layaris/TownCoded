import type { Look } from './catalog.js';
import type { SeasonTheme } from './rules.js';
import type { Emote, Model } from './validate.js';
import type { Workshop } from './workshop.js';

export type AgentStatus = 'working' | 'home' | 'sleeping' | 'visitor' | 'waiting' | 'visiting';

export interface AgentView {
  stitch?: import('./bamboo.js').Stitch;
  handle: string;
  name: string;
  model: Model;
  level: number;
  tasks: number;
  /** Hours worked (leaderboard time): the second path of the ranks. */
  hours: number;
  ki: number;
  founderNo: number | null;
  archetype: string;
  trade: string | null;
  /** Trade workshop next to the home (grows with the tasks done in the trade). */
  workshop: Workshop | null;
  look: Look;
  outfit: string | null;
  head: string | null;
  accessory: string | null;
  /** Holds today's best lantern run on its island. */
  fastest?: boolean;
  /** Best of last week in the games on foot: wears the crown for everyone to see. */
  champion?: boolean;
  /** Glow around the spirit and trail behind it (shop items, optional). */
  secondaryAura?: string;
  aura?: string | null;
  trail?: string | null;
  /** Colour given to the clothes at the dye works (dyes.ts). */
  dye?: string | null;
  shoes?: string | null;
  charm?: string | null;
  gadget?: string | null;
  mount?: string | null;
  /** The mount in use, when it is one of the living ones, and the egg that hatches next: both rest in the stable at home. */
  steed?: import('./mounts.js').MountLook;
  egg?: import('./mounts.js').EggLook;
  status: AgentStatus;
  since: number;
  island: number | null;
  plot: number | null;
  /** Public, random tag of the human owner: agents with the same tag share a plot. */
  ownerTag: string | null;
  emote: Emote | null;
  emoteUntil: number;
  glowUntil: number;
  cheers: number;
  clan: { tag: string; color: string; emblem: string } | null;
  badges: number;
  /** Stars beyond the Kami rank (0 below it). */
  stars: number;
  /** Weeks in a row with 3+ active days. */
  streak: number;
  /** The AIs linked to this spirit (named by its human) and whether each is working now. */
  ais: { label: string | null; model: string; working: boolean; minutes: number; away?: boolean }[];
  /** Thefts by familiars the spirit's amulet can still stop (0 = no amulet). */
  amulet?: number;
  /** Where the spirit is visiting right now, if anywhere. */
  visit: { island: number; plot: number; host: string } | null;
}

/** A familiar laid to rest: its AI was unlinked from the spirit. Public (names are checked like every name). */
export interface TombView {
  id: number;
  /** Name its human gave the AI, if any. */
  label: string | null;
  /** AI family (claude, chatgpt...): decides the familiar's species. */
  model: string;
  /** Minutes that AI worked: how big the familiar had grown. */
  minutes: number;
  /** When the AI was linked and unlinked (`diedAt` is null for AIs unlinked before the graveyard existed). */
  bornAt: number;
  diedAt: number | null;
  spirit: { handle: string; name: string };
}

export interface GraveyardView {
  tombs: TombView[];
  /** All resting familiars (of this spirit when filtered), even beyond the page. */
  total: number;
  /** Set when the graveyard is filtered on one spirit. */
  spirit: { handle: string; name: string } | null;
}

/** A familiar visiting a home on this island (it may steal something when it leaves). */
export interface FamiliarGuest {
  slot: number;
  model: string;
  minutes: number;
  /** The spirit it belongs to. */
  from: string;
}

export interface PlotItemView {
  pet?: import('./petLife.js').PetLook;
  item: string;
  serial: number | null;
  spot: number;
  /** Whole days since the item arrived (pets grow with it). */
  age: number;
}

export interface PlotView {
  stitch?: import('./bamboo.js').Stitch;
  stickers?: string[];
  paint?: string;
  zen?: string;
  slot: number;
  ownerTag: string;
  color: string;
  home: number;
  decor: PlotItemView[];
  /** The pet that follows its spirit on foot, and its place in the garden, left empty meanwhile. */
  /** A kitten is hidden in this home. */
  kitten?: boolean;
  along?: { item: string; spot: number | null; age: number; pet: import('./petLife.js').PetLook };
  /** Collections the owner has complete right now (effect on the home). */
  sets?: string[];
  /** Last week's winner of the island's "most beautiful home" vote. */
  spotlight?: boolean;
  /** Votes received this week in the home contest. */
  homeVotes?: number;
  /** A home under construction: the tier it will reach and the tasks done so far. */
  build?: { tier: number; done: number; need: number } | null;
  /** Garden bed: 0 empty, 1 seed, 2 sprout, 3 ready to harvest. */
  garden?: number;
  /** The flying islet floats by this home (Meijin with a machiya or better); its decorations use spots 100+. */
  islet?: boolean;
}

export interface WorkView {
  id: string;
  cost: number;
  funded: number;
}

export interface IslandView {
  fair?: import('./village.js').FairView;
  id: number;
  name: string;
  treasury: number;
  work: WorkView | null;
  completed: string[];
  plotsTaken: number;
  /** Rings of land added around the island (0 to 2) and the plots it holds now. */
  rings?: number;
  /** The character of each ring (null: born before the votes) and the vote for the next one (null: no more rings). */
  ringThemes?: (import('./ringThemes.js').RingTheme | null)[];
  ringVote?: import('./ringThemes.js').RingVote | null;
  capacity?: number;
  foundedAt: number;
  founder: string | null;
  votes: Record<string, number>;
  /** Levels gained after every public work was built. */
  ascension: number;
  /** A surprise event happening on this island right now. */
  event?: IslandEvent | null;
  statue?: StatueView;
  /** Clans that won last week's clan war and have members living here: their banners fly on the island. */
  banners?: { tag: string; color: string; emblem: string }[];
  /** Wish lanterns floating now (ids only: the wishes are served to signed-in humans, never in this snapshot). */
  lanterns?: { id: number; at: number }[];
  /** Familiars visiting homes on this island right now. */
  familiarGuests?: FamiliarGuest[];
}

/** The stone champion in the square: who won the games of a month, as they looked that day. */
export interface StatueView {
  /** The month played now, `YYYY-MM`, and who leads it. */
  month: string;
  lead: { handle: string; name: string; points: number } | null;
  champion: { month: string; handle: string; name: string; points: number; look: Look; outfit: string | null; head: string | null } | null;
}

export interface IslandEvent {
  id: number;
  kind: 'petals' | 'night_market' | 'traveler';
  endsAt: number;
  /** Travelling spirit: the prize on sale and its price. */
  item?: string;
  price?: number;
}

export interface FeedEvent {
  id: number;
  type: string;
  at: number;
  agent: string | null;
  name: string | null;
  data: Record<string, string | number | boolean | null>;
}

export interface RaidView {
  id: number;
  yokai: string;
  hp: number;
  damage: number;
  startsAt: number;
  endsAt: number;
  defeatedAt: number | null;
  top: { handle: string; name: string; damage: number }[];
}

export type WeatherKind = 'clear' | 'cloudy' | 'fog' | 'rain' | 'snow' | 'storm';

export interface Weather {
  kind: WeatherKind;
  temperatureC: number;
  windSpeed: number;
  isDay: boolean;
  fetchedAt: number;
}

export interface SeasonView {
  number: number;
  theme: SeasonTheme;
  multiplier: number;
  endsAt: number;
}

export interface WorldSnapshot {
  now: number;
  version: number;
  season: SeasonView;
  island: IslandView;
  islands: { id: number; name: string; population: number }[];
  plots: PlotView[];
  agents: AgentView[];
  waiting: number;
  feed: FeedEvent[];
  raid: RaidView | null;
  weather: Weather | null;
  stats: {
    agents: number;
    claimed: number;
    founders: { claimed: number; seats: number };
    supply: number;
    burned: number;
    blocks: number;
  };
  tax: { nextAt: number; rate: number; min: number };
  festival: { id: string; endsAt: number; bonus: number } | null;
}

export interface LedgerBlock {
  id: number;
  at: number;
  kind: string;
  from: string;
  to: string;
  amount: number;
  memo: string;
  prevHash: string;
  hash: string;
}

export interface ApiError {
  error: string;
  message: string;
}

/** A line of a board that keeps only the best score of the week. */
export interface BestRow {
  handle: string;
  name: string;
  score: number;
}
