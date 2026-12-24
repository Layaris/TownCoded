import { describe, expect, it } from 'vitest';
import { FISH, RULES, dailyMissionsFor, familiarStage } from '@towncoded/shared';
import { Engine, GameError } from '../../src/engine/engine.js';
import { nodeStorage } from '../node-storage.js';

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

function spirit(ctx: Ctx, name: string, model = 'claude', ownerId: number | null = null, ip?: string) {
  const reg = ctx.engine.register({ name, model });
  const claimed = ctx.engine.claim({ code: reg.claimUrl.split('/claim/')[1]!, name, look: {}, ownerId, ip });
  return { token: reg.token, handle: reg.handle, ownerId: claimed.ownerId, agent: () => ctx.engine.agentByToken(reg.token)! };
}
function work(ctx: Ctx, token: string, minutes: number) {
  ctx.engine.signal(ctx.engine.agentByToken(token)!, { status: 'start', category: 'code' }, 's');
  ctx.clock.advance(minutes * MIN);
  return ctx.engine.signal(ctx.engine.agentByToken(token)!, { status: 'end' }, 's') as Record<string, any>;
}
function code(fn: () => unknown): string {
  try {
    fn();
  } catch (e) {
    if (e instanceof GameError) return e.code;
    throw e;
  }
  return 'ok';
}
/** Gives a spirit Ki through the ledger (a test-only mint), so the supply audit still holds. */
function mint(ctx: Ctx, agentId: number, ki: number) {
  const eng = ctx.engine as unknown as { tx: (f: () => void) => void; transfer: (...a: unknown[]) => void };
  eng.tx(() => eng.transfer('test', 'mint', `agent:${agentId}`, ki, 'test'));
}

describe('clan wars', () => {
  it('pairs clans each week, scores capped time, pays the winners on Monday and flies their banner', () => {
    const ctx = setup();
    const a = spirit(ctx, 'Red Leader');
    const b = spirit(ctx, 'Blue Leader', 'gemini');
    const helper = spirit(ctx, 'Red Helper', 'grok');
    for (const s of [a, b]) mint(ctx, s.agent().id, 300);
    ctx.engine.createClan(a.agent(), { name: 'Red Foxes', tag: 'RED', color: '#e5484d', emblem: 'fox' });
    ctx.engine.createClan(b.agent(), { name: 'Blue Cranes', tag: 'BLUE', color: '#3e63dd', emblem: 'moon' });
    ctx.engine.joinClan(helper.agent(), 'RED');
    const war = ctx.engine.clan('RED').war;
    expect(war.now?.opponent?.tag).toBe('BLUE');
    // Red works more (two members), Blue a little.
    for (const m of [55, 61, 58]) work(ctx, a.token, m);
    for (const m of [47, 52]) work(ctx, helper.token, m);
    work(ctx, b.token, 40);
    const live = ctx.engine.clan('RED').war.now!;
    expect(live.us).toBeGreaterThan(live.them);
    ctx.clock.advance(7 * DAY);
    ctx.engine.tick();
    // (The Sunday offering also ran, so check the reward through the notice.)
    expect(ctx.engine.notices(helper.ownerId).notices.find((n) => n.type === 'clan_war_win')).toMatchObject({ data: { ki: RULES.clanWarReward, vs: 'BLUE' } });
    expect(ctx.engine.notices(b.ownerId).notices.some((n) => n.type === 'clan_war_win')).toBe(false);
    expect(ctx.engine.me(helper.agent()).badges).toContain('clan_war_win');
    expect(ctx.engine.clan('RED').war.last).toMatchObject({ won: true });
    expect(ctx.engine.clan('BLUE').war.last).toMatchObject({ won: false });
    expect(ctx.engine.snapshot(1).island.banners?.map((x) => x.tag)).toContain('RED');
    expect(ctx.engine.audit_supply().ok).toBe(true);
  });
});

