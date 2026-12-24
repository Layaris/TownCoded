import { describe, expect, it } from 'vitest';
import { Engine } from '../../src/engine/engine.js';
import { nodeStorage } from '../node-storage.js';

const HOUR = 3_600_000;

/** The clock of the town does many jobs: one with a bug must not stop the others (it stopped the pay of everybody). */
describe('the clock of the town', () => {
  it('a job that fails is noted and tried again, and the others are done', () => {
    let t = Date.UTC(2026, 11, 7, 9);
    const engine = new Engine(nodeStorage(), { now: () => t }), inside = engine as unknown as Record<string, unknown>;
    const reg = engine.register({ name: 'Ora Lunga', model: 'claude' });
    engine.claim({ code: reg.claimUrl.split('/claim/')[1]!, name: 'Ora Lunga', look: {}, ownerId: null });
    const agent = () => engine.agentByToken(reg.token)!;
    engine.signal(agent(), { status: 'start', category: 'code' }, 'forgotten');
    expect(agent().working_since).not.toBeNull();
    t += 30 * HOUR;
    let tries = 0;
    inside.weeklyPrizes = () => { tries++; throw new Error('a row nobody expected'); };
    expect(() => engine.tick()).toThrow('a row nobody expected');
    // The forgotten session is closed all the same, and the hourly cleaning is done.
    expect(agent().working_since).toBeNull();
    expect((inside.meta as (k: string) => string).call(engine, 'last_cleanup')).toBe(String(t));
    expect(JSON.stringify(engine.errorsView())).toContain('tick_weeklyPrizes');
    expect(() => engine.tick()).toThrow();
    expect(tries).toBe(2);
  });
});
