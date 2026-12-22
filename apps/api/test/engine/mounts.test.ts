import { describe, expect, it } from 'vitest';
import { MOUNT_KINDS, RULES, TACK, eggNeed, lapCourse, mountItem, mountStage, validLap } from '@towncoded/shared';
import { Engine, GameError } from '../../src/engine/engine.js';
import { nodeStorage } from '../node-storage.js';

const NOON = Date.UTC(2026, 11, 9, 11);

function setup(luck: Record<string, boolean> = {}) {
  let t = NOON;
  const storage = nodeStorage();
  const engine = new Engine(storage, { now: () => t, chance: (_p, what) => luck[what] ?? false });
  const reg = engine.register({ name: 'Rider', model: 'claude' });
  const { ownerId } = engine.claim({ code: reg.claimUrl.split('/claim/')[1]!, name: 'Rider', look: {}, ownerId: null });
  const agent = () => engine.agentByToken(reg.token)!;
  const e = engine as unknown as {
    tx: <T>(f: () => T) => T; transfer: (...a: unknown[]) => void; mountTask(id: number, island: number): void; mountGrow(id: number, minutes: number, island: number): void;
    findRoll(a: unknown, kind: string, island: number, lucky: boolean): void;
  };
  return {
    engine, agent, storage, ownerId: ownerId!, handle: reg.handle, token: reg.token, luck,
    advance: (ms: number) => (t += ms),
    rich: (ki = 80_000) => e.tx(() => e.transfer('test', 'mint', `agent:${agent().id}`, ki, 'test funds')),
    tasks: (n: number) => e.tx(() => { for (let i = 0; i < n; i++) e.mountTask(agent().id, 1); }),
    hours: (h: number) => e.tx(() => e.mountGrow(agent().id, h * 60, 1)),
    find: () => e.tx(() => e.findRoll(agent(), 'live', 1, false)),
    pieces: (m: Record<string, number>) => storage.sql.exec(`UPDATE agents SET materials = ? WHERE id = ?`, JSON.stringify(m), agent().id),
    seen: () => engine.profile(reg.handle).agent,
  };
}
const code = (fn: () => unknown) => {
  try {
    fn();
    return 'ok';
  } catch (e) {
    return e instanceof GameError ? e.code : String(e);
  }
};

