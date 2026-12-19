import { describe, expect, it } from 'vitest';
import { ITEM_BY_ID, RULES, STARTER_STEPS, dealPrice, weeklyDeals } from '@towncoded/shared';
import { Engine, GameError } from '../../src/engine/engine.js';
import { nodeStorage } from '../node-storage.js';

const DAY = 86_400_000;
const MIN = 60_000;
// Monday 2026-12-07 10:00 Rome, outside festivals.
const MON = Date.UTC(2026, 11, 7, 9, 0, 0);

function setup() {
  let t = MON;
  const storage = nodeStorage();
  const engine = new Engine(storage, { now: () => t });
  return { engine, storage, clock: { now: () => t, advance: (ms: number) => (t += ms), set: (ms: number) => (t = ms) } };
}
type Ctx = ReturnType<typeof setup>;

function spirit(ctx: Ctx, name: string, model = 'claude') {
  const reg = ctx.engine.register({ name, model });
  const c = ctx.engine.claim({ code: reg.claimUrl.split('/claim/')[1]!, name, look: {}, ownerId: null });
  return { token: reg.token, handle: reg.handle, ownerId: c.ownerId, session: c.session, agent: () => ctx.engine.agentByToken(reg.token)! };
}
type Spirit = ReturnType<typeof spirit>;
const fund = (ctx: Ctx, s: Spirit, ki: number) => {
  const e = ctx.engine as unknown as { tx: <T>(f: () => T) => T; transfer: (...a: unknown[]) => void };
  e.tx(() => e.transfer('test', 'mint', `agent:${s.agent().id}`, ki, 'test'));
};
function work(ctx: Ctx, s: Spirit, minutes: number) {
  ctx.engine.signal(s.agent(), { status: 'start', category: 'code' }, 'w');
  ctx.clock.advance(minutes * MIN);
  return ctx.engine.signal(s.agent(), { status: 'end' }, 'w');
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
const healthy = (ctx: Ctx) => {
  expect(ctx.engine.audit_supply().ok).toBe(true);
  expect(ctx.engine.verifyChain(true).ok).toBe(true);
};

describe('first-day path', () => {
  it('each step pays its small gift once, only when done, and all of them give a badge', () => {
    const ctx = setup();
    const s = spirit(ctx, 'New Leaf');
    const other = spirit(ctx, 'Old Friend', 'gemini');
    expect(ctx.engine.starter(s.agent()).steps.every((x) => !x.done)).toBe(true);
    expect(code(() => ctx.engine.starterClaim(s.agent(), 'first_task'))).toBe('starter_not_done');
    work(ctx, s, 5);
    const before = s.agent().balance;
    expect(ctx.engine.starterClaim(s.agent(), 'first_task')).toMatchObject({ ki: RULES.starterRewards.first_task });
    expect(s.agent().balance).toBe(before + RULES.starterRewards.first_task!);
    expect(code(() => ctx.engine.starterClaim(s.agent(), 'first_task'))).toBe('starter_claimed');
    expect(code(() => ctx.engine.starterClaim(s.agent(), 'nope'))).toBe('bad_step');
    // Do every other step.
    fund(ctx, s, 2000);
    ctx.engine.purchase(s.agent(), 'home_hut');
    ctx.engine.purchase(s.agent(), 'bamboo');
    ctx.engine.capsule(s.agent());
    ctx.engine.emote(s.agent(), 'wave', other.handle);
    const inv = Number(ctx.storage.sql.exec<{ id: number }>(`SELECT id FROM inventory WHERE owner_id = ? AND item = 'bamboo'`, s.ownerId).toArray()[0]!.id);
    ctx.engine.list(s.agent(), { inventoryId: inv, price: 40 });
    ctx.engine.createClan(s.agent(), { name: 'Leafers', tag: 'LEAF', color: '#3e63dd', emblem: 'moon' });
    // bamboo was placed when bought; the listing keeps it on the plot.
    for (const step of STARTER_STEPS.slice(1)) ctx.engine.starterClaim(s.agent(), step);
    expect(ctx.engine.me(s.agent()).badges).toContain('starter_done');
    healthy(ctx);
  });

  it('is closed to spirits older than the first days', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Veteran One');
    work(ctx, s, 5);
    ctx.clock.advance((RULES.starterDays + 1) * DAY);
    expect(ctx.engine.starter(s.agent()).open).toBe(false);
    expect(code(() => ctx.engine.starterClaim(s.agent(), 'first_task'))).toBe('starter_over');
  });
});

