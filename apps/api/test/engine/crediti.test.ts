import { describe, expect, it } from 'vitest';
import { RULES, creditBucket, creditPercentile, creditsOf, nextRank, rankFor, rankStars } from '@towncoded/shared';
import { Engine } from '../../src/engine/engine.js';
import { MIGRATIONS } from '../../src/engine/db.js';
import { nodeStorage } from '../node-storage.js';

const MIN = 60_000;
const DAY = 86_400_000;
// A Wednesday at 10:00 Rome time, outside festivals.
const WED = Date.UTC(2026, 11, 9, 9, 0, 0);

function setup(start = WED) {
  let t = start;
  const storage = nodeStorage();
  const engine = new Engine(storage, { now: () => t });
  return { engine, storage, clock: { now: () => t, advance: (ms: number) => (t += ms), set: (v: number) => (t = v) } };
}
type Ctx = ReturnType<typeof setup>;
function spirit(ctx: Ctx, name: string, model = 'claude') {
  const reg = ctx.engine.register({ name, model });
  const claimed = ctx.engine.claim({ code: reg.claimUrl.split('/claim/')[1]!, name, look: {}, ownerId: null });
  return { token: reg.token, handle: reg.handle, ownerId: claimed.ownerId, agent: () => ctx.engine.agentByToken(reg.token)! };
}
type Spirit = ReturnType<typeof spirit>;
const sig = (ctx: Ctx, s: Spirit, status: string, label: string, hook = 3, usage?: unknown) =>
  ctx.engine.signal(s.agent(), { status, category: 'code', hook, usage }, label) as Record<string, any>;
const meta = (ctx: Ctx, key: string) => ctx.storage.sql.exec<{ value: string }>(`SELECT value FROM meta WHERE key = ?`, key).toArray()[0]?.value;
const setMeta = (ctx: Ctx, key: string, value: string) =>
  ctx.storage.sql.exec(`INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`, key, value);
// About 20 credits a minute for 5 minutes of Opus work (cache reads, some writes, output).
const FIVE_MIN = { opus: [50, 20_000, 500_000, 10_000] };
const credits = (ctx: Ctx, s: Spirit) => ctx.engine.stats(s.ownerId, s.handle).credits!;

/** Works `minutes` with a v3 hook pinging every 5 minutes (never exactly regular), then ends. */
function work(ctx: Ctx, s: Spirit, minutes: number, usage: unknown = FIVE_MIN, hook = 3) {
  sig(ctx, s, 'start', 'main', hook);
  for (let i = 0; i < minutes / 5; i++) {
    ctx.clock.advance(5 * MIN + (i % 3) * 7_000);
    sig(ctx, s, 'ping', 'main', hook, usage);
  }
  return sig(ctx, s, 'end', 'main', hook, usage);
}

describe('credits: what a report is worth', () => {
  it('weighs tokens by kind and by model price, and refuses broken reports', () => {
    // 1000 fresh input tokens of Opus = 1 credit; output 5×, cache read 0.05×, cache write 1.25×.
    expect(creditsOf({ opus: [1000, 0, 0, 0] })).toBeCloseTo(1);
    expect(creditsOf({ opus: [0, 0, 0, 1000] })).toBeCloseTo(5);
    expect(creditsOf({ opus: [0, 1000, 10_000, 0] })).toBeCloseTo(1.25 + 0.5);
    expect(creditsOf({ sonnet: [1000, 0, 0, 0] })).toBeCloseTo(0.5);
    expect(creditsOf({ haiku: [1000, 0, 0, 0] })).toBeCloseTo(0.025, 5);
    expect(creditsOf({ fable: [1000, 0, 0, 0] })).toBeCloseTo(2);
    // Cache reads: each family has its own discount (Fable 0.025×, Haiku 0.1×).
    expect(creditsOf({ fable: [0, 0, 10_000, 0] })).toBeCloseTo(0.5);
    expect(creditsOf({ haiku: [0, 0, 100_000, 0] })).toBeCloseTo(0.25);
    expect(creditsOf(FIVE_MIN)).toBeCloseTo(100.05);
    expect(creditsOf({ gpt: [1000, 0, 0, 0] })).toBe(0);
    expect(creditsOf({ opus: [1, 2, 3] })).toBe(0);
    expect(creditsOf({ opus: [-1, 0, 0, 0] })).toBe(0);
    expect(creditsOf({ opus: [1e12, 0, 0, 0] })).toBe(0);
    expect(creditsOf('opus')).toBe(0);
    expect(creditsOf(null)).toBe(0);
    expect(creditsOf(JSON.parse('{"constructor":[1000,0,0,0],"__proto__":[1000,0,0,0],"toString":[1,1,1,1]}'))).toBe(0);
  });

  it('finds the 99th percentile of a histogram weighted by minutes', () => {
    const hist: Record<string, number> = {};
    for (let r = 1; r <= 100; r++) {
      const b = String(creditBucket(r));
      hist[b] = (hist[b] ?? 0) + 10;
    }
    const { cap, minutes } = creditPercentile(hist);
    expect(minutes).toBe(1000);
    // The 99th of 1..100 is 99: the bucket top is within one step (10%) above it.
    expect(cap).toBeGreaterThanOrEqual(99);
    expect(cap).toBeLessThanOrEqual(99 * RULES.credits.histStep);
  });
});

