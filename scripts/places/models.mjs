import { clan } from './clan.mjs';
import { landmarks } from './landmarks.mjs';
import { pit } from './pit.mjs';
import { play } from './play.mjs';
import { rings } from './rings.mjs';
import { sky } from './sky.mjs';
import { square } from './square.mjs';
import { workshops } from './workshops.mjs';

const PUBLIC = { roof: 'public-roof', lamp: 'public-lamp', cool: 'public-cool-light', water: 'public-water', green: 'public-evergreen' };
/** The pagoda is seen from farther away than the rest. */
const BIG = { arcade: { error: 0.004 }, koi: { error: 0.0015, fine: false }, trophy: { error: 0.002 }, hall: { error: 0.010 }, court: { error: 0.006 }, dojo: { error: 0.008 }, 'sky-pagoda': { error: 0.018, far: 0.06 }, 'greater-torii': { far: 0.05 } };
const SHOP = { roof: 'workshop-roof', lamp: 'workshop-window', ember: 'workshop-ember' };
const CLAN = { lamp: 'andon', surface: 'pond-surface', tint: 'clan-color' };
/** On the rings of land everything is one of two things: still, or moved by the wind (see rings.mjs). */
const LAND = Object.fromEntries(['matte', 'roof', 'lacquer', 'glaze', 'brass', 'leaf', 'iron', 'lamp', 'cool', 'tint'].map((mat) => [mat, 'still']).concat([['green', 'sway-6']]));
/** One material for everything. */
const ONE = Object.fromEntries(['green', 'sway-7', 'sway-8', 'surface', 'water', 'ember'].concat(Object.keys(LAND)).map((mat) => [mat, 'still']));
/** Round things, looked at from near. */
const SMOOTH = new Set(['mushroom', 'cloud', 'bell', 'flag', 'crown', 'bomb', 'crate', 'oni', 'bonsai', 'plinth', 'cushion']);
/** Sculpted a second time: another number in the name, for who has the first one in the browser. */
const AGAIN = new Set(['abissi/gate', 'abissi/brazier', 'abissi/lamp', 'piazza/lamp', 'piazza/stall', 'piazza/wish', 'anelli/stoneLamp', 'anelli/seaPine', 'anelli/snowLamp', 'anelli/cone', 'anelli/brazier', 'anelli/maple', 'anelli/firs', 'anelli/firs-b', 'anelli/grove', 'anelli/grove-b',
  'percorsi/lantern', 'percorsi/lantern-snow', 'percorsi/top', 'percorsi/top-snow', 'percorsi/bell', 'percorsi/stone', 'percorsi/stone-snow', 'percorsi/start', 'percorsi/start-snow', 'percorsi/mushroom', 'percorsi/mushroom-snow', 'giochi/rock', 'giochi/lantern', 'giochi/bush', 'giochi/bonsai', 'giochi/cushion']);
const THIRD = new Set(['anelli/seaPine', 'percorsi/mushroom', 'percorsi/mushroom-snow', 'piazza/wish', 'percorsi/lantern', 'percorsi/lantern-snow', 'percorsi/top', 'percorsi/top-snow']);
const FOURTH = new Set(['piazza/wish', 'percorsi/top', 'percorsi/top-snow']);
const second = (file) => (FOURTH.has(file) ? `${file}-v4` : THIRD.has(file) ? `${file}-v3` : AGAIN.has(file) ? `${file}-v2` : file);
const LEAFY = new Set(['grove', 'grove-b', 'firs', 'firs-b', 'maple', 'palms', 'palms-b', 'seaPine']);
const all = (list, file, options) => Object.fromEntries(Object.entries(list).map(([name, make]) => [file(name), { make, ...options, ...(BIG[name] ?? {}) }]));
/** How many times each place has been sculpted; the others four. */
const PLACE = { 'sky-pagoda': 5, traveler: 5, 'notice-board': 6, orders: 6, 'island-shrine': 7, 'greater-torii': 6, 'market-courtyard': 6, 'resting-courtyard': 5, 'shrine-courtyard': 6, 'wayside-shrine': 6, 'sky-ferry': 5, arcade: 6, 'ferry-pier': 5, 'lantern-post': 5, 'covered-market': 5, 'ramen-alley': 5, onsen: 5, well: 5 };
/** File in the assets → how it is made, and what the game calls its materials. */
export const MODELS = {
  ...all(landmarks, (name) => `luoghi/${name}-v${PLACE[name] ?? 4}`, { names: PUBLIC, fine: true }),
  // Small and many: one beside every home.
  ...all(workshops, (name) => `botteghe/${name}-v5`, { names: SHOP, fine: true, error: 0.005, far: 0.045 }),
  ...Object.fromEntries(Object.entries(rings).map(([name, make]) => [second(`anelli/${name}`), { make, mats: { ...LAND }, twice: true, sloppy: !LEAFY.has(name), bury: true, error: 0.006, far: LEAFY.has(name) ? 0.012 : 0.03 }])),
  // Steps of the courses in the sky: read as lists of numbers too (three/sculpted.ts).
  ...Object.fromEntries(Object.entries(sky).map(([name, make]) => [second(`percorsi/${name}`), { make, mats: ONE, twice: true, sloppy: false, ground: -9, error: SMOOTH.has(name.replace('-snow', '')) ? 0.0016 : 0.0035, far: 0.014 }])),
  // What the games on the island are played with: many are held over a head or stand next to it.
  ...Object.fromEntries(Object.entries(play).map(([name, make]) => [second(`giochi/${name}`), { make, mats: ONE, twice: true, ground: 0, error: SMOOTH.has(name) ? 0.0009 : 0.0022, far: 0.012 }])),
  // The upside-down pagoda: its gate and what stands in its rooms.
  ...Object.fromEntries(Object.entries(pit).map(([name, make]) => [second(`abissi/${name}`), { make, mats: ONE, twice: true, ground: -9, error: /gate|decor|lamp|lantern/.test(name) ? 0.0025 : 0.005, far: 0.02 }])),
  // The great square: many pieces joined in one mesh and dyed by three/poured.ts.
  ...Object.fromEntries(Object.entries(square).map(([name, make]) => [second(`piazza/${name}`), { make, mats: ONE, twice: true, ground: 0, error: /bench|lamp/.test(name) ? 0.0015 : 0.0028, far: 0.013 }])),
  // Only on the page of the clan, always near.
  ...all(clan, (name) => `${name === 'trophy' ? 'decorazioni' : 'ambiente'}/clan_${name}-v${{ court: 5, hall: 4, bell: 4, dojo: 4, koi: 2 }[name] ?? 3}`, { names: CLAN, fine: true, far: 0, error: 0.005 }),
};
