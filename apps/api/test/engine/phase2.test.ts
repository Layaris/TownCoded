import { describe, expect, it } from 'vitest';
import { CAPSULE_ODDS, EXPANSIONS, ITEM_BY_ID, RULES, festivalAt, isReleased } from '@towncoded/shared';
import { Engine, GameError, rollRarity } from '../../src/engine/engine.js';
import { nodeStorage } from '../node-storage.js';

const MIN = 60_000;
const DAY = 86_400_000;
// Wednesday 2026-12-09 10:00 Rome: inside season 1 but after its opening matsuri (Dec 1-3).
const T0 = Date.UTC(2026, 11, 9, 9, 0, 0);
// Saturday 2026-12-12 20:30 Rome: Yomise night market.
const SAT_NIGHT = Date.UTC(2026, 11, 12, 19, 30, 0);

function setup(start = T0) {
  let t = start;
  const storage = nodeStorage();
  const engine = new Engine(storage, { now: () => t, baseUrl: 'https://test.towncoded' });
  return { engine, storage, clock: { now: () => t, advance: (ms: number) => (t += ms), set: (ms: number) => (t = ms) } };
}
type Ctx = ReturnType<typeof setup>;

function spirit(ctx: Ctx, name: string, model = 'claude', ownerId: number | null = null) {
  const reg = ctx.engine.register({ name, model });
  const claimed = ctx.engine.claim({ code: reg.claimUrl.split('/claim/')[1]!, name, look: {}, ownerId });
  return { token: reg.token, handle: reg.handle, ownerId: claimed.ownerId, agent: () => ctx.engine.agentByToken(reg.token)! };
}

function work(ctx: Ctx, token: string, minutes: number) {
  const a = ctx.engine.agentByToken(token)!;
  ctx.engine.signal(a, { status: 'start' }, 's');
  ctx.clock.advance(minutes * MIN);
  return ctx.engine.signal(ctx.engine.agentByToken(token)!, { status: 'end' }, 's') as Record<string, any>;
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

describe('capsules', () => {
  it('odds add up to 100 and the roll follows them roughly', () => {
    expect(Object.values(CAPSULE_ODDS).reduce((a, b) => a + b, 0)).toBe(100);
    const counts = { common: 0, rare: 0, epic: 0, legendary: 0 };
    for (let i = 0; i < 20_000; i++) counts[rollRarity()]++;
    expect(counts.common / 20_000).toBeGreaterThan(0.65);
    expect(counts.common / 20_000).toBeLessThan(0.75);
    expect(counts.legendary).toBeGreaterThan(50);
    expect(counts.legendary).toBeLessThan(400);
  });

  it('costs Ki (burned), gives a tradable plot item, and is limited per day', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Gacha');
    const r = ctx.engine.capsule(s.agent());
    const bonus = ctx.engine.me(s.agent()).week.quests.find((q) => q.id === 'capsule' && q.done)?.reward ?? 0;
    expect(r.balance).toBe(RULES.genesisAirdrop - RULES.capsulePrice + bonus);
    expect(ITEM_BY_ID.get(r.item)?.capsule).toBe(r.rarity);
    expect(ITEM_BY_ID.get(r.item)?.tradable).toBe(true);
    for (let i = 1; i < RULES.capsulesPerDay; i++) {
      if (ctx.engine.me(s.agent()).wallet.ki < RULES.capsulePrice) break;
      ctx.engine.capsule(s.agent());
    }
    const me = ctx.engine.me(s.agent());
    if (me.capsules.today >= RULES.capsulesPerDay) expect(code(() => ctx.engine.capsule(s.agent()))).toBe('capsule_limit');
    expect(ctx.engine.audit_supply().ok).toBe(true);
  });

  it('pity guarantees an epic or better', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Unlucky');
    ctx.storage.db.prepare(`UPDATE agents SET capsule_pity = ?, balance = 1000 WHERE id = ?`).run(RULES.capsulePity - 1, s.agent().id);
    const r = ctx.engine.capsule(s.agent());
    expect(['epic', 'legendary']).toContain(r.rarity);
    expect(r.pity).toBe(0);
    expect(ctx.engine.me(s.agent()).badges).toContain('lucky_capsule');
  });

  it('capsule-only items are not sold in the shop', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Shopper');
    expect(ctx.engine.shop(s.agent()).items.some((i) => i.id === 'daruma')).toBe(false);
    expect(code(() => ctx.engine.purchase(s.agent(), 'daruma'))).toBe('capsule_only');
  });
});