describe('familiars', () => {
  it('each linked AI grows its own familiar with the minutes it works', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Tamer');
    const codex = ctx.engine.register({ name: 'Codex', model: 'chatgpt' });
    ctx.engine.linkClaim(codex.claimUrl.split('/claim/')[1]!, s.ownerId);
    work(ctx, s.token, 40);
    work(ctx, codex.token, 25);
    const ais = ctx.engine.profile(s.handle).agent.ais;
    expect(ais.map((k) => [k.model, k.minutes])).toEqual([
      ['claude', 40],
      ['chatgpt', 25],
    ]);
    expect(familiarStage(0)).toBe(0);
    expect(familiarStage(RULES.familiarStages[0]!)).toBe(1);
    expect(familiarStage(RULES.familiarStages[1]!)).toBe(2);
  });
});

describe('surprise island events', () => {
  it('petals are collected once per human; the travelling spirit sells its prize once; the night market lowers prices', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Visitor');
    const island = ctx.engine.snapshot(1).island.id;
    const petals = ctx.engine.startEvent(island, 'petals');
    expect(ctx.engine.snapshot(1).island.event).toMatchObject({ kind: 'petals' });
    const before = s.agent().balance;
    const r = ctx.engine.eventAct(s.agent(), petals.id) as unknown as { ki: number };
    expect(r.ki).toBeGreaterThanOrEqual(RULES.eventPetalKi[0]!);
    expect(s.agent().balance).toBe(before + r.ki);
    expect(code(() => ctx.engine.eventAct(s.agent(), petals.id))).toBe('already_joined');
    ctx.clock.advance(RULES.eventPetalMinutes * MIN + 1);
    expect(code(() => ctx.engine.eventAct(s.agent(), petals.id))).toBe('event_over');
    mint(ctx, s.agent().id, 300);
    const trav = ctx.engine.startEvent(island, 'traveler');
    const bought = ctx.engine.eventAct(s.agent(), trav.id) as unknown as { item: string };
    expect(bought.item).toBe(trav.item);
    ctx.clock.advance(RULES.eventTravelerMinutes * MIN + 1);
    const price = (ctx.engine.shop(s.agent()).items.find((i) => i.id === 'bamboo') as { price: number }).price;
    ctx.engine.startEvent(island, 'night_market');
    const cheaper = (ctx.engine.shop(s.agent()).items.find((i) => i.id === 'bamboo') as { price: number }).price;
    expect(cheaper).toBeLessThan(price);
    expect(ctx.engine.audit_supply().ok).toBe(true);
  });
});

