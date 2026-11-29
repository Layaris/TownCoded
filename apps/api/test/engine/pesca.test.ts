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

describe('fish that bite only at their moment', () => {
  it('seasonal, night and rain fish join the always-there ones', () => {
    const day: { theme: SeasonTheme; night: boolean; rain: boolean } = { theme: 'sakura', night: false, rain: false };
    const ids = (tier: number, m: typeof day) => fishBiting(tier, m).map((f) => f.id);
    expect(ids(2, day)).toEqual(expect.arrayContaining(['koi', 'kame', 'sakura_masu']));
    expect(ids(2, day)).not.toContain('hotaru_ika');
    expect(ids(2, { ...day, night: true })).toContain('hotaru_ika');
    expect(ids(1, { ...day, rain: true })).toContain('amago');
    expect(ids(1, day)).not.toContain('amago');
    expect(ids(0, { ...day, theme: 'yuki' })).toContain('wakasagi');
    expect(ids(0, day)).not.toContain('wakasagi');
    // Every tier always has something biting.
    for (let t = 0; t <= 3; t++) expect(fishBiting(t, { theme: 'momiji', night: false, rain: false }).length).toBeGreaterThan(0);
    expect(FISH.filter((f) => f.when).length).toBeGreaterThanOrEqual(7);
  });
});

describe('the rod stays in the water while the AI works', () => {
  it('a finished task brings a fish for the aquarium (no Ki), at most a few a day', () => {
    const ctx = setup({ work_fish: true });
    const s = spirit(ctx, 'Angler Bot');
    const before = s.agent().balance;
    const r = work(ctx, s, 60);
    const fish = r.fish as { species: string; tier: number; isNew: boolean } | undefined;
    expect(fish).toBeDefined();
    expect(FISH.some((f) => f.id === fish!.species)).toBe(true);
    const act = ctx.engine.activities(s.agent());
    expect(act.workFish.today).toBe(1);
    expect(act.workFish.last?.species).toBe(fish!.species);
    expect(act.album[fish!.species]).toBe(1);
    // The pay is only the work's: the fish adds no Ki.
    expect(s.agent().balance - before).toBe(Number(r.earned));
    expect(ctx.engine.notices(s.ownerId).notices.some((n) => n.type === 'work_catch')).toBe(true);
    for (let i = 0; i < RULES.workFishPerDay + 2; i++) work(ctx, s, 20, `t${i}`);
    expect(ctx.engine.activities(s.agent()).workFish.today).toBe(RULES.workFishPerDay);
    healthy(ctx);
  });

  it('no luck, no fish', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Unlucky Bot');
    expect(work(ctx, s, 60).fish).toBeUndefined();
    expect(ctx.engine.activities(s.agent()).workFish.today).toBe(0);
  });
});

describe('the garden grows with the work', () => {
  it('each worked minute makes the seed grow faster, up to a share of its time; crops go to the pantry', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Gardener Bot');
    fund(ctx, s, 100);
    ctx.engine.garden(s.agent(), 'plant');
    const g0 = ctx.engine.activities(s.agent()).garden;
    const planted = Number(g0.plantedAt);
    const grow = g0.readyAt! - planted;
    work(ctx, s, 10);
    const g1 = ctx.engine.activities(s.agent()).garden;
    expect(g1.readyAt).toBe(g0.readyAt! - 10 * MIN * RULES.gardenWorkBoost);
    // Lots of work: never faster than the cap.
    for (let i = 0; i < 4; i++) work(ctx, s, 90, `g${i}`);
    const g2 = ctx.engine.activities(s.agent()).garden;
    expect(g2.readyAt).toBe(planted + grow - Math.floor(grow * RULES.gardenMaxBoost));
    ctx.clock.advance(Math.max(0, g2.readyAt! - ctx.clock.now()) + 1);
    const h = ctx.engine.garden(s.agent(), 'harvest') as unknown as { crop: string };
    expect(ctx.engine.activities(s.agent()).pantry).toEqual({ [h.crop]: 1 });
    // A new seed starts with no boost.
    ctx.engine.garden(s.agent(), 'plant');
    expect(ctx.engine.activities(s.agent()).garden.boostMs).toBe(0);
    healthy(ctx);
  });
});

describe('expeditions with a destination', () => {
  function pet(ctx: Ctx, s: Spirit): number {
    ctx.storage.sql.exec(`INSERT INTO inventory (item, owner_id, spot, acquired_at) VALUES ('neko', ?, NULL, ?)`, s.ownerId, ctx.clock.now());
    return Number(ctx.storage.sql.exec<{ id: number }>(`SELECT MAX(id) AS id FROM inventory`).toArray()[0]!.id);
  }

  it('the mountain needs food from the pantry; the cave may bring nothing; each has its own time', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Explorer Bot');
    const neko = pet(ctx, s);
    expect(code(() => ctx.engine.expedition(s.agent(), neko, 'moon'))).toBe('bad_destination');
    expect(code(() => ctx.engine.expedition(s.agent(), neko, 'mountain'))).toBe('no_food');
    ctx.storage.sql.exec(`UPDATE agents SET pantry = ? WHERE id = ?`, JSON.stringify({ daikon: 2, tomato: 1 }), s.agent().id);
    const go = ctx.engine.expedition(s.agent(), neko, 'mountain');
    expect(go).toMatchObject({ destination: 'mountain', fed: 'daikon' });
    expect(ctx.engine.activities(s.agent()).pantry).toEqual({ daikon: 1, tomato: 1 });
    expect(Date.parse(go.returnsAt) - ctx.clock.now()).toBe(RULES.expeditionDestinations.mountain.hours * HOUR);
    ctx.clock.advance(RULES.expeditionDestinations.mountain.hours * HOUR);
    const back = ctx.engine.collectExpedition(s.agent(), neko);
    expect(back).toMatchObject({ destination: 'mountain', empty: false });
    expect(back.item).toBeTruthy();
    // The cave: either nothing or a find, never an error.
    ctx.engine.expedition(s.agent(), neko, 'cave');
    ctx.clock.advance(RULES.expeditionDestinations.cave.hours * HOUR);
    const cave = ctx.engine.collectExpedition(s.agent(), neko);
    expect(cave.destination).toBe('cave');
    expect(cave.empty ? cave.item === null : typeof cave.item === 'string').toBe(true);
    // No destination: the forest, as before.
    ctx.clock.advance(24 * HOUR);
    expect(ctx.engine.expedition(s.agent(), neko)).toMatchObject({ destination: 'forest', fed: null });
    healthy(ctx);
  });
});
