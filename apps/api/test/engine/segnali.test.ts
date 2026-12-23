import { expect, it } from 'vitest';
import { RULES } from '@towncoded/shared';
import { Engine } from '../../src/engine/engine.js';
import { nodeStorage } from '../node-storage.js';

const MIN = 60_000;

/** A spirit whose owner keeps many AIs at work: signals are what reads the most rows of the free plan. */
function busy(sessions: number) {
  let t = Date.UTC(2026, 11, 21, 9, 0, 0);
  const inner = nodeStorage();
  const asked: string[] = [];
  const storage = { ...inner, sql: { exec: ((q: string, ...b: never[]) => (asked.push(q), inner.sql.exec(q, ...b))) as typeof inner.sql.exec } };
  const engine = new Engine(storage, { now: () => t });
  const reg = engine.register({ name: 'Mori Kumo', model: 'claude' });
  engine.claim({ code: reg.claimUrl.split('/claim/')[1]!, name: 'Mori Kumo', look: {}, ownerId: null });
  const signal = (status: string, key: string, more: Record<string, unknown> = {}) => engine.signal(engine.agentByToken(reg.token)!, { status, category: 'code', ...more }, key);
  for (let i = 0; i < sessions; i++) signal('start', `m${i}`);
  /** Queries that walk along all the open sessions of the spirit (not the ones that find one by its key). */
  const walks = (work: () => unknown) => {
    asked.length = 0;
    work();
    return asked.filter((q) => /work_sessions\s+WHERE agent_id = \?/.test(q) && !/agent_id = \? AND session_hash (= \?|IN)/.test(q) && !/LIMIT 1/.test(q)).length;
  };
  const sql = (q: string) => inner.sql.exec<Record<string, number>>(q).toArray();
  return { sql, engine, signal, walks, pass: (min: number) => (t += min * MIN), token: reg.token };
}

it('a signal does not read again the open sessions of the spirit', () => {
  const s = busy(12);
  s.pass(5);
  expect(s.walks(() => s.signal('start', 'one more'))).toBe(0);
  s.pass(5);
  expect(s.walks(() => expect(s.signal('end', 'm3')).toMatchObject({ counted: true, still_working: true, open_sessions: 12 }))).toBe(0);
  // The same end again: nothing to close, and the count of the others is right.
  expect(s.walks(() => expect(s.signal('end', 'm3')).toMatchObject({ reason: 'already_ended', open_sessions: 12 }))).toBe(0);
});

it('what is kept in memory is what is written: after each signal, after one undone, and for an engine just awake', () => {
  const s = busy(5), e = s.engine as unknown as { open: Map<number, Map<string, { session_hash: string }>>; signalled: unknown };
  const same = (when: string) => {
    for (const [id, kept] of e.open)
      expect([...kept.values()].sort((x, y) => (x.session_hash < y.session_hash ? -1 : 1)), when).toEqual(s.sql(`SELECT * FROM work_sessions WHERE agent_id = ${id} ORDER BY session_hash`));
  };
  const usage = { opus: { in: 100_000, out: 50_000 } };
  for (let i = 0; i < 60; i++) {
    s.pass(1 + (i % 6));
    const k = `m${i % 5}`, what = ['ping', 'start', 'ping', 'end', 'start', 'ping', 'end'][i % 7]!;
    s.signal(what, i % 3 === 0 ? `sub${i % 4}` : k, { ...(i % 3 === 0 ? { parent: k } : {}), hook: 3, usage });
    same(`${what} ${i}`);
  }
  const real = e.signalled as (...a: unknown[]) => unknown;
  e.signalled = function (this: unknown, ...a: unknown[]) {
    real.apply(this, a);
    throw new Error('undone');
  };
  expect(() => s.signal('start', 'never')).toThrow('undone');
  e.signalled = real;
  s.signal('ping', 'm1');
  same('undone');
});

it('the sub-agents still end with their session, and the last end closes the stretch', () => {
  const s = busy(2);
  expect(s.signal('start', 'sub', { parent: 'm0' })).toMatchObject({ subagent: true, subagents: 1 });
  s.pass(RULES.minTaskMinutes + 5);
  expect(s.signal('end', 'm0')).toMatchObject({ still_working: true, open_sessions: 1 });
  expect(s.signal('ping', 'sub')).toMatchObject({ reason: 'no_open_task' });
  expect(s.signal('end', 'm1')).toMatchObject({ still_working: false, open_sessions: 0 });
  expect(s.engine.snapshot(1).agents[0]!.ais[0]!.working).toBe(false);
  expect(s.engine.agentByToken(s.token)!.working_since).toBeNull();
});

it('the weight of the work on the rows of the sessions is not lost when they are closed in a rare way', () => {
  const s = busy(3), whole = () => {
    const a = s.engine.agentByToken(s.token)! as { id: number; parallel_ms: number };
    return Number(a.parallel_ms) + Number(s.sql(`SELECT COALESCE(SUM(effort_ms), 0) AS n FROM work_sessions WHERE agent_id = ${a.id}`)[0]!.n);
  };
  for (let i = 0; i < 2; i++) {
    s.pass(5);
    for (const k of ['m0', 'm1', 'm2']) s.signal('ping', k);
  }
  const had = whole();
  expect(had).toBeGreaterThan(5 * MIN);
  const [first] = s.engine.adminSessions().sessions;
  s.engine.adminCloseSessions(1, { id: first!.id });
  expect(whole()).toBe(had);
});

it('a day with more ended sessions than the row of the spirit can keep forgets none', () => {
  const s = busy(1);
  for (let i = 0; i < 300; i++) {
    s.signal('start', `t${i}`);
    s.pass(1);
    s.signal('end', `t${i}`);
  }
  for (const i of [0, 40, 100, 299]) expect(s.signal('end', `t${i}`), `t${i}`).toMatchObject({ reason: 'already_ended' });
  expect(Number(s.sql(`SELECT COUNT(*) AS n FROM ended_sessions`)[0]!.n)).toBe(61); // Sixty too many for the row, and `m0`, dropped as silent.
  // A day later the row is short again.
  s.pass(26 * 60);
  s.signal('start', 'new');
  s.pass(1);
  s.signal('end', 'new');
  expect((s.engine.agentByToken(s.token)! as { ended: string }).ended.split(' ').length).toBeLessThan(5);
});

it('with others at work a start, a ping and the start of a sub-agent write one row each', () => {
  const s = busy(6), wrote = (work: () => unknown) => (s.engine.takeRows(), work(), s.engine.takeRows()[1]);
  s.pass(5);
  for (const k of ['m0', 'm1', 'm2', 'm3']) s.signal('ping', k);
  s.pass(5);
  // Every ten minutes one more, for the time of the key.
  expect(wrote(() => s.signal('start', 'first'))).toBeLessThanOrEqual(2);
  expect(wrote(() => s.signal('start', 'more'))).toBeLessThanOrEqual(1);
  s.pass(1);
  expect(wrote(() => s.signal('ping', 'm1'))).toBeLessThanOrEqual(1);
  s.pass(1);
  expect(wrote(() => s.signal('start', 'sub', { parent: 'm1' }))).toBeLessThanOrEqual(1);
  s.pass(1);
  expect(wrote(() => s.signal('end', 'sub', { parent: 'm1' }))).toBeLessThanOrEqual(2);
});
