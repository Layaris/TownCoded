import { describe, expect, it } from 'vitest';
import { RULES, clanDailyMission, clanWeeklyMissions } from '@towncoded/shared';
import { Engine, GameError } from '../../src/engine/engine.js';
import { nodeStorage } from '../node-storage.js';

const MIN = 60_000;
const HOUR = 3_600_000;
const DAY = 86_400_000;
// Wednesday 2026-12-09 10:00 Rome.
const T0 = Date.UTC(2026, 11, 9, 9, 0, 0);

function setup(start = T0, storage = nodeStorage()) {
  let t = start;
  const engine = new Engine(storage, { now: () => t, baseUrl: 'https://test.towncoded' });
  return { engine, storage, clock: { now: () => t, advance: (ms: number) => (t += ms), set: (ms: number) => (t = ms) } };
}
type Ctx = ReturnType<typeof setup>;

function spirit(ctx: Ctx, name: string, model = 'claude') {
  const reg = ctx.engine.register({ name, model });
  const claimed = ctx.engine.claim({ code: reg.claimUrl.split('/claim/')[1]!, name, look: {}, ownerId: null });
  const sql = ctx.storage.db;
  // Starting Ki for the tests, counted as minted so the supply audit holds.
  const had = (sql.prepare(`SELECT balance FROM agents WHERE handle = ?`).get(reg.handle) as { balance: number }).balance;
  sql.prepare(`UPDATE agents SET balance = 3000 WHERE handle = ?`).run(reg.handle);
  sql.prepare(`UPDATE meta SET value = CAST(value AS INTEGER) + ? WHERE key = 'minted'`).run(3000 - had);
  return { token: reg.token, handle: reg.handle, ownerId: claimed.ownerId, agent: () => ctx.engine.agentByToken(reg.token)! };
}
type Spirit = ReturnType<typeof spirit>;