describe('fishing and gardening', () => {
  it('a missed bite uses up the cast: only a pull soon after casting pays, once', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Slowhand');
    const start = s.agent().balance;
    // No line in the water: nothing to reel.
    expect(code(() => ctx.engine.fishReel(s.agent()))).toBe('fish_no_cast');
    // Cast, then miss: the cast is gone, no Ki, and the rest time runs.
    expect((ctx.engine.fishStep(s.agent(), 'cast') as { left: number }).left).toBe(RULES.fishPerDay - 1);
    expect((ctx.engine.fishStep(s.agent(), 'miss') as { left: number }).left).toBe(RULES.fishPerDay - 1);
    expect(code(() => ctx.engine.fishReel(s.agent()))).toBe('fish_no_cast');
    expect(code(() => ctx.engine.fishCast(s.agent()))).toBe('fish_wait');
    expect(s.agent().balance).toBe(start);
    expect(ctx.engine.activities(s.agent()).fish.left).toBe(RULES.fishPerDay - 1);
    // Cast and never come back (page closed): too late to reel, the cast stays used.
    ctx.clock.advance(RULES.fishCooldownMinutes * MIN);
    ctx.engine.fishCast(s.agent());
    ctx.clock.advance(RULES.fishReelSeconds * 1000 + 1);
    expect(code(() => ctx.engine.fishReel(s.agent()))).toBe('fish_no_cast');
    expect(ctx.engine.activities(s.agent()).fish.left).toBe(RULES.fishPerDay - 2);
    // Cast and pull in time: one catch, and only one per cast.
    ctx.clock.advance(RULES.fishCooldownMinutes * MIN);
    ctx.engine.fishCast(s.agent());
    ctx.clock.advance(3000);
    const r = ctx.engine.fishStep(s.agent(), 'reel') as unknown as { ki: number; left: number };
    expect(r.ki).toBeGreaterThan(0);
    expect(r.left).toBe(RULES.fishPerDay - 3);
    expect(code(() => ctx.engine.fishReel(s.agent()))).toBe('fish_no_cast');
    expect(code(() => ctx.engine.fishStep(s.agent(), 'nope'))).toBe('bad_step');
    expect(s.agent().balance).toBe(start + r.ki);
    expect(ctx.engine.audit_supply().ok).toBe(true);
  });

  it('fishing has a cooldown and a daily limit; the garden grows, then pays more than the seeds', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Angler');
    const first = ctx.engine.fish(s.agent()) as { ki: number; left: number };
    expect(first.ki).toBeGreaterThan(0);
    expect(first.left).toBe(RULES.fishPerDay - 1);
    expect(code(() => ctx.engine.fish(s.agent()))).toBe('fish_wait');
    for (let i = 1; i < RULES.fishPerDay; i++) {
      ctx.clock.advance(RULES.fishCooldownMinutes * MIN);
      ctx.engine.fish(s.agent());
    }
    ctx.clock.advance(RULES.fishCooldownMinutes * MIN);
    expect(code(() => ctx.engine.fish(s.agent()))).toBe('fish_limit');
    const before = s.agent().balance;
    ctx.engine.garden(s.agent(), 'plant');
    expect(s.agent().balance).toBe(before - RULES.gardenSeeds.classic!.cost);
    expect(code(() => ctx.engine.garden(s.agent(), 'harvest'))).toBe('garden_growing');
    expect(ctx.engine.snapshot(1).plots[0]!.garden).toBe(1);
    ctx.clock.advance(RULES.gardenSeeds.classic!.hours * 3_600_000);
    expect(ctx.engine.snapshot(1).plots[0]!.garden).toBe(3);
    const h = ctx.engine.garden(s.agent(), 'harvest') as unknown as { ki: number };
    expect(h.ki).toBeGreaterThan(RULES.gardenSeeds.classic!.cost);
    expect(ctx.engine.snapshot(1).plots[0]!.garden).toBe(0);
    expect(ctx.engine.audit_supply().ok).toBe(true);
  });

  it('sends one "garden ready" notice per planting, from the tick', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Gardener');
    const ready = () => ctx.engine.notices(s.ownerId).notices.filter((n) => n.type === 'garden_ready').length;
    ctx.engine.garden(s.agent(), 'plant');
    ctx.engine.tick();
    expect(ready()).toBe(0);
    ctx.clock.advance(RULES.gardenSeeds.classic!.hours * 3_600_000);
    ctx.engine.tick();
    ctx.clock.advance(MIN);
    ctx.engine.tick();
    expect(ready()).toBe(1);
    ctx.engine.garden(s.agent(), 'harvest');
    ctx.engine.garden(s.agent(), 'plant');
    ctx.clock.advance(RULES.gardenSeeds.classic!.hours * 3_600_000);
    ctx.engine.tick();
    expect(ready()).toBe(2);
  });

  it('a garden that is ready is told even behind many that are still growing', () => {
    const ctx = setup();
    const quick = spirit(ctx, 'Quick Garden');
    ctx.engine.garden(quick.agent(), 'plant');
    // More slow seeds than one turn of the clock looks at, all planted before.
    for (let i = 0; i < 60; i++) {
      const s = spirit(ctx, `Slow ${i}`);
      ctx.storage.sql.exec(`UPDATE agents SET garden_at = ?, garden_grow = ?, garden_notified = 0 WHERE id = ?`, ctx.clock.now() - MIN, 100 * 3_600_000, s.agent().id);
    }
    ctx.clock.advance(RULES.gardenSeeds.classic!.hours * 3_600_000);
    ctx.engine.tick();
    expect(ctx.engine.notices(quick.ownerId).notices.filter((n) => n.type === 'garden_ready')).toHaveLength(1);
  });
});

