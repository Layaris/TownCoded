import { sfxOn, strike } from './audio/mixer';
import { PACKS, type Clip } from './audio/packs';

/** The voice of each pet. A new pet needs its recording in scripts/sounds/beasts.py, named like its item. */
const clipOf = (id: string) => `pets/${id}` as Clip;
export const hasVoice = (id: string) => clipOf(id) in PACKS.pets.clips;

let last = 0;
/** What this pet says. `near`: from 0 far away to 1. `young`: small ones have a higher voice. Never two in the same moment. */
export function petVoice(id: string, near = 1, young = false, pan = 0): void {
  if (!hasVoice(id) || near < 0.06 || !sfxOn() || performance.now() - last < 250) return;
  last = performance.now();
  strike(clipOf(id), near * near, { rate: young ? 1.22 : 1, gain: young ? 0.8 : 1, vary: 0.05, pan });
}
/** Seconds until a pet that nobody touches speaks again. */
export const nextCall = () => 14 + Math.random() * 26;
