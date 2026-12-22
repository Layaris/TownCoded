import { RULES } from './rules.js';
import { type Rival } from './sparring.js';

/**
 * Fighting styles: other ways to do the same moves, unlocked with the experience of the duels. Looks and sounds only:
 * reach, times and damage are the same for all (RULES.fight), so whoever plays better wins.
 */
export const FIGHT_STYLES = ['fists', 'bokken', 'fan', 'spear', 'beads'] as const;
export type FightStyle = (typeof FIGHT_STYLES)[number];

/** The style worn, as kept in the database: anything unknown is bare hands. */
export const styleOf = (id: unknown): FightStyle => FIGHT_STYLES.find((s) => s === id) ?? 'fists';
/** Level 1 has the hands; each next one brings the next style. */
export const styleLevel = (s: FightStyle) => FIGHT_STYLES.indexOf(s) + 1;
export const fightLevel = (xp: number) => RULES.fight.growth.levels.filter((need) => xp >= need).length;

/** How far a fighter has come. */
export interface FightGrowth {
  xp: number;
  style: FightStyle;
  /** The special made by the player, if any (`moves.ts`). */
  move?: string;
}
/** Said to each of the two when a duel is over. */
export interface FightGain extends FightGrowth {
  type: 'fight_xp';
  gain: number;
  /** It was the practice with the master. */
  practice?: { level: Rival; won: boolean; tokens: number; /** Only to train: today's prize had already been played for. */ free?: true };
}
