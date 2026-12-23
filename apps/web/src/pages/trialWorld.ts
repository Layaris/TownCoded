import { ARENA_PLACE, type AgentView, type ArenaBody, type Look, type PlotView, type SeasonTheme, type WorldSnapshot } from '@towncoded/shared';

/**
 * The island to try before signing up. Made here, in the page: no request reaches the server and nothing is saved, so
 * a thousand visitors weigh nothing on the game.
 */
export const ME = 'trial-you';
/** The plot of the pagoda the fox leads to. */
export const PAGODA = 4;
const NOON = 15.5;

const hair = (style: string, color: string, eyes: string, skin: string): Look => ({ hair: style, hairColor: color, eyes, skin, beard: 'none' }) as Look;
type Worn = Partial<Pick<AgentView, 'outfit' | 'head' | 'accessory' | 'aura' | 'trail' | 'shoes' | 'charm' | 'gadget' | 'mount'>>;

/** The spirits the visitor can borrow. All have what makes the walk fun: the cloud, the umbrella, a feather. */
export const BORROWED: { look: Look; worn: Worn }[] = [
  { look: hair('spiky', '#c0392b', '#2d6cdf', '#ffe0c7'), worn: { outfit: 'kimono', head: null } },
  { look: hair('bob', '#ff6fae', '#7a4cc2', '#ffe0c7'), worn: { outfit: 'haori', head: 'cat_ears', aura: 'aura_petals' } },
  { look: hair('twintails', '#2b2d42', '#2f9e6e', '#d9a47c'), worn: { outfit: 'kitsune_robe', head: 'kitsune_mask', trail: 'trail_leaves' } },
  { look: hair('spiky', '#e8c14f', '#2d6cdf', '#a86b45'), worn: { outfit: 'hakama', head: 'kasa', trail: 'trail_sparkles' } },
];
const GEAR: Worn = { gadget: 'umbrella_paper', charm: 'charm_crane', mount: 'cloud_nimbus' };

const spirit = (handle: string, name: string, look: Look, over: Partial<AgentView>): AgentView => ({
  handle, name, look, model: 'claude', level: 4, tasks: 0, hours: 0, ki: 0, founderNo: null, archetype: 'saver', trade: null, workshop: null,
  outfit: null, head: null, accessory: null, status: 'home', since: 0, island: 0, plot: null, ownerTag: handle, emote: null, emoteUntil: 0,
  glowUntil: 0, cheers: 0, clan: null, badges: 0, stars: 0, streak: 0, visit: null, ais: [{ label: null, model: 'claude', working: over.status === 'working', minutes: 900 }], ...over,
});

const NEIGHBOURS: [string, number, Look, Worn, AgentView['status']][] = [
  ['Mochi', 1, hair('bob', '#8e6bd8', '#2d6cdf', '#ffe0c7'), { outfit: 'haori', accessory: 'fan' }, 'home'],
  ['Kaze', 2, hair('twintails', '#3a6ea5', '#b5651d', '#d9a47c'), { outfit: 'hakama', head: 'kasa' }, 'working'],
  ['Hoshi', 4, hair('spiky', '#f2d16b', '#7a4cc2', '#ffe0c7'), { outfit: 'starlight_robe', aura: 'aura_golden' }, 'home'],
  ['Yuzu', 6, hair('bob', '#e58a2b', '#2f9e6e', '#a86b45'), { outfit: 'kimono', head: 'cat_ears' }, 'working'],
  ['Tofu', 8, hair('spiky', '#f4f1ea', '#3b3b3b', '#ffe0c7'), { outfit: 'haori', head: 'hachimaki' }, 'home'],
  ['Neko', 10, hair('twintails', '#222222', '#c0392b', '#d9a47c'), { outfit: 'kitsune_robe', accessory: 'lantern' }, 'home'],
];
const HOMES: Record<number, number> = { 0: 2, 1: 3, 2: 2, 4: 4, 6: 3, 8: 1, 10: 3 };
const YARD = ['sakura_tree', 'stone_lantern', 'koi_pond', 'bamboo', 'torii', 'bonsai', 'neko', 'shiba'];
const COLORS = ['#e85d75', '#8e6bd8', '#3a9ea5', '', '#e0a63a', '', '#e58a2b', '', '#7f9f6b', '', '#c0392b'];

export function trialWorld(choice: number, name: string, season: SeasonTheme): WorldSnapshot {
  const mine = BORROWED[choice % BORROWED.length]!;
  const plots: PlotView[] = Object.entries(HOMES).map(([n, home]) => {
    const slot = Number(n);
    const who = NEIGHBOURS.find((x) => x[1] === slot);
    return {
      slot, home, ownerTag: who ? `trial-${who[0]}` : ME, color: COLORS[slot]!, garden: slot % 4 === 0 ? 3 : 2,
      decor: YARD.slice(0, 3 + (slot % 5)).map((_, i) => ({ item: YARD[(i + slot) % YARD.length]!, serial: null, spot: i, age: 40 })),
    };
  });
  const agents = [
    spirit(ME, name, mine.look, { ...GEAR, ...mine.worn, plot: 0 }),
    ...NEIGHBOURS.map(([who, slot, look, worn, status]) => spirit(`trial-${who}`, who, look, { ...worn, status, plot: slot, level: HOMES[slot]! * 2 })),
  ];
  return {
    now: Date.now(), version: 1,
    season: { number: 1, theme: season, multiplier: 1, endsAt: 0 },
    island: {
      id: 1, name: '', treasury: 0, work: null, completed: ['well', 'notice_board', 'stone_paths', 'paper_lanterns', 'shrine', 'onsen', 'ramen_alley', 'great_torii'],
      plotsTaken: plots.length, rings: 0, capacity: 12, foundedAt: 0, founder: null, votes: {}, ascension: 0, lanterns: [],
    },
    islands: [], plots, agents, waiting: 0, feed: [], raid: null,
    weather: { kind: 'clear', temperatureC: 18, windSpeed: 4, isDay: true, fetchedAt: 0 },
    stats: { agents: agents.length, claimed: agents.length, founders: { claimed: 0, seats: 0 }, supply: 0, burned: 0, blocks: 0 },
    tax: { nextAt: 0, rate: 0, min: 0 }, festival: null,
  };
}

/** The same island for the duels of the guests: who fights in place of the visitor, with a plot that is nobody's. */
export function arenaWorld(me: ArenaBody, rival: ArenaBody | null, season: SeasonTheme): WorldSnapshot {
  const world = trialWorld(0, '', season);
  const body = (b: ArenaBody, plot: number) => spirit(b.handle, b.name, b.look, { ...b.worn, status: 'working', plot });
  return {
    ...world,
    island: { ...world.island, id: ARENA_PLACE.island, rings: ARENA_PLACE.rings },
    plots: world.plots.map((p) => (p.ownerTag === ME ? { ...p, ownerTag: me.handle } : p)),
    agents: [body(me, 0), ...(rival && rival.handle !== me.handle ? [body(rival, 0)] : []), ...world.agents.filter((a) => a.handle !== ME)],
  };
}

/** It is always a bright afternoon here: added to the clock of the page. */
export function afternoon(now = new Date()): number {
  const at = new Date(now);
  at.setHours(Math.floor(NOON), (NOON % 1) * 60, 0, 0);
  return at.getTime() - now.getTime();
}
