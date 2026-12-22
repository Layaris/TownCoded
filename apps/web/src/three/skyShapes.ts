import type { SeasonTheme } from '@towncoded/shared';
import { AUTUMN, sculpted, type Sculpted } from './sculpted';

/**
 * The things of the sky course and of the players' courses, sculpted by scripts/places/sky.mjs. Steps are one tile in
 * radius with their top at y = 0, so the scene only has to place and scale them.
 */
/** What lies on the steps: the grass of the season or snow. */
export type Cover = 'grass' | 'autumn' | 'snow';
export const coverOf = (season: SeasonTheme): Cover => (season === 'yuki' ? 'snow' : season === 'momiji' ? 'autumn' : 'grass');
/** `again`: the end of the name of who was sculpted a second time (browsers keep a file for a year). */
const dressed = (name: string, again = '') => (cover: Cover): Sculpted => sculpted(`percorsi/${name}${cover === 'snow' ? '-snow' : ''}${again}${cover === 'autumn' ? AUTUMN : ''}`);

export const stoneStep = dressed('stone', '-v2');
/** Paved, with a stone lantern on its far edge: a fall comes back here. */
export const lanternStep = dressed('lantern', '-v3');
/** A cloud flat enough to stand on. */
export const cloudStep = () => sculpted('percorsi/cloud');
/** Old planks held by a rope: they give way a moment after being touched. */
export const plankStep = () => sculpted('percorsi/plank');
export const mushroom = dressed('mushroom', '-v3');
/** Where the cap of the mushroom tops out, for a cap one tile wide. */
export const CAP = 0.588;
/** The boulder where the climb starts: 1.35 wide, 0.92 tall, standing on the grass. */
export const startRock = dressed('start', '-v2');
/** The islet over the clouds, 2.5 wide. The last step is on the side of +z: a torii stands there, the bell in front of it. */
export const summit = dressed('top', '-v4');
/** What swings when it rings, around the point where it hangs: BELL over the lawn of the islet. */
export const summitBell = () => sculpted('percorsi/bell-v2');
export const BELL = { y: 1.68, z: -0.85 };
/** The start of a player's course: a round stone on the grass, a pole and a pennant. */
export const flagModel = () => sculpted('percorsi/flag');
