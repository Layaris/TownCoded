import { describe, expect, it } from 'vitest';
import { RULES } from '@towncoded/shared';
import { Engine, GameError } from '../../src/engine/engine.js';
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
