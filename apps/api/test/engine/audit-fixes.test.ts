import { describe, expect, it } from 'vitest';
import { RULES } from '@towncoded/shared';
import { Engine, GameError, bracketOrder } from '../../src/engine/engine.js';
import { weekNumber } from '../../src/engine/util.js';
import { nodeStorage } from '../node-storage.js';

// Fixes from docs/CLAUDE-BUG-AUDIT.md (2026-11-30). Each block names the audit point it covers.
const MIN = 60_000;
const DAY = 86_400_000;
// Monday 2026-12-07 10:00 Rome, outside festivals.
const MON = Date.UTC(2026, 11, 7, 9, 0, 0);

function setup(start = MON) {
  let t = start;
  const storage = nodeStorage();
  const engine = new Engine(storage, { now: () => t });
  return { engine, storage, clock: { now: () => t, advance: (ms: number) => (t += ms), set: (ms: number) => (t = ms) } };
}
type Ctx = ReturnType<typeof setup>;

function spirit(ctx: Ctx, name: string, model = 'claude', ownerId: number | null = null) {
  const reg = ctx.engine.register({ name, model });
  const claimed = ctx.engine.claim({ code: reg.claimUrl.split('/claim/')[1]!, name, look: {}, ownerId });
  return { token: reg.token, handle: reg.handle, ownerId: claimed.ownerId, agent: () => ctx.engine.agentByToken(reg.token)! };
}
type Spirit = ReturnType<typeof spirit>;

const internals = (ctx: Ctx) => ctx.engine as unknown as { tx: <T>(f: () => T) => T; transfer: (...a: unknown[]) => void };
function fund(ctx: Ctx, s: Spirit, ki: number) {
  const e = internals(ctx);
  e.tx(() => e.transfer('test', 'mint', `agent:${s.agent().id}`, ki, 'test funds'));
}
function errCode(fn: () => unknown): string {
  try {
    fn();
  } catch (e) {
    if (e instanceof GameError) return e.code;
    throw e;
  }
  return 'no_error';
}
function sql<T>(ctx: Ctx, q: string, ...p: unknown[]): T[] {
  return ctx.storage.sql.exec(q, ...(p as never[])).toArray() as unknown as T[];
}
function healthy(ctx: Ctx) {
  expect(ctx.engine.audit_supply().ok).toBe(true);
  expect(ctx.engine.verifyChain(true).ok).toBe(true);
}

describe('14 · a repeated end with an unknown label', () => {
  it('closes only the oldest session once; the second session ends normally', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Pixel');
    ctx.engine.signal(s.agent(), { status: 'start' }, 'first');
    ctx.clock.advance(5 * MIN);
    ctx.engine.signal(s.agent(), { status: 'start' }, 'second');
    ctx.clock.advance(20 * MIN);
    // The unknown label closes the oldest one (as before)...
    expect(ctx.engine.signal(s.agent(), { status: 'end' }, 'mystery')).toMatchObject({ still_working: true, open_sessions: 1 });
    // ...and the same end again leaves the second session alone.
    expect(ctx.engine.signal(s.agent(), { status: 'end' }, 'mystery')).toMatchObject({ counted: false, reason: 'already_ended', open_sessions: 1 });
    ctx.clock.advance(5 * MIN);
    expect(ctx.engine.signal(s.agent(), { status: 'end' }, 'second')).toMatchObject({ still_working: false, open_sessions: 0 });
    healthy(ctx);
  });

  it('a label already used can start a new session later', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Pixel');
    ctx.engine.signal(s.agent(), { status: 'start' }, 'a');
    ctx.clock.advance(20 * MIN);
    ctx.engine.signal(s.agent(), { status: 'end' }, 'mystery');
    ctx.clock.advance(MIN);
    ctx.engine.signal(s.agent(), { status: 'start' }, 'mystery');
    ctx.clock.advance(20 * MIN);
    expect(ctx.engine.signal(s.agent(), { status: 'end' }, 'mystery')).toMatchObject({ counted: true, still_working: false });
  });
});

describe('15 · the map hears when each AI starts and stops', () => {
  it('second AI starting and first AI ending both refresh the map', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Pixel');
    const second = ctx.engine.newKey(s.ownerId, s.handle, 'chatgpt', 'Codex');
    const a1 = s.agent();
    const a2 = ctx.engine.agentByToken(second.token)!;
    const view = () => ctx.engine.agentView(s.agent()).ais.map((k) => k.working);
    ctx.engine.takeDirty();
    ctx.engine.signal(a1, { status: 'start' }, 'one');
    expect(ctx.engine.takeDirty().length).toBe(1);
    expect(view()).toEqual([true, false]);
    ctx.engine.signal(a2, { status: 'start' }, 'two');
    expect(ctx.engine.takeDirty().length).toBe(1);
    expect(view()).toEqual([true, true]);
    // A short end (nothing paid, so no other refresh) while the second AI keeps working.
    ctx.clock.advance(10_000);
    ctx.engine.signal(a1, { status: 'end' }, 'one');
    expect(ctx.engine.takeDirty().length).toBe(1);
    expect(view()).toEqual([false, true]);
  });

  it('two sessions of the same key: ending one changes nothing on the map', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Pixel');
    ctx.engine.signal(s.agent(), { status: 'start' }, 'one');
    ctx.engine.takeDirty();
    ctx.engine.signal(s.agent(), { status: 'start' }, 'two');
    expect(ctx.engine.takeDirty()).toEqual([]);
    ctx.clock.advance(10_000);
    ctx.engine.signal(s.agent(), { status: 'end' }, 'one');
    expect(ctx.engine.takeDirty()).toEqual([]);
  });
});

