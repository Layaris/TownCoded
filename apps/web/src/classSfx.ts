import { type SkillId } from '@towncoded/shared';
import { strike, type How } from './audio/mixer';
import { type Clip } from './audio/packs';

/** The voices of the abilities: recordings of the packs a duel has already loaded, played at another pitch and together. */
export type ClassNote = SkillId | 'dash' | 'cloud' | 'sprung' | 'picked' | 'reveal';
const SAYS: Record<ClassNote, readonly (readonly [Clip, How?])[]> = {
  shadow: [['aura/rush', { rate: 0.7, gain: 0.9, echo: 0.3 }], ['aura/off', { rate: 0.8 }]],
  smoke: [['fight/swing', { rate: 0.75 }]],
  cloud: [['aura/burst', { rate: 0.6, gain: 1 }], ['aura/off', { rate: 0.55, gain: 1.2, echo: 0.3 }]],
  slash: [['fight/charge', { rate: 1.5, gain: 0.7, dur: 0.25 }]],
  dash: [['aura/rush', { rate: 1.35 }], ['fight/bokken.strike', { rate: 1.25, echo: 0.3 }]],
  mirror: [['fight/parry', { rate: 1.4, gain: 0.5, echo: 0.35 }]],
  seal: [['special/ofuda.rise', { gain: 0.6, rate: 1.3, dur: 0.5 }]],
  sprung: [['special/ofuda.land', { gain: 0.7, rate: 1.3 }], ['aura/clash', { rate: 1.2, gain: 0.7 }]],
  paper: [['aura/bolt', { rate: 0.8 }], ['aura/bolt', { rate: 0.95, after: 0.07 }], ['aura/bolt', { rate: 1.1, after: 0.14 }]],
  quake: [['fight/charge', { rate: 0.7, gain: 0.8, dur: 0.4 }], ['aura/boom', { rate: 0.65, after: 0.42, gain: 0.9 }], ['fight/smash', { rate: 0.6, after: 0.43 }]],
  stone: [['fight/break', { rate: 0.6 }], ['fight/block', { rate: 0.55, after: 0.12 }]],
  bell: [['fight/gong', { rate: 1.9, after: 0.15, gain: 0.7, echo: 0.4 }]],
  circle: [['aura/full', { rate: 0.75, gain: 0.7, echo: 0.4 }]],
  picked: [['fight/parry', { rate: 0.9, gain: 0.4 }]],
  reveal: [['aura/full', { rate: 1.1, gain: 0.4 }]],
};
export function classSound(kind: ClassNote, near = 1, pan = 0): void {
  for (const [clip, how] of SAYS[kind]) strike(clip, near, { vary: 0.03, pan, ...how });
}
