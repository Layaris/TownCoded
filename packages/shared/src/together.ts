import { baseItem } from './catalog.js';

/**
 * Being on the island together: gestures, sitting down, using the decorations, high fives and rides on somebody's
 * shoulders. Everything travels on the walking socket as short words and is kept only in memory.
 */
export const POSES = ['wave', 'bow', 'dance', 'five', 'ground', 'seat', 'edge', 'soak'] as const;
export type SpiritPose = (typeof POSES)[number];
/** The ones on the wheel, for whoever is standing. The last three of `POSES` need a place to sit. */
export const GESTURES = ['wave', 'five', 'dance', 'ground', 'bow'] as const;
/** Seconds a gesture lasts; the others go on until the spirit moves. */
export const POSE_SECONDS: Partial<Record<SpiritPose, number>> = { wave: 2.4, bow: 1.9, five: 8 };

/** Decorations that do something when a spirit touches them, shiny and mythic versions included. */
export const USABLES = ['taiko_drum', 'arcade_cabinet', 'koi_pond', 'wind_chime'] as const;
export type Usable = (typeof USABLES)[number];
export function usableOf(item: string): Usable | null {
  const base = baseItem(item) as Usable;
  return USABLES.includes(base) ? base : null;
}

export type TogetherWord =
  | { pose: SpiritPose | null }
  | { use: [slot: number, spot: number] }
  /** `ask`: climb on that spirit's shoulders. `off`: get down, or put down. `throw`: with the heading. */
  | { carry: 'ask'; to: string }
  | { carry: 'yes' | 'no' | 'off' }
  | { carry: 'throw'; yaw: number };

/** A word from a walking page. Null when it is not one of these. */
export function readTogether(message: unknown): TogetherWord | null {
  if (typeof message !== 'string' || message.length > 64) return null;
  const pose = /^\{"p":"([a-z]+)"\}$/.exec(message)?.[1];
  if (pose) return pose === 'stop' ? { pose: null } : (POSES as readonly string[]).includes(pose) ? { pose: pose as SpiritPose } : null;
  const use = /^\{"u":\[(\d{1,3}),(\d{1,2})\]\}$/.exec(message);
  if (use) return { use: [Number(use[1]), Number(use[2])] };
  const to = /^\{"c":"ask","to":"([A-Za-z0-9_-]{1,40})"\}$/.exec(message)?.[1];
  if (to) return { carry: 'ask', to };
  const yaw = /^\{"c":"throw","a":(-?\d{1,4})\}$/.exec(message)?.[1];
  if (yaw) return { carry: 'throw', yaw: Number(yaw) / 100 };
  const word = /^\{"c":"(yes|no|off)"\}$/.exec(message)?.[1];
  return word ? { carry: word as 'yes' | 'no' | 'off' } : null;
}

/** What the pages looking at the island hear. */
export type TogetherMessage =
  | { type: 'pose'; handle: string; pose: SpiritPose | null }
  | { type: 'five'; who: [string, string] }
  | { type: 'use'; handle: string; at: [slot: number, spot: number] }
  | { type: 'carry'; by: string; who: string; how: 'up' | 'off' | 'throw'; push?: [number, number, number] };
/** The last thing said to a page that opens its line: what goes on there now. Whatever else it remembers is over. */
export interface StillOn {
  type: 'now';
  fights: number[];
  game: number | null;
  riders: string[];
  lines: string[];
}
/** What only one human hears, on any page: somebody asks for a ride, a friend is walking on their island. */
export type CompanyMessage =
  | { type: 'carry_ask'; from: { handle: string; name: string } }
  | { type: 'carry_no'; name: string }
  | { type: 'friend_here'; handle: string; name: string; island: number };

/** The record of today on one arcade cabinet; `record`: the game just sent has beaten it. */
export interface ArcadeView {
  top: { handle: string; name: string; score: number } | null;
  record: boolean;
}
