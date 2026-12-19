/** Small deterministic maps shared by the browser and the authoritative replay. */
export const REALMS = ['sea', 'cave', 'dream'] as const;
export type Realm = (typeof REALMS)[number];
export const RELICS = {
  sea: ['compass', 'shell', 'oar'],
  cave: ['crystal', 'mask', 'bell'],
  dream: ['mirror', 'ribbon', 'feather'],
} as const;
export type Relic = (typeof RELICS)[Realm][number];
export type Voyages = {
  best: Partial<Record<Realm, { seed: number; moves: number }>>;
  finds: Partial<Record<Relic, { at: number; count: number }>>;
};
export type VoyageView = Voyages & {
  routes: Record<Realm, { seed: number; until: number }>;
};
export const SIDE = 5;
export const MOVE_LIMIT = 160;
export const EXIT = SIDE * SIDE - 1;

export function makeMap(realm: Realm, seed: number) {
  let state = (seed + 9721 * (1 + REALMS.indexOf(realm))) >>> 0;
  const roll = (n: number) => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return Math.floor(state / 4294967296 * n);
  };
  const rooms = Array.from({ length: EXIT + 1 }, () => [] as number[]);
  const connect = (a: number, b: number) => {
    if (rooms[a]!.includes(b)) return;
    rooms[a]!.push(b);
    rooms[b]!.push(a);
  };
  const edges: [number, number][] = [];
  for (let i = 0; i <= EXIT; i++) {
    if (i % SIDE < SIDE - 1) edges.push([i, i + 1]);
    if (i + SIDE <= EXIT) edges.push([i, i + SIDE]);
  }
  // A randomized spanning tree plus a few shortcuts. No unreachable objectives.
  const region = rooms.map((_, i) => i);
  const spare: [number, number][] = [];
  while (edges.length) {
    const [a, b] = edges.splice(roll(edges.length), 1)[0]!;
    const old = region[b]!;
    if (region[a] === old) { spare.push([a,b]); continue; }
    connect(a,b);
    for (let i = 0; i < region.length; i++) if (region[i] === old) region[i] = region[a]!;
  }
  for (const [a,b] of spare.slice(0,realm === 'sea' ? 6 : 2)) connect(a,b);
  const pool = rooms.map((_,i) => i).slice(1,-1);
  const draw = () => pool.splice(roll(pool.length),1)[0]!;
  const keys = [draw(),draw(),draw()];
  const gates: number[] = [];
  if (realm === 'dream') {
    const a = draw();
    const b = pool.find(i => !rooms[a]!.includes(i) && Math.abs(i-a) >= SIDE * 2) ?? pool[0]!;
    connect(a,b);
    gates.push(a,b);
  }
  const relic = RELICS[realm][seed % RELICS[realm].length]!;
  return { rooms, keys, gates, relic };
}
export type RouteMap = ReturnType<typeof makeMap>;

export function replay(map: RouteMap, path: readonly number[]) {
  let at = 0;
  const visited = new Set([0]);
  if (path.length > MOVE_LIMIT) return null;
  for (const dest of path) {
    if (!map.rooms[at]!.includes(dest)) return null;
    visited.add(dest);
    at = dest;
  }
  const keys = map.keys.filter(i => visited.has(i)).length;
  return { at, keys, visited, complete: at === EXIT && keys === map.keys.length };
}
