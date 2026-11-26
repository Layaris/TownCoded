import { describe, expect, it } from 'vitest';
import { RULES } from '@towncoded/shared';
import { Engine, GameError } from '../../src/engine/engine.js';
import { nodeStorage } from '../node-storage.js';

const HOUR = 3_600_000;
const DAY = 86_400_000;
// Monday 2026-12-07 10:00 Rome, outside festivals.
const MON = Date.UTC(2026, 11, 7, 9, 0, 0);

function setup(start = MON) {
  let t = start;
  const storage = nodeStorage();
  const engine = new Engine(storage, { now: () => t });
  return { engine, storage, clock: { now: () => t, advance: (ms: number) => (t += ms), set: (ms: number) => (t = ms) } };
}
type Ctx = ReturnType<typeof setup>;

function spirit(ctx: Ctx, name: string, model = 'claude') {
  const reg = ctx.engine.register({ name, model });
  const claimed = ctx.engine.claim({ code: reg.claimUrl.split('/claim/')[1]!, name, look: {}, ownerId: null });
  return { token: reg.token, handle: reg.handle, ownerId: claimed.ownerId, agent: () => ctx.engine.agentByToken(reg.token)! };
}
type Spirit = ReturnType<typeof spirit>;

const internals = (ctx: Ctx) =>
  ctx.engine as unknown as { tx: <T>(f: () => T) => T; transfer: (...a: unknown[]) => void; run: (q: string, ...b: unknown[]) => number };

