import { describe, expect, it } from 'vitest';
import { RULES, workWeight } from '@towncoded/shared';
import { Engine } from '../../src/engine/engine.js';
import { nodeStorage } from '../node-storage.js';

const MIN = 60_000;
// A Wednesday at 10:00 Rome time, outside festivals.
const WED = Date.UTC(2026, 11, 9, 9, 0, 0);

function setup(start = WED) {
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
const sig = (ctx: Ctx, s: Spirit, status: string, label: string, parent?: string, hook?: number) =>
  ctx.engine.signal(s.agent(), { status, category: 'code', parent, hook }, label) as Record<string, any>;
const sum = (rs: Record<string, any>[], k: string) => rs.reduce((x, r) => x + Number(r[k] ?? 0), 0);
const today = (ctx: Ctx, s: Spirit) => ctx.engine.stats(s.ownerId, s.handle).days.at(-1)!;

describe('merit: work weight and pay curve', () => {
  it('weighs a minute 1 + log2(n) for pinged sessions, a quarter per extra old-hook session', () => {
    expect(workWeight(1, 0)).toBe(1);
    expect(workWeight(2, 0)).toBe(2);
    expect(workWeight(8, 0)).toBe(4);
    expect(workWeight(500, 0)).toBe(1 + Math.log2(RULES.maxCountedSessions));
    expect(workWeight(0, 2)).toBe(1.25);
    expect(workWeight(0, 10)).toBe(2);
    expect(workWeight(1, 1)).toBe(1.25);
  });
});

describe('merit: hook pings', () => {
  it('pays a long pinged task while it runs and in full at the end (no 90-minute cut)', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Long Runner');
    const rs = [sig(ctx, s, 'start', 'main', undefined, 2)];
    for (let i = 0; i < 48; i++) {
      ctx.clock.advance(5 * MIN + (i % 3) * 7_000); // tool pings are never exactly regular
      rs.push(sig(ctx, s, 'ping', 'main'));
    }
    // Paid as it goes, every pingPayMinutes, without waiting for the end.
    expect(rs.filter((r) => Number(r.minutes) > 0).length).toBeGreaterThan(10);
    const end = sig(ctx, s, 'end', 'main');
    expect(end).toMatchObject({ counted: true, still_working: false });
    const day = today(ctx, s);
    expect(day.minutes).toBe(Math.floor((ctx.clock.now() - WED) / MIN));
    expect(day.minutes).toBeGreaterThan(RULES.maxTaskMinutes * 2);
    expect(day.tasks).toBe(1);
    expect(ctx.engine.sessionInfo(s.ownerId).agents[0]!.keys[0]!.hook).toBe(2);
    expect(ctx.engine.audit_supply().ok).toBe(true);
  });

  it('closes a pinged session silent for pingStaleMinutes, paid up to its last ping', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Closed Window');
    sig(ctx, s, 'start', 'main');
    for (let i = 0; i < 12; i++) {
      ctx.clock.advance(5 * MIN + i * 1000);
      sig(ctx, s, 'ping', 'main');
    }
    const lastPing = ctx.clock.now();
    ctx.clock.advance((RULES.pingStaleMinutes + 1) * MIN);
    ctx.engine.tick();
    expect(s.agent().working_since).toBeNull();
    expect(today(ctx, s).minutes).toBe(Math.floor((lastPing - WED) / MIN));
    expect(today(ctx, s).tasks).toBe(1);
    // Its late "end" changes nothing.
    expect(sig(ctx, s, 'end', 'main')).toMatchObject({ reason: 'already_ended' });
    expect(today(ctx, s).minutes).toBe(Math.floor((lastPing - WED) / MIN));
  });

  it('ignores pings that come too early, and marks pings like a clock as a script (no weight)', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Clock');
    sig(ctx, s, 'start', 'a');
    sig(ctx, s, 'start', 'b');
    ctx.clock.advance(5 * MIN);
    sig(ctx, s, 'ping', 'a');
    ctx.clock.advance(30_000);
    expect(sig(ctx, s, 'ping', 'a')).toMatchObject({ ping: 'early' });
    let last: Record<string, any> = {};
    for (let i = 0; i < 2 * RULES.regularPingSamples + 1; i++) {
      ctx.clock.advance(5 * MIN);
      last = sig(ctx, s, 'ping', 'a');
      sig(ctx, s, 'ping', 'b');
    }
    expect(last.scripted).toBe(true);
    const before = Number(s.agent().parallel_ms);
    ctx.clock.advance(5 * MIN);
    sig(ctx, s, 'ping', 'a');
    sig(ctx, s, 'ping', 'b');
    // Two scripted sessions weigh like two old-hook ones: a quarter extra, not double.
    expect(Number(s.agent().parallel_ms) - before).toBeLessThanOrEqual(0.25 * 5 * MIN + 1);
  });
});

