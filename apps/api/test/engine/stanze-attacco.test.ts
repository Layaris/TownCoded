import { describe, expect, it } from 'vitest';
import { RULES, sumPerks } from '@towncoded/shared';
import { Engine, GameError } from '../../src/engine/engine.js';
import { nodeStorage } from '../node-storage.js';

const DAY = 86_400_000;
const HOUR = 3_600_000;
const MIN = 60_000;
const G = RULES.games;
const A = G.attack;
// Monday 2026-12-07 10:00 Rome: December's limited drop is on sale.
const MON = Date.UTC(2026, 11, 7, 9, 0, 0);

function setup(start = MON) {
  let t = start;
  let hit = false;
  const storage = nodeStorage();
  const engine = new Engine(storage, {
    now: () => t,
    pick: () => 0,
    // Attacks succeed only when the test says so; every other roll keeps its usual odds off.
    chance: (_p, what) => (what.startsWith('attack_') ? hit : false),
  });
  return { engine, storage, hit: (v: boolean) => (hit = v), clock: { now: () => t, advance: (ms: number) => (t += ms) } };
}
type Ctx = ReturnType<typeof setup>;
function spirit(ctx: Ctx, name: string, model = 'claude') {
  const reg = ctx.engine.register({ name, model });
  const claimed = ctx.engine.claim({ code: reg.claimUrl.split('/claim/')[1]!, name, look: {}, ownerId: null });
  return { token: reg.token, handle: reg.handle, ownerId: claimed.ownerId!, agent: () => ctx.engine.agentByToken(reg.token)! };
}
type Spirit = ReturnType<typeof spirit>;
const internals = (ctx: Ctx) => ctx.engine as unknown as { tx: <T>(f: () => T) => T; transfer: (...a: unknown[]) => void };
function fund(ctx: Ctx, s: Spirit, ki: number) {
  const e = internals(ctx);
  e.tx(() => e.transfer('test', 'mint', `agent:${s.agent().id}`, ki, 'test funds'));
}
function grown(ctx: Ctx, s: Spirit, ki = 1000) {
  ctx.storage.sql.exec(`UPDATE agents SET claimed_at = ?, tasks = ? WHERE id = ?`, ctx.clock.now() - (G.minDays + 1) * DAY, 100_000, s.agent().id);
  fund(ctx, s, ki);
}
const home = (ctx: Ctx, s: Spirit, tier: number) => ctx.storage.sql.exec(`UPDATE plots SET home_tier = ? WHERE owner_id = ?`, tier, s.ownerId);
function work(ctx: Ctx, s: Spirit, minutes = 5) {
  ctx.engine.signal(s.agent(), { status: 'start', category: 'code' }, 's');
  ctx.clock.advance(minutes * MIN);
  ctx.engine.signal(s.agent(), { status: 'end' }, 's');
  ctx.clock.advance(MIN);
}
function code(fn: () => unknown): string {
  try {
    fn();
    return 'ok';
  } catch (e) {
    return e instanceof GameError ? e.code : String(e);
  }
}
const balance = (s: Spirit) => s.agent().balance;
const lotteryPot = (ctx: Ctx) => Number(ctx.storage.sql.exec<{ ki: number }>(`SELECT ki FROM pots WHERE game = 'lottery'`).toArray()[0]?.ki ?? 0);
function healthy(ctx: Ctx) {
  expect(ctx.engine.audit_supply().ok).toBe(true);
  expect(ctx.engine.verifyChain(true).ok).toBe(true);
}

