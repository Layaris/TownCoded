import { describe, expect, it } from 'vitest';
import { RULES, cultivar, REALMS, makeMap, EXIT, replay, MOVE_LIMIT, type RouteMap } from '@towncoded/shared';
import { Engine, GameError } from '../../src/engine/engine.js';
import { nodeStorage } from '../node-storage.js';

const DAY = 86_400_000;
const MIN = 60_000;
// Monday 2026-12-07 10:00 Rome, outside festivals.
const MON = Date.UTC(2026, 11, 7, 9, 0, 0);

function setup() {
  let t = MON;
  const storage = nodeStorage();
  const engine = new Engine(storage, { now: () => t });
  return { engine, storage, clock: { now: () => t, advance: (ms: number) => (t += ms), set: (ms: number) => (t = ms) } };
}
type Ctx = ReturnType<typeof setup>;

function spirit(ctx: Ctx, name: string, model = 'claude') {
  const reg = ctx.engine.register({ name, model });
  const c = ctx.engine.claim({ code: reg.claimUrl.split('/claim/')[1]!, name, look: {}, ownerId: null });
  return { token: reg.token, handle: reg.handle, ownerId: c.ownerId, session: c.session, agent: () => ctx.engine.agentByToken(reg.token)! };
}
type Spirit = ReturnType<typeof spirit>;
const fund = (ctx: Ctx, s: Spirit, ki: number) => {
  const e = ctx.engine as unknown as { tx: <T>(f: () => T) => T; transfer: (...a: unknown[]) => void };
  e.tx(() => e.transfer('test', 'mint', `agent:${s.agent().id}`, ki, 'test'));
};
function code(fn: () => unknown): string {
  try {
    fn();
  } catch (e) {
    if (e instanceof GameError) return e.code;
    throw e;
  }
  return 'ok';
}
const healthy = (ctx: Ctx) => {
  expect(ctx.engine.audit_supply().ok).toBe(true);
  expect(ctx.engine.verifyChain(true).ok).toBe(true);
};

const period = RULES.fishCooldownMinutes * MIN;
describe('Coast', () => {
  it('banks three rests, never overwrites a line or wastes a boost and respects the cap', () => {
    const ctx = setup(), s = spirit(ctx, 'Sirio'), e = ctx.engine;
    fund(ctx, s, 1000);
    const view = () => e.activities(s.agent()).fish;
    expect(view().ready).toBe(1);
    e.fish(s.agent());
    ctx.clock.advance(5 * period);
    expect(view().ready).toBe(RULES.fishReserve);
    const balance = s.agent().balance;
    expect(code(() => e.boost(s.agent(), 'fish'))).toBe('fish_charged');
    expect(s.agent().balance).toBe(balance);
    e.fishCast(s.agent());
    expect(code(() => e.fishCast(s.agent()))).toBe('fish_open');
    e.fishMiss(s.agent());
    e.fish(s.agent());
    e.fish(s.agent());
    expect(view().ready).toBe(0);
    expect(code(() => e.fish(s.agent()))).toBe('fish_wait');
    while (view().left) {
      ctx.clock.advance(period);
      e.fish(s.agent());
    }
    expect(code(() => e.fishCast(s.agent()))).toBe('fish_limit');
    ctx.clock.advance(DAY);
    expect(view()).toMatchObject({ ready: RULES.fishReserve, left: RULES.fishPerDay });
    healthy(ctx);
  });

  it('keeps the heaviest and first find, counts different owners and resets only the net', () => {
    const ctx = setup(), a = spirit(ctx, 'Luna'), b = spirit(ctx, 'Sole'), e = ctx.engine;
    const view = () => e.activities(a.agent()).coast!;
    const catches = [];
    for (let i = 0; i < RULES.islandNet.fish; i++) {
      catches.push(e.fish(a.agent()));
      ctx.clock.advance(period);
    }
    for (const c of catches) {
      expect(c.specimen.mm).toBeGreaterThan(0);
      expect(view().records[c.species]!.grams).toBeGreaterThanOrEqual(c.specimen.grams);
      expect(view().museum.find(m => m.species === c.species)?.first).toBe(a.handle);
    }
    expect(view().net.complete).toBe(false);
    const cook = () => e.coastAction(a.agent(), 'cook', 'matsuri', null);
    expect(code(cook)).toBe('need_net');
    e.fish(b.agent());
    expect(view().net).toMatchObject({ complete: true, owners: 2 });
    expect(cook().portions).toBe(RULES.recipes.matsuri.portions);
    ctx.clock.advance(DAY);
    expect(view().net.fish).toBe(0);
    expect(view().museum.length).toBeGreaterThan(0);
    expect(code(cook)).toBe('need_net');
    healthy(ctx);
  });

  it('consumes exact ingredients atomically and feeds a mountain expedition without deleting album entries', () => {
    const ctx = setup(), a = spirit(ctx, 'Umi'), e = ctx.engine;
    fund(ctx, a, 5000);
    ctx.storage.sql.exec("UPDATE agents SET pantry = ? WHERE id = ?", JSON.stringify({ cabbage: 2, daikon: 1 }), a.agent().id);
    const act = (step: string, x?: string, y?: string) => e.coastAction(a.agent(), step, x, y);
    expect(code(() => act('cross', 'cabbage', 'tomato'))).toBe('need_crop');
    expect(code(() => act('cross', 'cabbage', 'cabbage'))).toBe('bad_cross');
    expect(code(() => act('cook', '__proto__'))).toBe('bad_recipe');
    expect(e.activities(a.agent()).pantry.cabbage).toBe(2);
    const hybrid = cultivar('daikon', 'cabbage')!;
    expect(act('cross', 'cabbage', 'daikon').growing?.hybrid).toBe(hybrid);
    expect(code(() => act('cross', 'daikon', 'cabbage'))).toBe('greenhouse_busy');
    expect(code(() => act('pick'))).toBe('not_ripe');
    e.fish(a.agent());
    ctx.clock.advance(RULES.greenhouseHours * 3_600_000);
    act('pick');
    expect(code(() => act('pick'))).toBe('not_ripe');
    e.fish(a.agent());
    e.fish(a.agent());
    const album = e.activities(a.agent()).album;
    act('cook', 'bento', 'cabbage');
    act('cook', 'tempura', hybrid);
    expect(code(() => act('cook', 'tempura', hybrid))).toBe('need_fish');
    const pet = e.purchase(a.agent(), 'neko');
    expect(e.expedition(a.agent(), pet.inventoryId, 'mountain').fed).toBe('ration');
    const after = e.activities(a.agent());
    expect(after.coast).toMatchObject({ fish: 0, portions: 4, varieties: [hybrid] });
    expect(after.pantry).toEqual({});
    for (const id of Object.keys(album)) expect(after.album[id]).toBe(album[id]);
    healthy(ctx);
  });
});

