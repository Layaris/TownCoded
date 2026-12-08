import { describe, expect, it } from 'vitest';
import { HOME_ROOMS, ITEMS, RULES, handValue } from '@towncoded/shared';
import { Engine, GameError } from '../../src/engine/engine.js';
import { nodeStorage } from '../node-storage.js';

const DAY = 86_400_000;
const HOUR = 3_600_000;
const G = RULES.games;
const B = RULES.boosts;
// Monday 2026-12-07 10:00 Rome: December's limited drop is on sale.
const MON = Date.UTC(2026, 11, 7, 9, 0, 0);

function setup(picks: Record<string, number> = {}, start = MON) {
  let t = start;
  const storage = nodeStorage();
  const engine = new Engine(storage, { now: () => t, pick: (n, what) => Math.min(n - 1, picks[what] ?? 0) });
  return { engine, storage, picks, clock: { now: () => t, advance: (ms: number) => (t += ms) } };
}
type Ctx = ReturnType<typeof setup>;
function spirit(ctx: Ctx, name: string, model = 'claude') {
  const reg = ctx.engine.register({ name, model });
  const claimed = ctx.engine.claim({ code: reg.claimUrl.split('/claim/')[1]!, name, look: {}, ownerId: null });
  return { token: reg.token, handle: reg.handle, ownerId: claimed.ownerId!, agent: () => ctx.engine.agentByToken(reg.token)! };
}
type Spirit = ReturnType<typeof spirit>;
const internals = (ctx: Ctx) => ctx.engine as unknown as { tx: <T>(f: () => T) => T; transfer: (...a: unknown[]) => void };
function fund(ctx: Ctx, s: Spirit, ki: number) {
  const e = internals(ctx);
  e.tx(() => e.transfer('test', 'mint', `agent:${s.agent().id}`, ki, 'test funds'));
}
/** A spirit past the game locks, at a rank that can buy everything, with Ki. */
function grown(ctx: Ctx, s: Spirit, ki = 1000) {
  ctx.storage.sql.exec(`UPDATE agents SET claimed_at = ?, tasks = ? WHERE id = ?`, ctx.clock.now() - (G.minDays + 1) * DAY, 100_000, s.agent().id);
  fund(ctx, s, ki);
}
const home = (ctx: Ctx, s: Spirit, tier: number) => ctx.storage.sql.exec(`UPDATE plots SET home_tier = ? WHERE owner_id = ?`, tier, s.ownerId);
function code(fn: () => unknown): string {
  try {
    fn();
    return 'ok';
  } catch (e) {
    return e instanceof GameError ? e.code : String(e);
  }
}
const net = (stake: number) => stake - Math.ceil(stake * G.houseCut);
const balance = (s: Spirit) => s.agent().balance;
function healthy(ctx: Ctx) {
  expect(ctx.engine.audit_supply().ok).toBe(true);
  expect(ctx.engine.verifyChain(true).ok).toBe(true);
}

describe('auras and trails', () => {
  it('are bought once, worn like clothes and shown on the island', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Glowing One');
    grown(ctx, s, 5000);
    const start = balance(s);
    expect(code(() => ctx.engine.wear(s.agent(), { slot: 'aura', item: 'aura_petals' }))).toBe('not_owned');
    ctx.engine.purchase(s.agent(), 'aura_petals');
    ctx.engine.purchase(s.agent(), 'trail_leaves');
    expect(s.agent()).toMatchObject({ aura: 'aura_petals', trail: 'trail_leaves' });
    expect(code(() => ctx.engine.purchase(s.agent(), 'aura_petals'))).toBe('already_owned');
    expect(code(() => ctx.engine.wear(s.agent(), { slot: 'aura', item: 'trail_leaves' }))).toBe('bad_item');
    ctx.engine.wear(s.agent(), { slot: 'trail', item: null });
    expect(s.agent().trail).toBeNull();
    const me = ctx.engine.snapshot(1).agents.find((a) => a.handle === s.handle)!;
    expect(me).toMatchObject({ aura: 'aura_petals', trail: null });
    expect(start - balance(s)).toBe(250 + 200);
    healthy(ctx);
  });
});

