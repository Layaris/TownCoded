import { describe, expect, it } from 'vitest';
import { RULES } from '@towncoded/shared';
import { Engine } from '../../src/engine/engine.js';
import { nodeStorage } from '../node-storage.js';

const MIN = 60_000;
// Monday 2026-12-07 10:00 Rome, outside festivals.
const MON = Date.UTC(2026, 11, 7, 9, 0, 0);

function setup() {
  let t = MON;
  const storage = nodeStorage();
  const engine = new Engine(storage, { now: () => t });
  return { engine, storage, clock: { advance: (ms: number) => (t += ms) } };
}

describe('"your AI finished a task" notices', () => {
  it('are off by default; once on, every finished turn of an AI names it and its minutes, never short turns', () => {
    const ctx = setup();
    const reg = ctx.engine.register({ name: 'Notifier', model: 'claude' });
    const { ownerId } = ctx.engine.claim({ code: reg.claimUrl.split('/claim/')[1]!, name: 'Notifier', look: {}, ownerId: null });
    const agent = () => ctx.engine.agentByToken(reg.token)!;
    const run = (session: string, minutes: number) => {
      ctx.engine.signal(agent(), { status: 'start' }, session);
      ctx.clock.advance(minutes * MIN);
      ctx.engine.signal(agent(), { status: 'end' }, session);
    };
    const done = () => ctx.engine.notices(ownerId).notices.filter((n) => n.type === 'task_done');

    run('a', 10);
    expect(done()).toHaveLength(0);
    expect(ctx.engine.sessionInfo(ownerId).notifyTasks).toBe(false);

    expect(ctx.engine.setNotifyTasks(ownerId, true)).toEqual({ notifyTasks: true });
    expect(ctx.engine.sessionInfo(ownerId).notifyTasks).toBe(true);
    run('b', 42);
    expect(done()[0]!.data).toMatchObject({ model: 'claude', minutes: 42, name: 'Notifier' });
    run('c', RULES.minTaskMinutes - 1);
    expect(done()).toHaveLength(1);

    // Parallel sessions: each one that ends is a finished task of its own.
    ctx.engine.signal(agent(), { status: 'start' }, 'p1');
    ctx.engine.signal(agent(), { status: 'start' }, 'p2');
    ctx.clock.advance(5 * MIN);
    ctx.engine.signal(agent(), { status: 'end' }, 'p1');
    ctx.engine.signal(agent(), { status: 'end' }, 'p2');
    expect(done()).toHaveLength(3);

    ctx.engine.setNotifyTasks(ownerId, false);
    run('d', 10);
    expect(done()).toHaveLength(3);
    expect(ctx.engine.audit_supply().ok).toBe(true);
  });
});
