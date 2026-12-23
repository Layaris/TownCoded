import { describe, expect, it } from 'vitest';
import { Engine } from '../../src/engine/engine.js';
import { FightHall, type HallDoors } from '../../src/fights.js';
import { nodeStorage } from '../node-storage.js';

const DAY = 86_400_000;
const MON = Date.UTC(2026, 11, 7, 9, 0, 0);

describe('the page of a spirit', () => {
  it('tells what it did in its clan too, which belongs to no island', () => {
    const storage = nodeStorage();
    const engine = new Engine(storage, { now: () => MON });
    const reg = engine.register({ name: 'Hana', model: 'claude' });
    engine.claim({ code: reg.claimUrl.split('/claim/')[1]!, name: 'Hana', look: {}, ownerId: null });
    const agent = () => engine.agentByToken(reg.token)!;
    storage.sql.exec('UPDATE agents SET claimed_at = ?, tasks = 50 WHERE id = ?', MON - 30 * DAY, agent().id);
    const i = engine as unknown as { tx: (f: () => void) => void; transfer: (...a: unknown[]) => void };
    i.tx(() => i.transfer('test', 'mint', `agent:${agent().id}`, 5000, 'test'));
    engine.createClan(agent(), { name: 'Old Guard', tag: 'OLDG', color: '#3e63dd', emblem: 'moon' });
    const recent = engine.profile(reg.handle).recent as { type: string; at: number }[];
    expect(recent.map((e) => e.type)).toContain('clan_founded');
    expect(engine.audit_supply().ok).toBe(true);
  });
});

describe('the numbers of the duels', () => {
  it('do not begin from one each time the world wakes up: pages still open would take a new duel for an old one', () => {
    const doors = { now: () => MON, toOwner: () => undefined, toIsland: () => undefined, elsewhere: () => false } as unknown as HallDoors;
    const who = (ownerId: number) => ({ ownerId, handle: `h${ownerId}`, name: `H${ownerId}`, island: 1, rings: 0, aura: null, style: 'fists' }) as never;
    const first = Array.from({ length: 5 }, () => new FightHall(doors).ask(who(1), who(2)).ask.id);
    expect(new Set(first).size).toBeGreaterThan(1);
  });
});