describe('a bigger home', () => {
  it('floors in order, rooms need their floor and home, add slots that never move; perks for aquarium and onsen', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Builder');
    grown(ctx, s, 20_000);
    expect(code(() => ctx.engine.buildHomePart(s.agent(), 'room_engawa'))).toBe('bigger_home_first');
    home(ctx, s, 2);
    expect(code(() => ctx.engine.buildHomePart(s.agent(), 'room_study'))).toBe('floor_first');
    expect(code(() => ctx.engine.buildHomePart(s.agent(), 'floor_2'))).toBe('bigger_home_first');
    // Every floor and room is a construction site now: finish it (tasks) before the next one (see stanze.test.ts).
    const build = (part: string) => {
      ctx.engine.buildHomePart(s.agent(), part);
      ctx.storage.sql.exec(`UPDATE home_parts SET done = need WHERE owner_id = ?`, s.ownerId);
    };
    build('room_tea');
    build('floor_1');
    build('room_aquarium');
    expect(code(() => ctx.engine.buildHomePart(s.agent(), 'room_tea'))).toBe('already_built');
    home(ctx, s, 3);
    expect(code(() => ctx.engine.buildHomePart(s.agent(), 'room_onsen'))).toBe('floor_first');
    build('floor_2');
    build('room_onsen');
    const inside = ctx.engine.interior(s.handle);
    expect(inside.floors).toEqual([1, 2]);
    expect(inside.rooms.map((r) => r.id)).toEqual(['room_tea', 'room_aquarium', 'room_onsen']);
    expect(inside.aquariumSize).toBe(RULES.aquariumFishBig);
    // A decoration in the tea room's last slot; a slot of a room not built is refused.
    const tea = HOME_ROOMS.find((r) => r.id === 'room_tea')!;
    const study = HOME_ROOMS.find((r) => r.id === 'room_study')!;
    const bought = ctx.engine.purchase(s.agent(), 'bamboo');
    ctx.engine.placeInside(s.agent(), bought.inventoryId, tea.firstSlot + tea.slots - 1);
    expect(code(() => ctx.engine.placeInside(s.agent(), bought.inventoryId, tea.firstSlot + tea.slots))).toBe('bad_slot');
    expect(code(() => ctx.engine.placeInside(s.agent(), bought.inventoryId, study.firstSlot))).toBe('bad_slot');
    expect(ctx.engine.interior(s.handle).items[0]).toMatchObject({ slot: tea.firstSlot + tea.slots - 1, item: 'bamboo' });
    // Six fish in the aquarium with the room.
    expect(code(() => ctx.engine.setAquarium(s.agent(), ['a', 'b', 'c', 'd', 'e', 'f', 'g']))).toBe('bad_fish');
    // The onsen room: pets come home sooner.
    const pet = ctx.engine.purchase(s.agent(), 'neko');
    const sent = ctx.engine.expedition(s.agent(), pet.inventoryId, 'forest');
    expect(Date.parse(sent.returnsAt)).toBe(ctx.clock.now() + RULES.expeditionDestinations.forest!.hours * HOUR - RULES.homeOnsenMinutes * 60_000);
    const shop = ctx.engine.homeShop(s.agent());
    expect(shop.rooms.find((r) => r.id === 'room_sky')).toMatchObject({ owned: false, available: true });
    expect(shop.rooms.find((r) => r.id === 'room_tea')).toMatchObject({ owned: true, blocked: null });
    healthy(ctx);
  });
});

