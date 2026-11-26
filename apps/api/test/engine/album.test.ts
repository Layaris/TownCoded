import { describe, expect, it } from 'vitest';
import { ALBUM_PAGES, RULES } from '@towncoded/shared';
import { Engine, GameError } from '../../src/engine/engine.js';
import { nodeStorage } from '../node-storage.js';

// Monday 2026-12-07 10:00 Rome, outside festivals.
const MON = Date.UTC(2026, 11, 7, 9, 0, 0);

function setup(start = MON) {
  let t = start;
  const storage = nodeStorage();
  const engine = new Engine(storage, { now: () => t });
  return { engine, storage, clock: { now: () => t, advance: (ms: number) => (t += ms) } };
}
type Ctx = ReturnType<typeof setup>;
function spirit(ctx: Ctx, name: string, model = 'claude') {
  const reg = ctx.engine.register({ name, model });
  const claimed = ctx.engine.claim({ code: reg.claimUrl.split('/claim/')[1]!, name, look: {}, ownerId: null });
  return { token: reg.token, handle: reg.handle, ownerId: claimed.ownerId, agent: () => ctx.engine.agentByToken(reg.token)! };
}
type Spirit = ReturnType<typeof spirit>;
const internals = (ctx: Ctx) => ctx.engine as unknown as { tx: <T>(f: () => T) => T; transfer: (...a: unknown[]) => void };
function fund(ctx: Ctx, s: Spirit, ki: number) {
  const e = internals(ctx);
  e.tx(() => e.transfer('test', 'mint', `agent:${s.agent().id}`, ki, 'test funds'));
}
function give(ctx: Ctx, s: Spirit, item: string) {
  ctx.storage.sql.exec(`INSERT INTO inventory (item, owner_id, spot, acquired_at) VALUES (?, ?, NULL, ?)`, item, s.ownerId, ctx.clock.now());
}
const owns = (ctx: Ctx, s: Spirit, item: string) =>
  Number(ctx.storage.sql.exec<{ n: number }>(`SELECT COUNT(*) AS n FROM inventory WHERE owner_id = ? AND item = ?`, s.ownerId, item).toArray()[0]!.n);
const hasBadge = (ctx: Ctx, s: Spirit, badge: string) => ctx.storage.sql.exec(`SELECT 1 FROM badges WHERE agent_id = ? AND badge = ?`, s.agent().id, badge).toArray().length > 0;
function code(fn: () => unknown): string {
  try {
    fn();
    return 'ok';
  } catch (e) {
    return e instanceof GameError ? e.code : String(e);
  }
}
function healthy(ctx: Ctx) {
  expect(ctx.engine.audit_supply().ok).toBe(true);
  expect(ctx.engine.verifyChain(true).ok).toBe(true);
}

describe('album pages', () => {
  it('owning every shop decoration once completes the page: badge, unique prize and Ki, once', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Collector Bot');
    const page = ALBUM_PAGES.find((p) => p.id === 'decor')!;
    expect(page.entries.length).toBeGreaterThan(5);
    expect(page.entries).not.toContain('item:golden_lantern');
    for (const e of page.entries.slice(1)) give(ctx, s, e.slice(5));
    ctx.engine.activities(s.agent());
    expect(hasBadge(ctx, s, 'decor_album')).toBe(false);
    give(ctx, s, page.entries[0]!.slice(5));
    const before = s.agent().balance;
    const act = ctx.engine.activities(s.agent());
    expect(act.album[page.entries[0]!]).toBe(1);
    expect(hasBadge(ctx, s, 'decor_album')).toBe(true);
    expect(owns(ctx, s, 'album_cabinet')).toBe(1);
    expect(s.agent().balance).toBe(before + RULES.albumReward);
    expect(ctx.engine.notices(s.ownerId).notices.some((n) => n.type === 'album_page')).toBe(true);
    // Selling things later never takes the page back, and nothing is given twice.
    ctx.storage.sql.exec(`DELETE FROM inventory WHERE owner_id = ? AND item <> 'album_cabinet'`, s.ownerId);
    ctx.engine.activities(s.agent());
    expect(owns(ctx, s, 'album_cabinet')).toBe(1);
    expect(s.agent().balance).toBe(before + RULES.albumReward);
    healthy(ctx);
  });

  it('prizes are never sold: not in the shop, not on the wishlist', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Shopper Bot');
    fund(ctx, s, 500);
    expect(ctx.engine.shop(s.agent()).items.some((i) => i.id.startsWith('album_'))).toBe(false);
    expect(code(() => ctx.engine.purchase(s.agent(), 'album_aquarium'))).toBe('album_only');
    expect(code(() => ctx.engine.setWishlist(s.agent(), ['album_kennel'], 0))).toBe('bad_item');
  });

  it('pages finished before prizes existed get their prize once at start-up', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Old Angler');
    ctx.storage.sql.exec(`INSERT INTO badges (agent_id, badge, at) VALUES (?, 'fish_album', ?)`, s.agent().id, ctx.clock.now());
    ctx.storage.sql.exec(`DELETE FROM meta WHERE key = 'album_prizes_v1'`);
    const again = new Engine(ctx.storage, { now: ctx.clock.now });
    expect(owns(ctx, s, 'album_aquarium')).toBe(1);
    new Engine(ctx.storage, { now: ctx.clock.now });
    expect(owns(ctx, s, 'album_aquarium')).toBe(1);
    expect(again.audit_supply().ok).toBe(true);
  });
});

describe('watering and the rain', () => {
  it('watering once makes the seed grow faster; rain waters it by itself', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Waterer Bot');
    fund(ctx, s, 100);
    expect(code(() => ctx.engine.garden(s.agent(), 'water'))).toBe('garden_empty');
    ctx.engine.garden(s.agent(), 'plant');
    const g0 = ctx.engine.activities(s.agent()).garden;
    const grow = g0.readyAt! - Number(g0.plantedAt);
    expect(g0.watered).toBe(false);
    ctx.engine.garden(s.agent(), 'water');
    const g1 = ctx.engine.activities(s.agent()).garden;
    expect(g1.watered).toBe(true);
    expect(g1.readyAt).toBe(g0.readyAt! - Math.floor(grow * RULES.gardenWaterBoost));
    expect(code(() => ctx.engine.garden(s.agent(), 'water'))).toBe('already_watered');

    const r = spirit(ctx, 'Rain Bot', 'gemini');
    fund(ctx, r, 100);
    ctx.engine.setWeather({ kind: 'rain', temperatureC: 12, windSpeed: 5, isDay: true, fetchedAt: ctx.clock.now() });
    const p = ctx.engine.garden(r.agent(), 'plant') as unknown as { watered: boolean };
    expect(p.watered).toBe(true);
    expect(ctx.engine.activities(r.agent()).garden.watered).toBe(true);
    expect(ctx.engine.activities(r.agent()).biting.rain).toBe(true);
    healthy(ctx);
  });
});
