import { clan } from './clan.mjs';
import { landmarks } from './landmarks.mjs';
import { rings } from './rings.mjs';
import { workshops } from './workshops.mjs';

const PUBLIC = { roof: 'public-roof', lamp: 'public-lamp', cool: 'public-cool-light', water: 'public-water', green: 'public-evergreen' };
/** The pagoda is seen from farther away than the rest. */
const BIG = { koi: { error: 0.0015 }, trophy: { error: 0.002 }, hall: { error: 0.010 }, court: { error: 0.006 }, dojo: { error: 0.008 }, 'sky-pagoda': { error: 0.018, far: 0.06 }, traveler: { error: 0.004 }, 'greater-torii': { far: 0.05 } };
const SHOP = { roof: 'workshop-roof', lamp: 'workshop-window', ember: 'workshop-ember' };
const CLAN = { lamp: 'andon', surface: 'pond-surface', tint: 'clan-color' };
/** On the rings of land everything is one of two things: still, or moved by the wind (see rings.mjs). */
const LAND = Object.fromEntries(['matte', 'roof', 'lacquer', 'glaze', 'brass', 'leaf', 'iron', 'lamp', 'cool', 'tint'].map((mat) => [mat, 'still']).concat([['green', 'sway-6']]));
const LEAFY = new Set(['grove', 'grove-b', 'firs', 'firs-b', 'maple', 'palms', 'palms-b', 'seaPine']);
const all = (list, file, options) => Object.fromEntries(Object.entries(list).map(([name, make]) => [file(name), { make, ...options, ...(BIG[name] ?? {}) }]));
/** File in the assets → how it is made, and what the game calls its materials. */
export const MODELS = {
  ...all(landmarks, (name) => `luoghi/${name}-v3`, { names: PUBLIC }),
  // Small and many: one beside every home.
  ...all(workshops, (name) => `botteghe/${name}-v2`, { names: SHOP, error: 0.005, far: 0.045 }),
  ...Object.fromEntries(Object.entries(rings).map(([name, make]) => [`anelli/${name}`, { make, mats: { ...LAND }, twice: true, sloppy: !LEAFY.has(name), bury: true, error: 0.006, far: LEAFY.has(name) ? 0.012 : 0.03 }])),
  // Only on the page of the clan, always near.
  ...all(clan, (name) => `${name === 'trophy' ? 'decorazioni' : 'ambiente'}/clan_${name}-v2`, { names: CLAN, far: 0, error: 0.005 }),
};
