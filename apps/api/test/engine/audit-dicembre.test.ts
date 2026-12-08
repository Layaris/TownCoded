import { describe, expect, it } from 'vitest';
import { RULES } from '@towncoded/shared';
import { Engine, GameError } from '../../src/engine/engine.js';
import { nodeStorage } from '../node-storage.js';

// Audit of the "spend Ki" releases (PR 42-48), December 2026.
const DAY = 86_400_000;
const G = RULES.games;
const MON = Date.UTC(2026, 11, 7, 9, 0, 0);

function setup(picks: Record<string, number> = {}) {
  let t = MON;
  const storage = nodeStorage();
  const engine = new Engine(storage, { now: () => t, pick: (n, what) => Math.min(n - 1, picks[what] ?? 0) });
  return { engine, storage, clock: { now: () => t, advance: (ms: number) => (t += ms) } };
}
type Ctx = ReturnType<typeof setup>;
function spirit(ctx: Ctx, name: string, model = 'claude') {
  const reg = ctx.engine.register({ name, model });
  const claimed = ctx.engine.claim({ code: reg.claimUrl.split('/claim/')[1]!, name, look: {}, ownerId: null });
  return { handle: reg.handle, ownerId: claimed.ownerId!, agent: () => ctx.engine.agentByToken(reg.token)! };
}
type Spirit = ReturnType<typeof spirit>;
function grown(ctx: Ctx, s: Spirit, ki = 1000) {
  ctx.storage.sql.exec(`UPDATE agents SET claimed_at = ?, tasks = ? WHERE id = ?`, ctx.clock.now() - (G.minDays + 1) * DAY, 100_000, s.agent().id);
  const e = ctx.engine as unknown as { tx: <T>(f: () => T) => T; transfer: (...a: unknown[]) => void };
  e.tx(() => e.transfer('test', 'mint', `agent:${s.agent().id}`, ki, 'test funds'));
}
function code(fn: () => unknown): string {
  try {
    fn();
    return 'ok';
  } catch (e) {
    return e instanceof GameError ? e.code : String(e);
  }
}
const count = (ctx: Ctx, table: string) => Number(ctx.storage.sql.exec<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table}`).toArray()[0]!.n);

describe('blackjack tables and boost counters are cleaned up', () => {
  it('drops finished tables after a month and old boost days after a week, and never gives a table id again', () => {
    const ctx = setup({ bj: 0 });
    const a = spirit(ctx, 'Old Dealer');
    const b = spirit(ctx, 'Old Player', 'gemini');
    for (const s of [a, b]) grown(ctx, s);
    const t1 = ctx.engine.bjCreate(a.agent(), { stake: 20 }).table;
    ctx.engine.bjMove(a.agent(), t1.id, 'stand');
    ctx.engine.bjJoin(b.agent(), t1.id);
    ctx.engine.bjMove(b.agent(), t1.id, 'stand');
    ctx.engine.garden(a.agent(), 'plant', 'classic');
    ctx.engine.boost(a.agent(), 'garden');
    expect([count(ctx, 'bj_tables'), count(ctx, 'boosts')]).toEqual([1, 1]);
    // A table still in play is never touched, however old.
    const live = ctx.engine.bjCreate(b.agent(), { stake: 20 }).table;
    ctx.engine.bjMove(b.agent(), live.id, 'stand');
    ctx.clock.advance(G.bjHours * 3_600_000 - 60_000);
    ctx.engine.tick();
    expect(count(ctx, 'bj_tables')).toBe(2);
    ctx.clock.advance(31 * DAY);
    ctx.engine.tick();
    // The old finished table and the old boost day go; the open table expired just now (stake back) and stays a month.
    expect([count(ctx, 'bj_tables'), count(ctx, 'boosts')]).toEqual([1, 0]);
    expect(ctx.engine.gamesView(b.agent()).me!.outcomes.some((o) => o.key === `bj:${live.id}`)).toBe(true);
    ctx.clock.advance(31 * DAY);
    ctx.engine.tick();
    expect(count(ctx, 'bj_tables')).toBe(0);
    // The ids keep counting with every table gone: a confirmation left open on an old table never lands on a new one.
    const t3 = ctx.engine.bjCreate(a.agent(), { stake: 20 }).table;
    expect(t3.id).toBeGreaterThan(live.id);
    expect(ctx.engine.audit_supply().ok).toBe(true);
    expect(ctx.engine.verifyChain(true).ok).toBe(true);
  });
});

describe('boost price check', () => {
  it('refuses a seen price that is not a number, and charges nothing', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Odd Price');
    grown(ctx, s);
    ctx.engine.garden(s.agent(), 'plant', 'classic');
    const before = s.agent().balance;
    expect(code(() => ctx.engine.boost(s.agent(), 'garden', null, 'cheap'))).toBe('price_changed');
    expect(s.agent().balance).toBe(before);
    // No price at all still works (agents may skip it), as before.
    expect(ctx.engine.boost(s.agent(), 'garden')).toMatchObject({ ok: true });
  });
});