describe('credits: trial, cap and pay', () => {
  it('measures credits during the trial without paying them, then sets the cap from the 99th percentile', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Opus Worker');
    work(ctx, s, 60);
    const c = credits(ctx, s);
    expect(c.trial).toBe(true);
    expect(c.today).toBeGreaterThan(1000);
    expect(c.kiToday).toBe(0);
    expect(JSON.parse(meta(ctx, 'credit_hist')!)).not.toEqual({});
    // Not enough samples yet: the trial goes on even after a week.
    ctx.engine.tick();
    ctx.clock.advance(8 * DAY);
    ctx.engine.tick();
    expect(meta(ctx, 'credit_cap')).toBeUndefined();
    // With enough minutes of samples the cap is set once, from the measured rates (about 25 a minute here).
    setMeta(ctx, 'credit_hist', JSON.stringify({ [creditBucket(25)]: RULES.credits.trialMinMinutes }));
    ctx.clock.advance(2 * 3_600_000);
    ctx.engine.tick();
    const cap = Number(meta(ctx, 'credit_cap'));
    expect(cap).toBeGreaterThanOrEqual(25);
    expect(cap).toBeLessThan(25 * RULES.credits.histStep);
    expect(credits(ctx, s)).toMatchObject({ trial: false, cap });
    expect(ctx.engine.audit_supply().ok).toBe(true);
  });

  it('pays credits only after 200 Ki from time that day, at most the cap per minute, within the daily cap', () => {
    const ctx = setup();
    setMeta(ctx, 'credit_cap', '30');
    const s = spirit(ctx, 'Heavy Opus');
    const other = setup();
    const twin = spirit(other, 'Old Hook Twin');
    // Two hours: under 200 Ki from time, so no credit Ki yet (credits are still counted).
    work(ctx, s, 120);
    let c = credits(ctx, s);
    expect(c.today).toBeGreaterThan(0);
    expect(c.kiToday).toBe(0);
    expect(c.timeKiToday).toBeLessThan(RULES.credits.unlockTimeKi);
    // A long day: past 200 Ki from time, credits add Ki on top of time.
    work(ctx, s, 360);
    c = credits(ctx, s);
    expect(c.timeKiToday).toBeGreaterThanOrEqual(RULES.credits.unlockTimeKi);
    expect(c.kiToday).toBeGreaterThan(0);
    // The twin does the same work in another town at the same hours, with hook v2.
    work(other, twin, 120, FIVE_MIN, 2);
    work(other, twin, 360, FIVE_MIN, 2);
    const mine = ctx.engine.stats(s.ownerId, s.handle).days.at(-1)!;
    const theirs = other.engine.stats(twin.ownerId, twin.handle).days.at(-1)!;
    // The same work with hook v2 earns exactly the time part: credits are an optional extra.
    expect(theirs.creditKi).toBe(0);
    expect(theirs.credits).toBe(0);
    // Credit Ki move the day along the curve, so later time Ki are a bit smaller: still more in total.
    expect(mine.earned).toBeGreaterThan(theirs.earned);
    expect(mine.earned).toBeLessThanOrEqual(theirs.earned + mine.creditKi);
    expect(mine.earned).toBeLessThanOrEqual(RULES.dailyHardCap);
    // Never more than the cap per minute worked.
    expect(mine.credits).toBeLessThanOrEqual(30 * mine.minutes + 1e-6);
    expect(ctx.engine.audit_supply().ok).toBe(true);
    expect(ctx.engine.verifyChain(true).ok).toBe(true);
  });

  it('clips a report far above the cap and ignores usage from hooks older than v3', () => {
    const ctx = setup();
    setMeta(ctx, 'credit_cap', '30');
    const s = spirit(ctx, 'Inflated');
    work(ctx, s, 300, { opus: [0, 0, 0, 100_000_000] });
    const d = ctx.engine.stats(s.ownerId, s.handle).days.at(-1)!;
    expect(d.credits).toBeLessThanOrEqual(30 * d.minutes + 1e-6);
    expect(d.earned).toBeLessThanOrEqual(RULES.dailyHardCap);
    const old = spirit(ctx, 'Old Hook');
    work(ctx, old, 60, FIVE_MIN, 2);
    expect(ctx.engine.stats(old.ownerId, old.handle).days.at(-1)!.credits).toBe(0);
    expect(ctx.engine.audit_supply().ok).toBe(true);
  });

  it('keeps the credits of a session that ends or of a sub-agent until the next pay', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Parent');
    sig(ctx, s, 'start', 'main');
    ctx.engine.signal(s.agent(), { status: 'start', category: 'code', parent: 'main', hook: 3 }, 'sub');
    ctx.clock.advance(5 * MIN);
    ctx.engine.signal(s.agent(), { status: 'ping', parent: 'main', hook: 3, usage: FIVE_MIN }, 'sub');
    ctx.clock.advance(4 * MIN);
    ctx.engine.signal(s.agent(), { status: 'end', parent: 'main', hook: 3, usage: FIVE_MIN }, 'sub');
    ctx.clock.advance(1 * MIN);
    sig(ctx, s, 'end', 'main', 3, FIVE_MIN);
    // Trial: all three reports are measured with the task's pay.
    expect(credits(ctx, s).today).toBeCloseTo(Math.floor(3 * creditsOf(FIVE_MIN)), -1);
    expect(ctx.engine.audit_supply().ok).toBe(true);
  });
});

