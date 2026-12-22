import { CROPS, FISH } from '@towncoded/shared';

const sculpted = new Set([...FISH, ...CROPS].map((e) => e.id));
/** The drawing of a fish or a vegetable of the album: photos of the sculpted ones (vegetables: scripts/scenery/harvest.py). A new model, a new number. */
export const albumArt = (id: string) => `/assets/towncoded-3d-v1/immagini-album/${id}${sculpted.has(id) ? '-v2.webp' : '.png'}`;