describe('mentor and apprentice', () => {
  it('a newcomer picks a veteran; both are rewarded once when it reaches the goal rank', () => {
    const ctx = setup();
    const vet = spirit(ctx, 'Wise Owl');
    const kid = spirit(ctx, 'Young Fox', 'gemini');
    expect(code(() => ctx.engine.mentorChoose(kid.agent(), vet.handle))).toBe('mentor_too_new');
    ctx.storage.sql.exec(`UPDATE agents SET tasks = 500 WHERE id = ?`, vet.agent().id);
    ctx.engine.mentorChoose(kid.agent(), vet.handle);
    expect(code(() => ctx.engine.mentorChoose(kid.agent(), vet.handle))).toBe('has_mentor');
    expect(ctx.engine.starter(vet.agent()).apprentices).toMatchObject([{ handle: kid.handle, done: false }]);
    const vetBefore = vet.agent().balance;
    // The apprentice works up to the goal rank (Deshi: 30 tasks).
    for (let i = 0; i < 40; i++) {
      work(ctx, kid, 3);
      ctx.clock.advance(MIN);
    }
    expect(ctx.engine.me(vet.agent()).badges).toContain('mentor');
    expect(ctx.engine.me(kid.agent()).badges).toContain('apprentice');
    expect(vet.agent().balance).toBe(vetBefore + RULES.mentorReward);
    expect(ctx.engine.starter(kid.agent()).mentor).toMatchObject({ handle: vet.handle, done: true });
    healthy(ctx);
  });
});

describe('guestbook stickers', () => {
  it('one fixed sticker per visitor and home a day, never on your own home, shown for a week', () => {
    const ctx = setup();
    const host = spirit(ctx, 'Host Home');
    const guest = spirit(ctx, 'Guest Visitor', 'gemini');
    expect(code(() => ctx.engine.guestbookSign(guest.agent(), host.handle, 'free text'))).toBe('bad_sticker');
    expect(code(() => ctx.engine.guestbookSign(host.agent(), host.handle, 'nya'))).toBe('self');
    ctx.engine.guestbookSign(guest.agent(), host.handle, 'nya');
    expect(code(() => ctx.engine.guestbookSign(guest.agent(), host.handle, 'yay'))).toBe('guestbook_today');
    expect(ctx.engine.guestbook(host.handle).stickers).toMatchObject([{ sticker: 'nya', from: { handle: guest.handle } }]);
    expect(ctx.engine.notices(host.ownerId).notices[0]).toMatchObject({ type: 'guestbook' });
    ctx.clock.advance((RULES.guestbookDays + 1) * DAY);
    expect(ctx.engine.guestbook(host.handle).stickers).toHaveLength(0);
  });
});

describe('weekly deals', () => {
  it('a few shop items are cheaper for everyone this week and change the next week', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Bargain Hunter');
    const shop = ctx.engine.shop(s.agent());
    expect(shop.deals.items).toHaveLength(RULES.weeklyDeals);
    const id = shop.deals.items[0]!;
    const item = shop.items.find((i) => i.id === id)!;
    expect(item.price).toBe(dealPrice(ITEM_BY_ID.get(id)!.price));
    expect(weeklyDeals(100)).not.toEqual(weeklyDeals(101));
    expect(weeklyDeals(100)).toEqual(weeklyDeals(100));
  });
});