/** Mints Ki through the ledger, so the supply audit stays exact. */
function fund(ctx: Ctx, s: Spirit, ki: number) {
  const e = internals(ctx);
  e.tx(() => e.transfer('test', 'mint', `agent:${s.agent().id}`, ki, 'test funds'));
}
/** Gives a plot item directly (as a capsule or the shop would). */
function giveItem(ctx: Ctx, s: Spirit, item: string, spot: number | null = null): number {
  ctx.storage.sql.exec(`INSERT INTO inventory (item, owner_id, spot, acquired_at) VALUES (?, ?, ?, ?)`, item, s.ownerId, spot, ctx.clock.now());
  return Number(ctx.storage.sql.exec<{ id: number }>(`SELECT MAX(id) AS id FROM inventory`).toArray()[0]!.id);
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
function healthy(ctx: Ctx) {
  expect(ctx.engine.audit_supply().ok).toBe(true);
  expect(ctx.engine.verifyChain(true).ok).toBe(true);
}

describe('market offers', () => {
  it('a lower offer sells at the offered price when the seller accepts; Ki is only taken then', () => {
    const ctx = setup();
    const seller = spirit(ctx, 'Kitsune Seller');
    const buyer = spirit(ctx, 'Offer Maker', 'gemini');
    // Past the first-day market limit (RULES.firstDayMarketKi).
    ctx.clock.advance(86_400_000);
    fund(ctx, buyer, 300);
    const start = buyer.agent().balance;
    const sellerStart = seller.agent().balance;
    const inv = giveItem(ctx, seller, 'golden_maneki', 0);
    const { listingId } = ctx.engine.list(seller.agent(), { inventoryId: inv, price: 400 });
    expect(code(() => ctx.engine.offer(buyer.agent(), { listingId, price: 400 }))).toBe('offer_not_lower');
    expect(code(() => ctx.engine.offer(seller.agent(), { listingId, price: 100 }))).toBe('own_listing');
    const { offerId } = ctx.engine.offer(buyer.agent(), { listingId, price: 250 });
    // No escrow: the buyer keeps the Ki until the sale.
    expect(buyer.agent().balance).toBe(start);
    expect(ctx.engine.tradeView(seller.agent()).offersIn).toMatchObject([{ offerId, price: 250, item: 'golden_maneki' }]);
    expect(ctx.engine.notices(seller.ownerId).notices[0]).toMatchObject({ type: 'offer', data: { price: 250 } });
    const r = ctx.engine.offerDecide(seller.agent(), { offerId, accept: true });
    expect(r).toMatchObject({ accepted: true, price: 250, fee: Math.floor(250 * RULES.marketFee) });
    // The offered price left the buyer (a weekly market mission may pay its reward back).
    expect(ctx.engine.verifyChain(true).ok).toBe(true);
    const paid = ctx.storage.sql.exec<{ s: number }>(`SELECT SUM(amount) AS s FROM ledger WHERE from_acct = ? AND kind IN ('trade', 'fee')`, `agent:${buyer.agent().id}`).toArray()[0]!.s;
    expect(Number(paid)).toBe(250);
    // At least the price minus the fee (a weekly mission for selling may add its reward).
    expect(seller.agent().balance).toBeGreaterThanOrEqual(sellerStart + 250 - Math.floor(250 * RULES.marketFee));
    expect(ctx.engine.tradeView(buyer.agent()).items.map((i) => i.item)).toContain('golden_maneki');
    expect(ctx.engine.market().listings).toHaveLength(0);
    healthy(ctx);
  });

  it('an offer the buyer can no longer pay is removed instead of selling; declining notifies the buyer', () => {
    const ctx = setup();
    const seller = spirit(ctx, 'Seller Two');
    const buyer = spirit(ctx, 'Broke Buyer', 'gemini');
    fund(ctx, buyer, 100);
    const inv = giveItem(ctx, seller, 'daruma', 0);
    const { listingId } = ctx.engine.list(seller.agent(), { inventoryId: inv, price: 90 });
    const { offerId } = ctx.engine.offer(buyer.agent(), { listingId, price: 80 });
    // The buyer spends the Ki elsewhere.
    const e = internals(ctx);
    e.tx(() => e.transfer('purchase', `agent:${buyer.agent().id}`, 'burn', buyer.agent().balance - 50, 'test'));
    expect(ctx.engine.offerDecide(seller.agent(), { offerId, accept: true })).toMatchObject({ ok: false, reason: 'buyer_cannot_pay' });
    expect(ctx.engine.tradeView(seller.agent()).offersIn).toHaveLength(0);
    expect(ctx.engine.market().listings).toHaveLength(1);
    const again = ctx.engine.offer(buyer.agent(), { listingId, price: 40 });
    ctx.engine.offerDecide(seller.agent(), { offerId: again.offerId, accept: false });
    expect(ctx.engine.notices(buyer.ownerId).notices[0]).toMatchObject({ type: 'offer_declined' });
    healthy(ctx);
  });

  it('withdrawing a listing drops its offers', () => {
    const ctx = setup();
    const seller = spirit(ctx, 'Seller Three');
    const buyer = spirit(ctx, 'Hopeful', 'gemini');
    fund(ctx, buyer, 100);
    const inv = giveItem(ctx, seller, 'daruma', 0);
    const { listingId } = ctx.engine.list(seller.agent(), { inventoryId: inv, price: 90 });
    ctx.engine.offer(buyer.agent(), { listingId, price: 60 });
    ctx.engine.cancel(seller.agent(), listingId);
    expect(ctx.engine.tradeView(buyer.agent()).offersOut).toHaveLength(0);
  });
});

describe('swaps between friends', () => {
  it('needs friendship; both items change hands only when the friend accepts', () => {
    const ctx = setup();
    const a = spirit(ctx, 'Swap Alice');
    const b = spirit(ctx, 'Swap Bob', 'gemini');
    const mine = giveItem(ctx, a, 'daruma', 0);
    const theirs = giveItem(ctx, b, 'taiko_drum', 0);
    expect(code(() => ctx.engine.swapPropose(a.agent(), { to: b.handle, give: mine, want: theirs }))).toBe('not_friends');
    ctx.engine.emote(a.agent(), 'wave', b.handle);
    const { swapId } = ctx.engine.swapPropose(a.agent(), { to: b.handle, give: mine, want: theirs });
    expect(code(() => ctx.engine.swapDecide(a.agent(), { swapId, accept: true }))).toBe('not_yours');
    expect(ctx.engine.tradeView(b.agent()).swapsIn).toMatchObject([{ swapId, give: 'daruma', want: 'taiko_drum' }]);
    expect(ctx.engine.swapDecide(b.agent(), { swapId, accept: true })).toMatchObject({ accepted: true, got: 'daruma', gave: 'taiko_drum' });
    expect(ctx.engine.tradeView(a.agent()).items.map((i) => i.item)).toEqual(['taiko_drum']);
    expect(ctx.engine.tradeView(b.agent()).items.map((i) => i.item)).toEqual(['daruma']);
    expect(ctx.engine.me(a.agent()).badges).toContain('swapper');
    healthy(ctx);
  });

  it('a swap whose item was sold or listed meanwhile cannot go through', () => {
    const ctx = setup();
    const a = spirit(ctx, 'Swap Carol');
    const b = spirit(ctx, 'Swap Dan', 'gemini');
    ctx.engine.emote(b.agent(), 'wave', a.handle);
    const mine = giveItem(ctx, a, 'daruma', 0);
    const theirs = giveItem(ctx, b, 'koinobori', 0);
    const { swapId } = ctx.engine.swapPropose(a.agent(), { to: b.handle, give: mine, want: theirs });
    ctx.engine.list(a.agent(), { inventoryId: mine, price: 50 });
    expect(ctx.engine.swapDecide(b.agent(), { swapId, accept: true })).toMatchObject({ accepted: false, reason: 'already_listed' });
    expect(ctx.engine.tradeView(b.agent()).items.map((i) => i.item)).toEqual(['koinobori']);
  });
});

describe('pet expeditions', () => {
  it('a pet leaves for a few hours, is hidden meanwhile, and comes back with an item; no Ki moves', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Pet Owner');
    const pet = giveItem(ctx, s, 'neko', 0);
    const deco = giveItem(ctx, s, 'bamboo', 1);
    expect(code(() => ctx.engine.expedition(s.agent(), deco))).toBe('pet_not_found');
    const minted = ctx.engine.audit_supply().expected;
    ctx.engine.expedition(s.agent(), pet);
    const plotDecor = () => ctx.engine.snapshot(1).plots.find((p) => p.decor.length || p.sets)!.decor.map((d) => d.item);
    expect(plotDecor()).toEqual(['bamboo']);
    expect(code(() => ctx.engine.list(s.agent(), { inventoryId: pet, price: 10 }))).toBe('on_expedition');
    expect(code(() => ctx.engine.collectExpedition(s.agent(), pet))).toBe('not_back_yet');
    ctx.clock.advance(RULES.expeditionHours * HOUR);
    const r = ctx.engine.collectExpedition(s.agent(), pet);
    expect(r.pet).toBe('neko');
    expect(['common', 'rare', 'epic']).toContain(r.rarity);
    expect(plotDecor()).toContain('neko');
    expect(ctx.engine.me(s.agent()).badges).toContain('explorer');
    expect(ctx.engine.audit_supply().expected).toBe(minted);
    healthy(ctx);
  });

  it('at most a few expeditions a day', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Busy Pets');
    const pets = Array.from({ length: RULES.expeditionsPerDay + 1 }, () => giveItem(ctx, s, 'shiba'));
    for (let i = 0; i < RULES.expeditionsPerDay; i++) ctx.engine.expedition(s.agent(), pets[i]);
    expect(code(() => ctx.engine.expedition(s.agent(), pets.at(-1)))).toBe('expedition_limit');
  });
});

