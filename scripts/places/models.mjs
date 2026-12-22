import { landmarks } from './landmarks.mjs';

const PUBLIC = { roof: 'public-roof', lamp: 'public-lamp', cool: 'public-cool-light', water: 'public-water', green: 'public-evergreen' };
/** The pagoda is seen from farther away than the rest. */
const BIG = { 'sky-pagoda': { error: 0.018, far: 0.06 }, traveler: { error: 0.004 }, 'greater-torii': { far: 0.05 } };
/** File in the assets → how it is made, and what the game calls its materials. */
export const MODELS = Object.fromEntries(Object.entries(landmarks).map(([name, make]) => [`luoghi/${name}-v3`, { make, names: PUBLIC, ...(BIG[name] ?? {}) }]));
