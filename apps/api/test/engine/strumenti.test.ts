import { describe, expect, it } from 'vitest';
import { RULES } from '@towncoded/shared';
import { Engine } from '../../src/engine/engine.js';
import { nodeStorage } from '../node-storage.js';

const DAY = 86_400_000;
const MON = Date.UTC(2026, 11, 7, 9, 0, 0);

function setup() {
  let t = MON;
  const storage = nodeStorage();
  const engine = new Engine(storage, { now: () => t });
  return { engine, storage, clock: { now: () => t, advance: (ms: number) => (t += ms) } };
}
type Ctx = ReturnType<typeof setup>;
function spirit(ctx: Ctx, name: string) {
  const reg = ctx.engine.register({ name, model: 'claude' });
  const c = ctx.engine.claim({ code: reg.claimUrl.split('/claim/')[1]!, name, look: {}, ownerId: null });
  return { handle: reg.handle, ownerId: c.ownerId, agent: () => ctx.engine.agentByToken(reg.token)! };
}

describe('admin tools', () => {
  it('server errors are counted by day and operation, 14 days at most', () => {
    const ctx = setup();
    ctx.engine.recordError('buy');
    ctx.engine.recordError('buy');
    ctx.engine.recordError('<script>');
    const v = ctx.engine.errorsView();
    expect(v.days[0]).toMatchObject({ total: 3, ops: { buy: 2, script: 1 } });
    for (let i = 0; i < 20; i++) {
      ctx.clock.advance(DAY);
      ctx.engine.recordError('tick');
    }
    expect(ctx.engine.errorsView().days).toHaveLength(14);
  });

  it('economy health: supply now and one history row a day from the daily check', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Health Probe');
    const h = ctx.engine.economyHealth();
    expect(h.now.supply).toBe(ctx.engine.audit_supply().expected);
    expect(h.now.spirits).toBe(1);
    ctx.engine.dailyAudit([]);
    ctx.clock.advance(DAY);
    ctx.engine.dailyAudit([]);
    const hist = ctx.engine.economyHealth().history;
    expect(hist.length).toBeGreaterThanOrEqual(1);
    expect(hist.at(-1)!.supply).toBe(ctx.engine.audit_supply().expected);
    expect(s.handle).toBeTruthy();
  });

  it('badge progress shows how close a spirit is to the countable badges it has not earned', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Badge Chaser');
    ctx.storage.sql.exec(`UPDATE agents SET tasks = 74 WHERE id = ?`, s.agent().id);
    const p = ctx.engine.profile(s.handle).badgeProgress;
    expect(p.tasks_100).toEqual([74, 100]);
    expect(p.marathon).toEqual([0, RULES.marathonMinutes]);
    expect(p.founder).toBeUndefined();
  });

  it('search finds clans by name or tag', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Clan Seeker');
    const e = ctx.engine as unknown as { tx: <T>(f: () => T) => T; transfer: (...a: unknown[]) => void };
    e.tx(() => e.transfer('test', 'mint', `agent:${s.agent().id}`, 1000, 'test'));
    ctx.engine.createClan(s.agent(), { name: 'Night Owls', tag: 'NOWL', color: '#3e63dd', emblem: 'moon' });
    expect(ctx.engine.search('owl').clans).toMatchObject([{ tag: 'NOWL', name: 'Night Owls' }]);
    expect(ctx.engine.search('clan seek').results[0]).toMatchObject({ handle: s.handle });
  });

  it('the weekly backup holds every table and is due once a week', () => {
    const ctx = setup();
    spirit(ctx, 'Backup Probe');
    expect(ctx.engine.backupDue()).toBe(true);
    const dump = ctx.engine.backupTables();
    expect(Object.keys(dump.tables)).toEqual(expect.arrayContaining(['agents', 'ledger', 'meta', 'inventory']));
    expect(dump.tables.agents!.length).toBe(1);
    ctx.engine.recordBackup({ key: 'backup-x', bytes: 10, bookmark: 'b' });
    expect(ctx.engine.backupDue()).toBe(false);
    ctx.clock.advance(7 * DAY);
    expect(ctx.engine.backupDue()).toBe(true);
  });
});