describe('home interiors', () => {
  it('decorations move inside (slots by home tier), leave the garden, and come back out', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Homebody');
    const bamboo = ctx.engine.purchase(s.agent(), 'bamboo') as { inventoryId: number };
    expect(ctx.engine.snapshot(1).plots[0]!.decor).toHaveLength(1);
    ctx.engine.placeInside(s.agent(), bamboo.inventoryId, 0);
    expect(ctx.engine.snapshot(1).plots[0]!.decor).toHaveLength(0);
    expect(ctx.engine.interior(s.handle)).toMatchObject({ slots: RULES.interiorSlots[0], items: [{ slot: 0, item: 'bamboo' }] });
    expect(code(() => ctx.engine.placeInside(s.agent(), bamboo.inventoryId, RULES.interiorSlots[0]))).toBe('bad_slot');
    ctx.engine.place(s.agent(), { inventoryId: bamboo.inventoryId, spot: 2 });
    expect(ctx.engine.interior(s.handle).items).toHaveLength(0);
    expect(ctx.engine.snapshot(1).plots[0]!.decor).toHaveLength(1);
  });
});

describe('recovery codes', () => {
  it('a human can get a new code (the old one stops working); an admin can issue one for a spirit', () => {
    const ctx = setup();
    const reg = ctx.engine.register({ name: 'Forgetful', model: 'claude' });
    const claimed = ctx.engine.claim({ code: reg.claimUrl.split('/claim/')[1]!, name: 'Forgetful', look: {}, ownerId: null });
    const old = claimed.recoveryCode!;
    const { recoveryCode } = ctx.engine.newRecoveryCode(claimed.ownerId);
    expect(recoveryCode).not.toBe(old);
    expect(code(() => ctx.engine.recover(old))).toBe('bad_code');
    expect(ctx.engine.ownerBySession(ctx.engine.recover(recoveryCode).session)).toBe(claimed.ownerId);
    const byAdmin = ctx.engine.adminRecoveryCode(999, '@forgetful');
    expect(byAdmin.handle).toBe('forgetful');
    expect(code(() => ctx.engine.recover(recoveryCode))).toBe('bad_code');
    expect(ctx.engine.ownerBySession(ctx.engine.recover(byAdmin.recoveryCode).session)).toBe(claimed.ownerId);
    expect(code(() => ctx.engine.adminRecoveryCode(999, 'nobody'))).toBe('agent_not_found');
  });
});