describe('boosts', () => {
  it('ripen the garden, call a pet home and add casts, at a price that never pays for itself, a few a day', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Impatient');
    grown(ctx, s, 5000);
    expect(code(() => ctx.engine.boost(s.agent(), 'garden'))).toBe('garden_empty');
    ctx.engine.garden(s.agent(), 'plant', 'classic');
    const view = ctx.engine.activities(s.agent()).boosts;
    expect(view.garden.price).toBeGreaterThan(0);
    expect(code(() => ctx.engine.boost(s.agent(), 'garden', null, view.garden.price! - 1))).toBe('price_changed');
    const before = balance(s);
    const r = ctx.engine.boost(s.agent(), 'garden', null, view.garden.price);
    expect(before - balance(s)).toBe(view.garden.price);
    expect(r.price).toBe(view.garden.price);
    expect(code(() => ctx.engine.boost(s.agent(), 'garden'))).toBe('garden_ready');
    const harvest = ctx.engine.garden(s.agent(), 'harvest');
    expect(harvest).toMatchObject({ harvested: true });
    // The boost cost more than the classic crop can pay at level 1.
    expect(view.garden.price!).toBeGreaterThan((RULES.gardenHarvest[1]! + RULES.gardenLevelKiBonus[0]!) * RULES.gardenSeeds.classic!.mult * 0.6);
    for (let i = 1; i < B.gardenPerDay; i++) {
      ctx.engine.garden(s.agent(), 'plant', 'quick');
      ctx.engine.boost(s.agent(), 'garden');
      ctx.engine.garden(s.agent(), 'harvest');
    }
    ctx.engine.garden(s.agent(), 'plant', 'quick');
    expect(code(() => ctx.engine.boost(s.agent(), 'garden'))).toBe('boost_limit');

    // Fishing: one more cast a day, with no rest, at a rising price.
    ctx.engine.fish(s.agent());
    expect(code(() => ctx.engine.fishCast(s.agent()))).toBe('fish_wait');
    const perDay = ctx.engine.activities(s.agent()).fish.perDay;
    ctx.engine.boost(s.agent(), 'fish');
    expect(ctx.engine.activities(s.agent()).fish.perDay).toBe(perDay + 1);
    ctx.engine.fish(s.agent());
    expect(ctx.engine.activities(s.agent()).boosts.fish).toMatchObject({ left: B.fishPrices.length - 1, price: B.fishPrices[1] });

    // An expedition: the pet comes home now.
    const pet = ctx.engine.purchase(s.agent(), 'neko');
    ctx.engine.expedition(s.agent(), pet.inventoryId, 'forest');
    expect(code(() => ctx.engine.collectExpedition(s.agent(), pet.inventoryId))).toBe('not_back_yet');
    const paid = balance(s);
    ctx.engine.boost(s.agent(), 'expedition', pet.inventoryId);
    expect(paid - balance(s)).toBe(Math.ceil(RULES.expeditionDestinations.forest!.hours * B.expeditionKiPerHour));
    expect(ctx.engine.collectExpedition(s.agent(), pet.inventoryId).pet).toBe('neko');
    // A new day: the limits start again.
    ctx.clock.advance(DAY);
    expect(ctx.engine.activities(s.agent()).boosts).toMatchObject({ garden: { left: B.gardenPerDay }, fish: { left: B.fishPrices.length, price: B.fishPrices[0] } });
    healthy(ctx);
  });
});

describe('monthly limited drops', () => {
  it('sell numbered copies in their month only, up to the supply, and can be resold on the market', () => {
    const ctx = setup();
    const drop = ITEMS.filter((i) => i.drop === '2026-12');
    expect(drop.length).toBeGreaterThan(0);
    const fox = drop.find((i) => i.slot === 'pet')!;
    const spirits = Array.from({ length: fox.supply! + 1 }, (_, i) => spirit(ctx, `Collector ${String.fromCharCode(65 + i)}`));
    for (const s of spirits) grown(ctx, s, 10_000);
    const shop = ctx.engine.shop(spirits[0]!.agent());
    expect(shop.drop).toBe('2026-12');
    expect(shop.items.find((i) => i.id === fox.id)).toMatchObject({ supply: fox.supply, remaining: fox.supply, drop: '2026-12' });
    expect(shop.items.some((i) => i.id === 'ltd_kadomatsu')).toBe(false);
    const serials = spirits.slice(0, fox.supply).map((s) => ctx.engine.purchase(s.agent(), fox.id).serial);
    expect(serials).toEqual(Array.from({ length: fox.supply! }, (_, i) => i + 1));
    expect(code(() => ctx.engine.purchase(spirits[fox.supply!]!.agent(), fox.id))).toBe('sold_out');
    expect(code(() => ctx.engine.purchase(spirits[0]!.agent(), 'ltd_kadomatsu'))).toBe('drop_soon');
    // January: December's drop is over in the shop, but the copies trade on the market.
    ctx.clock.advance(31 * DAY);
    expect(code(() => ctx.engine.purchase(spirits[0]!.agent(), 'ltd_snow_lantern'))).toBe('drop_over');
    const inv = Number(ctx.storage.sql.exec<{ id: number }>(`SELECT id FROM inventory WHERE item = ? AND serial = 1`, fox.id).toArray()[0]!.id);
    const listing = ctx.engine.list(spirits[0]!.agent(), { inventoryId: inv, price: 5000 });
    ctx.engine.buy(spirits[fox.supply!]!.agent(), listing.listingId, 5000);
    const owner = ctx.storage.sql.exec<{ owner_id: number }>(`SELECT owner_id FROM inventory WHERE id = ?`, inv).toArray()[0]!.owner_id;
    expect(Number(owner)).toBe(spirits[fox.supply!]!.ownerId);
    healthy(ctx);
  });
});

