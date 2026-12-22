import type { MountKind } from '@towncoded/shared';
import { strike } from './audio/mixer';

/**
 * The voices of the mounts, one for each animal. `call` when somebody gets on, `act` when it does what only it can do,
 * `wing` for each beat of a flyer.
 */
export type MountSay = 'call' | 'act' | 'wing';

/** `young` is a cub: the same throat, smaller, so higher and shorter. */
export function mountSound(kind: MountKind, say: MountSay, near = 1, young = false, pan = 0): void {
  // A dragon beats the air, all the others only brush it.
  if (say === 'wing') return void strike(kind === 'dragon_sky' ? 'mounts/wing.dragon' : 'mounts/wing.soft', near, { pan, vary: 0.07, gain: 0.55 });
  strike(`mounts/${kind}.${say}`, near, { pan, rate: young ? 1.55 : 1, gain: young ? 0.7 : 1, vary: 0.04, echo: 0.2 });
}