describe('while you were away', () => {
  it('sums pay, other income, spending and tasks since the last visit', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Away Spirit');
    const since = ctx.clock.now();
    work(ctx, s, 10);
    const r = ctx.engine.awaySummary(s.agent(), since);
    expect(r.earned).toBe(10);
    expect(r.tasks).toBe(1);
    // Spending and income since the visit, but not before it.
    fund(ctx, s, 40);
    ctx.engine.purchase(s.agent(), 'bamboo');
    const later = ctx.engine.awaySummary(s.agent(), since);
    expect(later.received).toBe(40);
    expect(later.spent).toBeGreaterThan(0);
    expect(ctx.engine.awaySummary(s.agent(), ctx.clock.now() + 1)).toMatchObject({ earned: 0, received: 0, spent: 0 });
  });
});

describe('island cup', () => {
  it('shares a tie without multiplying the budget', () => {
    const ctx = setup();
    const all = Array.from({length: RULES.plotsPerIsland + 3}, (_, i) =>
      spirit(ctx, 'Tie Player ' + String.fromCharCode(65+i), ['claude','gemini','grok'][i%3]!));
    for (const s of all) work(ctx, s, 5);
    ctx.engine.tick();
    ctx.clock.advance(7 * DAY);
    ctx.engine.tick();
    expect(ctx.engine.islandCupView()).toMatchObject({winners: [1,2]});
    healthy(ctx);
  });

  it('keeps small balances intact and reports the end signal immediately', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Momo');
    work(ctx, s, 10);
    const key = ctx.engine.sessionInfo(s.ownerId).agents[0]!.keys[0]!;
    expect(key).toMatchObject({activeSince:null, signalAt:ctx.clock.now()});
    ctx.clock.set(ctx.engine.snapshot().tax.nextAt + MIN);
    expect(ctx.engine.tick().taxed).toBe(0);
    healthy(ctx);
  });

  it('the island whose residents worked most per resident last week gets the prize in its treasury', () => {
    const ctx = setup();
    // Two islands with three residents each: island 1 fills its plots first.
    const all = Array.from({ length: RULES.plotsPerIsland + 3 }, (_, i) => spirit(ctx, `Cup Player ${String.fromCharCode(65 + i)}`, ['claude', 'gemini', 'grok'][i % 3]!));
    const onIsland = (id: number) => all.filter((s) => ctx.engine.me(s.agent()).plot?.island === id);
    expect(onIsland(2).length).toBeGreaterThanOrEqual(RULES.islandCupMinResidents);
    for (const s of onIsland(2)) work(ctx, s, 30);
    ctx.engine.tick();
    ctx.clock.advance(7 * DAY);
    ctx.engine.tick();
    expect(ctx.engine.islandCupView()).toMatchObject({ winner: 2 });
    healthy(ctx);
  });
});

describe('daily audit and owner bans', () => {
  it('the daily self-check runs once a day and alerts admins only when something is off', () => {
    const ctx = setup();
    const admin = spirit(ctx, 'Keeper Owl');
    expect(ctx.engine.dailyAudit([admin.handle])).toEqual({ ran: true, ok: true });
    expect(ctx.engine.dailyAudit([admin.handle])).toEqual({ ran: false, ok: true });
    ctx.clock.advance(DAY);
    // Break the supply on purpose (a balance written without the ledger).
    ctx.storage.sql.exec(`UPDATE agents SET balance = balance + 5 WHERE id = ?`, admin.agent().id);
    expect(ctx.engine.dailyAudit([admin.handle])).toEqual({ ran: true, ok: false });
    expect(ctx.engine.notices(admin.ownerId).notices.some((n) => n.type === 'audit_alert')).toBe(true);
    expect(ctx.engine.auditLast()).toMatchObject({ supply: false });
  });

  it('a banned human loses web sessions and spirits; lifting the ban reopens only those spirits', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Bad Actor');
    expect(ctx.engine.ownerBySession(s.session)).toBe(s.ownerId);
    ctx.engine.banOwner(s.handle, true);
    expect(ctx.engine.ownerBySession(s.session)).toBeNull();
    // Its AIs are refused too.
    expect(ctx.engine.agentByToken(s.token)).toBeNull();
    ctx.engine.banOwner(s.handle, false);
    expect(ctx.storage.sql.exec<{ r: number }>(`SELECT revoked AS r FROM agents WHERE handle = ?`, s.handle).toArray()[0]!.r).toBe(0);
  });
});
