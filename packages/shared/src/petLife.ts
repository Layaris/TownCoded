import { RULES } from './rules.js';

export const PET_TRAITS = ['shy', 'keen', 'playful', 'dreamy'] as const;
export const PET_CHARMS = ['none', 'flower', 'star', 'crown'] as const;
export type PetCharm = (typeof PET_CHARMS)[number];
export interface PetLook {
  trait: (typeof PET_TRAITS)[number];
  charm: PetCharm;
  bond: number;
}
export interface PetStory extends PetLook {
  cared: boolean;
  age: number;
  trips: number;
  journal: { at: number; kind: 'care' | 'trip'; destination?: string; find?: string | null }[];
}

export function petTrait(id: number) {
  return PET_TRAITS[(Math.imul(id, 2654435761) >>> 30)]!;
}
export function charmLevel(id: PetCharm) {
  return RULES.petCharms[PET_CHARMS.indexOf(id)]!;
}