describe('16 · a race bet names the race the player confirmed', () => {
  it('a race that closed while the box was open is refused, with no Ki taken; a later race stays valid', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Carp Fan');
    ctx.storage.sql.exec(`UPDATE agents SET claimed_at = ?, tasks = ? WHERE id = ?`, ctx.clock.now() - (RULES.games.minDays + 1) * DAY, RULES.games.minTasks, s.agent().id);
    fund(ctx, s, 1000);
    const races = ctx.engine.gamesView(null).races.map((r) => r.at);
    const [tonight, tomorrow] = races as [number, number];
    // The player opens the confirmation for tonight's race, and confirms just after it started.
    ctx.clock.set(tonight + 1000);
    const before = s.agent().balance;
    expect(errCode(() => ctx.engine.playGame(s.agent(), 'race', { pick: RULES.games.raceCarps[0], stake: 20, day: 0, raceAt: tonight }, false))).toBe('race_closed');
    expect(s.agent().balance).toBe(before);
    // Tomorrow's race, chosen before tonight's one ran (its index moved from 1 to 0), is still the one booked.
    const r = ctx.engine.playGame(s.agent(), 'race', { pick: RULES.games.raceCarps[0], stake: 20, day: 1, raceAt: tomorrow }, false) as { raceAt: number };
    expect(r.raceAt).toBe(tomorrow);
    // Agents that send only `day` keep working.
    expect((ctx.engine.playGame(s.agent(), 'race', { pick: RULES.games.raceCarps[0], stake: 20, day: 0 }, false) as { raceAt: number }).raceAt).toBe(tomorrow);
    healthy(ctx);
  });
});

/** An old account with two spirits (from before "one spirit per human"). */
function twin(ctx: Ctx, main: Spirit, name = 'Old Twin') {
  const reg = ctx.engine.register({ name, model: 'gemini' });
  ctx.storage.sql.exec(`UPDATE agents SET owner_id = ?, claim_hash = NULL, claimed_at = ?, tasks = ? WHERE handle = ?`, main.ownerId, ctx.clock.now() - 30 * DAY, RULES.games.minTasks, reg.handle);
  return { token: reg.token, handle: reg.handle, ownerId: main.ownerId, agent: () => ctx.engine.agentByToken(reg.token) ?? (ctx.engine as never as { get: (q: string, h: string) => never }).get(`SELECT * FROM agents WHERE handle = ?`, reg.handle) };
}
const rowOf = (ctx: Ctx, handle: string) => sql<{ id: number; balance: number }>(ctx, `SELECT id, balance FROM agents WHERE handle = ?`, handle)[0]!;
function giveItem(ctx: Ctx, ownerId: number, item: string): number {
  ctx.storage.sql.exec(`INSERT INTO inventory (item, owner_id, spot, acquired_at) VALUES (?, ?, NULL, ?)`, item, ownerId, ctx.clock.now());
  return Number(sql<{ id: number }>(ctx, `SELECT MAX(id) AS id FROM inventory`)[0]!.id);
}
const tradable = 'bamboo';

