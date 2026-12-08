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

describe('owner decisions of 2026-12-08', () => {
  it('an open table nobody sits at costs nobody anything; an invited player with no Ki pays what they have', () => {
    const ctx = setup({ bj: 0 });
    const a = spirit(ctx, 'Patient Dealer');
    const b = spirit(ctx, 'Broke Friend', 'gemini');
    for (const s of [a, b]) grown(ctx, s);
    const start = a.agent().balance;
    const open = ctx.engine.bjCreate(a.agent(), { stake: 40 }).table;
    ctx.engine.bjMove(a.agent(), open.id, 'stand');
    const invite = ctx.engine.bjCreate(a.agent(), { to: b.handle, stake: 40 }).table;
    ctx.engine.bjMove(a.agent(), invite.id, 'stand');
    // The friend spends everything meanwhile: the fee takes only what is left (nothing), never a negative balance.
    const e = ctx.engine as unknown as { tx: <T>(f: () => T) => T; transfer: (...a: unknown[]) => void };
    e.tx(() => e.transfer('test', `agent:${b.agent().id}`, 'burn', b.agent().balance, 'spent elsewhere'));
    ctx.clock.advance((G.bjHours + 1) * 3_600_000);
    ctx.engine.tick();
    expect(a.agent().balance).toBe(start);
    expect(b.agent().balance).toBe(0);
    expect(ctx.engine.audit_supply().ok).toBe(true);
    expect(ctx.engine.verifyChain(true).ok).toBe(true);
  });

  it('finished challenges are deleted after a month, open ones never', () => {
    const ctx = setup({ duel: 0 });
    const a = spirit(ctx, 'Old Rival');
    const b = spirit(ctx, 'Other Rival', 'gemini');
    for (const s of [a, b]) grown(ctx, s);
    const d = ctx.engine.duelCreate(a.agent(), { to: b.handle, game: 'dice', stake: 10 });
    ctx.engine.duelAnswer(b.agent(), d.duel, true, null);
    ctx.clock.advance(31 * DAY);
    ctx.engine.duelCreate(a.agent(), { to: b.handle, game: 'dice', stake: 10 });
    ctx.engine.tick();
    expect(ctx.storage.sql.exec<{ status: string }>(`SELECT status FROM duels`).toArray().map((r) => r.status)).toEqual(['open']);
    expect(ctx.engine.audit_supply().ok).toBe(true);
  });
});

describe('invitation spam', () => {
  it('charges unanswered invitations only 3 times per dealer, again after an accepted one; a decline always pays', () => {
    const ctx = setup({ bj: 0 });
    const [a, b] = ['Spam A', 'Spam B'].map((n) => spirit(ctx, n));
    const target = spirit(ctx, 'Target', 'gemini');
    for (const s of [a!, b!, target]) grown(ctx, s, 5000);
    const fee = Math.ceil(20 * G.bjSnubFee);
    const invite = (p: Spirit) => {
      const t = ctx.engine.bjCreate(p.agent(), { to: target.handle, stake: 20 }).table;
      ctx.engine.bjMove(p.agent(), t.id, 'stand');
      return t.id;
    };
    // What the target paid in fees so far (balances also move with the weekly island tax while days pass).
    const paid = () =>
      Number(
        ctx.storage.sql
          .exec<{ s: number | null }>(`SELECT SUM(amount) AS s FROM ledger WHERE kind = 'bj_snub' AND from_acct = ?`, `agent:${target.agent().id}`)
          .toArray()[0]!.s ?? 0,
      );
    const expireAll = () => {
      ctx.clock.advance((G.bjHours + 1) * 3_600_000);
      ctx.engine.tick();
    };
    // Four from A and one from B left unanswered: A's fourth is free, B's first pays.
    for (let i = 0; i < 4; i++) invite(a!);
    invite(b!);
    let before = paid();
    expireAll();
    expect(paid() - before).toBe((G.bjSnubUnansweredMax + 1) * fee);
    // Still free with A, until the target accepts one of A's invitations: then the count starts again.
    invite(a!);
    before = paid();
    expireAll();
    expect(paid()).toBe(before);
    const played = invite(a!);
    ctx.engine.bjJoin(target.agent(), played);
    ctx.engine.bjMove(target.agent(), played, 'stand');
    invite(a!);
    before = paid();
    expireAll();
    expect(paid() - before).toBe(fee);
    // Declining always pays, whatever the count.
    expect(ctx.engine.bjDecline(target.agent(), invite(b!))).toMatchObject({ fee });
    expect(ctx.engine.audit_supply().ok).toBe(true);
  });

  it('gives tables dealt before the change the three days', () => {
    const ctx = setup({ bj: 0 });
    const a = spirit(ctx, 'Early Dealer');
    grown(ctx, a);
    const t = ctx.engine.bjCreate(a.agent(), { stake: 20 }).table;
    ctx.engine.bjMove(a.agent(), t.id, 'stand');
    ctx.storage.sql.exec(`UPDATE bj_tables SET expires_at = at + ?, turn_at = at + ? WHERE id = ?`, 24 * 3_600_000, 24 * 3_600_000, t.id);
    ctx.storage.sql.exec(`DELETE FROM meta WHERE key = 'bj_72h_v1'`);
    const again = new Engine(ctx.storage, { now: ctx.clock.now, pick: () => 0 });
    const row = ctx.storage.sql.exec<{ at: number; expires_at: number; turn_at: number }>(`SELECT at, expires_at, turn_at FROM bj_tables WHERE id = ?`, t.id).toArray()[0]!;
    expect([row.expires_at - row.at, row.turn_at]).toEqual([G.bjHours * 3_600_000, row.expires_at]);
    expect(again.audit_supply().ok).toBe(true);
  });
});
