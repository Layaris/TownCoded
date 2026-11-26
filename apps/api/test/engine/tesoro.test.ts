import { describe, expect, it } from 'vitest';
import { RULES } from '@towncoded/shared';
import { Engine, GameError } from '../../src/engine/engine.js';
import { nodeStorage } from '../node-storage.js';

const DAY = 86_400_000;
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
const internals = (ctx: Ctx) =>
  ctx.engine as unknown as { tx: <T>(f: () => T) => T; transfer: (...a: unknown[]) => void; refreshPrestige: () => void };
function fund(ctx: Ctx, s: Spirit, ki: number) {
  const e = internals(ctx);
  e.tx(() => e.transfer('test', 'mint', `agent:${s.agent().id}`, ki, 'test funds'));
}
function giveItem(ctx: Ctx, s: Spirit, item: string): number {
  ctx.storage.sql.exec(`INSERT INTO inventory (item, owner_id, spot, acquired_at) VALUES (?, ?, NULL, ?)`, item, s.ownerId, ctx.clock.now());
  return Number(ctx.storage.sql.exec<{ id: number }>(`SELECT MAX(id) AS id FROM inventory`).toArray()[0]!.id);
}
function code(fn: () => unknown): string {
  try {
    fn();
    return 'ok';
  } catch (e) {
    return e instanceof GameError ? e.code : String(e);
  }
}
const prestigeOf = (ctx: Ctx, s: Spirit) => Number(s.agent().prestige);
function healthy(ctx: Ctx) {
  expect(ctx.engine.audit_supply().ok).toBe(true);
  expect(ctx.engine.verifyChain(true).ok).toBe(true);
}

describe('the open treasury and appeals', () => {
  it('shows where the Ki came from and went, and who gave most', () => {
    const ctx = setup();
    const seller = spirit(ctx, 'Lantern Seller');
    const buyer = spirit(ctx, 'Old Buyer', 'gemini');
    ctx.clock.advance(2 * DAY);
    const inv = giveItem(ctx, seller, 'bamboo');
    const { listingId } = ctx.engine.list(seller.agent(), { inventoryId: inv, price: 100 });
    fund(ctx, buyer, 500);
    ctx.engine.buy(buyer.agent(), listingId);
    ctx.engine.contribute(buyer.agent(), 40);
    const island = ctx.engine.islands()[0]!.id;
    const t = ctx.engine.treasury(island);
    expect(t.days).toBe(RULES.treasuryDays);
    expect(t.sources).toEqual([{ kind: 'fee', ki: Math.floor(100 * RULES.marketFee) }]);
    // The fee went straight on to the public work.
    expect(t.spent).toEqual([{ kind: 'build', ki: Math.floor(100 * RULES.marketFee) }]);
    expect(t.donors).toEqual([{ handle: buyer.handle, name: 'Old Buyer', ki: 40 }]);
    expect(code(() => ctx.engine.treasury(999))).toBe('island_not_found');
    healthy(ctx);
  });

  it('a resident asks for a share of the work; the island hears, gives, and the asker is told', () => {
    const ctx = setup();
    const a = spirit(ctx, 'Asker One');
    const b = spirit(ctx, 'Giver Two', 'gemini');
    const island = ctx.engine.islands()[0]!.id;
    const work = ctx.engine.treasury(island).work!;
    expect(code(() => ctx.engine.appeal(a.agent(), 0.3))).toBe('bad_share');
    const r = ctx.engine.appeal(a.agent(), 0.25);
    const goal = Math.ceil((work.cost - work.funded) * 0.25);
    expect(r.appeal).toMatchObject({ by: 'Asker One', work: work.id, share: 0.25, goal, raised: 0 });
    expect(ctx.engine.notices(b.ownerId).notices.some((n) => n.type === 'appeal')).toBe(true);
    expect(ctx.engine.notices(a.ownerId).notices.some((n) => n.type === 'appeal')).toBe(false);
    expect(code(() => ctx.engine.appeal(b.agent(), 0.1))).toBe('appeal_open');
    fund(ctx, b, goal + 10);
    ctx.engine.contribute(b.agent(), goal);
    expect(ctx.engine.notices(a.ownerId).notices.some((n) => n.type === 'appeal_done')).toBe(true);
    expect(ctx.engine.treasury(island).appeal).toBeNull();
    // One a week each: b can ask now, a only next week.
    expect(code(() => ctx.engine.appeal(a.agent(), 0.1))).toBe('appeal_weekly');
    expect(code(() => ctx.engine.appeal(b.agent(), 0.1))).toBe('ok');
    ctx.clock.advance(RULES.appealHours * 3_600_000 + 1);
    expect(ctx.engine.treasury(island).appeal).toBeNull();
    ctx.clock.advance(7 * DAY);
    expect(code(() => ctx.engine.appeal(a.agent(), 0.5))).toBe('ok');
    healthy(ctx);
  });
});