describe('17 · 32 · 33 · what a merged spirit left running goes to the spirit it joined', () => {
  it('race prize, market sale and followers', () => {
    const ctx = setup();
    const main = spirit(ctx, 'Main Spirit');
    const fan = spirit(ctx, 'Follower');
    const buyer = spirit(ctx, 'Buyer');
    fund(ctx, buyer, 1000);
    const old = twin(ctx, main);
    const oldRow = ctx.engine.agentByToken(old.token)!;
    fund(ctx, { ...old, agent: () => oldRow } as Spirit, 500);
    // A pending race bet, a listing and a follower on the old spirit.
    // One bet on every carp, so one of them surely wins.
    for (const carp of RULES.games.raceCarps) ctx.engine.playGame(ctx.engine.agentByToken(old.token)!, 'race', { pick: carp, stake: RULES.games.minBet }, false);
    const inv = giveItem(ctx, main.ownerId, tradable);
    const listing = (ctx.engine.list(ctx.engine.agentByToken(old.token)!, { inventoryId: inv, price: 40 }) as { listingId: string }).listingId;
    ctx.engine.follow(fan.ownerId, old.handle, true);
    ctx.engine.mergeSpirit(main.ownerId, old.handle, main.handle);
    expect(rowOf(ctx, old.handle).balance).toBe(0);
    // The follower now follows the main spirit and can unfollow it normally.
    expect(ctx.engine.following(fan.ownerId).map((a) => a.handle)).toEqual([main.handle]);
    ctx.engine.follow(fan.ownerId, main.handle, false);
    expect(ctx.engine.following(fan.ownerId)).toEqual([]);
    // The sale pays the main spirit.
    const before = rowOf(ctx, main.handle).balance;
    ctx.engine.buy(buyer.agent(), listing);
    expect(rowOf(ctx, main.handle).balance).toBeGreaterThan(before);
    expect(rowOf(ctx, old.handle).balance).toBe(0);
    // The race runs: the only bet wins and the prize lands on the main spirit.
    const race = ctx.engine.gamesView(null).race.at;
    ctx.clock.set(race + 60_000);
    const beforeRace = rowOf(ctx, main.handle).balance;
    ctx.engine.tick();
    expect(rowOf(ctx, main.handle).balance).toBeGreaterThan(beforeRace);
    expect(rowOf(ctx, old.handle).balance).toBe(0);
    healthy(ctx);
  });

  it('the prize of an island order the old spirit helped with', () => {
    const ctx = setup();
    const main = spirit(ctx, 'Main Spirit');
    const old = twin(ctx, main);
    const need = RULES.orderMinPieces;
    // Two trades on the island: the order asks for both.
    ctx.engine.chooseWorkshop(main.agent(), 'code');
    ctx.engine.chooseWorkshop(ctx.engine.agentByToken(old.token)!, 'data');
    sql(ctx, `UPDATE agents SET materials = ? WHERE handle IN (?, ?)`, JSON.stringify({ code: 500, data: 500 }), main.handle, old.handle);
    const order = ctx.engine.workshopView(main.agent()).order!;
    const [first, ...rest] = Object.keys(order.need);
    ctx.engine.deliver(ctx.engine.agentByToken(old.token)!, first, 1);
    ctx.engine.mergeSpirit(main.ownerId, old.handle, main.handle);
    const before = rowOf(ctx, main.handle).balance;
    let paid = 0;
    for (const trade of [first, ...rest]) for (;;) {
      if (errCode(() => { paid += (ctx.engine.deliver(main.agent(), trade, need * 100) as { ki: number }).ki; }) !== 'ok') break;
    }
    expect(ctx.engine.workshopView(main.agent()).order!.done).toBe(true);
    expect(rowOf(ctx, old.handle).balance).toBe(0);
    expect(rowOf(ctx, main.handle).balance).toBe(before + paid + 2 * RULES.orderDoneKi);
    healthy(ctx);
  });

  it('one-time fix: Ki, listings and followers left on spirits merged before the fix move once', () => {
    const ctx = setup();
    const main = spirit(ctx, 'Main Spirit');
    const fan = spirit(ctx, 'Follower');
    const old = twin(ctx, main);
    const oldId = rowOf(ctx, old.handle).id;
    ctx.engine.mergeSpirit(main.ownerId, old.handle, main.handle);
    // Recreate what the old code left behind: a prize paid to the merged spirit, its listing and a follower.
    const e = internals(ctx);
    e.tx(() => e.transfer('game_win', 'mint', `agent:${oldId}`, 77, 'old prize'));
    const inv = giveItem(ctx, main.ownerId, tradable);
    ctx.storage.sql.exec(`INSERT INTO listings (inventory_id, seller_agent, price, created_at) VALUES (?, ?, 30, ?)`, inv, oldId, ctx.clock.now());
    ctx.storage.sql.exec(`INSERT INTO follows (owner_id, agent_id, at) VALUES (?, ?, ?)`, fan.ownerId, oldId, ctx.clock.now());
    ctx.storage.sql.exec(`DELETE FROM meta WHERE key = 'merged_fix_v1'`);
    const before = rowOf(ctx, main.handle).balance;
    const again = new Engine(ctx.storage, { now: ctx.clock.now });
    expect(rowOf(ctx, main.handle).balance).toBe(before + 77);
    expect(rowOf(ctx, old.handle).balance).toBe(0);
    expect(sql<{ s: number }>(ctx, `SELECT seller_agent AS s FROM listings`)[0]!.s).toBe(rowOf(ctx, main.handle).id);
    expect(again.following(fan.ownerId).map((a) => a.handle)).toEqual([main.handle]);
    // Idempotent: a restart changes nothing more.
    new Engine(ctx.storage, { now: ctx.clock.now });
    expect(rowOf(ctx, main.handle).balance).toBe(before + 77);
    expect(again.audit_supply().ok).toBe(true);
    expect(again.verifyChain(true).ok).toBe(true);
  });
});

describe('30 · 31 · ids that players act on are never reused', () => {
  it('a confirmation left open never buys another listing, nor another offer', () => {
    const ctx = setup();
    const seller = spirit(ctx, 'Seller');
    const other = spirit(ctx, 'Other Seller');
    const buyer = spirit(ctx, 'Buyer');
    const buyer2 = spirit(ctx, 'Buyer Two');
    fund(ctx, buyer, 1000);
    fund(ctx, buyer2, 1000);
    const first = (ctx.engine.list(seller.agent(), { inventoryId: giveItem(ctx, seller.ownerId, tradable), price: 25 }) as { listingId: string }).listingId;
    ctx.engine.cancel(seller.agent(), first);
    const second = (ctx.engine.list(other.agent(), { inventoryId: giveItem(ctx, other.ownerId, tradable), price: 175 }) as { listingId: string }).listingId;
    expect(second).not.toBe(first);
    const before = buyer.agent().balance;
    expect(errCode(() => ctx.engine.buy(buyer.agent(), first, 25))).toBe('listing_not_found');
    // The price the buyer saw is checked too.
    expect(errCode(() => ctx.engine.buy(buyer.agent(), second, 25))).toBe('listing_changed');
    expect(buyer.agent().balance).toBe(before);
    // Offers: a declined 60 Ki offer, then a 24 Ki one from someone else on the same listing.
    const o1 = (ctx.engine.offer(buyer.agent(), { listingId: second, price: 60 }) as { offerId: string }).offerId;
    ctx.engine.offerDecide(other.agent(), { offerId: o1, accept: false });
    const o2 = (ctx.engine.offer(buyer2.agent(), { listingId: second, price: 24 }) as { offerId: string }).offerId;
    expect(o2).not.toBe(o1);
    expect(errCode(() => ctx.engine.offerDecide(other.agent(), { offerId: o1, accept: true, price: 60 }))).toBe('offer_not_found');
    // An offer replaced by its own buyer keeps the id, but the price the seller saw is checked.
    ctx.engine.offer(buyer2.agent(), { listingId: second, price: 20 });
    expect(ctx.engine.offerDecide(other.agent(), { offerId: o2, accept: true, price: 24 })).toMatchObject({ accepted: false, reason: 'offer_changed' });
    healthy(ctx);
  });

  it('a clan founded after the last one dissolved gets a new id', () => {
    const ctx = setup();
    const a = spirit(ctx, 'Founder One');
    const b = spirit(ctx, 'Founder Two');
    fund(ctx, a, RULES.clanCreateCost);
    fund(ctx, b, RULES.clanCreateCost * 2);
    ctx.engine.createClan(a.agent(), { name: 'Red Clan', tag: 'RED', color: null, emblem: null });
    ctx.engine.createClan(b.agent(), { name: 'Blue Clan', tag: 'BLU', color: null, emblem: null });
    const id = (tag: string) => sql<{ id: number }>(ctx, `SELECT id FROM clans WHERE tag = ?`, tag)[0]?.id;
    const blue = id('BLU')!;
    (ctx.engine as never as { dissolveClan: (id: number) => void; tx: <T>(f: () => T) => T }).tx(() => (ctx.engine as never as { dissolveClan: (id: number) => void }).dissolveClan(blue));
    ctx.clock.advance(RULES.clanCooldownHours * 3_600_000 + DAY);
    const c = spirit(ctx, 'Founder Three');
    fund(ctx, c, RULES.clanCreateCost);
    ctx.engine.createClan(c.agent(), { name: 'Green Clan', tag: 'GRN', color: null, emblem: null });
    expect(id('GRN')).toBeGreaterThan(blue);
  });
});

