import { EYE_COLORS, HAIR_COLORS, HAIR_STYLES, BEARDS, SKIN_TONES, DEFAULT_LOOK, type Look } from './catalog.js';
import { type FighterInfo } from './combat.js';
import { type AgentView } from './types.js';
import { checkName } from './validate.js';

/**
 * Duels for whoever has no spirit: a borrowed body, a name, and the same fights as on the island (`Fight`), only for fun. Nothing of them is
 * kept: no Ki, no bets, no experience, no ranking, neither for the guest nor for the player who fights them. They happen on an island of
 * their own (the one of the trial page), so nobody else sees them.
 */

/** Where the duels of the guests happen. Never the island of somebody: only its shape, and the homes of the trial world (`trialWorld.ts`). */
export const ARENA_PLACE = { island: 1, rings: 0, homes: [0, 1, 2, 4, 6, 8, 10] } as const;

/** What a guest can wear: looks only, like everything worn in a duel. */
export const GUEST_OUTFITS = ['happi', 'hakama', 'kimono', 'haori', 'kitsune_robe'] as const;
export const GUEST_HEADS = [null, 'hachimaki', 'kasa', 'cat_ears', 'kitsune_mask'] as const;
export const GUEST_AURAS = ['aura_petals', 'aura_fireflies', 'aura_kitsunebi', 'aura_golden', 'aura_azure'] as const;

export type ArenaWorn = Partial<Pick<AgentView, 'outfit' | 'head' | 'accessory' | 'aura' | 'dye'>>;
/** Somebody who fights in the arena, as the page of the other one draws them. */
export interface ArenaBody extends FighterInfo {
  look: Look;
  worn: ArenaWorn;
  guest: boolean;
}
export interface GuestMade {
  name: string;
  look: Look;
  worn: { outfit: (typeof GUEST_OUTFITS)[number]; head: (typeof GUEST_HEADS)[number]; aura: (typeof GUEST_AURAS)[number] };
}

const among = <T>(list: readonly T[], v: unknown, or: T): T => list.find((x) => x === v) ?? or;
/** A guest as the page describes it: only a name that passes the rules of every name, and things from the lists. Null: the name is refused. */
export function readGuest(raw: unknown): GuestMade | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as { name?: unknown; look?: Record<string, unknown>; worn?: Record<string, unknown> };
  const name = checkName(r.name);
  if (!name.ok) return null;
  const l = r.look ?? {}, w = r.worn ?? {};
  return {
    name: name.name,
    look: {
      hair: among(HAIR_STYLES, l.hair, DEFAULT_LOOK.hair),
      hairColor: among<string>(HAIR_COLORS, l.hairColor, DEFAULT_LOOK.hairColor),
      eyes: among<string>(EYE_COLORS, l.eyes, DEFAULT_LOOK.eyes),
      skin: among<string>(SKIN_TONES, l.skin, DEFAULT_LOOK.skin),
      beard: among(BEARDS, l.beard, 'none'),
    },
    worn: { outfit: among(GUEST_OUTFITS, w.outfit, 'kimono'), head: among(GUEST_HEADS, w.head, null), aura: among(GUEST_AURAS, w.aura, 'aura_golden') },
  };
}

/** The word of a private invitation: letters and digits that cannot be mistaken for one another. */
export const ROOM_LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const roomOf = (raw: unknown): string | null => (typeof raw === 'string' && /^[A-HJKMNP-Z2-9]{6}$/.test(raw) ? raw : null);

export interface ArenaPlayer {
  handle: string;
  name: string;
  guest: boolean;
  busy: boolean;
}
export interface ArenaAsk {
  id: number;
  from: { handle: string; name: string; guest: boolean };
  to: { handle: string; name: string };
  left: number;
}
/** Why the server said no. */
export type ArenaNo = 'name' | 'full' | 'rest' | 'busy' | 'gone' | 'wait' | 'signin' | 'self' | 'slow';
export type ArenaMessage =
  /** In: who we are, the word for a friend, and the secret that brings back a line that broke. */
  | { type: 'arena_in'; me: ArenaBody; room: string; key: string }
  /** Who can be challenged: people of this page, and players with the site open. */
  | { type: 'arena_here'; here: ArenaPlayer[]; isle: ArenaPlayer[] }
  | { type: 'arena_ask'; ask: ArenaAsk; /** We are the one who asks. */ mine: boolean }
  | { type: 'arena_answer'; id: number; how: 'yes' | 'no' | 'gone' | 'coming'; name: string }
  | { type: 'arena_rival'; rival: ArenaBody }
  | { type: 'arena_no'; why: ArenaNo };

/** To the page of a player on the island: a guest would like to fight. */
export interface ArenaCall {
  type: 'arena_call';
  /** Null: that challenge is over. */
  ask: ArenaAsk | null;
}