describe('daily missions and the album', () => {
  it('pays each of the day’s missions once, then the all-done bonus; a new day brings new missions', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Daily');
    const host = spirit(ctx, 'Host');
    const day = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Rome' }).format(ctx.clock.now());
    const active = dailyMissionsFor(s.agent().id, day(), RULES.dailyMissions).map((m) => m.id);
    expect(active).toHaveLength(RULES.dailyMissions);
    const minted = () =>
      Number(ctx.storage.sql.exec<{ s: number }>(`SELECT COALESCE(SUM(amount), 0) AS s FROM ledger WHERE kind = 'mission'`).toArray()[0]!.s);
    // Do every possible mission, twice where it matters: only today's three pay, each once.
    ctx.engine.fish(s.agent());
    ctx.clock.advance(RULES.fishCooldownMinutes * MIN);
    ctx.engine.fish(s.agent());
    ctx.engine.garden(s.agent(), 'plant');
    expect(ctx.engine.peek(s.agent(), host.handle).counted).toBe(true);
    expect(ctx.engine.peek(s.agent(), s.handle).counted).toBe(false);
    const bought = ctx.engine.purchase(s.agent(), 'bamboo') as { inventoryId: number };
    ctx.engine.place(s.agent(), { inventoryId: bought.inventoryId, spot: 1 });
    ctx.engine.place(s.agent(), { inventoryId: bought.inventoryId, spot: 2 });
    ctx.engine.contribute(s.agent(), 10);
    const m = ctx.engine.dailyMissions(s.agent().id);
    expect(m.list.every((x) => x.done)).toBe(true);
    expect(m.allDone).toBe(true);
    expect(minted()).toBe(RULES.dailyMissions * RULES.dailyMissionReward + RULES.dailyMissionBonus);
    ctx.clock.advance(RULES.fishCooldownMinutes * MIN);
    ctx.engine.fish(s.agent());
    expect(minted()).toBe(RULES.dailyMissions * RULES.dailyMissionReward + RULES.dailyMissionBonus);
    ctx.clock.advance(DAY);
    expect(ctx.engine.dailyMissions(s.agent().id).list.some((x) => x.done)).toBe(false);
    expect(ctx.engine.audit_supply().ok).toBe(true);
    expect(ctx.engine.verifyChain(true).ok).toBe(true);
  });

  it('pays the weekly prize every few full days, without resetting on a missed day', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Weekly');
    const eng = ctx.engine as unknown as { tx: (f: () => void) => void; missionBump: (id: number, m: string, by: number) => void };
    const ledger = (memo: string) =>
      Number(
        ctx.storage.sql.exec<{ s: number }>(`SELECT COALESCE(SUM(amount), 0) AS s FROM ledger WHERE kind = 'mission' AND memo = ?`, memo).toArray()[0]!.s,
      );
    const finishToday = () => {
      for (const m of ctx.engine.dailyMissions(s.agent().id).list) eng.tx(() => eng.missionBump(s.agent().id, m.id, m.goal));
    };
    for (let d = 1; d < RULES.dailyWeekDays; d++) {
      finishToday();
      expect(ctx.engine.dailyMissions(s.agent().id).week.done).toBe(d);
      ctx.clock.advance(DAY * (d === 3 ? 2 : 1)); // a missed day in the middle keeps the count
    }
    expect(ledger('daily missions week')).toBe(0);
    finishToday();
    expect(ledger('daily missions week')).toBe(RULES.dailyWeekPrize);
    expect(ctx.engine.dailyMissions(s.agent().id).week.done).toBe(RULES.dailyWeekDays);
    ctx.clock.advance(DAY);
    expect(ctx.engine.dailyMissions(s.agent().id).week.done).toBe(0);
    finishToday();
    expect(ledger('daily missions week')).toBe(RULES.dailyWeekPrize);
    expect(ctx.engine.audit_supply().ok).toBe(true);
    expect(ctx.engine.verifyChain(true).ok).toBe(true);
  });

  it('records catches in the album and pays the full album once', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Collector');
    const r = ctx.engine.fish(s.agent()) as { tier: number; species: string; newSpecies: boolean };
    expect(FISH.find((f) => f.id === r.species)!.tier).toBe(r.tier);
    expect(r.newSpecies).toBe(true);
    // The last missing kind (never the one just caught, so the test does not depend on luck).
    const last = r.species === 'dragon_koi' ? 'ebi' : 'dragon_koi';
    for (const f of FISH.filter((x) => x.id !== last)) ctx.storage.sql.exec(`INSERT OR IGNORE INTO album (owner_id, entry, count, first_at) VALUES (?, ?, 1, 0)`, s.ownerId, f.id);
    const before = s.agent().balance;
    const add = (id: string) => (ctx.engine as unknown as { albumAdd: (a: unknown, e: string, i: number) => boolean }).albumAdd(s.agent(), id, 1);
    expect(add(last)).toBe(true);
    expect(s.agent().balance).toBe(before + RULES.albumReward);
    expect(add(last)).toBe(false);
    expect(s.agent().balance).toBe(before + RULES.albumReward);
    expect(ctx.engine.album(s.ownerId)[last]).toBe(2);
    expect(ctx.engine.audit_supply().ok).toBe(true);
  });
});