describe('ranks: tasks or hours, whichever comes first', () => {
  it('reaches a rank by hours with few long tasks, and never loses one', () => {
    expect(rankFor(0, 5 * 60).id).toBe('kozo');
    expect(rankFor(10, 0).id).toBe('kozo');
    expect(rankFor(700, 0).id).toBe('meijin');
    expect(rankFor(30, 350 * 60).id).toBe('meijin');
    expect(nextRank(0, 4 * 60)!.id).toBe('kozo');
    expect(rankStars(0, (2500 + 500) * 60)).toBe(2);
    expect(rankStars(6000, 0)).toBe(2);

    const ctx = setup();
    const s = spirit(ctx, 'Long Tasks');
    work(ctx, s, 330, FIVE_MIN, 2);
    const me = ctx.engine.me(s.agent());
    expect(me.rank.tasks).toBe(1);
    expect(me.rank.hours).toBeGreaterThanOrEqual(5);
    expect(me.rank.title).toBe('Kozō');
    expect(ctx.engine.agentView(s.agent()).level).toBe(1);
  });
});

describe('the flying islet', () => {
  it('opens at Meijin (by hours too) with a machiya, holds four more decorations and shows on the island', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Islet Keeper');
    work(ctx, s, 30, FIVE_MIN, 2);
    const ownerId = s.ownerId;
    // An item to place (given by the test, no Ki involved).
    ctx.storage.sql.exec(`INSERT INTO inventory (owner_id, item, acquired_at) VALUES (?, 'bonsai', ?)`, ownerId, ctx.clock.now());
    const inv = Number(ctx.storage.sql.exec<{ id: number }>(`SELECT id FROM inventory WHERE owner_id = ? AND item = 'bonsai'`, ownerId).toArray()[0]!.id);
    const place = () => ctx.engine.place(s.agent(), { inventoryId: inv, spot: RULES.islet.firstSpot });
    expect(place).toThrow(/islet/i);
    // A machiya home, but not Meijin yet: still closed.
    ctx.storage.sql.exec(`UPDATE plots SET home_tier = 3 WHERE owner_id = ?`, ownerId);
    expect(place).toThrow(/islet/i);
    // Meijin by hours (350 h of leaderboard time), with a handful of tasks.
    ctx.storage.sql.exec(`UPDATE agents SET board_minutes = ? WHERE id = ?`, 350 * 60, s.agent().id);
    expect(place()).toEqual({ ok: true });
    expect(() => ctx.engine.place(s.agent(), { inventoryId: inv, spot: RULES.islet.firstSpot + RULES.islet.spots })).toThrow();
    const island = ctx.engine.agentView(s.agent()).island!;
    const plot = ctx.engine.snapshot(island).plots.find((p) => p.decor.some((d) => d.item === 'bonsai'))!;
    expect(plot.islet).toBe(true);
    expect(plot.decor.find((d) => d.item === 'bonsai')!.spot).toBe(RULES.islet.firstSpot);
  });
});

describe('migration 39 on an existing database', () => {
  it('adds empty credits to old days, sessions and spirits, without touching what was there', () => {
    const storage = nodeStorage();
    storage.sql.exec(`CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)`);
    for (const statements of MIGRATIONS.slice(0, 38)) for (const q of statements) storage.sql.exec(q);
    storage.sql.exec(`INSERT INTO meta (key, value) VALUES ('schema_version', '38')`);
    storage.sql.exec(`INSERT INTO daily (agent_id, day, earned, tasks, minutes) VALUES (5, '2026-12-08', 321, 7, 400)`);
    storage.sql.exec(`INSERT INTO work_sessions (agent_id, session_hash, category, started_at) VALUES (5, 'h', 'code', ?)`, WED);
    new Engine(storage, { now: () => WED });
    expect(storage.sql.exec(`SELECT value FROM meta WHERE key = 'schema_version'`).one()).toEqual({ value: String(MIGRATIONS.length) });
    expect(storage.sql.exec(`SELECT earned, tasks, minutes, credits, credit_ki FROM daily`).toArray()).toEqual([{ earned: 321, tasks: 7, minutes: 400, credits: 0, credit_ki: 0 }]);
    // Sessions of unknown spirits are cleaned at start-up; the column is there for the real ones.
    expect(storage.sql.exec<{ name: string }>(`PRAGMA table_info(work_sessions)`).toArray().some((c) => c.name === 'credits')).toBe(true);
    expect(storage.sql.exec<{ name: string }>(`PRAGMA table_info(agents)`).toArray().some((c) => c.name === 'credit_pending')).toBe(true);
  });
});