describe('merit: sub-agents', () => {
  it('counts pinged sub-agents of an open main session (1 + log2(n)), as no tasks of their own', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Swarm Lead');
    const rs = [sig(ctx, s, 'start', 'main')];
    // A sub-agent without an open main session is ignored.
    expect(sig(ctx, s, 'start', 'stray', 'nope')).toMatchObject({ reason: 'no_parent' });
    for (let i = 0; i < 7; i++) rs.push(sig(ctx, s, 'start', `sub${i}`, 'main'));
    for (let m = 0; m < 12; m++) {
      ctx.clock.advance(5 * MIN + (m % 4) * 9_000);
      rs.push(sig(ctx, s, 'ping', 'main'));
      for (let i = 0; i < 7; i++) rs.push(sig(ctx, s, 'ping', `sub${i}`, 'main'));
    }
    for (let i = 0; i < 7; i++) expect(sig(ctx, s, 'end', `sub${i}`, 'main')).toMatchObject({ subagent: true, counted: false });
    rs.push(sig(ctx, s, 'end', 'main'));
    const real = Math.floor((ctx.clock.now() - WED) / MIN);
    // 8 sessions with live pings: every minute after the first pings weighs 4 (3 extra).
    const bonus = sum(rs, 'parallelBonusMinutes');
    expect(bonus).toBeGreaterThanOrEqual(3 * (real - 6) - 2);
    expect(bonus).toBeLessThanOrEqual(3 * real);
    expect(today(ctx, s).minutes).toBe(real);
    expect(today(ctx, s).tasks).toBe(1);
    expect(ctx.engine.audit_supply().ok).toBe(true);
  });

  it('a sub-agent without pings adds nothing, and sub-agents end with their main session', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Quiet Subs');
    sig(ctx, s, 'start', 'main');
    for (let i = 0; i < 5; i++) sig(ctx, s, 'start', `sub${i}`, 'main');
    for (let m = 0; m < 6; m++) {
      ctx.clock.advance(5 * MIN + m * 3_000);
      sig(ctx, s, 'ping', 'main');
    }
    const r = sig(ctx, s, 'end', 'main');
    expect(r.parallelBonusMinutes).toBe(0);
    // A late sub-agent end or ping does not reopen anything.
    expect(sig(ctx, s, 'end', 'sub0', 'main')).toMatchObject({ reason: 'already_ended' });
    expect(sig(ctx, s, 'ping', 'sub1', 'main')).toMatchObject({ reason: 'no_open_task' });
    expect(s.agent().working_since).toBeNull();
  });

  it('a ping from an unknown sub-agent of an open main session joins it', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Late Hook');
    sig(ctx, s, 'start', 'main');
    ctx.clock.advance(3 * MIN);
    expect(sig(ctx, s, 'ping', 'ghost-sub', 'main')).toMatchObject({ ok: true, ping: 'ok' });
    const n = ctx.storage.sql.exec<{ n: number }>(`SELECT COUNT(*) AS n FROM work_sessions WHERE parent_hash IS NOT NULL`).toArray()[0]!.n;
    expect(Number(n)).toBe(1);
  });
});

describe('merit: anti-cheat', () => {
  const flagReason = (ctx: Ctx, s: Spirit) => ctx.engine.stats(s.ownerId, s.handle);

  it('does not flag real all-day work with tasks of every length', () => {
    const ctx = setup(Date.UTC(2026, 11, 9, 23, 5, 0)); // 00:05 Rome
    const s = spirit(ctx, 'All Day');
    const lengths = [12, 47, 5, 80, 33, 20, 61, 8, 44, 90, 15, 27];
    for (let h = 0; h < 23; h++) {
      const m = lengths[h % lengths.length]!;
      sig(ctx, s, 'start', `t${h}`);
      ctx.clock.advance(m * MIN);
      sig(ctx, s, 'end', `t${h}`);
      ctx.clock.advance((60 - m) * MIN);
    }
    expect(flagReason(ctx, s).flaggedUntil).toBeNull();
  });

  it('flags clock-like round-the-clock work with its reason; the human contests, an admin lifts it', () => {
    const ctx = setup(Date.UTC(2026, 11, 9, 23, 5, 0));
    const s = spirit(ctx, 'Cron Job');
    const lengths = [40, 42, 41, 43, 40, 44, 42, 41, 43, 40, 42, 44];
    for (let h = 0; h < 23 && !flagReason(ctx, s).flaggedUntil; h++) {
      const m = lengths[h % lengths.length]!;
      sig(ctx, s, 'start', `t${h}`);
      ctx.clock.advance(m * MIN);
      sig(ctx, s, 'end', `t${h}`);
      ctx.clock.advance((60 - m) * MIN);
    }
    const st = flagReason(ctx, s);
    expect(st.flaggedUntil).not.toBeNull();
    expect(st.flagReason).toBe('round_the_clock');
    expect(st.flagAppealed).toBe(false);
    ctx.engine.appealFlag(s.ownerId, s.handle);
    expect(flagReason(ctx, s).flagAppealed).toBe(true);
    expect(ctx.engine.admin('appeals', null)).toEqual([expect.objectContaining({ handle: s.handle, reason: 'round_the_clock' })]);
    ctx.engine.admin('clearflag', s.handle);
    expect(flagReason(ctx, s).flaggedUntil).toBeNull();
    expect(ctx.engine.admin('appeals', null)).toEqual([]);
  });
});