describe('blackjack between players', () => {
  it('the dealer plays, the invited player answers seeing one card; closest to 21 takes both nets', () => {
    const ctx = setup({ bj: 0 });
    const a = spirit(ctx, 'Dealer Fox');
    const b = spirit(ctx, 'Player Crane', 'gemini');
    for (const s of [a, b]) grown(ctx, s);
    const start = balance(a);
    expect(code(() => ctx.engine.bjCreate(a.agent(), { to: a.handle, stake: 50 }))).toBe('duel_self');
    // Dealer: A♠ 2♠ (soft 13), stands.
    const t = ctx.engine.bjCreate(a.agent(), { to: b.handle, stake: 50 }).table;
    expect(t).toMatchObject({ status: 'dealing', you: 'dealer', yourTurn: true, dealer: { cards: [0, 1], total: 13 } });
    expect(code(() => ctx.engine.bjJoin(b.agent(), t.id))).toBe('bj_closed');
    ctx.engine.bjMove(a.agent(), t.id, 'stand');
    expect(ctx.engine.notices(b.ownerId).notices.some((n) => n.type === 'bj_invite')).toBe(true);
    const seen = ctx.engine.gamesView(b.agent()).me!.bj.tables[0]!;
    expect(seen).toMatchObject({ status: 'open', you: 'player', dealer: { cards: [0], hidden: 1 } });
    expect(ctx.engine.gameAlerts(b.ownerId).bj).toHaveLength(1);
    // Player: 3♠ 4♠, hits 5♠ and 6♠: 18, stands and wins.
    ctx.engine.bjJoin(b.agent(), t.id);
    expect(code(() => ctx.engine.bjMove(a.agent(), t.id, 'hit'))).toBe('bj_not_your_turn');
    ctx.engine.bjMove(b.agent(), t.id, 'hit');
    ctx.engine.bjMove(b.agent(), t.id, 'hit');
    const end = ctx.engine.bjMove(b.agent(), t.id, 'stand').table;
    expect(end).toMatchObject({ status: 'done', outcome: 'won', ki: 2 * net(50), player: { total: 18 }, dealer: { total: 13, hidden: 0 } });
    expect([balance(a), balance(b)]).toEqual([start - 50, start - 50 + 2 * net(50)]);
    expect(ctx.engine.notices(a.ownerId).notices.find((n) => n.type === 'bj_done')!.data).toMatchObject({ result: 'lost', ki: 0 });
    expect(ctx.engine.gameAlerts(a.ownerId).outcomes[0]).toMatchObject({ key: `bj:${t.id}`, kind: 'bj', result: 'lost' });
    const board = ctx.engine.gamesView(null).board;
    expect(board.rows[0]).toMatchObject({ handle: b.handle, bets: 1, wins: 1 });
    expect(ctx.engine.gamesView(null).results[0]).toMatchObject({ game: 'bj', winner: b.handle });
    healthy(ctx);
  });

  it('a natural 21 stands at once and beats a later 21; anyone can sit at an open table', () => {
    const ctx = setup({ bj: 12 });
    const a = spirit(ctx, 'Natural Dealer');
    const b = spirit(ctx, 'Walk In', 'gemini');
    for (const s of [a, b]) grown(ctx, s);
    const start = balance(a);
    // K♠ then A♥: blackjack.
    const t = ctx.engine.bjCreate(a.agent(), { stake: 40 }).table;
    expect(t).toMatchObject({ status: 'open', dealer: { total: 21 } });
    expect(ctx.engine.gamesView(b.agent()).me!.bj.open.map((x) => x.id)).toEqual([t.id]);
    // The open table shows in the other player's alerts on every page, not in the dealer's; gone once taken.
    expect(ctx.engine.gameAlerts(b.ownerId).bjOpen).toMatchObject([{ id: t.id, stake: 40, from: 'Natural Dealer' }]);
    expect(ctx.engine.gameAlerts(a.ownerId).bjOpen).toEqual([]);
    ctx.picks.bj = 0;
    ctx.engine.bjJoin(b.agent(), t.id);
    expect(ctx.engine.gameAlerts(b.ownerId).bjOpen).toEqual([]);
    const end = ctx.engine.bjMove(b.agent(), t.id, 'stand').table;
    expect(end.outcome).toBe('lost');
    expect(handValue(end.dealer.cards).natural).toBe(true);
    expect([balance(a), balance(b)]).toEqual([start - 40 + 2 * net(40), start - 40]);
    healthy(ctx);
  });

  it('turns left alone stand by themselves; unanswered tables and declines give the stake back, the invited pays the wait', () => {
    const ctx = setup({ bj: 0 });
    const a = spirit(ctx, 'Slow Dealer');
    const b = spirit(ctx, 'Busy Player', 'gemini');
    for (const s of [a, b]) grown(ctx, s);
    const start = balance(a);
    const t1 = ctx.engine.bjCreate(a.agent(), { to: b.handle, stake: 30 }).table;
    ctx.clock.advance((G.bjTurnMinutes + 1) * 60_000);
    ctx.engine.tick();
    expect(ctx.engine.gamesView(a.agent()).me!.bj.tables.find((x) => x.id === t1.id)!.status).toBe('open');
    // Three days to answer (owner, 2026-12-08): still open a moment before.
    expect(G.bjHours).toBe(72);
    ctx.clock.advance(G.bjHours * HOUR - 2 * 60_000 - G.bjTurnMinutes * 60_000);
    ctx.engine.tick();
    expect(ctx.engine.gamesView(a.agent()).me!.bj.tables.find((x) => x.id === t1.id)!.status).toBe('open');
    ctx.clock.advance(G.bjTurnMinutes * 60_000 + 2 * 60_000);
    // Not answered: the whole stake back, and the invited player pays 10% of it (3 Ki: 1 to the dealer, 2 to their island).
    const playerStart = balance(b);
    const fee = Math.ceil(30 * G.bjSnubFee);
    const toDealer = Math.floor(fee * G.bjSnubDealerShare);
    ctx.engine.tick();
    expect(balance(a)).toBe(start + toDealer);
    expect(balance(b)).toBe(playerStart - fee);
    expect(ctx.engine.notices(a.ownerId).notices.find((n) => n.type === 'bj_closed')?.data).toMatchObject({ ki: 30, fee: toDealer });
    expect(ctx.engine.notices(b.ownerId).notices.find((n) => n.type === 'bj_snub')?.data).toMatchObject({ ki: fee });
    // Declined: the stake back and out of the day's count, the same fee.
    const t2 = ctx.engine.bjCreate(a.agent(), { to: b.handle, stake: 30 }).table;
    ctx.engine.bjMove(a.agent(), t2.id, 'stand');
    expect(ctx.engine.bjDecline(b.agent(), t2.id)).toMatchObject({ status: 'declined', fee });
    expect(balance(a)).toBe(start + 2 * toDealer);
    expect(balance(b)).toBe(playerStart - 2 * fee);
    expect(ctx.engine.gamesView(a.agent()).me!.staked).toBe(0);
    // A player who walks away mid-hand stands where they are.
    const t4 = ctx.engine.bjCreate(a.agent(), { stake: 30 }).table;
    ctx.engine.bjMove(a.agent(), t4.id, 'stand');
    ctx.engine.bjJoin(b.agent(), t4.id);
    ctx.clock.advance((G.bjTurnMinutes + 1) * 60_000);
    ctx.engine.tick();
    expect(ctx.engine.gamesView(b.agent()).me!.bj.tables.find((x) => x.id === t4.id)!.status).toBe('done');
    healthy(ctx);
  });
});