describe('39 · a task ending after midnight on Sunday keeps last week\'s podium', () => {
  for (const order of ['pay-then-tick', 'tick-then-pay'] as const) {
    it(`the 18-minute spirit wins, the 8-minute one is second (${order})`, () => {
      // Sunday 2026-12-06 20:00 Rome.
      const ctx = setup(Date.UTC(2026, 11, 6, 19, 0, 0));
      const a = spirit(ctx, 'Long Worker');
      const b = spirit(ctx, 'Short Worker');
      const work = (s: Spirit, label: string, minutes: number) => {
        ctx.engine.signal(s.agent(), { status: 'start' }, label);
        ctx.clock.advance(minutes * MIN);
        ctx.engine.signal(s.agent(), { status: 'end' }, label);
      };
      work(a, 'a1', 18);
      work(b, 'b1', 8);
      ctx.engine.tick();
      // 23:57 Rome: a starts again and ends at 00:01 Monday.
      ctx.clock.set(Date.UTC(2026, 11, 6, 22, 57, 0));
      ctx.engine.signal(a.agent(), { status: 'start' }, 'a2');
      ctx.clock.set(Date.UTC(2026, 11, 6, 23, 1, 0));
      if (order === 'tick-then-pay') ctx.engine.tick();
      ctx.engine.signal(a.agent(), { status: 'end' }, 'a2');
      ctx.engine.tick();
      ctx.engine.tick();
      const badges = (s: Spirit) => sql<{ badge: string }>(ctx, `SELECT badge FROM badges WHERE agent_id = ?`, s.agent().id).map((r) => r.badge);
      expect(badges(a)).toContain('weekly_champion');
      expect(badges(b)).not.toContain('weekly_champion');
      expect(badges(b)).toContain('weekly_podium');
      const places = sql<{ data: string }>(ctx, `SELECT data FROM notices WHERE type = 'weekly_place'`).map((n) => JSON.parse(n.data) as { name: string; place: number });
      expect(places).toEqual(expect.arrayContaining([expect.objectContaining({ name: 'Long Worker', place: 1 }), expect.objectContaining({ name: 'Short Worker', place: 2 })]));
      expect(places.length).toBe(2);
      // The 4 minutes of the new week are there.
      expect(Number(sql<{ m: number }>(ctx, `SELECT board_week_minutes AS m FROM agents WHERE id = ?`, a.agent().id)[0]!.m)).toBe(4);
      healthy(ctx);
    });
  }
});

describe('8 · 9 · the clan tournament', () => {
  /** The first Monday 10:00 Rome of a 4-week block, from 2026-12-07 on. */
  function blockStart(): number {
    let t = MON;
    while (weekNumber(t, 'Europe/Rome') % 4 !== 0) t += 7 * DAY;
    return t;
  }
  function clans(ctx: Ctx, n: number) {
    const tags: string[] = [];
    for (let i = 0; i < n; i++) {
      const s = spirit(ctx, `Leader ${String.fromCharCode(65 + i)}`);
      fund(ctx, s, RULES.clanCreateCost);
      const tag = `T${String.fromCharCode(65 + i)}`;
      ctx.engine.createClan(s.agent(), { name: `Clan ${String.fromCharCode(65 + i)}`, tag, color: null, emblem: null });
      // Seeds by the hours worked: clan 0 is seed 1.
      ctx.storage.sql.exec(`UPDATE clans SET minutes_total = ? WHERE tag = ?`, (n - i) * 1000, tag);
      tags.push(tag);
    }
    return tags;
  }
  const rows = (ctx: Ctx) => sql<{ round: number; slot: number; a_clan: number | null; b_clan: number | null; winner: number | null }>(ctx, `SELECT round, slot, a_clan, b_clan, winner FROM clan_tourney ORDER BY round, slot`);

  it('bracket order puts seeds 1 and 2 in opposite halves', () => {
    expect(bracketOrder(8)).toEqual([1, 8, 4, 5, 2, 7, 3, 6]);
    expect(bracketOrder(16).indexOf(2)).toBeGreaterThanOrEqual(8);
    expect(bracketOrder(16).indexOf(1)).toBe(0);
  });

  it('starts from the cron alone, and the round resolves once at the week boundary', () => {
    const ctx = setup(blockStart());
    clans(ctx, 9);
    ctx.engine.tick();
    // 9 clans: a bracket of 16 (4 rounds), 8 first-round matches, top seeds with a bye.
    expect(rows(ctx).filter((r) => r.round === 0)).toHaveLength(8);
    ctx.clock.advance(7 * DAY);
    ctx.engine.tick();
    ctx.engine.tick();
    ctx.engine.clanTourney();
    expect(rows(ctx).filter((r) => r.round === 0 && r.winner != null)).toHaveLength(8);
    expect(rows(ctx).filter((r) => r.round === 1)).toHaveLength(4);
    healthy(ctx);
  });

  it('with 8 clans, seeds 1 and 2 winning every match meet only in the final', () => {
    const ctx = setup(blockStart());
    const tags = clans(ctx, 8);
    ctx.engine.tick();
    const id = (tag: string) => sql<{ id: number }>(ctx, `SELECT id FROM clans WHERE tag = ?`, tag)[0]!.id;
    const [s1, s2] = [id(tags[0]!), id(tags[1]!)];
    const first = rows(ctx).filter((r) => r.round === 0);
    const slotOf = (c: number) => first.find((r) => r.a_clan === c || r.b_clan === c)!.slot;
    // Slots 0-1 and 2-3 make the two halves.
    expect(Math.floor(slotOf(s1) / 2)).not.toBe(Math.floor(slotOf(s2) / 2));
  });
});

