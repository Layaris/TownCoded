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
    return asked.filter((q) => /work_sessions\s+WHERE agent_id = \?/.test(q) && !/agent_id = \? AND session_hash = \?/.test(q) && !/LIMIT 1/.test(q)).length;
  };
  return { engine, signal, walks, pass: (min: number) => (t += min * MIN), token: reg.token };
}

it('a signal reads the open sessions of the spirit only once', () => {
  const s = busy(12);
  s.pass(5);
  expect(s.walks(() => s.signal('start', 'one more'))).toBe(1);
  s.pass(5);
  expect(s.walks(() => expect(s.signal('end', 'm3')).toMatchObject({ counted: true, still_working: true, open_sessions: 12 }))).toBe(1);
  // The same end again: nothing to close, and the count of the others is right.
  expect(s.walks(() => expect(s.signal('end', 'm3')).toMatchObject({ reason: 'already_ended', open_sessions: 12 }))).toBe(1);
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
