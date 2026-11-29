import { describe, expect, it } from 'vitest';
import { FISH, RULES, fishBiting, type SeasonTheme } from '@towncoded/shared';
import { Engine, GameError } from '../../src/engine/engine.js';
import { nodeStorage } from '../node-storage.js';

const MIN = 60_000;
const HOUR = 3_600_000;
// Monday 2026-12-07 10:00 Rome, outside festivals.
const MON = Date.UTC(2026, 11, 7, 9, 0, 0);

function setup(luck: Record<string, boolean> = {}, start = MON) {
  let t = start;
  const storage = nodeStorage();
  const engine = new Engine(storage, { now: () => t, chance: (_p, what) => luck[what] ?? false });
  return { engine, storage, luck, clock: { now: () => t, advance: (ms: number) => (t += ms) } };
}
type Ctx = ReturnType<typeof setup>;
function spirit(ctx: Ctx, name: string, model = 'claude') {
  const reg = ctx.engine.register({ name, model });
  const claimed = ctx.engine.claim({ code: reg.claimUrl.split('/claim/')[1]!, name, look: {}, ownerId: null });
  return { token: reg.token, handle: reg.handle, ownerId: claimed.ownerId, agent: () => ctx.engine.agentByToken(reg.token)! };
}
type Spirit = ReturnType<typeof spirit>;
function work(ctx: Ctx, s: Spirit, minutes: number, label = 's') {
  ctx.engine.signal(s.agent(), { status: 'start', category: 'code' }, label);
  ctx.clock.advance(minutes * MIN);
  return ctx.engine.signal(s.agent(), { status: 'end' }, label) as Record<string, unknown>;
}
function code(fn: () => unknown): string {
  try {
    fn();
    return 'ok';
  } catch (e) {
    return e instanceof GameError ? e.code : String(e);
  }
}
const internals = (ctx: Ctx) => ctx.engine as unknown as { tx: <T>(f: () => T) => T; transfer: (...a: unknown[]) => void };
function fund(ctx: Ctx, s: Spirit, ki: number) {
  const e = internals(ctx);
  e.tx(() => e.transfer('test', 'mint', `agent:${s.agent().id}`, ki, 'test funds'));
}
function healthy(ctx: Ctx) {
  expect(ctx.engine.audit_supply().ok).toBe(true);
  expect(ctx.engine.verifyChain(true).ok).toBe(true);
}