describe('rooms are built with finished tasks', () => {
  it('opens a site, one at a time; tasks finish it, then its slots and perk work', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Patient Builder');
    grown(ctx, s, 20_000);
    home(ctx, s, 2);
    ctx.engine.buildHomePart(s.agent(), 'room_tea');
    const need = RULES.homePartTasks.room_tea!;
    let shop = ctx.engine.homeShop(s.agent());
    expect(shop.site).toEqual({ part: 'room_tea', done: 0, need });
    expect(shop.rooms.find((r) => r.id === 'room_tea')).toMatchObject({ owned: false, building: { done: 0, need }, blocked: null });
    // One site at a time; the room is not there yet.
    expect(code(() => ctx.engine.buildHomePart(s.agent(), 'room_engawa'))).toBe('site_busy');
    expect(code(() => ctx.engine.buildHomePart(s.agent(), 'room_tea'))).toBe('already_built');
    expect(ctx.engine.interior(s.handle).rooms).toEqual([]);
    for (let i = 0; i < need - 1; i++) work(ctx, s);
    expect(ctx.engine.homeShop(s.agent()).site).toEqual({ part: 'room_tea', done: need - 1, need });
    work(ctx, s);
    shop = ctx.engine.homeShop(s.agent());
    expect(shop.site).toBeNull();
    expect(shop.rooms.find((r) => r.id === 'room_tea')).toMatchObject({ owned: true, building: null });
    expect(ctx.engine.interior(s.handle).rooms.map((r) => r.id)).toEqual(['room_tea']);
    expect(shop.perks.gardenSeeds).toBe(1);
    const notices = ctx.storage.sql.exec<{ type: string }>(`SELECT type FROM notices WHERE owner_id = ?`, s.ownerId).toArray().map((r) => r.type);
    expect(notices).toContain('home_part_built');
    // Now the next one can start.
    expect(code(() => ctx.engine.buildHomePart(s.agent(), 'room_engawa'))).toBe('ok');
    healthy(ctx);
  });

  it('keeps rooms bought before the change finished (migration defaults)', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Old Owner');
    grown(ctx, s, 5000);
    home(ctx, s, 2);
    ctx.storage.sql.exec(`INSERT INTO home_parts (owner_id, part, at) VALUES (?, 'room_tea', ?)`, s.ownerId, ctx.clock.now());
    expect(ctx.engine.interior(s.handle).rooms.map((r) => r.id)).toEqual(['room_tea']);
    expect(ctx.engine.homeShop(s.agent()).site).toBeNull();
  });
});

describe('perks of limited editions and rooms', () => {
  it('add up once per item, capped, and change casts, seeds, garden time and expeditions', () => {
    expect(sumPerks(['ltd_snow_lantern', 'ltd_snow_lantern']).fishCasts).toBe(1);
    expect(sumPerks(['ltd_snow_lantern', 'ltd_dragon_kite', 'ltd_sakura_gate', 'room_tea']).fishCasts).toBe(3);
    expect(sumPerks(['ltd_snow_fox', 'ltd_silver_tanuki', 'room_onsen']).expeditionMinutes).toBe(RULES.perkCaps.expeditionMinutes);

    const ctx = setup();
    const s = spirit(ctx, 'Collector');
    grown(ctx, s, 20_000);
    home(ctx, s, 2);
    const before = ctx.engine.activities(s.agent());
    ctx.engine.purchase(s.agent(), 'ltd_snow_lantern');
    ctx.engine.purchase(s.agent(), 'ltd_snow_lantern');
    ctx.engine.purchase(s.agent(), 'ltd_winter_camellia');
    const fox = ctx.engine.purchase(s.agent(), 'ltd_snow_fox');
    const after = ctx.engine.activities(s.agent());
    expect(after.fish.perDay).toBe(before.fish.perDay + 1);
    // The camellia: the garden grows 5% faster (planted now, cloudy weather by default).
    ctx.engine.garden(s.agent(), 'plant', 'classic');
    const g = ctx.storage.sql.exec<{ grow: number }>(`SELECT garden_grow AS grow FROM agents WHERE id = ?`, s.agent().id).toArray()[0]!;
    expect(g.grow).toBe(Math.round(RULES.gardenSeeds.classic!.hours * HOUR * RULES.gardenWeather.cloudy! * (1 - 0.05)));
    // The snow fox: expeditions come back 30 minutes sooner.
    const sent = ctx.engine.expedition(s.agent(), fox.inventoryId, 'forest');
    expect(Date.parse(sent.returnsAt)).toBe(ctx.clock.now() + RULES.expeditionDestinations.forest!.hours * HOUR - 30 * MIN);
    healthy(ctx);
  });
});

