import { RULES } from './rules.js';

/**
 * The special move made by the player: a shape, a colour and a voice, kept as `ray.3.sun`. It changes what is seen and
 * heard; reach, times and damage are those of every special (RULES.fight.special).
 */
export const MOVE_SHAPES = ['ray', 'orb', 'wave', 'rain'] as const;
export type MoveShape = (typeof MOVE_SHAPES)[number];
/** The voices are those of the specials of the auras. */
export const MOVE_VOICES = ['ofuda', 'petals', 'fireflies', 'foxfire', 'sun', 'thunder', 'rift', 'dragon', 'will', 'abyss'] as const;
export type MoveVoice = (typeof MOVE_VOICES)[number];
export interface OwnMove {
  shape: MoveShape;
  /** Place in RULES.fight.move.colors. */
  color: number;
  voice: MoveVoice;
}

export const packMove = (m: OwnMove) => `${m.shape}.${m.color}.${m.voice}`;
/** Null when it is not one: the aura decides, as always. */
export function readMoveLook(text: unknown): OwnMove | null {
  if (typeof text !== 'string' || text.length > 24) return null;
  const [shape, color, voice, more] = text.split('.');
  const s = MOVE_SHAPES.find((x) => x === shape), v = MOVE_VOICES.find((x) => x === voice), c = Number(color);
  return s && v && more === undefined && /^\d$/.test(color ?? '') && c < RULES.fight.move.colors.length ? { shape: s, color: c, voice: v } : null;
}
/** The fight level a move needs: the highest of its parts. */
export const moveLevel = (m: OwnMove) => Math.max(RULES.fight.move.shapes[m.shape], RULES.fight.move.colors[m.color]!);
