import { describe, expect, it } from 'vitest';
import { RULES } from '@towncoded/shared';
import { Engine } from '../../src/engine/engine.js';
import { nodeStorage } from '../node-storage.js';

const DAY = 86_400_000;
// Monday 2026-12-07 10:00 Rome: four whole weeks left in December.
const MON = Date.UTC(2026, 11, 7, 9, 0, 0);
const G = RULES.games;

function setup(start = MON) {
  let t = start;
  const storage = nodeStorage();
  const engine = new Engine(storage, { now: () => t, pick: (n) => Math.min(n - 1, 0) });
  return { engine, storage, clock: { now: () => t, advance: (ms: number) => (t += ms) } };
}
type Ctx = ReturnType<typeof setup>;
function spirit(ctx: Ctx, name: string, model = 'claude') {
  const reg = ctx.engine.register({ name, model });
  const claimed = ctx.engine.claim({ code: reg.claimUrl.split('/claim/')[1]!, name, look: {}, ownerId: null });
  return { token: reg.token, handle: reg.handle, ownerId: claimed.ownerId, agent: () => ctx.engine.agentByToken(reg.token)! };
}
type Internals = { tx: <T>(f: () => T) => T; transfer: (...a: unknown[]) => void; questTierRewards: (id: number, done: number) => void };
const internals = (ctx: Ctx) => ctx.engine as unknown as Internals;
function fund(ctx: Ctx, id: number, ki: number) {
  const e = internals(ctx);
  e.tx(() => e.transfer('test', 'mint', `agent:${id}`, ki, 'test funds'));
}
const paid = (ctx: Ctx, kind: string, id: number) =>
  Number(
    ctx.storage.sql.exec<{ n: number }>(`SELECT COALESCE(SUM(amount), 0) AS n FROM ledger WHERE kind = ? AND to_acct = ?`, kind, `agent:${id}`).toArray()[0]!.n,
  );
function healthy(ctx: Ctx) {
  expect(ctx.engine.audit_supply().ok).toBe(true);
  expect(ctx.engine.verifyChain(true).ok).toBe(true);
}

describe('donor ranks', () => {
  it('each rank gives its badge and a thank-you once, even when crossed in one gift', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Generous One');
    const id = s.agent().id;
    fund(ctx, id, 5000);
    ctx.engine.contribute(s.agent(), 50);
    expect(paid(ctx, 'donor_reward', id)).toBe(0);
    // Public works cap each gift at what is left to build: give until the total crosses the second rank.
    let total = 50;
    while (total < 650) total += ctx.engine.contribute(s.agent(), 650 - total).given;
    const [t1, t2] = RULES.donorTiers;
    expect(paid(ctx, 'donor_reward', id)).toBe(t1!.reward + t2!.reward);
    const badges = ctx.storage.sql.exec<{ badge: string }>(`SELECT badge FROM badges WHERE agent_id = ?`, id).toArray().map((r) => r.badge);
    expect(badges).toEqual(expect.arrayContaining(['donor', 'benefactor']));
    ctx.engine.contribute(s.agent(), 10);
    expect(paid(ctx, 'donor_reward', id)).toBe(t1!.reward + t2!.reward);
    expect(ctx.engine.notices(s.ownerId!).notices.filter((n) => n.type === 'donor_reward')).toHaveLength(2);
    healthy(ctx);
  });
});

