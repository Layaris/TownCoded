import { strike } from './audio/mixer';

/**
 * The voice of the energy in a duel: the aura that swells while it is held, the shots, the blasts. Built by us
 * (scripts/sounds), nothing taken from films, series or other games.
 */

/** The pitch climbs for this many seconds, about as much as filling the energy takes. */
const CLIMB = 2.7;
/** The part of the recording that goes round: four seconds, away from both ends. */
const ROUND = [0.15, 4.15] as const;

export interface AuraVoice {
  /** The energy is full: a bright chord over the hum. */
  full(): void;
  stop(): void;
}
/** Starts the sound of an aura being gathered. It goes on until `stop`. */
export function auraVoice(near = 1, pan = 0): AuraVoice | null {
  strike('aura/ignite', near, { pan, vary: 0.03 });
  const bed = strike('aura/loop', near, { loop: ROUND, vary: 0, pan, echo: 0.08 });
  if (bed) {
    const a = bed.src.context, t = a.currentTime;
    // It goes on for seconds: well under the blows, which are short.
    bed.level.gain.setValueAtTime(0.0001, t);
    bed.level.gain.exponentialRampToValueAtTime(near * 0.36, t + 0.14);
    bed.level.gain.linearRampToValueAtTime(near * 0.62, t + CLIMB);
    bed.src.playbackRate.setValueAtTime(0.92, t);
    bed.src.playbackRate.linearRampToValueAtTime(1.45, t + CLIMB);
  }
  let over = false;
  return {
    full: () => void (over || strike('aura/full', near, { pan, vary: 0 })),
    stop() {
      if (over) return;
      over = true;
      bed?.stop(0.2);
      strike('aura/off', near, { pan });
    },
  };
}

export type EnergyNote = 'bolt' | 'gather' | 'blast' | 'burst' | 'boom' | 'clash' | 'back' | 'rush';
/** Everything else the energy does. */
export function energySound(kind: EnergyNote, near = 1, pan = 0): void {
  strike(`aura/${kind}`, near, { pan, vary: kind === 'bolt' || kind === 'burst' || kind === 'rush' ? 0.06 : 0.015, echo: kind === 'boom' || kind === 'clash' ? 0.2 : 0.1 });
}