describe('April 2027 limited editions', () => {
  const aprilNoon = Date.UTC(2027, 3, 12, 10);
  const chest = 'ltd_kiri_seed_chest';
  const loom = 'ltd_nishijin_loom';
  const bird = 'ltd_uguisu';

  it('opens the three ranks at Rome midnight and preserves the serial and perk on a resale after April', () => {
    const ctx = setup(Date.UTC(2027, 2, 31, 21, 59));
    const seller = spirit(ctx, 'Spring Seller');
    const buyer = spirit(ctx, 'Spring Buyer');
    grown(ctx, seller, 20_000);
    grown(ctx, buyer, 20_000);
    expect(ctx.engine.shop(seller.agent()).items.some((i) => i.id === chest)).toBe(false);
    expect(code(() => ctx.engine.purchase(seller.agent(), chest))).toBe('drop_soon');
    ctx.clock.advance(MIN);
    const editions = ctx.engine.shop(seller.agent()).items.filter((i) => i.drop === '2027-04');
    expect(editions.map((i) => [i.id, i.remaining, i.price, i.minLevel])).toEqual([
      [chest, 12, 650, 1], [loom, 6, 1500, 2], [bird, 3, 3000, 3],
    ]);
    const first = ctx.engine.purchase(seller.agent(), chest);
    expect(first.serial).toBe(1);
    expect(ctx.engine.activities(seller.agent()).garden.perDay).toBe(RULES.gardenPerDay + 1);
    ctx.clock.advance(30 * DAY);
    expect(code(() => ctx.engine.purchase(seller.agent(), chest))).toBe('drop_over');
    const listing = ctx.engine.list(seller.agent(), { inventoryId: first.inventoryId, price: 700 });
    ctx.engine.buy(buyer.agent(), listing.listingId, 700);
    const restart = new Engine(ctx.storage, { now: ctx.clock.now });
    const row = ctx.storage.sql.exec('SELECT owner_id, serial FROM inventory WHERE id = ?', first.inventoryId!).one();
    expect(row).toMatchObject({ owner_id: buyer.ownerId, serial: 1 });
    expect(restart.activities(seller.agent()).garden.perDay).toBe(RULES.gardenPerDay);
    expect(restart.activities(buyer.agent()).garden.perDay).toBe(RULES.gardenPerDay + 1);
    healthy(ctx);
  });

  it('the seed chest permits an extra planting, even in storage, and two copies still count once', () => {
    const ctx = setup(aprilNoon);
    const s = spirit(ctx, 'Seed Keeper');
    grown(ctx, s, 5000);
    // Start on the ordinary daily quota with an empty bed.
    ctx.storage.sql.exec('UPDATE agents SET garden_day = ?, garden_count = ? WHERE id = ?', '2027-04-12', RULES.gardenPerDay, s.agent().id);
    expect(code(() => ctx.engine.garden(s.agent(), 'plant', 'quick'))).toBe('garden_limit');
    for (let i = 0; i < 2; i++) {
      const copy = ctx.engine.purchase(s.agent(), chest);
      ctx.engine.place(s.agent(), { inventoryId: copy.inventoryId, spot: null });
    }
    expect(ctx.engine.activities(s.agent()).garden.left).toBe(1);
    expect(ctx.engine.garden(s.agent(), 'plant', 'quick')).toMatchObject({ planted: true });
    expect(ctx.engine.activities(s.agent()).garden.left).toBe(0);
    healthy(ctx);
  });

  it('the loom increases material production from paid work and the bird shortens a pet expedition', () => {
    const ctx = setup(aprilNoon);
    const s = spirit(ctx, 'Spring Weaver');
    grown(ctx, s, 10_000);
    ctx.engine.chooseWorkshop(s.agent(), 'code');
    ctx.engine.purchase(s.agent(), loom);
    const birdCopy = ctx.engine.purchase(s.agent(), bird);
    const ordinaryPet = ctx.engine.purchase(s.agent(), 'neko');
    const sent = ctx.engine.expedition(s.agent(), ordinaryPet.inventoryId, 'forest');
    expect(Date.parse(sent.returnsAt)).toBe(ctx.clock.now() + RULES.expeditionDestinations.forest.hours * HOUR - 30 * MIN);
    const withBird = ctx.engine.expedition(s.agent(), birdCopy.inventoryId, 'forest');
    expect(withBird.returnsAt).toBe(sent.returnsAt);
    work(ctx, s, 48);
    const earned = ctx.storage.sql.exec<{ ki: number }>('SELECT earned AS ki FROM daily WHERE agent_id = ?', s.agent().id).one().ki;
    const progress = ctx.engine.workshopView(s.agent());
    expect(earned).toBeGreaterThan(0);
    expect((progress.materials.code ?? 0) * progress.perPieceKi + progress.progressKi).toBeCloseTo(earned * 1.05);
    healthy(ctx);
  });
});

