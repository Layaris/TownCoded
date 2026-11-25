import { describe, expect, it } from 'vitest';
import { RULES, familiarName, familiarStage, isFullMoon } from '@towncoded/shared';
import { Engine } from '../../src/engine/engine.js';
import { nodeStorage } from '../node-storage.js';

const MIN = 60_000;
const DAY = 86_400_000;
// Monday 2026-12-07 10:00 Rome, outside festivals.
const MON = Date.UTC(2026, 11, 7, 9, 0, 0);

/** `luck` decides every rare roll by its name (outing, steal, amulet_work, amulet_fish, amulet_garden). */
function setup(luck: Record<string, boolean> = {}) {
  let t = MON;
  const storage = nodeStorage();
  const engine = new Engine(storage, { now: () => t, chance: (_p, what) => luck[what] ?? false });
  return { engine, storage, luck, clock: { now: () => t, advance: (ms: number) => (t += ms), set: (ms: number) => (t = ms) } };
}
type Ctx = ReturnType<typeof setup>;

function spirit(ctx: Ctx, name: string, model = 'claude') {
  const reg = ctx.engine.register({ name, model });
  const claimed = ctx.engine.claim({ code: reg.claimUrl.split('/claim/')[1]!, name, look: {}, ownerId: null });
  return { token: reg.token, handle: reg.handle, ownerId: claimed.ownerId, agent: () => ctx.engine.agentByToken(reg.token)! };
}
function work(ctx: Ctx, token: string, minutes: number) {
  ctx.engine.signal(ctx.engine.agentByToken(token)!, { status: 'start', category: 'code' }, 's');
  ctx.clock.advance(minutes * MIN);
  ctx.engine.signal(ctx.engine.agentByToken(token)!, { status: 'end' }, 's');
}
function mint(ctx: Ctx, agentId: number, ki: number) {
  const eng = ctx.engine as unknown as { tx: (f: () => void) => void; transfer: (...a: unknown[]) => void };
  eng.tx(() => eng.transfer('test', 'mint', `agent:${agentId}`, ki, 'test'));
}
function sql(ctx: Ctx, q: string, ...args: (string | number)[]) {
  return ctx.storage.sql.exec(q, ...args).toArray() as Record<string, unknown>[];
}
function keyOf(ctx: Ctx, ownerId: number, i = 0) {
  return ctx.engine.sessionInfo(ownerId).agents[0]!.keys[i]!.id;
}
/** Two friends with plots, old enough; the thief's familiar is young. The victim has a stone lantern at home. */
function friends(ctx: Ctx) {
  const thief = spirit(ctx, 'Sly Fox');
  const victim = spirit(ctx, 'Kind Host', 'gemini');
  mint(ctx, victim.agent().id, 200);
  ctx.engine.purchase(victim.agent(), 'stone_lantern');
  sql(ctx, `INSERT INTO friendships (a_id, b_id, points) VALUES (?, ?, ?)`, thief.agent().id, victim.agent().id, RULES.familiarOutingFriendPoints);
  sql(ctx, `UPDATE agent_keys SET minutes = ? WHERE agent_id = ?`, RULES.familiarStages[0]!, thief.agent().id);
  ctx.clock.advance((RULES.giftMinAgeDays + 1) * DAY);
  return { thief, victim };
}

describe('legendary familiars', () => {
  it('a familiar becomes legendary after enough work, with a notice and a new name', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Old Master');
    sql(ctx, `UPDATE agent_keys SET minutes = ? WHERE agent_id = ?`, RULES.familiarStages[2]! - 20, s.agent().id);
    work(ctx, s.token, 30);
    const ais = ctx.engine.profile(s.handle).agent.ais;
    expect(familiarStage(ais[0]!.minutes)).toBe(3);
    expect(familiarName('claude', ais[0]!.minutes, 'it')).toBe('Kitsune a tre code');
    expect(ctx.engine.notices(s.ownerId).notices.some((n: { type: string }) => n.type === 'familiar_legend')).toBe(true);
    expect(ctx.engine.audit_supply().ok).toBe(true);
  });
});