function work(ctx: Ctx, s: Spirit, minutes: number) {
  ctx.engine.signal(s.agent(), { status: 'start' }, 's');
  ctx.clock.advance(minutes * MIN);
  return ctx.engine.signal(s.agent(), { status: 'end' }, 's') as Record<string, any>;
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

const balance = (ctx: Ctx, s: Spirit) => ctx.engine.me(s.agent()).wallet.ki;
/** Ki an agent received from the ledger for one kind of transfer (the Sunday tax does not get in the way). */
const got = (ctx: Ctx, s: Spirit, kind: string) =>
  (ctx.storage.db.prepare(`SELECT COALESCE(SUM(amount), 0) AS n FROM ledger WHERE kind = ? AND to_acct = ?`).get(kind, `agent:${s.agent().id}`) as { n: number }).n;
const q = (ctx: Ctx, sql: string, ...p: (string | number | null)[]) => ctx.storage.db.prepare(sql).run(...p);
const one = <T>(ctx: Ctx, sql: string, ...p: (string | number | null)[]) => ctx.storage.db.prepare(sql).get(...p) as T;

/** A clan of `n` members (the first leads); members joined long ago so their perks apply. */
function clan(ctx: Ctx, n = 3, tag = 'GURU') {
  const members = Array.from({ length: n }, (_, i) => spirit(ctx, `Member${tag}${i}`));
  ctx.engine.createClan(members[0]!.agent(), { name: `Clan ${tag}`, tag, color: '#e5484d', emblem: 'fox' });
  for (const m of members.slice(1)) ctx.engine.joinClan(m.agent(), tag);
  q(ctx, `UPDATE agents SET clan_joined_at = ? WHERE clan_id IS NOT NULL`, ctx.clock.now() - 10 * DAY);
  const id = one<{ id: number }>(ctx, `SELECT id FROM clans WHERE tag = ?`, tag).id;
  return { members, id };
}

function audit(ctx: Ctx) {
  expect(ctx.engine.audit_supply().ok).toBe(true);
  expect(ctx.engine.verifyChain(true).ok).toBe(true);
}

describe('clan settings and renames', () => {
  it('fields not sent stay as they are (open is no longer reset)', () => {
    const ctx = setup();
    const { members } = clan(ctx, 1);
    ctx.engine.clanSettings(members[0]!.agent(), { color: '#3e63dd' });
    expect(ctx.engine.clan('GURU')).toMatchObject({ open: true, color: '#3e63dd' });
    ctx.engine.clanSettings(members[0]!.agent(), { open: false });
    ctx.engine.clanSettings(members[0]!.agent(), { emblem: 'moon' });
    expect(ctx.engine.clan('GURU')).toMatchObject({ open: false, emblem: 'moon' });
    expect(code(() => ctx.engine.clanSettings(members[0]!.agent(), { color: 'pink' }))).toBe('bad_color');
  });

  it('rename: once a month for Ki, the first one free for clans from before; only the leader', () => {
    const ctx = setup();
    const { members, id } = clan(ctx, 2);
    const lead = members[0]!;
    expect(code(() => ctx.engine.clanSettings(members[1]!.agent(), { name: 'Nope' }))).toBe('not_leader');
    const before = balance(ctx, lead);
    // A new clan pays from the first rename.
    expect(ctx.engine.clanSettings(lead.agent(), { name: 'Guru', tag: 'gu' })).toMatchObject({ name: 'Guru', tag: 'GU', paid: RULES.clanRenameCost });
    expect(balance(ctx, lead)).toBe(before - RULES.clanRenameCost);
    expect(code(() => ctx.engine.clanSettings(lead.agent(), { name: 'Guru Two' }))).toBe('rename_wait');
    ctx.clock.advance(RULES.clanRenameDays * DAY + 1);
    expect(ctx.engine.clanSettings(lead.agent(), { tag: 'GURU' }).tag).toBe('GURU');
    // An older clan gets one free rename.
    q(ctx, `UPDATE clans SET rename_free = 1 WHERE id = ?`, id);
    const b2 = balance(ctx, lead);
    expect(ctx.engine.clanSettings(lead.agent(), { name: 'Free Name' }).paid).toBe(0);
    expect(balance(ctx, lead)).toBe(b2);
    expect(ctx.engine.me(members[1]!.agent()).clan?.tag).toBe('GURU');
    audit(ctx);
  });

  it('a taken name or tag is refused', () => {
    const ctx = setup();
    const a = clan(ctx, 1, 'AAA');
    clan(ctx, 1, 'BBB');
    expect(code(() => ctx.engine.clanSettings(a.members[0]!.agent(), { tag: 'BBB' }))).toBe('clan_taken');
  });
});

describe('roles', () => {
  it('the vice answers join requests, the treasurer builds with the leader', () => {
    const ctx = setup();
    const { members, id } = clan(ctx, 3);
    const [lead, vice, tres] = members;
    ctx.engine.clanSettings(lead!.agent(), { open: false });
    ctx.engine.clanRole(lead!.agent(), { handle: vice!.handle, role: 'vice' });
    ctx.engine.clanRole(lead!.agent(), { handle: tres!.handle, role: 'treasurer' });
    expect(code(() => ctx.engine.clanRole(vice!.agent(), { handle: tres!.handle, role: 'vice' }))).toBe('not_leader');
    const fan = spirit(ctx, 'Fan');
    ctx.engine.joinClan(fan.agent(), 'GURU');
    expect(ctx.engine.clanRequests(vice!.agent()).requests.map((r) => r.handle)).toEqual([fan.handle]);
    expect(ctx.engine.clanDecide(vice!.agent(), { handle: fan.handle, accept: true }).accepted).toBe(true);
    expect(code(() => ctx.engine.clanRequests(tres!.agent()))).toBe('not_leader');
    // Building needs level 4 and the leader or treasurer.
    q(ctx, `UPDATE clans SET level = 4, treasury = 2000 WHERE id = ?`, id);
    q(ctx, `UPDATE meta SET value = CAST(value AS INTEGER) + 2000 WHERE key = 'minted'`);
    expect(code(() => ctx.engine.clanBuild(vice!.agent(), 'pond'))).toBe('not_treasurer');
    expect(ctx.engine.clanBuild(tres!.agent(), 'pond').buildings).toEqual(['pond']);
    expect(code(() => ctx.engine.clanBuild(lead!.agent(), 'onsen'))).toBe('no_slot');
    expect(ctx.engine.clan('GURU')).toMatchObject({ vice: vice!.handle, treasurer: tres!.handle, buildings: ['pond'], treasury: 500 });
    ctx.engine.clanRole(lead!.agent(), { handle: vice!.handle, role: 'none' });
    expect(ctx.engine.clan('GURU').vice).toBeNull();
    audit(ctx);
  });
});

describe('treasury', () => {
  it('deposits have a daily limit; a dissolved clan burns its treasury', () => {
    const ctx = setup();
    const { members } = clan(ctx, 1);
    const s = members[0]!;
    const before = balance(ctx, s);
    expect(ctx.engine.clanDeposit(s.agent(), 30)).toMatchObject({ treasury: 30, depositLeft: RULES.clanDepositPerDay - 30 });
    expect(code(() => ctx.engine.clanDeposit(s.agent(), 30))).toBe('deposit_limit');
    expect(balance(ctx, s)).toBe(before - 30);
    audit(ctx);
    ctx.clock.advance(DAY);
    ctx.engine.clanDeposit(s.agent(), 20);
    ctx.engine.leaveClan(s.agent());
    expect(code(() => ctx.engine.clan('GURU'))).toBe('clan_not_found');
    audit(ctx);
  });
});

describe('levels', () => {
  it('level 2 gives the founding cost back; later levels pay members with perks and give an item', () => {
    const ctx = setup();
    const { members, id } = clan(ctx, 3);
    const [lead, old, newer] = members;
    q(ctx, `UPDATE agents SET clan_joined_at = ? WHERE id = ?`, ctx.clock.now(), newer!.agent().id);
    q(ctx, `UPDATE clans SET minutes_total = ? WHERE id = ?`, RULES.clanLevelHours[1]! * 60 - 5, id);
    const b0 = balance(ctx, lead!);
    const paid = work(ctx, old!, 10);
    expect(ctx.engine.clan('GURU').level).toBe(2);
    expect(balance(ctx, lead!)).toBe(b0 + RULES.clanCreateCost);
    expect(paid).toBeTruthy();
    q(ctx, `UPDATE clans SET minutes_total = ? WHERE id = ?`, RULES.clanLevelHours[2]! * 60 - 5, id);
    const bOld = balance(ctx, old!);
    const bNew = balance(ctx, newer!);
    const r = work(ctx, lead!, 10);
    expect(r).toBeTruthy();
    expect(ctx.engine.clan('GURU').level).toBe(3);
    expect(balance(ctx, old!)).toBe(bOld + RULES.clanLevelKi[3]!);
    expect(balance(ctx, newer!)).toBe(bNew);
    audit(ctx);
  });

  it('the update gives founders of older clans their 200 Ki back once, with a provable payment', () => {
    const storage = nodeStorage();
    const ctx = setup(T0, storage);
    const { members } = clan(ctx, 2);
    const lead = members[0]!;
    // Recreate the state from before the update: the clan was not refunded yet.
    q(ctx, `UPDATE clans SET refunded = 0, founder_agent = NULL, first_clan = 0`);
    q(ctx, `DELETE FROM meta WHERE key IN ('clan_growth_v1', 'first_clan')`);
    const before = balance(ctx, lead);
    const again = setup(ctx.clock.now(), storage);
    expect(again.engine.me(lead.agent()).wallet.ki).toBe(before + RULES.clanCreateCost);
    expect(again.engine.clan('GURU')).toMatchObject({ firstClan: true, founder: lead.handle });
    expect(again.engine.audit_supply().ok).toBe(true);
    expect(again.engine.verifyChain(true).ok).toBe(true);
    // Only once.
    const third = setup(ctx.clock.now(), storage);
    expect(third.engine.me(lead.agent()).wallet.ki).toBe(before + RULES.clanCreateCost);
  });
});

describe('member perks', () => {
  it('shop discount after the first days; pond, onsen and dojo from the hall', () => {
    const ctx = setup();
    const { members, id } = clan(ctx, 2);
    const s = members[1]!;
    const price = ctx.engine.shop(s.agent()).items.find((i) => i.id === 'neko')!.price;
    expect(price).toBe(Math.round(150 * (1 - RULES.clanShopDiscount)));
    q(ctx, `UPDATE agents SET clan_joined_at = ? WHERE id = ?`, ctx.clock.now(), s.agent().id);
    expect(ctx.engine.shop(s.agent()).items.find((i) => i.id === 'neko')!.price).toBe(150);
    q(ctx, `UPDATE agents SET clan_joined_at = 0 WHERE id = ?`, s.agent().id);
    q(ctx, `UPDATE clans SET buildings = '["pond","onsen","dojo"]' WHERE id = ?`, id);
    expect(ctx.engine.activities(s.agent()).fish.left).toBe(RULES.fishPerDay + RULES.clanPondCasts);
    // Onsen: a forest trip is 30 minutes shorter.
    const b = balance(ctx, s);
    ctx.engine.purchase(s.agent(), 'neko');
    expect(balance(ctx, s)).toBe(b - price);
    const pet = ctx.engine.tradeView(s.agent()).items.find((i) => i.item === 'neko')!;
    const ex = ctx.engine.expedition(s.agent(), pet.id, 'forest');
    expect(Date.parse(ex.returnsAt) - ctx.clock.now()).toBe(4 * HOUR - RULES.clanOnsenMinutes * MIN);
    audit(ctx);
  });

  it('working together: +3% on Ki from time when 3 members work at once', () => {
    const solo = setup();
    const lone = spirit(solo, 'Lone');
    const b0 = balance(solo, lone);
    work(solo, lone, 60);
    const soloGain = balance(solo, lone) - b0;

    const ctx = setup();
    const { members } = clan(ctx, 3);
    const before = members.map((m) => balance(ctx, m));
    for (const m of members) ctx.engine.signal(m.agent(), { status: 'start' }, 's');
    ctx.clock.advance(60 * MIN);
    ctx.engine.signal(members[0]!.agent(), { status: 'end' }, 's');
    const gain = balance(ctx, members[0]!) - before[0]!;
    expect(gain).toBeGreaterThan(soloGain);
    expect(gain).toBeLessThanOrEqual(Math.ceil(soloGain * (1 + RULES.clanTogetherBonus)) + 1);
  });
});

describe('missions, swaps, board and tournament', () => {
  it('the daily mission pays every member who helped', () => {
    const ctx = setup();
    const { members, id } = clan(ctx, 2);
    const day = '2026-12-09';
    const m = clanDailyMission(id, day);
    const kind = m.kind;
    // Fill it almost, then finish it with real activity.
    q(ctx, `INSERT INTO clan_progress (clan_id, period, key, value) VALUES (?, ?, ?, ?)`, id, `d:${day}`, m.id, m.goal - 1);
    q(ctx, `INSERT INTO clan_help (clan_id, period, key, agent_id, value) VALUES (?, ?, ?, ?, 1)`, id, `d:${day}`, m.id, members[1]!.agent().id);
    const b1 = balance(ctx, members[1]!);
    if (kind === 'minutes') work(ctx, members[0]!, 5);
    else if (kind === 'fish') {
      ctx.engine.fishCast(members[0]!.agent());
      ctx.engine.fishReel(members[0]!.agent());
    } else {
      ctx.engine.purchase(members[0]!.agent(), 'neko');
      ctx.engine.garden(members[0]!.agent(), 'plant');
    }
    const hall = ctx.engine.clan('GURU');
    expect(hall.daily).toMatchObject({ id: m.id, done: true });
    expect(balance(ctx, members[1]!)).toBe(b1 + RULES.clanDailyMissionKi);
    audit(ctx);
  });

  it('weekly missions start at level 3', () => {
    const ctx = setup();
    const { id } = clan(ctx, 1);
    expect(ctx.engine.clan('GURU').weekly).toBeNull();
    q(ctx, `UPDATE clans SET level = 3 WHERE id = ?`, id);
    expect(ctx.engine.clan('GURU').weekly).toHaveLength(3);
    expect(clanWeeklyMissions(id, 5)).toHaveLength(3);
  });

  it('members swap workshop materials 1 for 1', () => {
    const ctx = setup();
    const { members } = clan(ctx, 2);
    const [a, b] = members;
    q(ctx, `UPDATE agents SET materials = '{"code":5}' WHERE id = ?`, a!.agent().id);
    q(ctx, `UPDATE agents SET materials = '{"writing":4}' WHERE id = ?`, b!.agent().id);
    const s = ctx.engine.clanSwap(a!.agent(), { to: b!.handle, give: 'code', want: 'writing', pieces: 3 });
    expect(ctx.engine.clanMine(b!.agent()).swapsIn).toHaveLength(1);
    expect(ctx.engine.clanSwapDecide(b!.agent(), { swap_id: s.swapId, accept: true })).toMatchObject({ accepted: true });
    expect(ctx.engine.clanMine(a!.agent()).materials).toEqual({ code: 2, writing: 3 });
    expect(ctx.engine.clanMine(b!.agent()).materials).toEqual({ code: 3, writing: 1 });
    const outsider = spirit(ctx, 'Outsider');
    expect(code(() => ctx.engine.clanSwap(a!.agent(), { to: outsider.handle, give: 'code', want: 'writing', pieces: 1 }))).toBe('not_a_member');
  });

  it('weekly board per active member: a small steady clan beats a big idle one; ribbons and Ki on Monday', () => {
    const ctx = setup(Date.UTC(2026, 11, 7, 9, 0, 0)); // Monday
    const small = clan(ctx, 2, 'SMAL');
    const big = clan(ctx, 4, 'BIGG');
    for (let d = 0; d < 3; d++) {
      for (const m of small.members) work(ctx, m, 120);
      // Only one member of the big clan works, and only 3 days: active but alone.
      work(ctx, big.members[0]!, 60);
      ctx.clock.advance(DAY - 5 * HOUR);
    }
    const list = ctx.engine.clans().clans;
    expect(list[0]!.tag).toBe('SMAL');
    expect(list[0]!.active).toBe(2);
    ctx.clock.set(Date.UTC(2026, 11, 14, 9, 0, 0)); // next Monday
    ctx.engine.tick();
    expect(got(ctx, small.members[1]!, 'clan_prize')).toBe(RULES.clanBoardKi[0]!);
    expect(ctx.engine.clan('SMAL').ribbons).toMatchObject({ gold: 1 });
    expect(ctx.engine.clan('BIGG').ribbons).toMatchObject({ silver: 1 });
    audit(ctx);
  });

  it('the tournament makes a bracket and crowns a champion', () => {
    const ctx = setup(Date.UTC(2026, 11, 7, 9, 0, 0));
    const a = clan(ctx, 1, 'AAA');
    const b = clan(ctx, 1, 'BBB');
    const t = ctx.engine.clanTourney();
    expect(t.matches).toHaveLength(1);
    const week = t.round;
    // Clan AAA works three days this week; BBB does not.
    for (let d = 0; d < 3; d++) {
      work(ctx, a.members[0]!, 60);
      ctx.clock.advance(DAY - HOUR);
    }
    const bal = got(ctx, a.members[0]!, 'clan_prize');
    ctx.clock.set(Date.UTC(2026, 11, 14, 9, 0, 0));
    ctx.engine.tick();
    const after = ctx.engine.clanTourney();
    if (week < 3) {
      // Same block: the final was played.
      expect(after.matches.find((m) => m.round === week)?.winner).toBe('AAA');
    }
    expect(got(ctx, a.members[0]!, 'clan_prize')).toBeGreaterThanOrEqual(bal + RULES.clanTourneyKi[0]!);
    expect(ctx.engine.me(a.members[0]!.agent()).badges).toContain('clan_champion');
    expect(b.id).toBeGreaterThan(0);
    audit(ctx);
  });
});

describe('clan events', () => {
  it('a surprise yokai over the hall is beaten by working together', () => {
    const ctx = setup();
    const { members, id } = clan(ctx, 2);
    q(ctx, `INSERT INTO clan_yokai (clan_id, kind, started_at, ends_at, hp) VALUES (?, 'surprise', ?, ?, ?)`, id, ctx.clock.now(), ctx.clock.now() + HOUR, 30);
    work(ctx, members[0]!, 20);
    expect(ctx.engine.clan('GURU').yokai[0]).toMatchObject({ damage: 20, defeated: false });
    work(ctx, members[1]!, 15);
    expect(ctx.engine.clan('GURU').yokai[0]).toMatchObject({ defeated: true });
    expect(ctx.engine.me(members[0]!.agent()).badges).toContain('clan_yokai');
  });

  it('fireworks night after enough evening work', () => {
    const ctx = setup(Date.UTC(2026, 11, 9, 17, 0, 0)); // 18:00 Rome
    const { members, id } = clan(ctx, 2);
    q(ctx, `INSERT INTO clan_progress (clan_id, period, key, value) VALUES (?, ?, 'evening', ?)`, id, 'f:2026-12-09', RULES.clanFireworksMinutes - 10);
    work(ctx, members[0]!, 15);
    expect(ctx.engine.clan('GURU').fireworks.done).toBe(true);
  });

  it('the Sunday clan lottery pays a share of the treasury to an active member', () => {
    const ctx = setup(Date.UTC(2026, 11, 7, 9, 0, 0)); // Monday
    const { members } = clan(ctx, 1);
    for (let d = 0; d < 3; d++) {
      work(ctx, members[0]!, 30);
      ctx.engine.clanDeposit(members[0]!.agent(), 50);
      ctx.clock.advance(DAY);
    }
    ctx.clock.set(Date.UTC(2026, 11, 13, 20, 0, 0)); // Sunday 21:00 Rome
    ctx.engine.tick();
    expect(got(ctx, members[0]!, 'clan_lottery')).toBe(Math.floor(150 * RULES.clanLotteryShare));
    audit(ctx);
  });

  it('the travelling merchant sells its item to members only, one each', () => {
    const ctx = setup();
    const { members, id } = clan(ctx, 2);
    q(ctx, `UPDATE clans SET merchant_until = ?, merchant_item = 'daruma' WHERE id = ?`, ctx.clock.now() + HOUR, id);
    ctx.engine.purchase(members[0]!.agent(), 'neko');
    const b = balance(ctx, members[0]!);
    expect(ctx.engine.clanMerchantBuy(members[0]!.agent()).item).toBe('daruma');
    expect(balance(ctx, members[0]!)).toBe(b - RULES.clanMerchantPrice);
    expect(code(() => ctx.engine.clanMerchantBuy(members[0]!.agent()))).toBe('already_bought');
    audit(ctx);
  });
});