describe('merit: one-time lift of every flag', () => {
  it('clears flags and suspicion, tells the humans, asks everyone to update the hook, and runs once', () => {
    const ctx = setup();
    const a = spirit(ctx, 'Flagged Worker');
    const b = spirit(ctx, 'Clean Worker', 'gemini');
    sig(ctx, a, 'start', 'x');
    ctx.clock.advance(10 * MIN);
    sig(ctx, a, 'end', 'x');
    const eng = ctx.engine as unknown as { tx: (f: () => void) => void; flag: (x: unknown, i: number, r: string) => void };
    eng.tx(() => eng.flag(a.agent(), 1, 'round_the_clock'));
    ctx.storage.sql.exec(`UPDATE agents SET suspicion = 3 WHERE id = ?`, b.agent().id);
    ctx.storage.sql.exec(`DELETE FROM meta WHERE key = 'flags_cleared_v2'`);
    const before = [a, b].map((x) => x.agent().balance);
    const restarted = new Engine(ctx.storage, { now: ctx.clock.now });
    expect(restarted.agentByToken(a.token)!.flagged_until).toBe(0);
    expect(restarted.agentByToken(b.token)!.suspicion).toBe(0);
    const types = restarted.notices(a.ownerId).notices.map((n) => n.type);
    expect(types).toContain('unflagged');
    expect(types).toContain('hook_update');
    expect(types).not.toContain('flagged');
    expect(restarted.notices(b.ownerId).notices.map((n) => n.type)).toContain('hook_update');
    expect([a, b].map((x) => restarted.agentByToken(x.token)!.balance)).toEqual(before);
    // Runs once.
    new Engine(ctx.storage, { now: ctx.clock.now });
    expect(restarted.notices(b.ownerId).notices.filter((n) => n.type === 'hook_update')).toHaveLength(1);
    expect(restarted.audit_supply().ok).toBe(true);
    expect(restarted.verifyChain(true).ok).toBe(true);
  });
});

describe('anti-cheat: quick chat turns are not farming', () => {
  it('does not flag a long run of 2-3 minute tasks (every chat turn is a task)', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Quick Chat');
    for (let i = 0; i < 40; i++) {
      sig(ctx, s, 'start', `t${i}`);
      ctx.clock.advance((i % 2 ? 2 : 3) * MIN + 10_000);
      sig(ctx, s, 'end', `t${i}`);
      ctx.clock.advance(MIN);
    }
    expect(ctx.engine.stats(s.ownerId, s.handle).flaggedUntil).toBeNull();
    expect(s.agent().suspicion).toBe(0);
  });

  it('lifts only the short-task flags once, resets suspicion, moves no Ki', () => {
    const ctx = setup();
    const a = spirit(ctx, 'Short Turns');
    const b = spirit(ctx, 'Clock Like', 'gemini');
    const c = spirit(ctx, 'Some Suspicion', 'chatgpt');
    const eng = ctx.engine as unknown as { tx: (f: () => void) => void; flag: (x: unknown, i: number, r: string) => void };
    eng.tx(() => eng.flag(a.agent(), 1, 'short_farming'));
    eng.tx(() => eng.flag(b.agent(), 1, 'round_the_clock'));
    ctx.storage.sql.exec(`UPDATE agents SET suspicion = 4 WHERE id = ?`, c.agent().id);
    ctx.storage.sql.exec(`DELETE FROM meta WHERE key = 'flags_cleared_v3'`);
    const before = [a, b, c].map((x) => x.agent().balance);
    const restarted = new Engine(ctx.storage, { now: ctx.clock.now });
    expect(restarted.agentByToken(a.token)!.flagged_until).toBe(0);
    expect(restarted.agentByToken(a.token)!.flag_reason).toBeNull();
    expect(restarted.agentByToken(b.token)!.flagged_until).toBeGreaterThan(ctx.clock.now());
    expect(restarted.agentByToken(c.token)!.suspicion).toBe(0);
    const types = restarted.notices(a.ownerId).notices.map((n) => n.type);
    expect(types).toContain('unflagged');
    expect(types).not.toContain('flagged');
    expect(restarted.notices(b.ownerId).notices.map((n) => n.type)).toContain('flagged');
    expect([a, b, c].map((x) => restarted.agentByToken(x.token)!.balance)).toEqual(before);
    new Engine(ctx.storage, { now: ctx.clock.now });
    expect(restarted.notices(a.ownerId).notices.filter((n) => n.type === 'unflagged')).toHaveLength(1);
    expect(restarted.audit_supply().ok).toBe(true);
    expect(restarted.verifyChain(true).ok).toBe(true);
  });
});