describe('Pet diaries and guestbook', () => {
  it('allows one game per day, records trips, and keeps journals private on transfer', () => {
    const ctx = setup(), a = spirit(ctx, 'Natsu'), b = spirit(ctx, 'Aki'), e = ctx.engine;
    // The surprise of this Monday doubles pet care: the day after it counts one.
    ctx.clock.advance(DAY);
    fund(ctx, a, 4000);
    const id = e.purchase(a.agent(), 'neko').inventoryId!;
    const care = (charm?: string) => e.petCare(a.agent(), id, charm);
    const story = () => e.tradeView(a.agent()).items.find(i => i.id === id)!.pet!;
    expect(code(() => e.petCare(b.agent(), id, null))).toBe('pet_not_found');
    expect(code(() => care('crown'))).toBe('charm_locked');
    expect(care().bond).toBe(1);
    expect(code(() => care())).toBe('pet_cared');
    expect(care('flower').charm).toBe('flower');
    const pet = e.snapshot(1).plots.flatMap(p => p.decor).find(d => d.item === 'neko')!.pet!;
    expect(pet.charm).toBe('flower');
    expect(pet).not.toHaveProperty('journal');
    e.expedition(a.agent(), id, 'forest');
    expect(code(() => care())).toBe('pet_busy');
    ctx.clock.advance(DAY);
    const loot = e.collectExpedition(a.agent(), id);
    expect(story().journal[0]).toMatchObject({ kind: 'trip', destination: 'forest', find: loot.item });
    for (let i = 0; i < RULES.petJournalSize; i++) {
      care();
      ctx.clock.advance(DAY);
    }
    expect(story().journal).toHaveLength(RULES.petJournalSize);
    expect(care('crown').charm).toBe('crown');
    ctx.storage.sql.exec('UPDATE inventory SET owner_id = ?, acquired_at = ? WHERE id = ?', b.ownerId, ctx.clock.now(), id);
    expect(e.tradeView(b.agent()).items.find(i => i.id === id)?.pet).toMatchObject({ bond: 0, journal: [], charm: 'none', trait: pet.trait });
    healthy(ctx);
  });
  it('puts only current stickers on the plot', () => {
    const ctx = setup(), a = spirit(ctx, 'Kiki'), b = spirit(ctx, 'Haru'), e = ctx.engine;
    e.guestbookSign(b.agent(), a.handle, 'sakura');
    const signs = () => e.snapshot(1).plots.flatMap(p => p.stickers ?? []);
    expect(signs()).toEqual(['sakura']);
    ctx.clock.advance(DAY * (RULES.guestbookDays + 1));
    expect(signs()).toEqual([]);
  });
});