describe('1 · daily missions for a spirit on the waiting list', () => {
  it('only missions it can do, and the all-done bonus is reachable; a plot mid-day keeps started missions', () => {
    const ctx = setup();
    // Find a spirit whose normal list today has a plot mission, then take its plot away (the waiting list).
    let s: Spirit | null = null;
    for (let i = 0; i < 30 && !s; i++) {
      const c = spirit(ctx, `Waiting ${String.fromCharCode(65 + (i % 26))}${i}`);
      const list = ctx.engine.activities(c.agent()).missions.list.map((m) => m.id);
      if (list.includes('garden') && list.includes('fish')) s = c;
    }
    expect(s).not.toBeNull();
    const w = s!;
    const plot = sql<{ island_id: number; slot: number }>(ctx, `SELECT * FROM plots WHERE owner_id = ?`, w.ownerId)[0]!;
    ctx.storage.sql.exec(`DELETE FROM plots WHERE owner_id = ?`, w.ownerId);
    const list = ctx.engine.activities(w.agent()).missions.list.map((m) => m.id);
    expect(list.every((id) => !['garden', 'decorate', 'donate'].includes(id))).toBe(true);
    expect(ctx.engine.activities(w.agent()).garden.hasPlot).toBe(false);
    // Fish twice and peek into a home: both missions paid, then the bonus.
    const host = spirit(ctx, 'Host');
    const bump = (m: string, by: number) => (ctx.engine as never as { tx: <T>(f: () => T) => T; missionBump: (a: number, m: string, b: number) => void }).tx(() => (ctx.engine as never as { missionBump: (a: number, m: string, b: number) => void }).missionBump(w.agent().id, m, by));
    bump('fish', 1);
    ctx.engine.peek(w.agent(), host.handle);
    bump('fish', 1);
    const after = ctx.engine.activities(w.agent()).missions;
    expect(after.list.every((m) => m.done)).toBe(true);
    expect(after.allDone).toBe(true);
    // The plot arrives in the afternoon: the missions already done stay in today's list, the bonus stays once.
    ctx.storage.sql.exec(`INSERT INTO plots (island_id, slot, owner_id, taken_at) VALUES (?, 99, ?, ?)`, plot.island_id, w.ownerId, ctx.clock.now());
    const withPlot = ctx.engine.activities(w.agent()).missions;
    expect(withPlot.list.map((m) => m.id)).toEqual(expect.arrayContaining(['fish', 'peek']));
    bump('garden', 1);
    expect(sql<{ n: number }>(ctx, `SELECT COUNT(*) AS n FROM daily_missions WHERE agent_id = ? AND mission = '_all'`, w.agent().id)[0]!.n).toBe(1);
    // Next day: the normal list again.
    ctx.clock.advance(DAY);
    expect(ctx.engine.activities(w.agent()).missions.list).toHaveLength(RULES.dailyMissions);
    healthy(ctx);
  });

  it('5 · the clan pond cast shows in the daily total', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Angler');
    const f = ctx.engine.activities(s.agent()).fish;
    expect(f.perDay).toBe(f.left);
    expect(f.perDay).toBe(RULES.fishPerDay);
  });
});

describe('20 · weeks follow the calendar across clock changes', () => {
  it('autumn: the raid still runs at 23:10 on Sunday, one raid per week; spring: it has ended at 00:15 on Monday', () => {
    // Sunday 2027-10-31 23:10 Rome (CET, UTC+1) = 22:10 UTC.
    const ctx = setup(Date.UTC(2027, 9, 31, 22, 10, 0));
    ctx.engine.tick();
    ctx.engine.tick();
    ctx.engine.tick();
    const rows = sql<{ starts_at: number; ends_at: number }>(ctx, `SELECT starts_at, ends_at FROM raids`);
    expect(new Set(rows.map((r) => r.starts_at)).size).toBe(rows.length);
    const live = rows.find((r) => r.starts_at <= ctx.clock.now() && r.ends_at > ctx.clock.now());
    expect(live).toBeTruthy();
    // Ends at Monday 00:00 CET = 23:00 UTC.
    expect(live!.ends_at).toBe(Date.UTC(2027, 9, 31, 23, 0, 0));
    const s = spirit(ctx, 'Calendar');
    expect(ctx.engine.questsOf(s.agent()).weekEndsAt).toBe(Date.UTC(2027, 9, 31, 23, 0, 0));
    // Monday 2027-03-29 00:15 Rome (CEST, UTC+2) = 2027-03-28 22:15 UTC: last week's raid has ended.
    const spring = setup(Date.UTC(2027, 2, 28, 22, 15, 0));
    spring.engine.tick();
    const r2 = sql<{ starts_at: number; ends_at: number }>(spring, `SELECT starts_at, ends_at FROM raids`);
    const now2 = spring.clock.now();
    const live2 = r2.filter((r) => r.starts_at <= now2 && r.ends_at > now2);
    expect(live2).toHaveLength(1);
    expect(live2[0]!.starts_at).toBe(Date.UTC(2027, 2, 28, 22, 0, 0));
  });
});

