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

  it(`the garden grows in ${RULES.gardenLevelMinutes[0]} minutes, at most ${RULES.gardenPerDay} seeds a day`, () => {
    const ctx = setup();
    const s = spirit(ctx, 'Busy Gardener');
    fund(ctx, s, RULES.gardenSeedCost * (RULES.gardenPerDay + 2));
    for (let i = 0; i < RULES.gardenPerDay; i++) {
      ctx.engine.garden(s.agent(), 'plant');
      ctx.clock.advance(RULES.gardenLevelMinutes[levelOf(ctx, s)]! * MIN);
      expect(code(() => ctx.engine.garden(s.agent(), 'harvest'))).toBe('ok');
    }
    expect(ctx.engine.activities(s.agent()).garden.left).toBe(0);
    expect(code(() => ctx.engine.garden(s.agent(), 'plant'))).toBe('garden_limit');
    ctx.clock.advance(24 * HOUR);
    expect(code(() => ctx.engine.garden(s.agent(), 'plant'))).toBe('ok');
    healthy(ctx);
  });

  it('a golden crop pays the jackpot of the garden level', () => {
    const ctx = setup({ gold_crop: true });
    const s = spirit(ctx, 'Gold Gardener');
    fund(ctx, s, 20);
    ctx.storage.sql.exec(`UPDATE agents SET garden_total = ? WHERE id = ?`, RULES.gardenLevels[5]!, s.agent().id);
    ctx.engine.garden(s.agent(), 'plant');
    ctx.clock.advance(RULES.gardenLevelMinutes[5]! * MIN);
    expect(ctx.engine.garden(s.agent(), 'harvest')).toMatchObject({ gold: true, ki: RULES.goldCropKi[5], gardenLevel: 5 });
    healthy(ctx);
  });

  it('every level table has ten steps', () => {
    for (const t of [RULES.rodLevels, RULES.rodWeights, RULES.rodKiBonus, RULES.rodKiMult, RULES.goldFishKi]) expect(t).toHaveLength(10);
    for (const t of [RULES.gardenLevels, RULES.gardenLevelMinutes, RULES.gardenLevelKiBonus, RULES.gardenKiMult, RULES.gardenRareBoost, RULES.goldCropKi])
      expect(t).toHaveLength(10);
  });
});

function levelOf(ctx: Ctx, s: Spirit): number {
  return ctx.engine.activities(s.agent()).garden.level;
}