describe('fishing and garden levels (10 a day, ten levels, golden jackpots)', () => {
  it('a golden fish pays the jackpot of the rod level', () => {
    const ctx = setup({ gold_fish: true });
    const s = spirit(ctx, 'Gold Fisher');
    const r = ctx.engine.fish(s.agent()) as { ki: number; gold: boolean };
    expect(r).toMatchObject({ gold: true, ki: RULES.goldFishKi[0] });
    ctx.storage.sql.exec(`UPDATE agents SET fish_total = ? WHERE id = ?`, RULES.rodLevels[9]!, s.agent().id);
    ctx.clock.advance(RULES.fishCooldownMinutes * MIN);
    expect(ctx.engine.fish(s.agent())).toMatchObject({ gold: true, ki: RULES.goldFishKi[9], rod: 9 });
    healthy(ctx);
  });

  it('the top rod pays more for the same catch', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Top Rod');
    ctx.storage.sql.exec(`UPDATE agents SET fish_total = ? WHERE id = ?`, RULES.rodLevels[9]!, s.agent().id);
    const r = ctx.engine.fish(s.agent()) as { ki: number; tier: number; gold: boolean };
    expect(r.gold).toBe(false);
    const row = RULES.fishTable[r.tier]!;
    const mult = RULES.rodKiMult[9]!;
    expect(r.ki).toBeGreaterThanOrEqual(Math.round((row.min + RULES.rodKiBonus[9]!) * mult));
    expect(r.ki).toBeLessThanOrEqual(Math.round((row.max + RULES.rodKiBonus[9]!) * mult));
    healthy(ctx);
  });

  it(`${RULES.fishPerDay} casts a day, one every ${RULES.fishCooldownMinutes} minutes`, () => {
    const ctx = setup();
    const s = spirit(ctx, 'Many Casts');
    for (let i = 0; i < RULES.fishPerDay; i++) {
      expect(code(() => ctx.engine.fish(s.agent()))).toBe('ok');
      if (i === 0) expect(code(() => ctx.engine.fish(s.agent()))).not.toBe('ok');
      ctx.clock.advance(RULES.fishCooldownMinutes * MIN);
    }
    expect(code(() => ctx.engine.fish(s.agent()))).toBe('fish_limit');
  });

  it(`at most ${RULES.gardenPerDay} seeds a day`, () => {
    const ctx = setup();
    const s = spirit(ctx, 'Busy Gardener');
    fund(ctx, s, RULES.gardenSeeds.quick!.cost * (RULES.gardenPerDay + 2));
    ctx.engine.garden(s.agent(), 'plant', 'quick');
    ctx.clock.advance(RULES.gardenSeeds.quick!.hours * HOUR);
    expect(code(() => ctx.engine.garden(s.agent(), 'harvest'))).toBe('ok');
    expect(ctx.engine.activities(s.agent()).garden.left).toBe(RULES.gardenPerDay - 1);
    // A day of heavy AI work could plant many; the rest of the day's seeds are used up here.
    ctx.storage.sql.exec(`UPDATE agents SET garden_count = ? WHERE id = ?`, RULES.gardenPerDay, s.agent().id);
    expect(ctx.engine.activities(s.agent()).garden.left).toBe(0);
    expect(code(() => ctx.engine.garden(s.agent(), 'plant', 'quick'))).toBe('garden_limit');
    ctx.clock.advance(24 * HOUR);
    expect(code(() => ctx.engine.garden(s.agent(), 'plant'))).toBe('ok');
    healthy(ctx);
  });

  it('a golden crop pays the jackpot of the garden level', () => {
    const ctx = setup({ gold_crop: true });
    const s = spirit(ctx, 'Gold Gardener');
    fund(ctx, s, 50);
    ctx.storage.sql.exec(`UPDATE agents SET garden_total = ? WHERE id = ?`, RULES.gardenLevels[5]!, s.agent().id);
    ctx.engine.garden(s.agent(), 'plant');
    ctx.clock.advance(RULES.gardenSeeds.classic!.hours * HOUR);
    expect(ctx.engine.garden(s.agent(), 'harvest')).toMatchObject({ gold: true, ki: RULES.goldCropKi[5], gardenLevel: 5 });
    healthy(ctx);
  });

  it('seeds grow for hours by kind and weather, and longer seeds pay more', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Seed Picker');
    fund(ctx, s, 100);
    const set = (kind: string) => ctx.storage.sql.exec(`INSERT INTO meta (key, value) VALUES ('weather', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`, JSON.stringify({ kind }));
    set('clear');
    const t0 = ctx.clock.now();
    const p = ctx.engine.garden(s.agent(), 'plant', 'slow') as unknown as { readyAt: number; seed: string };
    expect(p.seed).toBe('slow');
    expect(p.readyAt - t0).toBe(Math.round(RULES.gardenSeeds.slow!.hours * HOUR * RULES.gardenWeather.clear!));
    expect(code(() => ctx.engine.garden(s.agent(), 'harvest'))).toBe('garden_growing');
    ctx.clock.advance(p.readyAt - t0);
    const h = ctx.engine.garden(s.agent(), 'harvest') as unknown as { ki: number; gold: boolean };
    expect(h.ki).toBeGreaterThanOrEqual(Math.round(RULES.gardenHarvest[0] * RULES.gardenSeeds.slow!.mult));
    set('snow');
    const t1 = ctx.clock.now();
    const q = ctx.engine.garden(s.agent(), 'plant', 'quick') as unknown as { readyAt: number };
    expect(q.readyAt - t1).toBe(Math.round(RULES.gardenSeeds.quick!.hours * HOUR * RULES.gardenWeather.snow!));
    expect(code(() => ctx.engine.garden(s.agent(), 'plant', 'magic'))).toBe('garden_busy');
    healthy(ctx);
  });

  it('an unknown seed is refused', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Bad Seed');
    fund(ctx, s, 50);
    expect(code(() => ctx.engine.garden(s.agent(), 'plant', 'magic'))).toBe('bad_seed');
  });

  it('every level table has ten steps', () => {
    for (const t of [RULES.rodLevels, RULES.rodWeights, RULES.rodKiBonus, RULES.rodKiMult, RULES.goldFishKi]) expect(t).toHaveLength(10);
    for (const t of [RULES.gardenLevels, RULES.gardenLevelSpeed, RULES.gardenLevelKiBonus, RULES.gardenKiMult, RULES.gardenRareBoost, RULES.goldCropKi])
      expect(t).toHaveLength(10);
  });
});