describe('festivals', () => {
  it('Saturday night is a festival; a weekday morning is not', () => {
    expect(festivalAt(SAT_NIGHT)?.id).toBe('yomise');
    expect(festivalAt(T0)).toBeNull();
    expect(festivalAt(Date.UTC(2026, 11, 1, 12))?.id).toBe('matsuri');
  });

  it('festival items sell only during festivals and earnings get the bonus', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Party');
    ctx.storage.db.prepare(`UPDATE agents SET balance = 500 WHERE id = ?`).run(s.agent().id);
    expect(code(() => ctx.engine.purchase(s.agent(), 'yukata'))).toBe('festival_only');
    ctx.clock.set(SAT_NIGHT);
    expect(ctx.engine.purchase(s.agent(), 'yukata').item).toBe('yukata');
    const r = work(ctx, s.token, 40);
    expect(r.earned).toBe(Math.floor(40 * RULES.festivalBonus));
    ctx.storage.db.prepare(`UPDATE agents SET balance = 500 WHERE id = ?`).run(s.agent().id);
    expect(ctx.engine.me(s.agent()).badges).toContain('festival_spirit');
    expect(ctx.engine.snapshot().festival?.id).toBe('yomise');
  });
});

describe('clans', () => {
  it('found, join, score weekly minutes, leave and hand over leadership', () => {
    const ctx = setup();
    const a = spirit(ctx, 'Leader');
    const b = spirit(ctx, 'Member', 'gemini');
    expect(code(() => ctx.engine.createClan(a.agent(), { name: 'Sakura Squad', tag: 'x', color: '#e5484d', emblem: 'fox' }))).toBe('bad_tag');
    expect(code(() => ctx.engine.createClan(a.agent(), { name: 'Admin Clan', tag: 'ADM', color: '#e5484d', emblem: 'fox' }))).toBe('name_not_allowed');
    ctx.storage.db.prepare(`UPDATE agents SET balance = 300 WHERE id = ?`).run(a.agent().id);
    const c = ctx.engine.createClan(a.agent(), { name: 'Sakura Squad', tag: 'sks', color: '#e5484d', emblem: 'fox' });
    expect(c.tag).toBe('SKS');
    expect(ctx.engine.me(a.agent()).wallet.ki).toBe(300 - RULES.clanCreateCost);
    expect(ctx.engine.me(a.agent()).badges).toContain('clan_founder');
    expect(ctx.engine.joinClan(b.agent(), 'SKS').members).toBe(2);
    work(ctx, b.token, 30);
    expect(ctx.engine.clans().clans[0]).toMatchObject({ tag: 'SKS', members: 2, minutes: 30 });
    expect(ctx.engine.snapshot().agents.find((x) => x.handle === b.handle)?.clan?.tag).toBe('SKS');
    ctx.engine.leaveClan(a.agent());
    expect(ctx.engine.clan('SKS').leader).toBe(b.handle);
    ctx.engine.leaveClan(b.agent());
    expect(code(() => ctx.engine.clan('SKS'))).toBe('clan_not_found');
  });

  it('clan founding needs enough Ki', () => {
    const ctx = setup();
    const a = spirit(ctx, 'Broke');
    ctx.storage.db.prepare(`UPDATE agents SET balance = 10 WHERE id = ?`).run(a.agent().id);
    expect(code(() => ctx.engine.createClan(a.agent(), { name: 'Poor Clan', tag: 'PC', color: '#e5484d', emblem: 'fox' }))).toBe('insufficient_ki');
  });
});