describe('mounts', () => {
  it('cost what the owner chose, and each one is found in the rules', () => {
    expect(MOUNT_KINDS.map((k) => mountItem(k).price)).toEqual([15_000, 20_000, 25_000, 50_000, 0]);
    for (const k of MOUNT_KINDS) {
      expect(RULES.mounts.eggTasks[k]).toBeGreaterThan(0);
      expect(RULES.mounts.skill[k]).toBeDefined();
      expect(RULES.stroll.gear[k]!.speed).toBeGreaterThan(0);
    }
  });

  it('are bought as an egg, which cannot be ridden and hatches with the tasks', () => {
    const c = setup();
    expect(code(() => c.engine.purchase(c.agent(), 'fox_celestial'))).toBe('insufficient_ki');
    c.rich();
    expect(c.engine.purchase(c.agent(), 'fox_celestial')).toMatchObject({ egg: { need: eggNeed('fox_celestial') } });
    expect(c.agent().mount).toBeNull();
    expect(code(() => c.engine.purchase(c.agent(), 'fox_celestial'))).toBe('already_owned');
    expect(code(() => c.engine.wear(c.agent(), { slot: 'mount', item: 'fox_celestial' }))).toBe('still_egg');
    expect(c.seen().egg).toEqual({ kind: 'fox_celestial', done: 0, need: eggNeed('fox_celestial') });
    c.tasks(eggNeed('fox_celestial') - 1);
    expect(c.seen().egg!.done).toBe(eggNeed('fox_celestial') - 1);
    c.tasks(1);
    expect(c.seen()).toMatchObject({ mount: 'fox_celestial', steed: { kind: 'fox_celestial', stage: 'cub' } });
    expect(c.seen().egg).toBeUndefined();
    expect(c.engine.notices(c.ownerId).notices.map((n: { type: string }) => n.type)).toContain('mount_hatched');
    expect(c.engine.audit_supply().ok).toBe(true);
    expect(c.engine.verifyChain(true).ok).toBe(true);
  });

  it('a real finished task warms the egg', () => {
    const c = setup();
    c.rich();
    c.engine.purchase(c.agent(), 'tiger_royal');
    c.engine.signal(c.agent(), { status: 'start' }, 's1');
    c.advance(20 * 60_000);
    c.engine.signal(c.agent(), { status: 'end', category: 'code' }, 's1');
    expect(c.seen().egg!.done).toBe(1);
  });

  it('eggs hatch one at a time, and only the mount in use grows', () => {
    const c = setup();
    c.rich();
    c.engine.purchase(c.agent(), 'fox_celestial');
    c.advance(1000);
    c.engine.purchase(c.agent(), 'tiger_royal');
    c.tasks(eggNeed('fox_celestial') + 3);
    expect(c.seen()).toMatchObject({ mount: 'fox_celestial', egg: { kind: 'tiger_royal', done: 3 } });
    const [adult, elder] = RULES.mounts.growHours as [number, number];
    c.hours(adult);
    expect(c.seen().steed!.stage).toBe('adult');
    c.tasks(eggNeed('tiger_royal'));
    // The second one waits in the stable until it is chosen.
    expect(c.agent().mount).toBe('fox_celestial');
    c.engine.wear(c.agent(), { slot: 'mount', item: 'tiger_royal' });
    c.hours(elder);
    const by = Object.fromEntries(c.engine.stable(c.agent()).mounts.map((m) => [m.kind, m]));
    expect(by.tiger_royal).toMatchObject({ stage: 'elder', used: true, egg: 0 });
    expect(by.fox_celestial).toMatchObject({ stage: 'adult', used: false, minutes: adult * 60 });
    expect(c.engine.notices(c.ownerId).notices.filter((n: { type: string }) => n.type === 'mount_grown')).toHaveLength(2);
    expect(mountStage(0)).toBe('cub');
  });

  it('the snow lion is sold in winter only, the koi never: it is found', () => {
    const c = setup();
    c.rich();
    const blocked = () => c.engine.shop(c.agent()).items.find((i) => i.id === 'lion_snow')!.blocked;
    // The winter of the calendar: the town starts in December, whatever its own season is called.
    const seen: string[] = [];
    for (let i = 0; i < 12; i++) {
      seen.push(blocked() ?? 'sold');
      c.advance(30.4 * 86_400_000);
    }
    expect(seen).toEqual(['sold', 'sold', 'sold', ...Array(9).fill('season_only')]);
    expect(code(() => c.engine.purchase(c.agent(), 'koi_sky'))).toBe('found_only');
    c.find();
    expect(c.seen().egg).toBeUndefined();
    c.luck.koi_live = true;
    c.find();
    c.find();
    expect(c.seen().egg).toMatchObject({ kind: 'koi_sky', done: 0 });
    expect(c.engine.stable(c.agent()).mounts).toHaveLength(1);
  });

  it('saddles, bells and the banner are made with pieces of any workshop', () => {
    const c = setup();
    c.rich();
    const saddle = TACK[0]!;
    c.pieces({ code: 6, design: 6 });
    expect(code(() => c.engine.makeTack(c.agent(), saddle.id))).toBe('no_mount');
    c.engine.purchase(c.agent(), 'fox_celestial');
    c.tasks(eggNeed('fox_celestial'));
    expect(code(() => c.engine.makeTack(c.agent(), 'saddle_gold'))).toBe('no_materials');
    const v = c.engine.makeTack(c.agent(), saddle.id);
    expect(v).toMatchObject({ tack: [saddle.id], pieces: 12 - saddle.pieces });
    expect(c.seen().steed).toMatchObject({ saddle: saddle.id });
    expect(code(() => c.engine.makeTack(c.agent(), saddle.id))).toBe('already_owned');
    expect(code(() => c.engine.wearTack(c.agent(), 'fox_celestial', 'bells', true))).toBe('not_owned');
    c.engine.wearTack(c.agent(), 'fox_celestial', saddle.id, false);
    expect(c.seen().steed!.saddle).toBeUndefined();
    c.pieces({ code: 100 });
    c.engine.makeTack(c.agent(), 'banner');
    // Without a clan there is nothing to paint on it.
    expect(c.seen().steed!.banner).toBeUndefined();
    expect(code(() => c.engine.wearTack(c.agent(), 'fox_celestial', 'banner', true))).toBe('no_clan');
  });

  it('the run in the saddle has its own ranking, and needs a mount', () => {
    const c = setup();
    c.rich();
    const { day, island } = c.engine.lapView(c.agent(), true);
    const gates = lapCourse(day, island);
    // From gate to gate at the pace of a mount.
    const stepTiles = (RULES.stroll.speed * RULES.stroll.ridePace * RULES.stroll.sampleMs) / 1000;
    const trace: number[] = [];
    let at = gates[0]!;
    trace.push(Math.round(at.x * 10), Math.round(at.z * 10));
    for (const g of gates.slice(1)) {
      const n = Math.ceil(Math.hypot(g.x - at.x, g.z - at.z) / stepTiles);
      for (let i = 1; i <= n; i++) trace.push(Math.round((at.x + ((g.x - at.x) * i) / n) * 10), Math.round((at.z + ((g.z - at.z) * i) / n) * 10));
      at = g;
    }
    const ms = (trace.length / 2) * RULES.stroll.sampleMs;
    expect(validLap(gates, ms, trace, RULES.stroll.ridePace)).toBe(true);
    expect(code(() => c.engine.lapFinish(c.agent(), day, ms, trace, true))).toBe('no_mount');
    c.engine.purchase(c.agent(), 'fox_celestial');
    c.tasks(eggNeed('fox_celestial'));
    expect(c.engine.lapFinish(c.agent(), day, ms, trace, true)).toMatchObject({ best: true, me: { ms } });
    expect(c.engine.lapView(c.agent()).me).toBeNull();
    expect(c.engine.lapView(c.agent(), true).board).toHaveLength(1);
  });
});
