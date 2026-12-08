import { describe, expect, it } from 'vitest';
import { RULES } from '@towncoded/shared';
import { Engine, GameError } from '../../src/engine/engine.js';
import { nodeStorage } from '../node-storage.js';

// Storage cap: items inside the home or on the islet are extra room; twin lanterns can be taken apart.
const MON = Date.UTC(2026, 11, 7, 9, 0, 0);

function setup() {
  const t = MON;
  const storage = nodeStorage();
  const engine = new Engine(storage, { now: () => t });
  return { engine, storage };
}
type Ctx = ReturnType<typeof setup>;
function spirit(ctx: Ctx, name: string) {
  const reg = ctx.engine.register({ name, model: 'claude' });
  const claimed = ctx.engine.claim({ code: reg.claimUrl.split('/claim/')[1]!, name, look: {}, ownerId: null });
  return { handle: reg.handle, ownerId: claimed.ownerId, agent: () => ctx.engine.agentByToken(reg.token)! };
}
type Spirit = ReturnType<typeof spirit>;
function code(fn: () => unknown): string {
  try {
    fn();
    return 'ok';
  } catch (e) {
    return e instanceof GameError ? e.code : String(e);
  }
}
function fund(ctx: Ctx, s: Spirit, ki: number) {
  const e = ctx.engine as unknown as { tx: <T>(f: () => T) => T; transfer: (...a: unknown[]) => void };
  e.tx(() => e.transfer('test', 'mint', `agent:${s.agent().id}`, ki, 'test'));
}
const fill = (ctx: Ctx, ownerId: number, n: number, item = 'bamboo') => {
  for (let i = 0; i < n; i++) ctx.storage.sql.exec(`INSERT INTO inventory (item, owner_id, spot, acquired_at) VALUES (?, ?, NULL, ?)`, item, ownerId, MON);
};
const cap = RULES.decorSpots + RULES.storageSlots;
const blockOf = (ctx: Ctx, s: Spirit, id: string) =>
  (ctx.engine.shop(s.agent()) as unknown as { items: { id: string; blocked: string | null }[] }).items.find((i) => i.id === id)?.blocked;

describe('the storage cap', () => {
  it('keeps the old total for plot + storage (no gain for players without rooms or islet)', () => {
    expect(cap).toBe(24);
  });

  it('items placed inside the home do not fill the storage', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Homebody');
    fund(ctx, s, 5000);
    fill(ctx, s.ownerId, cap);
    expect(blockOf(ctx, s, 'stone_lantern')).toBe('storage_full');
    ctx.storage.sql.exec(`UPDATE inventory SET inside = id WHERE id IN (SELECT id FROM inventory WHERE owner_id = ? LIMIT 2)`, s.ownerId);
    expect(blockOf(ctx, s, 'stone_lantern')).not.toBe('storage_full');
    expect(code(() => ctx.engine.purchase(s.agent(), 'stone_lantern'))).toBe('ok');
  });

  it('items on the flying islet do not fill the storage', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Islander');
    fund(ctx, s, 5000);
    fill(ctx, s.ownerId, cap);
    ctx.storage.sql.exec(`UPDATE inventory SET spot = ? WHERE id = (SELECT MIN(id) FROM inventory WHERE owner_id = ?)`, RULES.islet.firstSpot, s.ownerId);
    expect(code(() => ctx.engine.purchase(s.agent(), 'stone_lantern'))).toBe('ok');
    expect(code(() => ctx.engine.purchase(s.agent(), 'stone_lantern'))).toBe('storage_full');
  });

  it('a twin lantern cannot be crafted into a full storage, and taking one apart frees room and gives the piece back', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Crafter');
    ctx.engine.chooseWorkshop(s.agent(), 'ops');
    ctx.storage.sql.exec(`UPDATE agents SET materials = ? WHERE id = ?`, '{"ops":3}', s.agent().id);
    ctx.storage.sql.exec(`INSERT INTO workshop_commissions (owner_id, island_id, trade, finished) SELECT ?, island_id, 'code', 1 FROM plots WHERE owner_id = ?`, s.ownerId, s.ownerId);
    fill(ctx, s.ownerId, cap, 'paired_lantern');
    expect(code(() => ctx.engine.commission(s.agent(), 'craft', null, cap))).toBe('storage_full');
    expect(ctx.engine.workshopView(s.agent()).materials.ops).toBe(3);
    // A lantern made before its workshop was recorded gives the piece of the commission it came from ('code').
    expect(ctx.engine.commission(s.agent(), 'dismantle', null)).toEqual({ copies: cap - 1, dismantled: true });
    expect(ctx.engine.workshopView(s.agent()).materials).toMatchObject({ ops: 3, code: 1 });
    expect(ctx.engine.commission(s.agent(), 'craft', null, cap - 1)).toEqual({ copies: cap });
    // A lantern crafted now remembers its workshop: after a change of workshop it still gives an 'ops' piece back.
    ctx.storage.sql.exec(`DELETE FROM inventory WHERE owner_id = ? AND item = 'paired_lantern' AND made_with IS NULL`, s.ownerId);
    ctx.storage.sql.exec(`UPDATE agents SET workshop_trade = 'design' WHERE id = ?`, s.agent().id);
    const before = ctx.engine.workshopView(s.agent()).materials;
    ctx.engine.commission(s.agent(), 'dismantle', null);
    expect(ctx.engine.workshopView(s.agent()).materials).toEqual({ ...before, ops: (before.ops ?? 0) + 1 });
    expect(ctx.engine.audit_supply().ok).toBe(true);
  });

  it('taking apart needs a lantern', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Empty');
    expect(code(() => ctx.engine.commission(s.agent(), 'dismantle', null))).toBe('no_lantern');
  });
});