describe('23 · 24 · a refused late answer still closes what expired', () => {
  it('a challenge answered just after it expired: clear error, refunded once, closed on the next read', () => {
    const ctx = setup();
    const grow = (s: Spirit) => {
      ctx.storage.sql.exec(`UPDATE agents SET claimed_at = ?, tasks = ? WHERE id = ?`, ctx.clock.now() - (RULES.games.minDays + 1) * DAY, RULES.games.minTasks, s.agent().id);
      fund(ctx, s, 500);
    };
    const a = spirit(ctx, 'Challenger');
    const b = spirit(ctx, 'Rival');
    grow(a);
    grow(b);
    const before = a.agent().balance;
    const duel = (ctx.engine.duelCreate(a.agent(), { to: b.handle, game: 'dice', stake: 50 }) as { duel: number }).duel;
    ctx.clock.advance(RULES.games.duelHours * 3_600_000 + 1000);
    expect(errCode(() => ctx.engine.duelAnswer(b.agent(), duel, true, null))).toBe('duel_expired');
    expect(a.agent().balance).toBe(before);
    expect(sql<{ status: string }>(ctx, `SELECT status FROM duels WHERE id = ?`, duel)[0]!.status).toBe('expired');
    ctx.engine.tick();
    expect(errCode(() => ctx.engine.duelAnswer(b.agent(), duel, true, null))).toBe('duel_expired');
    expect(a.agent().balance).toBe(before);
    healthy(ctx);
  });
});

describe('24 · an expired clan swap leaves when it is met', () => {
  it('accepting it late removes it and frees the slot', () => {
    const ctx = setup();
    const a = spirit(ctx, 'Clan Founder');
    const b = spirit(ctx, 'Clan Member');
    fund(ctx, a, RULES.clanCreateCost);
    ctx.engine.createClan(a.agent(), { name: 'Swap Clan', tag: 'SWP', color: null, emblem: null, open: true });
    ctx.engine.joinClan(b.agent(), 'SWP');
    ctx.storage.sql.exec(`UPDATE agents SET materials = '{"code":5}' WHERE id = ?`, a.agent().id);
    ctx.storage.sql.exec(`UPDATE agents SET materials = '{"writing":4}' WHERE id = ?`, b.agent().id);
    const s = ctx.engine.clanSwap(a.agent(), { to: b.handle, give: 'code', want: 'writing', pieces: 2 });
    ctx.clock.advance(RULES.clanSwapHours * 3_600_000 + 1000);
    expect(ctx.engine.clanSwapDecide(b.agent(), { swap_id: s.swapId, accept: true })).toMatchObject({ accepted: false, reason: 'swap_expired' });
    expect(sql<{ n: number }>(ctx, `SELECT COUNT(*) AS n FROM clan_swaps`)[0]!.n).toBe(0);
    expect(ctx.engine.clanMine(a.agent()).materials).toEqual({ code: 5 });
  });
});

const ownerItems = (ctx: Ctx, ownerId: number) => Number(sql<{ n: number }>(ctx, `SELECT COUNT(*) AS n FROM inventory WHERE owner_id = ?`, ownerId)[0]!.n);
const cap = RULES.decorSpots + RULES.storageSlots;
/** Gifts need spirits older than RULES.giftMinAgeDays. */
function oldEnough(ctx: Ctx, ...s: Spirit[]) {
  for (const x of s) ctx.storage.sql.exec(`UPDATE agents SET claimed_at = ? WHERE handle = ?`, ctx.clock.now() - 30 * DAY, x.handle);
}
function fill(ctx: Ctx, ownerId: number, n: number) {
  for (let i = 0; i < n; i++) giveItem(ctx, ownerId, tradable);
}

