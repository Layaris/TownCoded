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

const internals = (ctx: Ctx) => ctx.engine as unknown as { tx: <T>(f: () => T) => T; transfer: (...a: unknown[]) => void };

function fund(ctx: Ctx, s: Spirit, ki: number) {
  const e = internals(ctx);
  e.tx(() => e.transfer('test', 'mint', `agent:${s.agent().id}`, ki, 'test funds'));
}
function giveItem(ctx: Ctx, s: Spirit, item: string, spot: number | null = null): number {
  ctx.storage.sql.exec(`INSERT INTO inventory (item, owner_id, spot, acquired_at) VALUES (?, ?, ?, ?)`, item, s.ownerId, spot, ctx.clock.now());
  return Number(ctx.storage.sql.exec<{ id: number }>(`SELECT MAX(id) AS id FROM inventory`).toArray()[0]!.id);
}
function insideOf(ctx: Ctx, inv: number): number | null {
  const r = ctx.storage.sql.exec<{ inside: number | null }>(`SELECT inside FROM inventory WHERE id = ?`, inv).toArray()[0]!;
  return r.inside == null ? null : Number(r.inside);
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

describe('items that change hands leave the old home', () => {
  it('a gift, a sale and a swap take the item out of the giver’s interior slot', () => {
    const ctx = setup();
    const a = spirit(ctx, 'Inside Giver');
    const b = spirit(ctx, 'Inside Taker', 'gemini');
    // b already has something in interior slot 0; a puts its items in slots 0 and 1.
    const theirs = giveItem(ctx, b, 'taiko_drum');
    ctx.engine.placeInside(b.agent(), theirs, 0);
    const gifted = giveItem(ctx, a, 'bamboo');
    const sold = giveItem(ctx, a, 'bonsai');
    ctx.engine.placeInside(a.agent(), gifted, 0);
    ctx.engine.placeInside(a.agent(), sold, 1);
    ctx.clock.advance(RULES.giftMinAgeDays * DAY + 1);

    ctx.engine.gift(a.agent(), { to: b.handle, inventory_id: gifted });
    expect(insideOf(ctx, gifted)).toBeNull();
    // b's own slot 0 is still b's taiko drum, alone.
    expect(ctx.engine.interior(b.handle).items).toEqual([expect.objectContaining({ slot: 0, item: 'taiko_drum' })]);

    const { listingId } = ctx.engine.list(a.agent(), { inventoryId: sold, price: 60 });
    fund(ctx, b, 200);
    ctx.engine.buy(b.agent(), listingId);
    expect(insideOf(ctx, sold)).toBeNull();

    const mine = giveItem(ctx, a, 'daruma');
    ctx.engine.placeInside(a.agent(), mine, 0);
    ctx.engine.placeInside(b.agent(), theirs, 1);
    ctx.engine.emote(a.agent(), 'wave', b.handle);
    const { swapId } = ctx.engine.swapPropose(a.agent(), { to: b.handle, give: mine, want: theirs });
    expect(ctx.engine.swapDecide(b.agent(), { swapId, accept: true })).toMatchObject({ accepted: true });
    expect(insideOf(ctx, mine)).toBeNull();
    expect(insideOf(ctx, theirs)).toBeNull();
    expect(ctx.engine.interior(a.handle).items).toEqual([]);
    healthy(ctx);
  });
});

describe('stale swaps', () => {
  it('accepting a swap that can no longer happen removes it instead of failing forever', () => {
    const ctx = setup();
    const a = spirit(ctx, 'Stale Swapper');
    const b = spirit(ctx, 'Stale Receiver', 'gemini');
    ctx.engine.emote(b.agent(), 'wave', a.handle);
    const mine = giveItem(ctx, a, 'daruma', 0);
    const theirs = giveItem(ctx, b, 'koinobori', 0);
    const { swapId } = ctx.engine.swapPropose(a.agent(), { to: b.handle, give: mine, want: theirs });
    ctx.engine.list(a.agent(), { inventoryId: mine, price: 50 });
    expect(ctx.engine.swapDecide(b.agent(), { swapId, accept: true })).toEqual({ ok: false, accepted: false, reason: 'already_listed' });
    expect(ctx.engine.tradeView(b.agent()).swapsIn).toEqual([]);
    expect(ctx.engine.tradeView(b.agent()).items.map((i) => i.item)).toEqual(['koinobori']);
  });
});

describe('acting from the website', () => {
  it('only through an active spirit: not a merged one, not one banned by an admin', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Web Actor');
    expect(ctx.engine.ownedAgentRow(s.ownerId, s.handle).handle).toBe(s.handle);
    // An old second spirit, merged into the main one, must not fish, garden or shop on its own again.
    const old = ctx.engine.register({ name: 'Old Spare', model: 'gemini' });
    ctx.storage.sql.exec(`UPDATE agents SET owner_id = ?, claim_hash = NULL, claimed_at = ? WHERE handle = ?`, s.ownerId, ctx.clock.now(), old.handle);
    ctx.engine.mergeSpirit(s.ownerId, old.handle, s.handle);
    expect(code(() => ctx.engine.ownedAgentRow(s.ownerId, old.handle))).toBe('revoked');
    ctx.engine.admin('revoke', s.handle);
    expect(code(() => ctx.engine.ownedAgentRow(s.ownerId, s.handle))).toBe('revoked');
    healthy(ctx);
  });
});

