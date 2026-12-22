import { describe, expect, it } from 'vitest';
import { RULES } from '@towncoded/shared';
import { Engine, GameError } from '../../src/engine/engine.js';
import { MIGRATIONS } from '../../src/engine/db.js';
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
type Spirit = ReturnType<typeof spirit>;
function work(ctx: Ctx, s: Spirit, minutes: number) {
  ctx.engine.signal(s.agent(), { status: 'start', category: 'code' }, 's');
  ctx.clock.advance(minutes * MIN);
  ctx.engine.signal(s.agent(), { status: 'end' }, 's');
  ctx.clock.advance(MIN);
}
function code(fn: () => unknown): string {
  try {
    fn();
    return 'ok';
  } catch (e) {
    return e instanceof GameError ? e.code : String(e);
  }
}
const shop = (ctx: Ctx, s: Spirit) => ctx.engine.workshopView(s.agent());

describe('the workshop that produces', () => {
  it('makes one piece of its material every materialKi Ki earned by work', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Smith');
    expect(shop(ctx, s)).toMatchObject({ trade: 'other', chosen: false, switchKi: 0, materials: {} });
    work(ctx, s, 60);
    work(ctx, s, 70);
    // 130 Ki of work (under the full-rate part of the curve): 2 pieces of tools, 30 Ki toward the next.
    expect(shop(ctx, s)).toMatchObject({ trade: 'code', materials: { code: 2 }, progressKi: 130 - 2 * RULES.materialKi });
  });

  it('first pick is free, a change burns Ki, and the materials made stay', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Picker');
    work(ctx, s, 60);
    ctx.engine.chooseWorkshop(s.agent(), 'ops');
    // The first task's Ki wait for a trade; picking one decides where they go.
    expect(shop(ctx, s)).toMatchObject({ trade: 'ops', chosen: true, switchKi: RULES.workshopSwitchKi, materials: {}, progressKi: 60 });
    expect(ctx.engine.agentView(s.agent()).workshop?.trade).toBe('ops');
    work(ctx, s, 55);
    expect(shop(ctx, s).materials).toEqual({ ops: 2 });
    const before = s.agent().balance;
    if (before >= RULES.workshopSwitchKi) {
      ctx.engine.chooseWorkshop(s.agent(), 'data');
      expect(s.agent().balance).toBe(before - RULES.workshopSwitchKi);
      expect(shop(ctx, s)).toMatchObject({ trade: 'data', materials: { ops: 2 } });
    } else {
      expect(code(() => ctx.engine.chooseWorkshop(s.agent(), 'data'))).toBe('insufficient_ki');
    }
    expect(code(() => ctx.engine.chooseWorkshop(s.agent(), 'banker'))).toBe('bad_trade');
    expect(ctx.engine.audit_supply().ok).toBe(true);
  });

  it('reserves and returns materials, then awards both owners once for different trades', () => {
    const ctx = setup();
    const a = spirit(ctx, 'Maker');
    const b = spirit(ctx, 'Weaver');
    for (const s of [a,b]) {
      ctx.engine.chooseWorkshop(s.agent(), 'ops');
      ctx.storage.sql.exec(`UPDATE agents SET materials = ? WHERE id = ?`, '{"ops":2,"code":2}', s.agent().id);
    }
    expect(code(() => ctx.engine.commission(a.agent(),'cancel',null))).toBe('no_commission');
    expect(code(() => ctx.engine.commission(a.agent(),'craft',null,0))).toBe('no_blueprint');
    expect(code(() => ctx.engine.commission(a.agent(),'oppen',null))).toBe('bad_step');
    ctx.engine.commission(a.agent(),'open',null);
    expect(shop(ctx,a).materials.ops).toBe(1);
    expect(code(() => ctx.engine.commission(b.agent(),'join',a.handle))).toBe('bad_partner');
    ctx.engine.commission(a.agent(),'cancel',null);
    expect(shop(ctx,a).materials.ops).toBe(2);
    ctx.engine.commission(a.agent(),'open',null);
    ctx.storage.sql.exec(`UPDATE agents SET workshop_trade = 'code' WHERE id = ?`, b.agent().id);
    expect(shop(ctx,b).offers.map(o => o.handle)).toContain(a.handle);
    ctx.engine.commission(b.agent(),'join',a.handle);
    for (const s of [a,b]) {
      expect(shop(ctx,s).commission?.finished).toBe(1);
      expect(code(() => ctx.engine.commission(s.agent(),'join',a.handle))).toBe('commission_exists');
      expect(ctx.storage.sql.exec(`SELECT id FROM inventory WHERE item='paired_lantern' AND owner_id=?`,s.ownerId).toArray()).toHaveLength(1);
    }
    expect(shop(ctx,b).materials.code).toBe(1);
    expect(ctx.engine.commission(b.agent(),'craft',null,1)).toEqual({copies:2});
    expect(code(() => ctx.engine.commission(b.agent(),'craft',null,1))).toBe('stale_stock');
    expect(shop(ctx,b).materials.code).toBe(0);
    expect(ctx.engine.audit_supply().ok).toBe(true);
  });

  it('two offers that fit join by themselves, and a lonely one is finished after a day', () => {
    const ctx = setup();
    const [a, b, c] = [spirit(ctx, 'Maker'), spirit(ctx, 'Weaver'), spirit(ctx, 'Loner')];
    for (const [s, trade] of [[a, 'ops'], [b, 'ops'], [c, 'code']] as const) {
      ctx.engine.chooseWorkshop(s.agent(), trade);
      ctx.storage.sql.exec(`UPDATE agents SET materials = ? WHERE id = ?`, JSON.stringify({ [trade]: 1 }), s.agent().id);
    }
    const lanterns = (s: Spirit) => ctx.storage.sql.exec(`SELECT made_with FROM inventory WHERE item = 'paired_lantern' AND owner_id = ?`, s.ownerId).toArray();
    const told = (s: Spirit) => ctx.engine.notices(s.ownerId).notices.map((n) => n.type);
    expect(ctx.engine.commission(a.agent(), 'open', null)).toEqual({ finished: false });
    ctx.clock.advance(MIN);
    // Same trade: both wait. A different trade opening an offer joins the oldest one.
    expect(ctx.engine.commission(b.agent(), 'open', null)).toEqual({ finished: false });
    expect(ctx.engine.commission(c.agent(), 'open', null)).toEqual({ finished: true });
    expect(lanterns(a)).toEqual([{ made_with: 'ops' }]);
    expect(lanterns(c)).toEqual([{ made_with: 'code' }]);
    expect(told(a)).toContain('lantern_pair');
    expect(shop(ctx, c).materials.code).toBe(0);
    expect(shop(ctx, b).commission).toMatchObject({ finished: 0, soloAt: ctx.clock.now() + RULES.commissionSoloHours * 60 * MIN });
    ctx.clock.advance(RULES.commissionSoloHours * 60 * MIN - 1);
    ctx.engine.tick();
    expect(lanterns(b)).toEqual([]);
    ctx.clock.advance(1);
    ctx.engine.tick();
    ctx.engine.tick();
    expect(lanterns(b)).toEqual([{ made_with: 'ops' }]);
    expect(told(b).filter((n) => n === 'lantern_solo')).toHaveLength(1);
    expect(shop(ctx, b)).toMatchObject({ materials: { ops: 0 }, commission: { finished: 1, copies: 1 } });
  });

  it('an absent maker does not block the order: the last days anyone covers the rest, two for one', () => {
    const ctx = setup();
    const a = spirit(ctx, 'Forge One');
    const b = spirit(ctx, 'Absent Alice');
    ctx.engine.chooseWorkshop(a.agent(), 'code');
    ctx.engine.chooseWorkshop(b.agent(), 'data');
    const need = RULES.orderMinPieces;
    ctx.storage.sql.exec(`UPDATE agents SET materials = ? WHERE id = ?`, JSON.stringify({ code: need + need * RULES.orderHelpPieces + 1 }), a.agent().id);
    ctx.engine.deliver(a.agent(), 'code', need);
    const order = shop(ctx, a).order!;
    expect(order.helpFrom).toBe(order.endsAt - RULES.orderHelpDays * 86_400_000);
    expect(code(() => ctx.engine.deliver(a.agent(), 'data', need, 'code'))).toBe('help_not_open');
    ctx.clock.advance(order.helpFrom - ctx.clock.now());
    expect(code(() => ctx.engine.deliver(a.agent(), 'data', 1, 'gold'))).toBe('bad_trade');
    expect(code(() => ctx.engine.deliver(a.agent(), 'data', 1, 'ops'))).toBe('no_materials');
    const before = a.agent().balance;
    // The price of the day: the surprise can double it.
    const { pieceKi } = shop(ctx, a).order!;
    expect(ctx.engine.deliver(a.agent(), 'data', 100, 'code')).toMatchObject({ delivered: need, used: need * RULES.orderHelpPieces, done: true });
    expect(a.agent().balance).toBe(before + need * pieceKi + RULES.orderDoneKi);
    expect(shop(ctx, a).materials.code).toBe(1);
    expect(ctx.engine.audit_supply().ok).toBe(true);
  });

  it('only displays collected fish, keeps the old selection on error, and preserves historical dates', () => {
    const ctx = setup();
    const a = spirit(ctx,'Keeper');
    for (const fish of ['ebi','koi','ayu','carp']) ctx.storage.sql.exec(
      `INSERT INTO album (owner_id,entry,count,first_at) VALUES (?,?,1,?)`,a.ownerId,fish,MON);
    ctx.engine.setAquarium(a.agent(),['ebi','koi','ayu']);
    for (const selection of [['ebi','koi','ayu','carp'],['koi','koi'],['daikon'],['ebi','medaka']])
      expect(() => ctx.engine.setAquarium(a.agent(),selection)).toThrow();
    expect(ctx.engine.interior(a.handle).aquarium.map(f => f.entry)).toEqual(['ebi','koi','ayu']);
    expect(ctx.engine.interior(a.handle).aquarium[0]).toMatchObject({first_at:MON,island:null});
    ctx.engine.setAquarium(a.agent(),[]);
    expect(ctx.engine.interior(a.handle).aquarium).toEqual([]);
  });

  it('weekly island order: deliver own materials for Ki, a bonus to every helper on completion', () => {
    const ctx = setup();
    const a = spirit(ctx, 'Forge One');
    const b = spirit(ctx, 'Lantern Two', 'gemini');
    ctx.engine.chooseWorkshop(a.agent(), 'code');
    ctx.engine.chooseWorkshop(b.agent(), 'ops');
    const order = shop(ctx, a).order!;
    expect(order.need).toEqual({ code: RULES.orderMinPieces, ops: RULES.orderMinPieces });
    expect(code(() => ctx.engine.deliver(a.agent(), 'code', 1))).toBe('no_materials');
    expect(code(() => ctx.engine.deliver(a.agent(), 'data', 1))).toBe('not_needed');
    // Give each the pieces they would make with a lot of work.
    ctx.storage.sql.exec(`UPDATE agents SET materials = ? WHERE id = ?`, JSON.stringify({ code: 20 }), a.agent().id);
    ctx.storage.sql.exec(`UPDATE agents SET materials = ? WHERE id = ?`, JSON.stringify({ ops: 5 }), b.agent().id);
    const ka = a.agent().balance;
    const r = ctx.engine.deliver(a.agent(), 'code', 50);
    expect(r).toMatchObject({ delivered: RULES.orderMinPieces, ki: RULES.orderMinPieces * RULES.orderPieceKi, done: false });
    expect(ctx.engine.snapshot().feed.find(e => e.type === 'order_delivery')).toMatchObject({agent:a.handle,data:{pieces:RULES.orderMinPieces}});
    expect(a.agent().balance).toBe(ka + RULES.orderMinPieces * RULES.orderPieceKi);
    expect(shop(ctx, a).materials.code).toBe(20 - RULES.orderMinPieces);
    expect(code(() => ctx.engine.deliver(a.agent(), 'code', 1))).toBe('not_needed');
    ctx.engine.deliver(b.agent(), 'ops', 5);
    ctx.storage.sql.exec(`UPDATE agents SET materials = ? WHERE id = ?`, JSON.stringify({ ops: 10 }), b.agent().id);
    const kb = b.agent().balance;
    const done = ctx.engine.deliver(b.agent(), 'ops', 10);
    expect(done).toMatchObject({ delivered: RULES.orderMinPieces - 5, done: true });
    expect(b.agent().balance).toBe(kb + (RULES.orderMinPieces - 5) * RULES.orderPieceKi + RULES.orderDoneKi);
    expect(a.agent().balance).toBe(ka + RULES.orderMinPieces * RULES.orderPieceKi + RULES.orderDoneKi);
    expect(ctx.engine.notices(a.ownerId).notices.some((n) => n.type === 'order_done')).toBe(true);
    expect(code(() => ctx.engine.deliver(b.agent(), 'ops', 1))).toBe('order_done');
    // Next week a new order.
    ctx.clock.advance(7 * 86_400_000);
    expect(shop(ctx, a).order).toMatchObject({ done: false, got: {} });
    expect(ctx.engine.audit_supply().ok).toBe(true);
    expect(ctx.engine.verifyChain(true).ok).toBe(true);
  });
});

describe('migration 38 on an existing database', () => {
  it('keeps old album dates and adds empty aquarium slots and commissions', () => {
    const storage = nodeStorage();
    storage.sql.exec(`CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)`);
    for (const statements of MIGRATIONS.slice(0, 37)) for (const s of statements) storage.sql.exec(s);
    storage.sql.exec(`INSERT INTO meta (key, value) VALUES ('schema_version', '37')`);
    storage.sql.exec(`INSERT INTO album (owner_id, entry, count, first_at) VALUES (7, 'koi', 3, ?)`, MON - 86_400_000);
    new Engine(storage, { now: () => MON });
    expect(storage.sql.exec(`SELECT value FROM meta WHERE key = 'schema_version'`).one()).toEqual({ value: String(MIGRATIONS.length) });
    expect(storage.sql.exec(`SELECT entry, count, first_at, first_island, tank_slot FROM album`).toArray()).toEqual([
      { entry: 'koi', count: 3, first_at: MON - 86_400_000, first_island: null, tank_slot: null },
    ]);
    expect(storage.sql.exec(`SELECT COUNT(*) AS n FROM workshop_commissions`).one()).toEqual({ n: 0 });
  });
});