describe('25 · 35 · the storage cap', () => {
  it('the storage-full message points to placing, selling, gifting or swapping', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Keeper');
    fund(ctx, s, 5000);
    fill(ctx, s.ownerId, cap + RULES.prizeBox); // capsules stop only once the prize box is full too
    try {
      ctx.engine.capsule(s.agent());
      throw new Error('expected storage_full');
    } catch (e) {
      expect((e as GameError).code).toBe('storage_full');
      expect((e as GameError).message).toMatch(/place something/);
      expect((e as GameError).message).toMatch(/sell, gift or swap/);
    }
  });

  it('a gift is refused when the receiver is full, with nothing moved; one free spot lets it in', () => {
    const ctx = setup();
    const from = spirit(ctx, 'Giver');
    const to = spirit(ctx, 'Receiver');
    oldEnough(ctx, from, to);
    const inv = giveItem(ctx, from.ownerId, tradable);
    fill(ctx, to.ownerId, cap);
    expect(errCode(() => ctx.engine.gift(from.agent(), { to: to.handle, inventory_id: inv }))).toBe('receiver_full');
    expect(ownerItems(ctx, to.ownerId)).toBe(cap);
    expect(ownerItems(ctx, from.ownerId)).toBe(1);
    // The daily item gift was not used up by the refusal.
    ctx.storage.sql.exec(`DELETE FROM inventory WHERE id = (SELECT MAX(id) FROM inventory WHERE owner_id = ?)`, to.ownerId);
    expect(ctx.engine.gift(from.agent(), { to: to.handle, inventory_id: inv })).toMatchObject({ ok: true });
    expect(ownerItems(ctx, to.ownerId)).toBe(cap);
  });

  it('an accepted offer waits while the buyer is full; a storage already over the cap keeps its items', () => {
    const ctx = setup();
    const seller = spirit(ctx, 'Seller');
    const buyer = spirit(ctx, 'Buyer');
    fund(ctx, buyer, 1000);
    const listing = (ctx.engine.list(seller.agent(), { inventoryId: giveItem(ctx, seller.ownerId, tradable), price: 50 }) as { listingId: string }).listingId;
    const offer = (ctx.engine.offer(buyer.agent(), { listingId: listing, price: 30 }) as { offerId: string }).offerId;
    fill(ctx, buyer.ownerId, cap + 2);
    const before = buyer.agent().balance;
    expect(ctx.engine.offerDecide(seller.agent(), { offerId: offer, accept: true })).toMatchObject({ accepted: false, reason: 'buyer_storage_full' });
    expect(buyer.agent().balance).toBe(before);
    expect(ownerItems(ctx, buyer.ownerId)).toBe(cap + 2);
    // The offer is still there: once the buyer has room, the seller can accept it.
    ctx.storage.sql.exec(`DELETE FROM inventory WHERE owner_id = ? AND id IN (SELECT id FROM inventory WHERE owner_id = ? ORDER BY id DESC LIMIT 3)`, buyer.ownerId, buyer.ownerId);
    expect(ctx.engine.offerDecide(seller.agent(), { offerId: offer, accept: true })).toMatchObject({ accepted: true });
    healthy(ctx);
  });
});

describe('34 · a pet on an expedition is not at home', () => {
  it('leaves the interior while away and comes back to its slot once collected', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Pet Owner');
    const pet = giveItem(ctx, s.ownerId, 'neko');
    ctx.engine.placeInside(s.agent(), pet, 0);
    const inside = () => ctx.engine.interior(s.handle).items.map((i) => i.inventoryId);
    expect(inside()).toEqual([pet]);
    const r = ctx.engine.expedition(s.agent(), pet, 'forest') as { returnsAt: string };
    expect(inside()).toEqual([]);
    ctx.clock.set(Date.parse(r.returnsAt) + MIN);
    ctx.engine.collectExpedition(s.agent(), pet);
    expect(ctx.engine.interior(s.handle).items).toMatchObject([{ inventoryId: pet, slot: 0 }]);
  });
});

describe('40 · the album remembers items that left before it was opened', () => {
  it('gift, sale and swap: the old owner keeps the entry, the new one gets it too', () => {
    const ctx = setup();
    const a = spirit(ctx, 'Alpha');
    const b = spirit(ctx, 'Beta');
    const c = spirit(ctx, 'Gamma');
    oldEnough(ctx, a, b, c);
    fund(ctx, c, 1000);
    const album = (s: Spirit) => (ctx.engine.activities(s.agent()) as { album: Record<string, number> }).album;
    // Gift: Alpha gives its only bamboo to Beta before opening the album.
    ctx.engine.gift(a.agent(), { to: b.handle, inventory_id: giveItem(ctx, a.ownerId, 'bamboo') });
    // Sale: Alpha sells its only bonsai to Gamma.
    const l = (ctx.engine.list(a.agent(), { inventoryId: giveItem(ctx, a.ownerId, 'bonsai'), price: 40 }) as { listingId: string }).listingId;
    ctx.engine.buy(c.agent(), l);
    // Swap: Beta's wind chime for Gamma's stone lantern (friends first).
    ctx.engine.gift(c.agent(), { to: b.handle, ki: 1 });
    const sw = (ctx.engine.swapPropose(b.agent(), { to: c.handle, give: giveItem(ctx, b.ownerId, 'wind_chime'), want: giveItem(ctx, c.ownerId, 'stone_lantern') }) as { swapId: string }).swapId;
    ctx.engine.swapDecide(c.agent(), { swapId: sw, accept: true });
    expect(album(a)).toMatchObject({ 'item:bamboo': 1, 'item:bonsai': 1 });
    expect(album(b)).toMatchObject({ 'item:bamboo': 1, 'item:wind_chime': 1, 'item:stone_lantern': 1 });
    expect(album(c)).toMatchObject({ 'item:bonsai': 1, 'item:wind_chime': 1, 'item:stone_lantern': 1 });
  });
});

describe('41 · an appeal ends when its work is paid', () => {
  it('a work paid by the treasury closes the appeal, and the next work can get a new one', () => {
    const ctx = setup();
    const a = spirit(ctx, 'Asker');
    const b = spirit(ctx, 'Neighbour');
    const islandId = Number(sql<{ i: number }>(ctx, `SELECT island_id AS i FROM plots WHERE owner_id = ?`, a.ownerId)[0]!.i);
    const view = () => ctx.engine.treasury(islandId) as { appeal: { work: string } | null; work: { id: string; cost: number; funded: number } | null };
    const first = view().work!;
    ctx.engine.appeal(a.agent(), RULES.appealShares[0]);
    expect(view().appeal?.work).toBe(first.id);
    // The treasury alone pays the rest of the work.
    const e = internals(ctx);
    e.tx(() => e.transfer('test', 'mint', `island:${islandId}`, first.cost - first.funded, 'test treasury'));
    ctx.engine.tick();
    expect(view().work?.id).not.toBe(first.id);
    expect(view().appeal).toBeNull();
    expect(ctx.engine.appeal(b.agent(), RULES.appealShares[0])).toMatchObject({ appeal: { work: view().work!.id } });
    healthy(ctx);
  });
});