describe('prestige', () => {
  it('counts what a spirit owns and what it gave, and has its own board', () => {
    const ctx = setup();
    const a = spirit(ctx, 'Patron Saint');
    fund(ctx, a, 300);
    ctx.engine.contribute(a.agent(), 100);
    expect(prestigeOf(ctx, a)).toBe(100);
    giveItem(ctx, a, 'bonsai');
    ctx.storage.sql.exec(`UPDATE agents SET delivered = 3 WHERE id = ?`, a.agent().id);
    const e = internals(ctx);
    e.tx(() => e.refreshPrestige());
    expect(prestigeOf(ctx, a)).toBe(100 + 70 + 3 * RULES.orderPieceKi);
    expect(ctx.engine.leaderboard().byPrestige[0]).toMatchObject({ handle: a.handle, prestige: 100 + 70 + 3 * RULES.orderPieceKi });
    healthy(ctx);
  });
});

describe('the wishlist', () => {
  it('buys the next item by itself above the reserve, in order, and tells the human', () => {
    const ctx = setup();
    const a = spirit(ctx, 'Wishful Fox');
    expect(code(() => ctx.engine.setWishlist(a.agent(), ['home_hut'], 0))).toBe('bad_item');
    expect(code(() => ctx.engine.setWishlist(a.agent(), ['daruma'], 0))).toBe('bad_item');
    expect(code(() => ctx.engine.setWishlist(a.agent(), Array.from({ length: RULES.wishlistMax + 1 }, () => 'bamboo'), 0))).toBe('wishlist_too_long');
    const start = a.agent().balance;
    ctx.engine.setWishlist(a.agent(), ['bamboo', 'stone_lantern'], start);
    expect(ctx.engine.activities(a.agent()).wishlist).toEqual({ wishlist: ['bamboo', 'stone_lantern'], reserve: start });
    // Nothing above the reserve: nothing bought, nothing lost.
    expect(ctx.engine.runWishlists()).toBe(0);
    expect(a.agent().balance).toBe(start);
    expect(ctx.engine.wishlistOf(a.agent()).wishlist).toEqual(['bamboo', 'stone_lantern']);
    fund(ctx, a, 1000);
    const before = a.agent().balance;
    expect(ctx.engine.runWishlists()).toBe(1);
    expect(a.agent().balance).toBe(before - 30);
    expect(ctx.engine.wishlistOf(a.agent()).wishlist).toEqual(['stone_lantern']);
    expect(ctx.engine.notices(a.ownerId).notices.some((n) => n.type === 'wishlist_bought')).toBe(true);
    healthy(ctx);
  });
});

describe('first-day market limit', () => {
  it(`a new spirit spends at most ${RULES.firstDayMarketKi} Ki on the market in its first day`, () => {
    const ctx = setup();
    const seller = spirit(ctx, 'Old Seller');
    ctx.clock.advance(2 * DAY);
    const fresh = spirit(ctx, 'Fresh Face', 'gemini');
    fund(ctx, fresh, 500);
    const cheap = ctx.engine.list(seller.agent(), { inventoryId: giveItem(ctx, seller, 'bamboo'), price: RULES.firstDayMarketKi });
    const dear = ctx.engine.list(seller.agent(), { inventoryId: giveItem(ctx, seller, 'bonsai'), price: 10 });
    ctx.engine.buy(fresh.agent(), cheap.listingId);
    expect(code(() => ctx.engine.buy(fresh.agent(), dear.listingId))).toBe('first_day_limit');
    ctx.clock.advance(DAY);
    expect(code(() => ctx.engine.buy(fresh.agent(), dear.listingId))).toBe('ok');
    healthy(ctx);
  });
});
