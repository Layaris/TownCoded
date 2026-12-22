import { FISH } from '@towncoded/shared';

const fish = new Set(FISH.map((f) => f.id));
/** The drawing of a fish or a vegetable of the album. The fish are photos of the sculpted ones: a new model, a new number. */
export const albumArt = (id: string) => `/assets/towncoded-3d-v1/immagini-album/${id}${fish.has(id) ? '-v2.webp' : '.png'}`;
