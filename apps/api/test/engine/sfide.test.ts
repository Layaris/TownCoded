import { describe, expect, it } from 'vitest';
import { RULES } from '@towncoded/shared';
import { Engine, GameError } from '../../src/engine/engine.js';
import { nodeStorage } from '../node-storage.js';

const DAY = 86_400_000;
const HOUR = 3_600_000;
// Monday 2026-12-07 10:00 Rome, outside festivals.
const MON = Date.UTC(2026, 11, 7, 9, 0, 0);

function setup(start = MON) {
  let t = start;
  const storage = nodeStorage();
  const engine = new Engine(storage, { now: () => t });
  return { engine, storage, clock: { now: () => t, advance: (ms: number) => (t += ms) } };
}
type Ctx = ReturnType<typeof setup>;
function spirit(ctx: Ctx, name: string, model = 'claude') {
  const reg = ctx.engine.register({ name, model });
  const claimed = ctx.engine.claim({ code: reg.claimUrl.split('/claim/')[1]!, name, look: {}, ownerId: null });
  return { token: reg.token, handle: reg.handle, ownerId: claimed.ownerId, agent: () => ctx.engine.agentByToken(reg.token)! };
}
type Spirit = ReturnType<typeof spirit>;
const internals = (ctx: Ctx) => ctx.engine as unknown as { tx: <T>(f: () => T) => T; transfer: (...a: unknown[]) => void };
function fund(ctx: Ctx, s: Spirit, ki: number) {
  const e = internals(ctx);
  e.tx(() => e.transfer('test', 'mint', `agent:${s.agent().id}`, ki, 'test funds'));
}
function friends(ctx: Ctx, a: Spirit, b: Spirit) {
  const x = Math.min(a.agent().id, b.agent().id);
  const y = Math.max(a.agent().id, b.agent().id);
  ctx.storage.sql.exec(`INSERT INTO friendships (a_id, b_id, points, last_day) VALUES (?, ?, 10, NULL)`, x, y);
}
function code(fn: () => unknown): string {
  try {
    fn();
    return 'ok';
  } catch (e) {
    return e instanceof GameError ? e.code : String(e);
  }
}
/** Runs the hourly work (week closings included). */
function hourly(ctx: Ctx) {
  ctx.clock.advance(HOUR + 1);
  ctx.engine.tick();
}
function healthy(ctx: Ctx) {
  expect(ctx.engine.audit_supply().ok).toBe(true);
  expect(ctx.engine.verifyChain(true).ok).toBe(true);
}

describe('weekly friend challenges', () => {
  it('counts the days of this week’s kind, ranks friends, pays the top 3 once and gives a badge', () => {
    const ctx = setup();
    const a = spirit(ctx, 'Daily Helper');
    const b = spirit(ctx, 'Friend Helper', 'gemini');
    const c = spirit(ctx, 'Other Helper', 'chatgpt');
    const d = spirit(ctx, 'Lazy Bot', 'mistral');
    friends(ctx, a, b);
    // Find a week whose challenge is giving to the island.
    hourly(ctx);
    for (let i = 0; i < RULES.challengeKinds.length && ctx.engine.questsOf(a.agent()).challenge.kind !== 'helper'; i++) {
      ctx.clock.advance(7 * DAY);
      hourly(ctx);
    }
    expect(ctx.engine.questsOf(a.agent()).challenge.kind).toBe('helper');
    for (const s of [a, b, c, d]) fund(ctx, s, 100);
    ctx.engine.contribute(a.agent(), 1);
    ctx.engine.contribute(a.agent(), 1);
    ctx.engine.contribute(b.agent(), 1);
    ctx.engine.contribute(c.agent(), 1);
    ctx.clock.advance(DAY);
    ctx.engine.contribute(a.agent(), 1);
    ctx.engine.contribute(b.agent(), 1);
    ctx.clock.advance(DAY);
    ctx.engine.contribute(a.agent(), 1);
    const view = ctx.engine.activities(a.agent()).challenge;
    expect(view.mine).toEqual({ days: 3, total: 4 });
    expect(view.top.map((r) => r.handle)).toEqual([a.handle, b.handle, c.handle]);
    // Friends: only me and my friends, even those who did nothing yet.
    expect(view.friends.map((r) => r.handle)).toEqual([a.handle, b.handle]);
    expect(ctx.engine.activities(d.agent()).challenge.friends).toEqual([{ handle: d.handle, name: 'Lazy Bot', days: 0, total: 0 }]);
    expect(view.prizes).toEqual(RULES.challengePrizes);

    // Prizes, read from the ledger (the week's upkeep also moves balances).
    const prizes = (s: Spirit) =>
      Number(
        ctx.storage.sql
          .exec<{ n: number }>(`SELECT COALESCE(SUM(amount), 0) AS n FROM ledger WHERE kind = 'challenge' AND to_acct = ?`, `agent:${s.agent().id}`)
          .toArray()[0]!.n,
      );
    ctx.clock.advance(7 * DAY);
    hourly(ctx);
    expect([a, b, c, d].map(prizes)).toEqual([...RULES.challengePrizes, 0]);
    const won = ctx.engine.notices(a.ownerId).notices.find((n) => n.type === 'challenge_won');
    expect(won?.data).toMatchObject({ place: 1, ki: RULES.challengePrizes[0], kind: 'helper' });
    const badge = ctx.storage.sql.exec(`SELECT 1 FROM badges WHERE agent_id = ? AND badge = 'challenge_winner'`, a.agent().id).toArray();
    expect(badge.length).toBe(1);
    // Never paid twice.
    hourly(ctx);
    expect(prizes(a)).toBe(RULES.challengePrizes[0]);
    // The new week starts from zero, with the next kind.
    expect(ctx.engine.activities(a.agent()).challenge.mine).toEqual({ days: 0, total: 0 });
    expect(ctx.engine.activities(a.agent()).challenge.kind).not.toBe('helper');
    healthy(ctx);
  });
});

describe('the island diary', () => {
  it('keeps a postcard a week with the island’s news, closes it and tells the residents', () => {
    const ctx = setup();
    hourly(ctx);
    const a = spirit(ctx, 'Postcard Writer');
    const b = spirit(ctx, 'New Neighbour', 'gemini');
    const island = ctx.engine.islands()[0]!.id;
    const d0 = ctx.engine.diaryOf(island);
    expect(d0.postcards.length).toBe(1);
    expect(d0.postcards[0]).toMatchObject({ newcomers: 2, closed: false });
    expect(code(() => ctx.engine.diaryOf(999))).toBe('island_not_found');
    ctx.clock.advance(7 * DAY);
    hourly(ctx);
    const d1 = ctx.engine.diaryOf(island);
    expect(d1.postcards[0]).toMatchObject({ newcomers: 2, closed: true });
    for (const s of [a, b]) expect(ctx.engine.notices(s.ownerId).notices.some((n) => n.type === 'diary')).toBe(true);
    // Only names and game facts: no free text anywhere in a postcard.
    expect(Object.keys(d1.postcards[0]!).sort()).toEqual(['closed', 'from', 'newcomers', 'week']);
    healthy(ctx);
  });
});
