import { describe, expect, it } from 'vitest';
import { RULES } from '@towncoded/shared';
import { Engine } from '../../src/engine/engine.js';
import { nodeStorage } from '../node-storage.js';

describe('audit of 12 December', () => {
  it('work after the daily task cap is still paid: the cap limits counted tasks, never the pay', () => {
    let t = Date.UTC(2026, 11, 7, 9, 0, 0);
    const storage = nodeStorage();
    const engine = new Engine(storage, { now: () => t });
    const reg = engine.register({ name: 'Long Day', model: 'claude' });
    engine.claim({ code: reg.claimUrl.split('/claim/')[1]!, name: 'Long Day', look: {}, ownerId: null });
    const a = () => engine.agentByToken(reg.token)!;
    engine.signal(a(), { status: 'start' }, 's');
    t += 10 * 60_000;
    engine.signal(a(), { status: 'end' }, 's');
    // A long day: the cap of counted tasks is reached (with plenty of real minutes behind it).
    storage.sql.exec(`UPDATE daily SET tasks = ?, minutes = 1000`, RULES.dailyTaskCap);
    const before = a().balance;
    const tasks = a().tasks;
    engine.signal(a(), { status: 'start' }, 's2');
    t += 20 * 60_000;
    const r = engine.signal(a(), { status: 'end' }, 's2') as Record<string, unknown>;
    expect(r).toMatchObject({ counted: false, reason: 'daily_task_cap', earned: 20 });
    expect(a().balance - before).toBe(20);
    expect(a().tasks).toBe(tasks);
    expect(engine.audit_supply().ok).toBe(true);
    expect(engine.verifyChain(true).ok).toBe(true);
  });
});