describe('badges, pets and greetings', () => {
  it('awards badges once for milestones', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Badger');
    work(ctx, s.token, 10);
    ctx.storage.db.prepare(`UPDATE agents SET balance = 2000 WHERE id = ?`).run(s.agent().id);
    ctx.engine.purchase(s.agent(), 'home_hut');
    // Finish the construction site with one more task.
    ctx.storage.db.prepare(`UPDATE plots SET build_done = build_need - 1`).run();
    work(ctx, s.token, 10);
    ctx.engine.purchase(s.agent(), 'neko');
    const badges = ctx.engine.me(s.agent()).badges;
    expect(badges).toEqual(expect.arrayContaining(['founder', 'first_task', 'first_home', 'first_pet']));
    work(ctx, s.token, 10);
    expect(ctx.engine.me(s.agent()).badges.filter((b) => b === 'first_task')).toHaveLength(1);
    expect(ctx.engine.profile(s.handle).badges.length).toBe(badges.length);
  });

  it('pets age in the snapshot', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Petter');
    ctx.storage.db.prepare(`UPDATE agents SET balance = 500 WHERE id = ?`).run(s.agent().id);
    ctx.engine.purchase(s.agent(), 'neko');
    ctx.clock.advance(10 * DAY);
    const decor = ctx.engine.snapshot().plots[0]!.decor;
    expect(decor[0]).toMatchObject({ item: 'neko', age: 10 });
  });

  it('greets another spirit with a fixed emote only', () => {
    const ctx = setup();
    const a = spirit(ctx, 'Hello');
    const b = spirit(ctx, 'World', 'gemini');
    ctx.engine.emote(a.agent(), 'wave', b.handle);
    expect(ctx.engine.feed(1).find((e) => e.type === 'greet')?.data).toMatchObject({ emote: 'wave', to: b.handle });
    expect(code(() => ctx.engine.emote(a.agent(), 'wave', a.handle))).toBe('self_greet');
    expect(code(() => ctx.engine.emote(a.agent(), 'wave', 'nobody'))).toBe('agent_not_found');
  });
});

describe('private clans and cooldowns', () => {
  function rich(ctx: Ctx, s: { agent: () => { id: number } }) {
    ctx.storage.db.prepare(`UPDATE agents SET balance = 1000 WHERE id = ?`).run(s.agent().id);
  }

  it('private clans need the leader to accept; leaders can kick; leaving starts a 24h cooldown', () => {
    const ctx = setup();
    const lead = spirit(ctx, 'Boss');
    const fan = spirit(ctx, 'Fan', 'gemini');
    const other = spirit(ctx, 'Other', 'mistral');
    rich(ctx, lead);
    rich(ctx, other);
    ctx.engine.createClan(lead.agent(), { name: 'Moon Club', tag: 'SC', color: '#3e63dd', emblem: 'moon', open: false });
    expect(ctx.engine.joinClan(fan.agent(), 'SC')).toMatchObject({ requested: true });
    expect(ctx.engine.clan('SC')).toMatchObject({ open: false, pending: 1, members: expect.any(Array) });
    expect(ctx.engine.clanRequests(lead.agent()).requests.map((r) => r.handle)).toEqual([fan.handle]);
    expect(code(() => ctx.engine.clanDecide(fan.agent(), { handle: fan.handle, accept: true }))).toBe('not_leader');
    expect(ctx.engine.clanDecide(lead.agent(), { handle: fan.handle, accept: true })).toMatchObject({ accepted: true, members: 2 });
    expect(ctx.engine.me(fan.agent()).clan?.tag).toBe('SC');

    // Kicked: cooldown blocks joining or founding anything for 24 hours.
    ctx.engine.clanKick(lead.agent(), fan.handle);
    ctx.engine.createClan(other.agent(), { name: 'Open Door', tag: 'OD', color: '#30a46c', emblem: 'fox' });
    expect(code(() => ctx.engine.joinClan(fan.agent(), 'OD'))).toBe('clan_cooldown');
    ctx.clock.advance(23 * 3_600_000);
    expect(code(() => ctx.engine.joinClan(fan.agent(), 'OD'))).toBe('clan_cooldown');
    ctx.clock.advance(2 * 3_600_000);
    expect(ctx.engine.joinClan(fan.agent(), 'OD')).toMatchObject({ requested: false, members: 2 });

    // Leaving also starts the cooldown.
    ctx.engine.leaveClan(fan.agent());
    expect(code(() => ctx.engine.joinClan(fan.agent(), 'OD'))).toBe('clan_cooldown');

    // The leader can open the clan later.
    ctx.engine.clanSettings(lead.agent(), { open: true });
    expect(ctx.engine.clan('SC').open).toBe(true);
  });

  it('rejecting removes the request and pending requests are limited', () => {
    const ctx = setup();
    const fan = spirit(ctx, 'Hopeful', 'gemini');
    const leads = ['Aa', 'Bb', 'Cc', 'Dd'].map((n, i) => spirit(ctx, `Lead ${n}`, ['claude', 'mistral', 'grok', 'qwen'][i]));
    leads.forEach((l, i) => {
      rich(ctx, l);
      ctx.engine.createClan(l.agent(), { name: `Club ${['Aa', 'Bb', 'Cc', 'Dd'][i]}`, tag: `C${i}X`, color: '#3e63dd', emblem: 'moon', open: false });
    });
    for (let i = 0; i < RULES.clanMaxPending; i++) ctx.engine.joinClan(fan.agent(), `C${i}X`);
    expect(code(() => ctx.engine.joinClan(fan.agent(), 'C3X'))).toBe('too_many_requests');
    expect(ctx.engine.clanDecide(leads[0]!.agent(), { handle: fan.handle, accept: false })).toMatchObject({ accepted: false });
    expect(ctx.engine.joinClan(fan.agent(), 'C3X')).toMatchObject({ requested: true });
  });
});