// Solve from the graph alone, independently of the generator and server replay.
function walk(map: RouteMap) {
  let current = 0;
  const path: number[] = [];
  for (const target of [...map.keys, EXIT]) {
    const queue = [current];
    const parent = new Map([[current,current]]);
    while (queue.length && !parent.has(target)) {
      const room = queue.shift()!;
      for (const next of map.rooms[room]!) if (!parent.has(next)) {
        parent.set(next,room);
        queue.push(next);
      }
    }
    if (!parent.has(target)) throw new Error('No path');
    const leg: number[] = [];
    for (let step = target; step !== current; step = parent.get(step)!) leg.unshift(step);
    path.push(...leg);
    current = target;
  }
  return path;
}

describe('Voyages', () => {
  it('all three realms have reachable keys, an exit, and deterministic maps', () => {
    for (const realm of REALMS) for (let seed = 2400; seed < 2600; seed++) {
      const map = makeMap(realm, seed);
      const path = walk(map);
      expect(replay(makeMap(realm, seed), path)?.complete).toBe(true);
      expect(new Set(map.keys).size).toBe(3);
      expect(map.gates.length).toBe(realm === 'dream' ? 2 : 0);
    }
  });
  it('rejects illegal moves, expired routes, oversized and incomplete runs. Replays can improve only the score', () => {
    const ctx = setup(), a = spirit(ctx, 'Hoshi'), e = ctx.engine;
    const view = () => e.activities(a.agent()).coast!.voyages;
    const seed = view().routes.dream.seed;
    const map = makeMap('dream', seed);
    const submit = (path: unknown) => e.voyage(a.agent(), 'dream', seed, path);
    expect(code(() => submit([EXIT]))).toBe('bad_voyage');
    expect(code(() => submit([]))).toBe('bad_voyage');
    expect(code(() => submit(Array(MOVE_LIMIT+1).fill(0)))).toBe('bad_voyage');
    const path = walk(map);
    expect(submit([path[0],0,...path]).first).toBe(true);
    expect(submit(path)).toMatchObject({ first: false, best: path.length });
    expect(view().finds[map.relic]?.count).toBe(1);
    const donate = () => e.coastAction(a.agent(), 'donate', map.relic, null);
    expect(code(() => e.coastAction(a.agent(), 'donate', 'shell', null))).toBe('missing_relic');
    expect(donate().ok).toBe(true);
    expect(code(donate)).toBe('already_donated');
    expect(e.activities(a.agent()).coast?.relics[0]).toMatchObject({ donor: a.handle, relic: map.relic });
    const week = view().routes.sea.seed;
    ctx.clock.advance(DAY);
    expect(code(() => submit(path))).toBe('old_route');
    expect(view().routes.sea.seed).toBe(week);
    expect(view().finds[map.relic]?.count).toBe(1);
    healthy(ctx);
  });
});

describe('Studio', () => {
  it('restores a complete layout, including colours, and refuses stale plans without partial moves', () => {
    const ctx = setup(), a = spirit(ctx, 'Mori'), e = ctx.engine;
    fund(ctx, a, 4000);
    const pet = e.purchase(a.agent(), 'neko').inventoryId!;
    const tree = e.purchase(a.agent(), 'bamboo').inventoryId!;
    const act = (step: string, key?: string, value?: string) => e.studioAction(a.agent(), step, 1, key, value);
    const home = () => e.interior(a.handle);
    expect(code(() => act('style','paint','__proto__'))).toBe('bad_style');
    expect(code(() => act('restore'))).toBe('empty_layout');
    const before = a.agent().balance;
    expect(code(() => act('style','paint','gold'))).toBe('price_changed');
    expect(a.agent().balance).toBe(before);
    e.studioAction(a.agent(),'style',null,'paint','gold',RULES.goldFacade);
    act('style','paint','gold');
    expect(a.agent().balance).toBe(before-RULES.goldFacade);
    act('style','lamp','moon');
    act('style','paint','plum');
    act('style','zen','circles');
    expect(e.snapshot(1).plots[0]).toMatchObject({ paint: 'plum', zen: 'circles' });
    e.placeInside(a.agent(), tree, 0);
    e.placeInside(a.agent(), pet, 1);
    act('save');
    e.placeInside(a.agent(), pet, null);
    act('style','lamp','daylight');
    act('restore');
    expect(home().studio.style.lamp).toBe('moon');
    expect(home().items.map(i => i.inventoryId)).toEqual([tree,pet]);
    e.placeInside(a.agent(), tree, null);
    e.expedition(a.agent(), pet, 'forest');
    expect(code(() => act('restore'))).toBe('layout_unavailable');
    expect(home().items).toEqual([]);
    ctx.storage.sql.exec("INSERT INTO badges (agent_id,badge,at) VALUES (?,'clan_trophy',?)", a.agent().id, ctx.clock.now());
    expect(home().studio.trophy).toBe(ctx.clock.now());
    healthy(ctx);
  });
});

