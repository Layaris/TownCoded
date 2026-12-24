import { describe, expect, it } from 'vitest';
import { ITEMS, RULES, strollGear } from '@towncoded/shared';
import { Engine, GameError } from '../../src/engine/engine.js';
import { nodeStorage } from '../node-storage.js';

const NOON = Date.UTC(2026, 11, 9, 11);

function setup(luck: Record<string, boolean> = {}) {
  let t = NOON;
  const storage = nodeStorage();
  const engine = new Engine(storage, { now: () => t, chance: (_p, what) => luck[what] ?? false });
  const reg = engine.register({ name: 'Runner', model: 'claude' });
  const { ownerId } = engine.claim({ code: reg.claimUrl.split('/claim/')[1]!, name: 'Runner', look: {}, ownerId: null });
  const agent = () => engine.agentByToken(reg.token)!;
  const e = engine as unknown as { tx: <T>(f: () => T) => T; transfer: (...a: unknown[]) => void };
  return {
    engine, agent, ownerId: ownerId!, luck, handle: reg.handle,
    advance: (ms: number) => (t += ms),
    rich: () => {
      storage.sql.exec(`UPDATE agents SET tasks = 100000 WHERE id = ?`, agent().id);
      e.tx(() => e.transfer('test', 'mint', `agent:${agent().id}`, 20_000, 'test funds'));
    },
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

describe('shoes and charms for walking', () => {
  it('are bought, worn at once, shown on the island and taken off', () => {
    const c = setup();
    expect(code(() => c.engine.purchase(c.agent(), 'waraji_wind'))).toMatch(/^rank_/);
    c.rich();
    c.engine.purchase(c.agent(), 'waraji_wind');
    c.engine.purchase(c.agent(), 'charm_crane');
    expect(c.engine.profile(c.handle).agent).toMatchObject({ shoes: 'waraji_wind', charm: 'charm_crane' });
    c.engine.purchase(c.agent(), 'geta_thunder');
    expect(c.agent().shoes).toBe('geta_thunder');
    c.engine.wear(c.agent(), { slot: 'shoes', item: 'waraji_wind' });
    expect(code(() => c.engine.wear(c.agent(), { slot: 'shoes', item: 'charm_crane' }))).toBe('bad_item');
    c.engine.wear(c.agent(), { slot: 'shoes', item: null });
    expect(c.engine.profile(c.handle).agent.shoes).toBeUndefined();
    expect(c.engine.audit_supply().ok).toBe(true);
  });

  it('the tengu feather cannot be bought: it is found once, then sits in the wardrobe', () => {
    const c = setup();
    c.rich();
    const listed = () => c.engine.shop(c.agent()).items.some((i) => i.id === 'charm_tengu');
    expect(code(() => c.engine.purchase(c.agent(), 'charm_tengu'))).toBe('found_only');
    expect(listed()).toBe(false);
    c.luck.feather_fish = true;
    for (let i = 0; i < 2; i++) {
      c.engine.fishCast(c.agent());
      c.engine.fishReel(c.agent());
      c.advance(3 * 3_600_000);
    }
    expect(c.agent().charm).toBe('charm_tengu');
    expect(listed()).toBe(true);
    expect(c.engine.notices(c.ownerId).notices.filter((n: { type: string }) => n.type === 'feather_found')).toHaveLength(1);
  });

  it('never takes off a charm already worn', () => {
    const c = setup({ feather_fish: true });
    c.rich();
    c.engine.purchase(c.agent(), 'charm_crane');
    c.engine.fishCast(c.agent());
    c.engine.fishReel(c.agent());
    expect(c.agent().charm).toBe('charm_crane');
    c.engine.wear(c.agent(), { slot: 'charm', item: 'charm_tengu' });
    expect(c.agent().charm).toBe('charm_tengu');
  });

  it('the flying cloud is found too, rarer than the feather', () => {
    const c = setup({ cloud_fish: true });
    c.rich();
    expect(code(() => c.engine.purchase(c.agent(), 'cloud_nimbus'))).toBe('found_only');
    c.engine.purchase(c.agent(), 'umbrella_paper');
    c.engine.purchase(c.agent(), 'fan_tengu');
    c.engine.fishCast(c.agent());
    c.engine.fishReel(c.agent());
    expect(c.engine.profile(c.handle).agent).toMatchObject({ gadget: 'fan_tengu', mount: 'cloud_nimbus' });
    expect(c.agent().charm).toBeNull();
    expect(c.engine.notices(c.ownerId).notices.map((n: { type: string }) => n.type)).toContain('cloud_found');
    for (const kind of ['work', 'fish', 'garden'] as const) expect(RULES.stroll.findChance.cloud_nimbus![kind]).toBeLessThan(RULES.stroll.findChance.charm_tengu![kind]!);
  });

  it('every piece does something, and only its own thing', () => {
    for (const item of ITEMS.filter((i) => i.slot === 'shoes' || i.slot === 'charm')) {
      const g = RULES.stroll.gear[item.id]!;
      expect(item.slot === 'shoes' ? g.speed : g.jump).toBeGreaterThan(0);
    }
    expect(strollGear({})).toEqual({ speed: 1, jump: 1, air: 0, glide: 0 });
    const all = { shoes: 'geta_thunder', charm: 'charm_tengu', gadget: 'umbrella_paper', mount: 'cloud_nimbus' };
    expect(strollGear(all).glide).toBeGreaterThan(0);
    expect(strollGear({ gadget: 'fan_tengu' }).air).toBeGreaterThan(0.5);
    expect(strollGear(all, true)).toMatchObject({ speed: 1.5, air: 0, glide: 0 });
    // In the saddle the fan stays shut: only the blue lion leaps again.
    expect(strollGear({ gadget: 'fan_tengu', mount: 'tiger_royal' }, true).air).toBe(0);
    expect(strollGear({ mount: 'lion_azure' }).air).toBe(0);
    expect(strollGear({ mount: 'lion_azure' }, true).air ** 2).toBeCloseTo(RULES.mounts.skill.lion_azure!.again!);
    const g = strollGear({ shoes: 'geta_thunder', charm: 'charm_tengu' });
    expect(g.speed).toBeCloseTo(1.3);
    expect(g.jump ** 2).toBeCloseTo(2);
  });
});
