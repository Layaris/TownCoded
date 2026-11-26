import { describe, expect, it } from 'vitest';
import { RULES, completedCollections, workshopOf } from '@towncoded/shared';
import { Engine, GameError } from '../../src/engine/engine.js';
import { nodeStorage } from '../node-storage.js';

const MIN = 60_000;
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
function work(ctx: Ctx, token: string, minutes: number, category = 'code') {
  ctx.engine.signal(ctx.engine.agentByToken(token)!, { status: 'start', category }, 's');
  ctx.clock.advance(minutes * MIN);
  ctx.engine.signal(ctx.engine.agentByToken(token)!, { status: 'end' }, 's');
}
function code(fn: () => unknown): string {
  try {
    fn();
  } catch (e) {
    if (e instanceof GameError) return e.code;
    throw e;
  }
  return 'ok';
}
/** Gives a spirit Ki through the ledger (a test-only mint), so the supply audit still holds. */
function mint(ctx: Ctx, agentId: number, ki: number) {
  const eng = ctx.engine as unknown as { tx: (f: () => void) => void; transfer: (...a: unknown[]) => void };
  eng.tx(() => eng.transfer('test', 'mint', `agent:${agentId}`, ki, 'test'));
}
function give(ctx: Ctx, ownerId: number, item: string, n: number) {
  for (let i = 0; i < n; i++) ctx.storage.db.prepare(`INSERT INTO inventory (item, owner_id, spot, acquired_at) VALUES (?, ?, NULL, ?)`).run(item, ownerId, ctx.clock.now());
}
function owned(ctx: Ctx, ownerId: number): string[] {
  return (ctx.storage.db.prepare(`SELECT item FROM inventory WHERE owner_id = ?`).all(ownerId) as { item: string }[]).map((r) => r.item);
}

describe('trade workshop', () => {
  it('follows the trade and levels up with every task, whatever its kind', () => {
    expect(workshopOf({})).toBeNull();
    // Chri's case: half the tasks labelled research, half code; the workshop counts them all.
    expect(workshopOf({ code: 3, writing: 12 })).toMatchObject({ trade: 'writing', level: 1, tasks: 15, next: RULES.workshopLevels[1] });
    expect(workshopOf({ code: 210, research: 211 })).toMatchObject({ trade: 'research', tasks: 421 });
    expect(workshopOf({ data: 5000 })).toMatchObject({ level: RULES.workshopLevels.length, next: null });
  });

  it('shows on the spirit, sends a notice on level up and a badge at the top level', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Smith');
    for (let i = 0; i < RULES.workshopLevels[0]!; i++) work(ctx, s.token, 3);
    const view = ctx.engine.agentView(s.agent());
    expect(view.workshop).toMatchObject({ trade: 'code', level: 1, tasks: RULES.workshopLevels[0] });
    expect(ctx.engine.notices(s.ownerId).notices.filter((n) => n.type === 'workshop')).toHaveLength(1);
    // One task short of the top level, then one more.
    const top = RULES.workshopLevels[RULES.workshopLevels.length - 1]!;
    ctx.storage.db.prepare(`UPDATE agents SET categories = ? WHERE id = ?`).run(JSON.stringify({ code: top - 1 }), s.agent().id);
    work(ctx, s.token, 3);
    expect(ctx.engine.agentView(s.agent()).workshop?.level).toBe(RULES.workshopLevels.length);
    expect(ctx.engine.me(s.agent()).badges).toContain('workshop_master');
  });
});