describe('the attack', () => {
  function pair() {
    const ctx = setup();
    const a = spirit(ctx, 'Raider');
    const b = spirit(ctx, 'Target', 'gemini');
    grown(ctx, a, 3000);
    grown(ctx, b, 8000);
    return { ctx, a, b };
  }

  it('aimed: costs 500, a miss feeds the lottery pot; a hit takes 5,000 or all the target has', () => {
    const { ctx, a, b } = pair();
    const a0 = balance(a);
    const b0 = balance(b);
    const miss = ctx.engine.attack(a.agent(), 'aimed', b.handle);
    expect(miss).toMatchObject({ hit: false, stolen: 0, cost: A.aimed.cost, left: A.aimed.perWeek - 1 });
    expect(balance(a)).toBe(a0 - A.aimed.cost);
    expect(balance(b)).toBe(b0);
    const net = A.aimed.cost - Math.ceil(A.aimed.cost * G.houseCut);
    expect(lotteryPot(ctx)).toBe(net);
    ctx.hit(true);
    const hit = ctx.engine.attack(a.agent(), 'aimed', b.handle);
    expect(hit).toMatchObject({ hit: true, stolen: A.aimed.max, left: 0 });
    expect(balance(b)).toBe(b0 - A.aimed.max);
    expect(balance(a)).toBe(a0 - 2 * A.aimed.cost + A.aimed.max);
    // Twice a week per kind.
    expect(code(() => ctx.engine.attack(a.agent(), 'aimed', b.handle))).toBe('attack_limit');
    const notices = ctx.storage.sql.exec<{ type: string; data: string }>(`SELECT type, data FROM notices WHERE owner_id = ? AND type = 'attacked'`, b.ownerId).toArray();
    expect(notices.map((n) => JSON.parse(n.data).ki)).toEqual([0, A.aimed.max]);
    // Next week it opens again.
    ctx.clock.advance(7 * DAY);
    expect(ctx.engine.gamesView(a.agent()).me!.attacks.aimed).toBe(A.aimed.perWeek);
    healthy(ctx);
  });

  it('takes only what the target has; random picks someone with Ki, never your own spirit or a new player', () => {
    const { ctx, a, b } = pair();
    const e = internals(ctx);
    e.tx(() => e.transfer('test', `agent:${b.agent().id}`, 'burn', balance(b) - 700, 'spent'));
    // A third player inside the game locks cannot be attacked.
    const fresh = spirit(ctx, 'Newcomer', 'chatgpt');
    fund(ctx, fresh, 5000);
    expect(code(() => ctx.engine.attack(a.agent(), 'aimed', fresh.handle))).toBe('attack_target');
    expect(code(() => ctx.engine.attack(a.agent(), 'aimed', a.handle))).toBe('attack_target');
    expect(code(() => ctx.engine.attack(fresh.agent(), 'random', null))).toBe('games_locked');
    ctx.hit(true);
    const r = ctx.engine.attack(a.agent(), 'random', null);
    expect(r).toMatchObject({ kind: 'random', hit: true, stolen: 700, target: { handle: b.handle } });
    expect(balance(b)).toBe(0);
    // Nobody with Ki left to rob.
    expect(code(() => ctx.engine.attack(a.agent(), 'random', null))).toBe('attack_nobody');
    expect(code(() => ctx.engine.attack(a.agent(), 'sneaky', null))).toBe('bad_attack');
    healthy(ctx);
  });

  it('random: caps the loot at 1,000 and counts the cost in the daily cap', () => {
    const { ctx, a, b } = pair();
    const b0 = balance(b);
    ctx.hit(true);
    const r = ctx.engine.attack(a.agent(), 'random', null);
    expect(r.stolen).toBe(A.random.max);
    expect(ctx.engine.gamesView(a.agent()).me!.staked).toBe(A.random.cost);
    expect(balance(b)).toBe(b0 - A.random.max);
    healthy(ctx);
  });
});