describe('forgotten unclaimed agents', () => {
  it('take their keys along, so a new agent that gets the same id does not inherit the old token', () => {
    const ctx = setup();
    spirit(ctx, 'Old Resident');
    const stray = ctx.engine.register({ name: 'Never Claimed', model: 'claude' });
    const strayId = ctx.engine.agentByToken(stray.token)!.id;
    ctx.clock.advance(8 * DAY);
    ctx.engine.tick();
    expect(ctx.engine.agentByToken(stray.token)).toBeNull();
    expect(ctx.storage.sql.exec(`SELECT 1 FROM agent_keys WHERE agent_id = ?`, strayId).toArray()).toHaveLength(0);
    // SQLite hands the freed id to the next agent.
    const fresh = ctx.engine.register({ name: 'Brand New', model: 'gemini' });
    expect(ctx.engine.agentByToken(fresh.token)!.id).toBe(strayId);
    expect(ctx.engine.agentByToken(stray.token)).toBeNull();
  });

  it('keys left behind by older versions are removed once at start-up', () => {
    const ctx = setup();
    spirit(ctx, 'Keeper');
    ctx.storage.sql.exec(`INSERT INTO agent_keys (agent_id, token_hash, hint, model, created_at) VALUES (999, 'orphan', 'xxxx', 'claude', 0)`);
    ctx.storage.sql.exec(`DELETE FROM meta WHERE key = 'orphan_keys_v1'`);
    new Engine(ctx.storage, { now: ctx.clock.now });
    expect(ctx.storage.sql.exec(`SELECT 1 FROM agent_keys WHERE agent_id = 999`).toArray()).toHaveLength(0);
    expect(ctx.storage.sql.exec(`SELECT COUNT(*) AS n FROM agent_keys`).toArray()[0]!.n).toBe(1);
    healthy(ctx);
  });
});

describe('economy freeze', () => {
  it('also pauses fortunes, donations and new clans (they move Ki)', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Frozen Spirit');
    fund(ctx, s, 500);
    ctx.engine.admin('freeze', 1);
    expect(code(() => ctx.engine.omikuji(s.agent()))).toBe('economy_frozen');
    expect(code(() => ctx.engine.contribute(s.agent(), 10))).toBe('economy_frozen');
    expect(code(() => ctx.engine.createClan(s.agent(), { name: 'Ice Clan', tag: 'ICE', color: null, emblem: null }))).toBe('economy_frozen');
    ctx.engine.admin('freeze', 0);
    expect(code(() => ctx.engine.omikuji(s.agent()))).toBe('ok');
    healthy(ctx);
  });
});

describe('merged spirits stay hidden', () => {
  it('not on the boards, not in the household, and a clan request from one is dropped', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Main Spirit');
    const leader = spirit(ctx, 'Clan Leader', 'gemini');
    fund(ctx, leader, RULES.clanCreateCost);
    ctx.engine.createClan(leader.agent(), { name: 'Quiet Clan', tag: 'QC', color: null, emblem: null, open: false });
    const old = ctx.engine.register({ name: 'Old Twin', model: 'gemini' });
    ctx.storage.sql.exec(`UPDATE agents SET owner_id = ?, claim_hash = NULL, claimed_at = ? WHERE handle = ?`, s.ownerId, ctx.clock.now(), old.handle);
    const twin = ctx.engine.agentByToken(old.token)!;
    expect(ctx.engine.joinClan(twin, 'QC')).toMatchObject({ requested: true });
    ctx.engine.mergeSpirit(s.ownerId, old.handle, s.handle);
    const board = ctx.engine.leaderboard();
    expect(board.byTasks.map((a) => a.handle)).not.toContain(old.handle);
    expect(board.byKi.map((a) => a.handle)).not.toContain(old.handle);
    expect(ctx.engine.profile(s.handle).household).toEqual([]);
    // The merge took the request away; one left over from before is refused and removed.
    expect(ctx.engine.clanRequests(leader.agent()).requests).toEqual([]);
    ctx.storage.sql.exec(`INSERT INTO clan_requests (clan_id, agent_id, at) SELECT id, ?, 0 FROM clans WHERE tag = 'QC'`, twin.id);
    expect(ctx.engine.clanDecide(leader.agent(), { handle: old.handle, accept: true })).toEqual({ accepted: false, reason: 'spirit_gone' });
    expect(ctx.engine.clan('QC').members.map((m) => m.handle)).toEqual([leader.handle]);
    healthy(ctx);
  });
});