describe('familiar outings and thefts', () => {
  it('the cron sends a resting familiar to a friend; it shows there and is away from its spirit', () => {
    const ctx = setup({ outing: true });
    const { thief, victim } = friends(ctx);
    ctx.engine.tick();
    const thiefAis = ctx.engine.profile(thief.handle).agent.ais;
    expect(thiefAis[0]!.away).toBe(true);
    const island = ctx.engine.profile(victim.handle).home!.island;
    expect(ctx.engine.snapshot(island).island.familiarGuests).toEqual([expect.objectContaining({ model: 'claude', from: 'Sly Fox' })]);
    // Once a day: no second outing today.
    ctx.clock.advance(RULES.familiarOutingMinutes * MIN + MIN);
    ctx.engine.tick();
    expect(ctx.engine.profile(thief.handle).agent.ais[0]!.away).toBe(false);
    ctx.engine.tick();
    expect(sql(ctx, `SELECT COUNT(*) AS n FROM familiar_outings`)[0]!.n).toBe(1);
  });

  it('babies, working AIs and strangers stay home', () => {
    const ctx = setup({ outing: true });
    const { thief } = friends(ctx);
    sql(ctx, `UPDATE agent_keys SET minutes = 0 WHERE agent_id = ?`, thief.agent().id);
    ctx.engine.tick();
    expect(sql(ctx, `SELECT COUNT(*) AS n FROM familiar_outings`)[0]!.n).toBe(0);
    sql(ctx, `UPDATE agent_keys SET minutes = ? WHERE agent_id = ?`, RULES.familiarStages[0]!, thief.agent().id);
    ctx.engine.signal(thief.agent(), { status: 'start' }, 'busy');
    ctx.engine.tick();
    expect(sql(ctx, `SELECT COUNT(*) AS n FROM familiar_outings`)[0]!.n).toBe(0);
    const loner = setup({ outing: true });
    spirit(loner, 'No Friends');
    loner.clock.advance(10 * DAY);
    loner.engine.tick();
    expect(sql(loner, `SELECT COUNT(*) AS n FROM familiar_outings`)[0]!.n).toBe(0);
  });

  it('a lucky outing steals a home item from the friend; both humans are told', () => {
    const ctx = setup();
    const { thief, victim } = friends(ctx);
    const out = ctx.engine.sendFamiliarOuting(keyOf(ctx, thief.ownerId))!;
    expect(out.host).toBe(victim.handle);
    expect(ctx.engine.endOuting(out.outing, true)).toEqual({ stolen: 'stone_lantern', foiled: false });
    expect(sql(ctx, `SELECT owner_id FROM inventory WHERE item = 'stone_lantern'`)[0]!.owner_id).toBe(thief.ownerId);
    expect(ctx.engine.notices(victim.ownerId).notices.some((n: { type: string }) => n.type === 'familiar_theft')).toBe(true);
    expect(ctx.engine.notices(thief.ownerId).notices.some((n: { type: string }) => n.type === 'familiar_loot')).toBe(true);
    expect(ctx.engine.audit_supply().ok).toBe(true);
    expect(ctx.engine.verifyChain(true).ok).toBe(true);
  });

  it('an unlucky outing steals nothing, and pets are never taken', () => {
    const ctx = setup();
    const { thief, victim } = friends(ctx);
    const out = ctx.engine.sendFamiliarOuting(keyOf(ctx, thief.ownerId))!;
    expect(ctx.engine.endOuting(out.outing, false).stolen).toBeNull();
    sql(ctx, `UPDATE inventory SET item = 'neko' WHERE owner_id = ?`, victim.ownerId);
    sql(ctx, `UPDATE agent_keys SET outing_day = NULL`);
    const again = ctx.engine.sendFamiliarOuting(keyOf(ctx, thief.ownerId))!;
    expect(ctx.engine.endOuting(again.outing, true).stolen).toBeNull();
  });

  it('the amulet stops up to five thefts, then the next one gets through', () => {
    const ctx = setup({ amulet_fish: true });
    const { thief, victim } = friends(ctx);
    ctx.engine.fishCast(victim.agent());
    expect(ctx.engine.fishReel(victim.agent()).amulet).toBe(true);
    expect(ctx.engine.profile(victim.handle).agent.amulet).toBe(RULES.amuletCharges);
    for (let i = 0; i < RULES.amuletCharges; i++) {
      const out = ctx.engine.sendFamiliarOuting(keyOf(ctx, thief.ownerId))!;
      expect(ctx.engine.endOuting(out.outing, true)).toEqual({ stolen: null, foiled: true });
    }
    expect(ctx.engine.profile(victim.handle).agent.amulet).toBe(0);
    const last = ctx.engine.sendFamiliarOuting(keyOf(ctx, thief.ownerId))!;
    expect(ctx.engine.endOuting(last.outing, true).stolen).toBe('stone_lantern');
  });

  it('the amulet can turn up while working or harvesting too, never without luck', () => {
    const ctx = setup({ amulet_work: true });
    const s = spirit(ctx, 'Worker Bee');
    work(ctx, s.token, RULES.amuletWorkMinMinutes - 5);
    expect(ctx.engine.profile(s.handle).agent.amulet).toBe(0);
    work(ctx, s.token, RULES.amuletWorkMinMinutes);
    expect(ctx.engine.profile(s.handle).agent.amulet).toBe(RULES.amuletCharges);
    expect(ctx.engine.notices(s.ownerId).notices.some((n: { type: string }) => n.type === 'amulet_found')).toBe(true);
    // The full moon helper: 2026-11-24 is a full moon, two weeks later is not.
    expect(isFullMoon(Date.UTC(2026, 10, 24, 12))).toBe(true);
    expect(isFullMoon(Date.UTC(2026, 11, 9, 12))).toBe(false);
  });
});
