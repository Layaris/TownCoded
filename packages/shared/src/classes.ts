import { RULES } from './rules.js';

/**
 * Classes of the duels: chosen before the first round, kept secret until the first ability is used. A class changes how
 * much its spirit can take, how hard it hits and how fast it walks (RULES.fight.classes), and brings two abilities
 * (RULES.fight.skills), one for a short press and one for a long press of the same key.
 */
export const FIGHT_CLASSES = ['ninja', 'samurai', 'onmyoji', 'oni', 'miko'] as const;
export type FightClass = (typeof FIGHT_CLASSES)[number];
export const SKILLS = ['shadow', 'smoke', 'slash', 'mirror', 'seal', 'paper', 'quake', 'stone', 'bell', 'circle'] as const;
export type SkillId = (typeof SKILLS)[number];
/** Short press, long press. */
export const CLASS_SKILLS: Record<FightClass, readonly [SkillId, SkillId]> = {
  ninja: ['shadow', 'smoke'],
  samurai: ['slash', 'mirror'],
  onmyoji: ['seal', 'paper'],
  oni: ['quake', 'stone'],
  miko: ['bell', 'circle'],
};
export const classOf = (id: unknown): FightClass | null => FIGHT_CLASSES.find((c) => c === id) ?? null;

/** Without a class (the king of the hill) everybody is the same. */
const EVEN = { life: 1, power: 1, pace: 1 };
export const bodyOf = (c: FightClass | null | undefined): { life: number; power: number; pace: number } => (c ? RULES.fight.classes[c] : EVEN);

/** The choice, from a walking page: `{"c":"oni"}`. Null when it is not one. */
export function readPick(message: unknown): FightClass | null {
  if (typeof message !== 'string' || message.length > 24) return null;
  return classOf(/^\{"c":"([a-z]+)"\}$/.exec(message)?.[1]);
}

/** Said only to who chose: nobody else is told before the first ability. */
export interface FightClassNews {
  type: 'fight_class';
  id: number;
  cls: FightClass;
}