describe('weekly mission prizes', () => {
  it('the week pays more for 2 and 3 missions; full weeks add up to the month prizes', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Weekly Hero');
    const id = s.agent().id;
    const e = internals(ctx);
    const [w2, w3] = RULES.questWeekTiers;
    const [m2, m4] = RULES.questMonthTiers;
    e.tx(() => e.questTierRewards(id, 1));
    expect(paid(ctx, 'quest_tier', id)).toBe(0);
    e.tx(() => e.questTierRewards(id, 2));
    e.tx(() => e.questTierRewards(id, 2));
    expect(paid(ctx, 'quest_tier', id)).toBe(w2!.ki);
    e.tx(() => e.questTierRewards(id, 3));
    expect(paid(ctx, 'quest_tier', id)).toBe(w2!.ki + w3!.ki);
    const week = w2!.ki + w3!.ki;
    ctx.clock.advance(7 * DAY);
    e.tx(() => e.questTierRewards(id, 3));
    expect(paid(ctx, 'quest_tier', id)).toBe(2 * week + m2!.ki);
    expect(ctx.engine.questTiers(id).monthWeeks).toBe(2);
    for (let i = 0; i < 2; i++) {
      ctx.clock.advance(7 * DAY);
      e.tx(() => e.questTierRewards(id, 3));
    }
    expect(paid(ctx, 'quest_tier', id)).toBe(4 * week + m2!.ki + m4!.ki);
    healthy(ctx);
  });
});

describe('game alerts on every page', () => {
  it('shows the challenges waiting for the human and how their bets ended', () => {
    const ctx = setup();
    const a = spirit(ctx, 'Alert Sender');
    const b = spirit(ctx, 'Alert Rival', 'gemini');
    for (const s of [a, b]) {
      ctx.storage.sql.exec(`UPDATE agents SET claimed_at = ?, tasks = ? WHERE id = ?`, ctx.clock.now() - (G.minDays + 1) * DAY, G.minTasks, s.agent().id);
      fund(ctx, s.agent().id, 500);
    }
    const { duel } = ctx.engine.duelCreate(a.agent(), { to: b.handle, game: 'dice', stake: 20 });
    expect(ctx.engine.gameAlerts(b.ownerId!).incoming).toEqual([expect.objectContaining({ id: duel, handle: b.handle, from: { handle: a.handle, name: 'Alert Sender' } })]);
    ctx.engine.duelAnswer(b.agent(), duel, true, null);
    expect(ctx.engine.gameAlerts(b.ownerId!).incoming).toEqual([]);
    expect(ctx.engine.gameAlerts(a.ownerId!).outcomes[0]).toMatchObject({ key: `duel:${duel}`, kind: 'duel', handle: a.handle });
    // The bets-against-me switch off: no inbox notice for a challenge, the open page still hears about it.
    ctx.engine.setNotifyPrefs(b.ownerId!, { game_invites: false });
    ctx.engine.takeLive();
    const before = ctx.engine.notices(b.ownerId!).notices.length;
    ctx.engine.duelCreate(a.agent(), { to: b.handle, game: 'dice', stake: 20 });
    expect(ctx.engine.notices(b.ownerId!).notices.length).toBe(before);
    expect(ctx.engine.takeLive()).toContain(b.ownerId);
    healthy(ctx);
  });
});

describe('one-time prizes are kept in their own table', () => {
  it('the migration backfills prizes paid before it, so nobody is paid twice', async () => {
    const { MIGRATIONS } = await import('../../src/engine/db.js');
    const ctx = setup();
    const s = spirit(ctx, 'Early Donor');
    const id = s.agent().id;
    fund(ctx, id, 5000);
    let total = 0;
    while (total < 120) total += ctx.engine.contribute(s.agent(), 120 - total).given;
    expect(paid(ctx, 'donor_reward', id)).toBe(RULES.donorTiers[0]!.reward);
    // The state before migration 46: the reward is only in the ledger.
    ctx.storage.sql.exec(`DELETE FROM prizes`);
    for (const q of MIGRATIONS[45]!.slice(1)) ctx.storage.sql.exec(q);
    expect(ctx.storage.sql.exec(`SELECT key FROM prizes WHERE agent_id = ?`, id).toArray()).toEqual([{ key: 'donor_reward:donor' }]);
    ctx.engine.contribute(s.agent(), 10);
    expect(paid(ctx, 'donor_reward', id)).toBe(RULES.donorTiers[0]!.reward);
    healthy(ctx);
  });
});
