import { sculpted } from './sculpted';

/** The pedestal of the champion of the month and its cushion, sculpted by scripts/places/play.mjs. Feet at y = 0, the front looks along z. */

export const PLINTH = 1.02;
export const plinthModel = () => sculpted('giochi/plinth').near;
/** What waits for the first champion: a red cushion, for the crown. */
export const cushionModel = () => sculpted('giochi/cushion-v2').near;