describe('spirit forge', () => {
  it('melts copies of a capsule decoration into its shiny version, burning Ki', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Forger');
    const start = s.agent().balance;
    expect(start).toBeLessThan(RULES.forgeKi.epic);
    give(ctx, s.ownerId, 'daruma', RULES.forgeCopies - 1);
    expect(code(() => ctx.engine.forge(s.agent(), 'daruma'))).toBe('not_enough_copies');
    give(ctx, s.ownerId, 'daruma', 2);
    give(ctx, s.ownerId, 'golden_maneki', RULES.forgeCopies);
    expect(code(() => ctx.engine.forge(s.agent(), 'golden_maneki'))).toBe('insufficient_ki');
    ctx.storage.db.prepare(`DELETE FROM inventory WHERE item = 'golden_maneki'`).run();
    expect(code(() => ctx.engine.forge(s.agent(), 'bamboo'))).toBe('not_forgeable');
    expect(code(() => ctx.engine.forge(s.agent(), 'red_panda'))).toBe('not_forgeable');
    mint(ctx, s.agent().id, 500);
    // Copies on sale do not melt.
    const ids = ctx.storage.db.prepare(`SELECT id FROM inventory WHERE owner_id = ? AND item = 'daruma' ORDER BY id`).all(s.ownerId) as { id: number }[];
    ctx.engine.list(s.agent(), { inventoryId: ids[0]!.id, price: 50 });
    ctx.engine.list(s.agent(), { inventoryId: ids[1]!.id, price: 50 });
    expect(code(() => ctx.engine.forge(s.agent(), 'daruma'))).toBe('not_enough_copies');
    ctx.storage.db.prepare(`DELETE FROM listings`).run();
    ctx.storage.db.prepare(`UPDATE inventory SET listed = 0`).run();

    const view = ctx.engine.forgeView(s.agent());
    expect(view.recipes.find((r) => r.from === 'daruma')).toMatchObject({ item: 'shiny_daruma', have: RULES.forgeCopies + 1, cost: RULES.forgeKi.common });
    const r = ctx.engine.forge(s.agent(), 'daruma');
    expect(r).toMatchObject({ item: 'shiny_daruma', cost: RULES.forgeKi.common, balance: start + 500 - RULES.forgeKi.common });
    expect(owned(ctx, s.ownerId).sort()).toEqual(['daruma', 'shiny_daruma']);
    expect(ctx.engine.me(s.agent()).badges).toContain('spirit_smith');
    expect(ctx.engine.audit_supply().ok).toBe(true);
    expect(ctx.engine.verifyChain(true).ok).toBe(true);
  });

  it('three shiny copies melt into a mythic version', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Mythsmith');
    mint(ctx, s.agent().id, 2000);
    give(ctx, s.ownerId, 'shiny_maneki_neko', RULES.forgeCopies);
    const view = ctx.engine.forgeView(s.agent());
    expect(view.recipes.find((r) => r.from === 'shiny_maneki_neko')).toMatchObject({ item: 'mythic_maneki_neko', tier: 2, have: RULES.forgeCopies });
    const r = ctx.engine.forge(s.agent(), 'shiny_maneki_neko');
    expect(r).toMatchObject({ item: 'mythic_maneki_neko', cost: RULES.forgeMythicKi.common });
    expect(owned(ctx, s.ownerId)).toEqual(['mythic_maneki_neko']);
    expect(ctx.engine.me(s.agent()).badges).toContain('mythic_smith');
    // Nothing above mythic.
    give(ctx, s.ownerId, 'mythic_maneki_neko', RULES.forgeCopies);
    expect(code(() => ctx.engine.forge(s.agent(), 'mythic_maneki_neko'))).toBe('not_forgeable');
    expect(ctx.engine.audit_supply().ok).toBe(true);
  });

  it('shiny items are never sold in the shop and count for collections', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Shopper');
    ctx.storage.db.prepare(`UPDATE agents SET balance = 5000 WHERE id = ?`).run(s.agent().id);
    expect(ctx.engine.shop(s.agent()).items.some((i) => i.id.startsWith('shiny_'))).toBe(false);
    expect(code(() => ctx.engine.purchase(s.agent(), 'shiny_daruma'))).toBe('forge_only');
    expect(completedCollections(['shiny_daruma', 'mythic_golden_maneki', 'spirit_fox_statue'])).toContain('shrine_guardians');
    expect(code(() => ctx.engine.purchase(s.agent(), 'mythic_daruma'))).toBe('forge_only');
  });
});