describe('Steady progress', () => {
  it('turns a sustained session into building points, with just one task and a capped bonus', () => {
    const ctx = setup(), a = spirit(ctx, 'Minto'), e = ctx.engine;
    fund(ctx,a,2000);
    e.purchase(a.agent(), 'home_hut');
    e.signal(a.agent(), { status: 'start', category: 'code' }, 'desk');
    ctx.clock.advance(70 * MIN);
    e.signal(a.agent(), { status: 'end' }, 'desk');
    expect(e.me(a.agent()).plot?.build?.done).toBe(1 + RULES.constructionExtra);
    const { earned, minutes, tasks } = e.activities(a.agent()).income[0]!;
    expect(tasks).toBe(1);
    expect(minutes).toBe(70);
    expect(earned).toBeGreaterThan(0);
    healthy(ctx);
  });
  it('keeps a late stamp without paying Ki and remembers an automatic first placement', () => {
    const ctx = setup(), a = spirit(ctx, 'Ocha'), e = ctx.engine;
    fund(ctx,a,2000);
    const inv = e.purchase(a.agent(), 'bamboo');
    e.place(a.agent(), { inventoryId: inv.inventoryId, spot: null });
    ctx.clock.advance((RULES.starterDays+1)*DAY);
    expect(e.starter(a.agent()).steps.find(s => s.id === 'decorate')).toMatchObject({ done:true, reward:0 });
    const before = a.agent().balance;
    expect(e.starterClaim(a.agent(), 'decorate', true).ki).toBe(0);
    expect(code(() => e.starterClaim(a.agent(), 'decorate', true))).toBe('starter_claimed');
    expect(a.agent().balance).toBe(before);
    healthy(ctx);
  });
  it('adds return rations only after enough full missed days and only once', () => {
    const ctx = setup(), a = spirit(ctx, 'Kiko'), e = ctx.engine;
    expect(e.claimDaily(a.ownerId).rations).toBe(0);
    ctx.clock.advance(RULES.returnDays*DAY);
    expect(e.claimDaily(a.ownerId).rations).toBe(0);
    ctx.clock.advance((RULES.returnDays+1)*DAY);
    expect(e.claimDaily(a.ownerId).rations).toBe(RULES.returnRations);
    expect(code(() => e.claimDaily(a.ownerId))).toBe('already_claimed');
    expect(e.activities(a.agent()).coast?.portions).toBe(RULES.returnRations);
    healthy(ctx);
  });
});

it('keeps a busy island bounded through a burst of local reads and catches', () => {
  const ctx = setup(), e = ctx.engine;
  const owners = Array.from({ length: 12 }, (_, i) => spirit(ctx, 'Crew ' + (i + 1)));
  for (let round = 0; round < 5; round++) {
    for (const s of owners) {
      e.fish(s.agent());
      const view = e.activities(s.agent());
      expect(view.coast?.fish).toBe(round + 1);
      expect(view.coast?.net.mine).toBe(round + 1);
      expect(view.coast?.museum.length).toBeLessThanOrEqual(16);
    }
    const snap = JSON.stringify(e.snapshot(1));
    expect(snap).not.toContain('"journal"');
    expect(snap).not.toContain('"layouts"');
    ctx.clock.advance(period);
  }
  expect(ctx.storage.sql.exec('SELECT count(*) AS n FROM island_net').one().n).toBe(owners.length);
  healthy(ctx);
});

it('keeps the dated works after postcards expire, excluding unfinished and other islands', () => {
  const ctx = setup();
  spirit(ctx, 'Orion');
  const island = ctx.engine.islands()[0]!.id;
  const sql = ctx.storage.sql;
  const insert = (which: number, id: string, at: number | null) =>
    sql.exec('INSERT OR REPLACE INTO island_works(island_id,work_id,completed_at) VALUES (?,?,?)', which, id, at);
  insert(island, 'well', MON + DAY);
  insert(island, 'stone_paths', MON);
  insert(island, 'notice_board', null);
  insert(island + 1, 'shrine', MON);
  ctx.clock.advance((RULES.diaryWeeks + 2) * 7 * DAY);
  expect(ctx.engine.diaryOf(island).history).toEqual({
    founded: MON,
    homes: [{ slot: ctx.engine.snapshot(island).plots[0]!.slot, tier: 0, at: MON }],
    works: [{ id: 'stone_paths', at: MON }, { id: 'well', at: MON + DAY }],
  });
});