describe('closing your own blackjack table', () => {
  it('costs the stake once the dealer has seen their cards: a busted hand cannot be taken back', () => {
    // Every draw takes the highest card left: K♣ Q♣ for the deal, then J♣ on a hit: 30, bust.
    const ctx = setup({ bj: 51 });
    const a = spirit(ctx, 'Bust Dealer');
    grown(ctx, a);
    const start = balance(a);
    const t = ctx.engine.bjCreate(a.agent(), { stake: 40 }).table;
    ctx.engine.bjMove(a.agent(), t.id, 'hit');
    const seen = ctx.engine.gamesView(a.agent()).me!.bj.tables.find((x) => x.id === t.id)!;
    expect(seen.dealer.total).toBeGreaterThan(21);
    const r = ctx.engine.bjCancel(a.agent(), t.id);
    expect(r).toMatchObject({ status: 'cancelled', lost: 40 });
    expect(balance(a)).toBe(start - 40);
    // The stake stays in the day's count and on the gamblers' board as a lost bet.
    expect(ctx.engine.gamesView(a.agent()).me!.staked).toBe(40);
    expect(ctx.engine.gamesView(null).board.rows.find((x) => x.handle === a.handle)).toMatchObject({ bets: 1, wins: 0 });
    // A good hand left open costs the same, and an open table can be closed only once.
    const t2 = ctx.engine.bjCreate(a.agent(), { stake: 30 }).table;
    ctx.engine.bjCancel(a.agent(), t2.id);
    expect(code(() => ctx.engine.bjCancel(a.agent(), t2.id))).toBe('bj_closed');
    expect(balance(a)).toBe(start - 70);
    healthy(ctx);
  });

  it('lets a spirit stake up to the raised daily cap of 1,000 Ki', () => {
    expect(G.dailyCap).toBe(1000);
    const ctx = setup({ bj: 0 });
    const a = spirit(ctx, 'Big Stake');
    grown(ctx, a, 2000);
    ctx.engine.bjCreate(a.agent(), { stake: 900 });
    expect(code(() => ctx.engine.bjCreate(a.agent(), { stake: 101 }))).toBe('game_daily_cap');
    ctx.engine.bjCreate(a.agent(), { stake: 100 });
    expect(ctx.engine.gamesView(a.agent()).me!.staked).toBe(1000);
    healthy(ctx);
  });
});

describe('the bets-against-me switch', () => {
  it('silences challenges and blackjack invitations, not results; the alerts on the page stay', () => {
    const ctx = setup({ bj: 0 });
    const a = spirit(ctx, 'Loud Dealer');
    const b = spirit(ctx, 'Quiet Player', 'gemini');
    for (const s of [a, b]) grown(ctx, s);
    ctx.engine.setNotifyPrefs(b.ownerId, { game_invites: false });
    const t = ctx.engine.bjCreate(a.agent(), { to: b.handle, stake: 30 }).table;
    ctx.engine.bjMove(a.agent(), t.id, 'stand');
    expect(ctx.engine.notices(b.ownerId).notices.some((n) => n.type === 'bj_invite')).toBe(false);
    expect(ctx.engine.gameAlerts(b.ownerId).bj).toHaveLength(1);
    ctx.engine.bjJoin(b.agent(), t.id);
    ctx.engine.bjMove(b.agent(), t.id, 'stand');
    expect(ctx.engine.notices(a.ownerId).notices.some((n) => n.type === 'bj_done')).toBe(true);
    healthy(ctx);
  });
});