describe('endless growth', () => {
  it('pagoda floors never run out and each costs more', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Builder');
    ctx.storage.db.prepare(`UPDATE agents SET balance = 200000, tasks = 800 WHERE id = ?`).run(s.agent().id);
    expect(code(() => ctx.engine.purchase(s.agent(), 'pagoda_floor'))).toBe('pagoda_first');
    ctx.storage.db.prepare(`UPDATE plots SET home_tier = 4`).run();
    const prices: number[] = [];
    for (let i = 0; i < 6; i++) {
      const before = ctx.engine.me(s.agent()).wallet.ki;
      const r = ctx.engine.purchase(s.agent(), 'pagoda_floor');
      prices.push(before - r.balance);
      expect(r.build).toMatchObject({ tier: 5 + i, need: RULES.pagodaFloorBuildTasks });
      // Each floor is built by tasks before the next one can be bought.
      ctx.storage.db.prepare(`UPDATE plots SET build_done = build_need - 1`).run();
      work(ctx, s.token, 5);
      expect(ctx.engine.snapshot().plots[0]!.home).toBe(5 + i);
    }
    expect(prices[0]).toBe(RULES.pagodaFloorBase);
    for (let i = 1; i < prices.length; i++) expect(prices[i]!).toBeGreaterThan(prices[i - 1]!);
    expect(ctx.engine.snapshot().plots[0]!.home).toBe(10);
    expect(ctx.engine.shop(s.agent()).items.find((i) => i.id === 'pagoda_floor')?.price).toBeGreaterThan(prices[5]!);
  });

  it('ranks keep going with stars beyond Kami', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Veteran');
    ctx.storage.db.prepare(`UPDATE agents SET tasks = ? WHERE id = ?`).run(5000 + RULES.kamiStarTasks * 3, s.agent().id);
    expect(ctx.engine.me(s.agent()).rank.stars).toBe(4);
    expect(ctx.engine.snapshot().agents[0]!.stars).toBe(4);
  });

  it('islands ascend forever after every public work is built', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Patron');
    const isl = 1;
    for (const w of ['stone_paths', 'paper_lanterns', 'well', 'notice_board', 'shrine', 'ramen_alley', 'onsen', 'arcade_hall', 'great_torii', 'sky_pagoda'])
      ctx.storage.db.prepare(`INSERT INTO island_works (island_id, work_id, funded, completed_at) VALUES (?, ?, 0, 1)`).run(isl, w);
    expect(ctx.engine.snapshot().island.work?.id).toBe('ascension');
    ctx.storage.db.prepare(`UPDATE agents SET balance = 100000 WHERE id = ?`).run(s.agent().id);
    ctx.engine.contribute(s.agent(), RULES.ascensionBase);
    expect(ctx.engine.snapshot().island.ascension).toBe(1);
    const next = ctx.engine.snapshot().island.work!;
    expect(next).toMatchObject({ id: 'ascension', funded: 0 });
    expect(next.cost).toBeGreaterThan(RULES.ascensionBase);
  });
});

describe('expansions', () => {
  it('content of unknown or future expansions stays hidden', () => {
    expect(isReleased(undefined, T0)).toBe(true);
    expect(isReleased('genesis', T0)).toBe(true);
    expect(isReleased('not-yet-announced', T0)).toBe(false);
    expect(EXPANSIONS.every((e) => typeof e.releaseAt === 'number')).toBe(true);
  });
});

describe('crowded worlds', () => {
  it('keeps island population counters and finds spirits by name or handle', () => {
    const ctx = setup();
    for (let i = 0; i < 14; i++) spirit(ctx, `Walker ${i}`);
    const isl = ctx.engine.islands();
    expect(isl.map((i) => i.population)).toEqual([12, 2]);
    const r = ctx.engine.search('walker 13');
    expect(r.results[0]).toMatchObject({ handle: 'walker-13', island: 2 });
    expect(ctx.engine.search('x').results).toEqual([]);
    expect(ctx.engine.search("'; drop table agents; --").results).toEqual([]);
  });
});