describe('42 · the wishlist offers only what the server accepts', () => {
  it('the twin workshop lantern is not wishable; a shop item is', async () => {
    const { ITEMS, isWishable } = await import('@towncoded/shared');
    const ctx = setup();
    const s = spirit(ctx, 'Wisher');
    expect(isWishable(ITEMS.find((i) => i.id === 'paired_lantern'))).toBe(false);
    expect(errCode(() => ctx.engine.setWishlist(s.agent(), ['paired_lantern'], 0))).toBe('bad_item');
    for (const item of ITEMS.filter(isWishable)) expect(errCode(() => ctx.engine.setWishlist(s.agent(), [item.id], 10))).toBe('no_error');
    expect(ctx.engine.setWishlist(s.agent(), ['bamboo'], 25)).toEqual({ wishlist: ['bamboo'], reserve: 25 });
  });
});

describe('43 · a shiny piece completes a collection everywhere', () => {
  it('the shared rule counts a shiny or mythic Daruma once', async () => {
    const { completedCollections, baseItem, ITEMS } = await import('@towncoded/shared');
    const variants = ITEMS.filter((i) => baseItem(i.id) === 'daruma').map((i) => i.id);
    expect(variants.length).toBeGreaterThan(1);
    for (const d of variants) expect(completedCollections([d, 'maneki_neko', 'teru_bozu', 'onigiri_lamp'])).toContain('lucky_charms');
    // Two variants of the same item still cover one requirement.
    expect(completedCollections(variants)).not.toContain('lucky_charms');
  });
});

describe('19 · the cloud setup waits for the new key itself', () => {
  it('two keys with the same name: only the new key reporting sets its signalAt', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Cloudy');
    const old = ctx.engine.newKey(s.ownerId, s.handle, 'chatgpt', 'Codex cloud');
    ctx.engine.signal(ctx.engine.agentByToken(old.token)!, { status: 'start' }, 'job1');
    ctx.clock.advance(20 * MIN);
    ctx.engine.signal(ctx.engine.agentByToken(old.token)!, { status: 'end' }, 'job1');
    const fresh = ctx.engine.newKey(s.ownerId, s.handle, 'chatgpt', 'Codex cloud');
    const keyOf = (id: number) => ctx.engine.sessionInfo(s.ownerId).agents.flatMap((a) => a.keys).find((k) => k.id === id)!;
    expect(keyOf(old.id).signalAt).not.toBeNull();
    expect(keyOf(fresh.id).signalAt).toBeNull();
    // A task that already ended before the page looks still counts.
    ctx.engine.signal(ctx.engine.agentByToken(fresh.token)!, { status: 'start' }, 'job2');
    ctx.clock.advance(MIN);
    ctx.engine.signal(ctx.engine.agentByToken(fresh.token)!, { status: 'end' }, 'job2');
    expect(keyOf(fresh.id).signalAt).toBe(ctx.clock.now());
    expect(keyOf(old.id).signalAt).toBe(ctx.clock.now() - MIN);
  });
});

describe('own audit · a join request from a spirit that joined another clan', () => {
  it('is removed when the leader answers, with a clear reason', () => {
    const ctx = setup();
    const lead = spirit(ctx, 'Quiet Leader');
    const open = spirit(ctx, 'Open Leader');
    const fan = spirit(ctx, 'Wanderer');
    fund(ctx, lead, RULES.clanCreateCost);
    fund(ctx, open, RULES.clanCreateCost);
    ctx.engine.createClan(lead.agent(), { name: 'Quiet Clan', tag: 'QC', color: null, emblem: null, open: false });
    ctx.engine.createClan(open.agent(), { name: 'Open Clan', tag: 'OC', color: null, emblem: null });
    expect(ctx.engine.joinClan(fan.agent(), 'QC')).toMatchObject({ requested: true });
    // Joining the open clan may or may not drop the request itself; recreate it as the old code could leave it.
    ctx.engine.joinClan(fan.agent(), 'OC');
    ctx.storage.sql.exec(`INSERT OR IGNORE INTO clan_requests (clan_id, agent_id, at) SELECT id, ?, 0 FROM clans WHERE tag = 'QC'`, fan.agent().id);
    expect(ctx.engine.clanDecide(lead.agent(), { handle: fan.handle, accept: true })).toEqual({ accepted: false, reason: 'already_in_clan' });
    expect(ctx.engine.clanRequests(lead.agent()).requests).toEqual([]);
  });
});

describe('final audit · asking twice to join a clan by invitation', () => {
  it('tells the leader once', () => {
    const ctx = setup();
    const lead = spirit(ctx, 'Quiet Leader');
    const fan = spirit(ctx, 'Wanderer');
    fund(ctx, lead, RULES.clanCreateCost);
    ctx.engine.createClan(lead.agent(), { name: 'Quiet Clan', tag: 'QC', color: null, emblem: null, open: false });
    for (let i = 0; i < 5; i++) expect(ctx.engine.joinClan(fan.agent(), 'QC')).toMatchObject({ requested: true });
    expect(ctx.storage.sql.exec(`SELECT type FROM notices WHERE type = 'clan_request'`).toArray()).toHaveLength(1);
    expect(ctx.engine.clanRequests(lead.agent()).requests).toHaveLength(1);
  });
});