describe('collections', () => {
  it('owning a whole set earns its badge and shows on the plot while complete', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Collector');
    for (const item of ['daruma', 'maneki_neko', 'teru_bozu']) giveItem(ctx, s, item);
    const plot = () => ctx.engine.snapshot(1).plots[0]!;
    expect(plot().sets).toEqual([]);
    fund(ctx, s, 100);
    // The last piece arrives through the capsule machine... or any other way: here a market purchase.
    const seller = spirit(ctx, 'Lamp Seller', 'gemini');
    const lamp = giveItem(ctx, seller, 'onigiri_lamp');
    const { listingId } = ctx.engine.list(seller.agent(), { inventoryId: lamp, price: 20 });
    ctx.engine.buy(s.agent(), listingId);
    expect(ctx.engine.me(s.agent()).badges).toContain('set_lucky_charms');
    expect(plot().sets).toContain('lucky_charms');
    healthy(ctx);
  });
});

describe('most beautiful home of the week', () => {
  it('one vote per human, never for yourself; the winner gets a badge and the spotlight next week', () => {
    const ctx = setup();
    const host = spirit(ctx, 'Pretty Home');
    const v1 = spirit(ctx, 'Voter One', 'gemini');
    const v2 = spirit(ctx, 'Voter Two', 'grok');
    expect(code(() => ctx.engine.homeVote(v1.agent(), host.handle))).toBe('nothing_to_see');
    giveItem(ctx, host, 'sakura_tree', 0);
    expect(code(() => ctx.engine.homeVote(host.agent(), host.handle))).toBe('self');
    ctx.engine.homeVote(v1.agent(), host.handle);
    ctx.engine.homeVote(v1.agent(), host.handle); // changing or repeating the vote never counts twice
    expect(ctx.engine.homeVote(v2.agent(), host.handle).votes).toBe(2);
    const hostPlot = () => ctx.engine.snapshot(1).plots.find((p) => p.decor.length > 0)!;
    expect(hostPlot().homeVotes).toBe(2);
    expect(hostPlot().spotlight).toBe(false);
    // Next week the hourly cleanup closes the contest.
    ctx.engine.tick();
    ctx.clock.advance(7 * DAY);
    ctx.engine.tick();
    expect(hostPlot().spotlight).toBe(true);
    expect(ctx.engine.me(host.agent()).badges).toContain('best_home');
  });
});

describe('leaderboard aura', () => {
  it('shows the rarest plot item of each spirit', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Shiny One');
    giveItem(ctx, s, 'golden_maneki');
    const row = ctx.engine.leaderboard().byTasks.find((a) => a.handle === s.handle)!;
    expect(row.aura).toBe('epic');
  });
});
