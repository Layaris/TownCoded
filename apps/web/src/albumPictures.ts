import { graphicsAssets } from './three/graphics';

/** The vegetables, photographed from the models of scripts/scenery/harvest.py. A new photo needs a new number: these files are cached for a year. */
const HARVEST = new Set(['daikon', 'cabbage', 'cucumber', 'eggplant', 'sweet_potato', 'tomato', 'corn', 'strawberry']);

/** The picture of a fish or a vegetable in the album, the kitchen and the harvest. */
export const albumPicture = (id: string) => `${graphicsAssets}/immagini-album/${id}${HARVEST.has(id) ? '-v2.webp' : '.png'}`;
