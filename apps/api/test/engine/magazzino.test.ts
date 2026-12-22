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

describe('prize box, recycling and more places', () => {
  const ids = (ctx: Ctx, s: Spirit, item: string) =>
    ctx.storage.sql.exec<{ id: number }>(`SELECT id FROM inventory WHERE owner_id = ? AND item = ? ORDER BY id`, s.ownerId, item).toArray().map((r) => Number(r.id));
  const sound = (ctx: Ctx) => {
    expect(ctx.engine.audit_supply().ok).toBe(true);
    expect(ctx.engine.verifyChain(true).ok).toBe(true);
  };

  it('capsules and expeditions fill the box over the cap, then stop; the shop keeps the plain cap', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Boxer');
    fund(ctx, s, 5000);
    fill(ctx, s.ownerId, cap - 1);
    fill(ctx, s.ownerId, 1, 'red_panda');
    ctx.storage.sql.exec(`INSERT INTO expeditions (inventory_id, owner_id, agent_id, started_at, returns_at, dest) VALUES (?, ?, ?, ?, ?, 'forest')`,
      ids(ctx, s, 'red_panda')[0]!, s.ownerId, s.agent().id, MON - 10, MON - 5);
    expect(code(() => ctx.engine.purchase(s.agent(), 'stone_lantern'))).toBe('storage_full');
    expect(code(() => ctx.engine.collectExpedition(s.agent(), ids(ctx, s, 'red_panda')[0]))).toBe('ok');
    for (let i = 1; i < RULES.prizeBox; i++) expect(code(() => ctx.engine.capsule(s.agent(), true))).toBe('ok');
    const before = s.agent().balance;
    expect(code(() => ctx.engine.capsule(s.agent()))).toBe('storage_full');
    expect(s.agent().balance).toBe(before);
    expect(ctx.engine.tradeView(s.agent()).room).toMatchObject({ used: cap + RULES.prizeBox, cap, free: 0, box: RULES.prizeBox });
  });

  it('sells more places at a growing price, refuses a stale price and stops at the last step', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Hoarder');
    expect(code(() => ctx.engine.buyStorage(s.agent()))).toBe('insufficient_ki');
    fund(ctx, s, 100_000);
    fill(ctx, s.ownerId, cap);
    const start = s.agent().balance;
    expect(code(() => ctx.engine.buyStorage(s.agent(), RULES.storageExtra.base))).toBe('ok');
    expect(start - s.agent().balance).toBe(RULES.storageExtra.base);
    expect(code(() => ctx.engine.purchase(s.agent(), 'stone_lantern'))).toBe('ok');
    expect(code(() => ctx.engine.buyStorage(s.agent(), RULES.storageExtra.base))).toBe('storage_price_changed');
    for (let i = 1; i < RULES.storageExtra.max; i++) expect(code(() => ctx.engine.buyStorage(s.agent()))).toBe('ok');
    expect(code(() => ctx.engine.buyStorage(s.agent()))).toBe('storage_max');
    expect(ctx.engine.tradeView(s.agent()).room).toMatchObject({ cap: cap + RULES.storageExtra.max * RULES.storageExtra.slots, nextPrice: null });
    sound(ctx);
  });

  it('recycles only spare stored copies, never the last, a displayed, a listed or a legendary one, nor someone else’s', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Recycler');
    const other = spirit(ctx, 'Stranger');
    fill(ctx, s.ownerId, 4, 'red_panda');
    fill(ctx, s.ownerId, 2, 'moon_rabbit');
    fill(ctx, s.ownerId, 2, 'bamboo');
    const [a, b, c, d] = ids(ctx, s, 'red_panda');
    ctx.engine.place(s.agent(), { inventoryId: a, spot: 0 });
    ctx.engine.list(s.agent(), { inventoryId: b, price: 50 });
    expect(code(() => ctx.engine.recycle(other.agent(), c))).toBe('not_owned');
    expect(code(() => ctx.engine.recycle(s.agent(), a))).toBe('on_display');
    expect(code(() => ctx.engine.recycle(s.agent(), b))).toBe('listed');
    expect(code(() => ctx.engine.recycle(s.agent(), ids(ctx, s, 'moon_rabbit')[0]))).toBe('not_recyclable');
    expect(code(() => ctx.engine.recycle(s.agent(), ids(ctx, s, 'bamboo')[0]))).toBe('not_recyclable');
    expect(ctx.engine.recycle(s.agent(), c).fragments).toEqual({ rare: 1 });
    expect(ctx.engine.recycle(s.agent(), `inv_${d}`).fragments).toEqual({ rare: 2 });
    fill(ctx, s.ownerId, 1, 'daruma');
    expect(code(() => ctx.engine.recycle(s.agent(), ids(ctx, s, 'daruma')[0]))).toBe('last_copy');
  });

  it('fragments complete a shiny of the same rarity only when asked, never a mythic, and displayed copies are announced', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Smith');
    fund(ctx, s, 5000);
    fill(ctx, s.ownerId, 2, 'daruma');
    fill(ctx, s.ownerId, 2, 'shiny_daruma');
    ctx.engine.place(s.agent(), { inventoryId: ids(ctx, s, 'daruma')[0], spot: 0 });
    const set = (f: object) => ctx.storage.sql.exec(`UPDATE owners SET fragments = ? WHERE id = ?`, JSON.stringify(f), s.ownerId);
    set({ rare: 9, common: 1 });
    expect(code(() => ctx.engine.forge(s.agent(), 'daruma'))).toBe('not_enough_copies');
    expect(code(() => ctx.engine.forge(s.agent(), 'daruma', true))).toBe('not_enough_fragments');
    expect(code(() => ctx.engine.forge(s.agent(), 'maneki_neko', true))).toBe('not_enough_copies');
    set({ rare: 9, common: 50 });
    expect(code(() => ctx.engine.forge(s.agent(), 'shiny_daruma', true))).toBe('not_enough_copies');
    const recipe = ctx.engine.forgeView(s.agent()).recipes.find((r) => r.from === 'daruma');
    expect(recipe).toMatchObject({ have: 2, shown: 1, fragments: RULES.recycle.perCopy });
    expect(ctx.engine.forge(s.agent(), 'daruma', true)).toMatchObject({ item: 'shiny_daruma', copies: 2, fragments: RULES.recycle.perCopy });
    expect(ctx.engine.forgeView(s.agent()).fragments).toEqual({ rare: 9, common: 50 - RULES.recycle.perCopy });
    expect(ids(ctx, s, 'daruma')).toEqual([]);
    sound(ctx);
  });

  it('the shop says owned for decorations too, and they can still be bought again', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Owner');
    fund(ctx, s, 5000);
    ctx.engine.purchase(s.agent(), 'stone_lantern');
    const it = ctx.engine.shop(s.agent()).items.find((i) => i.id === 'stone_lantern');
    expect(it).toMatchObject({ owned: true, blocked: null });
  });
});