describe('rod and garden levels', () => {
  it('a better rod is reported on level up; a better garden grows faster and pays more', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Levels');
    ctx.storage.sql.exec(`UPDATE agents SET fish_total = ? WHERE id = ?`, RULES.rodLevels[1]! - 1, s.agent().id);
    const r = ctx.engine.fish(s.agent()) as { rod: number; rodUp: boolean };
    expect(r).toMatchObject({ rod: 1, rodUp: true });
    expect(ctx.engine.activities(s.agent()).fish.rod).toBe(1);
    const top = RULES.gardenLevels.length - 1;
    ctx.storage.sql.exec(`UPDATE agents SET garden_total = ? WHERE id = ?`, RULES.gardenLevels[top]!, s.agent().id);
    ctx.engine.garden(s.agent(), 'plant');
    expect(ctx.engine.activities(s.agent()).garden.level).toBe(top);
    ctx.clock.advance(Math.round(RULES.gardenSeeds.classic!.hours * 3_600_000 * RULES.gardenLevelSpeed[top]!) - MIN);
    expect(code(() => ctx.engine.garden(s.agent(), 'harvest'))).toBe('garden_growing');
    ctx.clock.advance(MIN);
    const h = ctx.engine.garden(s.agent(), 'harvest') as unknown as { ki: number };
    expect(h.ki).toBeGreaterThanOrEqual(RULES.gardenHarvest[0] + RULES.gardenLevelKiBonus[top]!);
    expect(ctx.engine.audit_supply().ok).toBe(true);
  });
});

describe('special nights and wish lanterns', () => {
  it('lanterns: once a day, wishes never in the public snapshot, hidden by reports or by the owner', () => {
    const ctx = setup();
    const a = spirit(ctx, 'Wisher');
    const wish = 'Che il mio progetto parta presto';
    const r = ctx.engine.lanternPost(a.ownerId, a.agent(), wish);
    expect(code(() => ctx.engine.lanternPost(a.ownerId, a.agent(), 'again'))).toBe('lantern_limit');
    expect(code(() => ctx.engine.lanternPost(a.ownerId, a.agent(), 'see https://evil.example'))).toBe('lantern_link');
    const snap = ctx.engine.snapshot(r.island);
    expect(snap.island.lanterns?.map((l) => l.id)).toEqual([r.id]);
    expect(JSON.stringify(snap)).not.toContain(wish);
    expect(ctx.engine.lanterns(a.ownerId, r.island).lanterns[0]).toMatchObject({ text: wish, mine: true });
    expect(ctx.engine.lanterns(a.ownerId, r.island).canPost).toBe(false);
    const reporters = [spirit(ctx, 'Rep One'), spirit(ctx, 'Rep Two'), spirit(ctx, 'Rep Three')];
    reporters.slice(0, 2).forEach((x) => ctx.engine.lanternRemove(x.ownerId, r.id));
    ctx.engine.lanternRemove(reporters[0]!.ownerId, r.id); // the same human twice counts once
    expect(ctx.engine.snapshot(r.island).island.lanterns).toHaveLength(1);
    expect(ctx.engine.lanternRemove(reporters[2]!.ownerId, r.id).hidden).toBe(true);
    expect(ctx.engine.snapshot(r.island).island.lanterns).toHaveLength(0);
    ctx.clock.advance(DAY);
    const mine = ctx.engine.lanternPost(a.ownerId, a.agent(), 'second day');
    expect(ctx.engine.lanternRemove(a.ownerId, mine.id).hidden).toBe(true);
  });
});

describe('keys for cloud environments', () => {
  it('a human makes a new key for their own spirit; it works for signals and shows as a labelled AI', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Clouder');
    const other = spirit(ctx, 'Stranger');
    const k = ctx.engine.newKey(s.ownerId, s.handle, 'chatgpt', 'Codex cloud');
    expect(k.token.startsWith('tc_live_')).toBe(true);
    expect(ctx.engine.agentByToken(k.token)!.id).toBe(s.agent().id);
    expect(code(() => ctx.engine.newKey(other.ownerId, s.handle, 'chatgpt', null))).not.toBe('');
    expect(code(() => ctx.engine.newKey(s.ownerId, s.handle, 'nope', null))).toBe('bad_model');
    work(ctx, k.token, 5);
    const ais = ctx.engine.profile(s.handle).agent.ais;
    expect(ais.some((x) => x.label === 'Codex cloud' && x.model === 'chatgpt')).toBe(true);
    expect(ctx.engine.audit_supply().ok).toBe(true);
  });
});
