import { describe, expect, it } from 'vitest';
import {
  ALBUM_PAGES, GENESIS_MS, ITEMS, PATH_DAYS, PATH_STEPS, RULES, SEASON_THEMES, TOWN_TIMEZONE, dealCandidates, isWishable, pathItems, pathPrizes, pathStepDays, seasonSpan, seasonTheme,
} from '@towncoded/shared';
import { MIGRATIONS } from '../../src/engine/db.js';
import { Engine, GameError } from '../../src/engine/engine.js';
import { dayKey as keyOf } from '../../src/engine/util.js';
import { nodeStorage } from '../node-storage.js';

const DAY = 86_400_000;
const dayKey = (t: number) => keyOf(t, TOWN_TIMEZONE);
/** Noon in Rome of a day of season 1 (0 is the first). */
const noon = (n: number) => GENESIS_MS + n * DAY + DAY / 2;
const code = (fn: () => unknown) => {
  try {
    fn();
    return 'ok';
  } catch (e) {
    return e instanceof GameError ? e.code : String(e);
  }
};

function setup(start = noon(21)) {
  let t = start;
  const storage = nodeStorage();
  const engine = new Engine(storage, { now: () => t, chance: () => false });
  const player = (name: string) => {
    const reg = engine.register({ name, model: 'claude' });
    const { ownerId } = engine.claim({ code: reg.claimUrl.split('/claim/')[1]!, name, look: {}, ownerId: null });
    return { ownerId: ownerId!, handle: reg.handle, agent: () => engine.agentByToken(reg.token)! };
  };
  type P = ReturnType<typeof player>;
  const sql = (q: string, ...a: unknown[]) => storage.sql.exec(q, ...(a as never[])).toArray() as Record<string, any>[];
  /** Days of work as the game writes them, from day `from` of season 1. */
  const worked = (p: P, from: number, n: number) => {
    for (let i = 0; i < n; i++) sql(`INSERT OR REPLACE INTO daily (agent_id, day, tasks, minutes) VALUES (?, ?, 1, 30)`, p.agent().id, dayKey(noon(from + i)));
  };
  /** Finishes one of today's missions, whichever it is, the way the game does. */
  const mission = (p: P) => {
    const id = p.agent().id;
    const m = engine.dailyMissions(id).list.find((x) => !x.done)!;
    const e = engine as unknown as { tx: <T>(f: () => T) => T; missionBump: (id: number, m: string, by: number) => void };
    e.tx(() => e.missionBump(id, m.id, m.goal));
  };
  const collect = (p: P, step: number, season = engine.pathView(p.ownerId).season) => engine.pathCollect(p.agent(), season, step);
  const sound = () => {
    expect(engine.audit_supply().ok).toBe(true);
    expect(engine.verifyChain(true).ok).toBe(true);
  };
  return { engine, storage, player, sql, worked, mission, collect, sound, now: () => t, set: (v: number) => (t = v), advance: (ms: number) => (t += ms) };
}

describe('the numbers of the path', () => {
  it('twelve steps leave a third of the season free, and all the Ki are less than a good day of work', () => {
    expect(PATH_STEPS).toBe(12);
    expect(PATH_DAYS).toBeLessThanOrEqual((RULES.seasonDays * 2) / 3);
    const prizes = pathPrizes('sakura');
    expect(prizes.flatMap((p, i) => (p.item ? [i + 1] : []))).toEqual([4, 8, 12]);
    const ki = prizes.reduce((n, p) => n + (p.ki ?? 0) + (p.capsules ?? 0) * RULES.capsulePrice, 0);
    expect(ki).toBeLessThan(2 * RULES.dailyFullKi);
  });

  it('each season has a hat and two decorations that nothing else gives', () => {
    const c = setup();
    const a = c.player('Aki');
    c.sql(`UPDATE agents SET balance = 0 WHERE id = ?`, a.agent().id);
    for (const theme of SEASON_THEMES) expect(pathItems(theme).map((i) => i.slot)).toEqual(['head', 'decor', 'decor']);
    const items = ITEMS.filter((i) => i.path);
    expect(items).toHaveLength(12);
    for (const i of items) {
      expect([i.price, i.tradable, i.capsule, i.found, i.tokens]).toEqual([0, false, undefined, undefined, undefined]);
      expect(isWishable(i)).toBe(false);
      expect(dealCandidates()).not.toContain(i);
      expect(ALBUM_PAGES.some((p) => p.entries.includes(`item:${i.id}`))).toBe(false);
      expect(code(() => c.engine.purchase(a.agent(), i.id))).toBe('path_only');
    }
    expect(c.engine.shop(a.agent()).items.some((i) => i.id.startsWith('path_'))).toBe(false);
  });
});

describe('active days', () => {
  it('work or a daily mission make the day active, once, for the human', () => {
    const c = setup();
    const a = c.player('Aki'), b = c.player('Bo');
    const days = () => c.engine.pathView(a.ownerId);
    expect(days()).toMatchObject({ season: 1, theme: 'sakura', days: 0, today: false });
    // A capsule or a visit write a row of the day too, without any work: they do not count.
    c.sql(`INSERT INTO daily (agent_id, day, visits) VALUES (?, ?, 1)`, a.agent().id, dayKey(c.now()));
    expect(days().days).toBe(0);
    c.mission(a);
    expect(days()).toMatchObject({ days: 1, today: true });
    c.mission(a);
    c.engine.signal(a.agent(), { status: 'start', category: 'code' }, 'w');
    c.advance(20 * 60_000);
    c.engine.signal(a.agent(), { status: 'end' }, 'w');
    expect(days()).toMatchObject({ days: 1, today: true });
    c.advance(DAY);
    expect(days()).toMatchObject({ days: 1, today: false });
    c.engine.signal(a.agent(), { status: 'start', category: 'code' }, 'w');
    c.advance(20 * 60_000);
    c.engine.signal(a.agent(), { status: 'end' }, 'w');
    expect(days()).toMatchObject({ days: 2, today: true });
    expect(c.engine.pathView(b.ownerId).days).toBe(0);
    // The missions are cleaned after three days; the path remembers.
    c.advance(6 * DAY);
    c.engine.tick();
    expect(c.sql(`SELECT COUNT(*) AS n FROM daily_missions`)[0]!.n).toBe(0);
    expect(days().days).toBe(2);
    c.sound();
  });

  it('days already played this season count from the start, days before it do not', () => {
    const c = setup(noon(2));
    const a = c.player('Aki');
    c.mission(a);
    c.advance(DAY);
    c.mission(a);
    c.set(noon(12));
    c.engine.tick();
    c.mission(a);
    c.worked(a, -4, 6);
    // Back to before the release: the tables of the path are gone, the ledger and the last missions are there.
    c.sql(`DROP TABLE path_days`);
    c.sql(`DROP TABLE path_steps`);
    for (const s of MIGRATIONS.find((m) => m.some((q) => q.includes('CREATE TABLE path_days')))!) c.storage.sql.exec(s);
    expect(c.sql(`SELECT day FROM path_days ORDER BY day`).map((r) => r.day)).toEqual([2, 3, 12].map((n) => dayKey(noon(n))));
    // Worked on days 0 and 1 of the season (and four days before it), missions on days 2, 3 and 12.
    expect(c.engine.pathView(a.ownerId)).toMatchObject({ days: 5, today: true });
    expect(c.engine.pathView(a.ownerId).steps[0]!.state).toBe('ready');
  });
});

describe('collecting', () => {
  it('gives each prize once, and not before its day', () => {
    const c = setup();
    const a = c.player('Aki');
    c.worked(a, 0, 19);
    const ki = a.agent().balance;
    expect(code(() => c.collect(a, 4))).toBe('path_ahead');
    for (const bad of [0, 13, 1.5, '1', null]) expect(code(() => c.engine.pathCollect(a.agent(), 1, bad))).toBe('bad_step');
    expect(code(() => c.collect(a, 1, 2))).toBe('path_season');
    expect(c.collect(a, 1)).toMatchObject({ got: { ki: 40, tokens: 0, items: [], capsules: [] } });
    expect(code(() => c.collect(a, 1))).toBe('path_taken');
    expect(a.agent().balance).toBe(ki + 40);
    // The tokens come whole on a day already at its cap, and take nothing from the cap.
    c.sql(`UPDATE owners SET tokens = 7, tokens_day = ?, tokens_today = ? WHERE id = ?`, dayKey(c.now()), RULES.isle.dayCap, a.ownerId);
    c.collect(a, 2);
    expect(c.sql(`SELECT tokens, tokens_today AS today FROM owners WHERE id = ?`, a.ownerId)[0]).toEqual({ tokens: 22, today: RULES.isle.dayCap });
    expect(c.collect(a, 3).got.capsules).toHaveLength(1);
    c.worked(a, 0, 20);
    expect(c.collect(a, 4).got.items).toEqual([{ item: 'path_sakura_hat', worn: true, stored: false }]);
    expect(a.agent().head).toBe('path_sakura_hat');
    expect(c.engine.pathView(a.ownerId).steps.map((s) => s.state)).toEqual([...Array(4).fill('taken'), ...Array(8).fill('ahead')]);
    c.sound();
  });

  it('nothing is lost: a hat over another one, a full storage, no plot for a capsule', () => {
    const c = setup(noon(80));
    const a = c.player('Aki'), b = c.player('Bo');
    c.worked(a, 0, 60);
    c.sql(`UPDATE agents SET head = 'kasa' WHERE id = ?`, a.agent().id);
    expect(c.collect(a, 4).got.items[0]).toMatchObject({ worn: false });
    expect(a.agent().head).toBe('kasa');
    c.engine.wear(a.agent(), { slot: 'head', item: 'path_sakura_hat' });
    const room = RULES.decorSpots + RULES.storageSlots + RULES.prizeBox;
    for (let i = 0; i < room; i++) c.sql(`INSERT INTO inventory (item, owner_id, spot, acquired_at) VALUES ('daruma', ?, ?, 0)`, a.ownerId, i < RULES.decorSpots ? i : null);
    expect(c.collect(a, 8).got.items).toEqual([{ item: 'path_sakura_picnic', worn: false, stored: true }]);
    const before = a.agent().balance;
    expect(c.collect(a, 3).got).toMatchObject({ capsules: [], ki: RULES.capsulePrice });
    expect(a.agent().balance).toBe(before + RULES.capsulePrice);
    // It stays with its human: no gift, no sale, no swap.
    const id = c.sql(`SELECT id FROM inventory WHERE item = 'path_sakura_picnic'`)[0]!.id as number;
    c.advance(30 * DAY);
    expect(code(() => c.engine.gift(a.agent(), { to: b.handle, inventory_id: id }))).not.toBe('ok');
    expect(code(() => c.engine.list(a.agent(), { inventoryId: id, price: 50 }))).toBe('not_tradable');
    expect(c.engine.plotItems(a.handle).items.map((i) => i.item)).not.toContain('path_sakura_picnic');
    c.sound();
  });

  it('a paused economy gives nothing and takes nothing', () => {
    const c = setup();
    const a = c.player('Aki');
    c.worked(a, 0, 5);
    c.sql(`INSERT INTO meta (key, value) VALUES ('frozen', '1') ON CONFLICT(key) DO UPDATE SET value = '1'`);
    expect(code(() => c.collect(a, 1))).toBe('economy_frozen');
    c.sql(`UPDATE meta SET value = '0' WHERE key = 'frozen'`);
    expect(c.engine.pathView(a.ownerId).steps[0]!.state).toBe('ready');
  });

  it('the tip speaks only while a prize waits', () => {
    const c = setup();
    const a = c.player('Aki');
    c.engine.guideAct(a.agent(), 'seen', 'tour');
    c.worked(a, 0, 10);
    c.advance(DAY);
    expect(c.engine.guideView(a.ownerId)!.tip).toEqual({ id: 'path', n: 2 });
    c.collect(a, 1);
    c.collect(a, 2);
    expect(c.engine.guideView(a.ownerId)!.tip?.id).not.toBe('path');
  });
});

describe('the change of season', () => {
  it('gives what was left once, to everybody, and starts again from zero with the next items', () => {
    const c = setup(noon(70));
    c.engine.tick();
    const many = Array.from({ length: RULES.path.closePerTick + 3 }, (_, i) => c.player(`Player ${String.fromCharCode(65 + i)}`));
    const a = many[0]!, last = many.at(-1)!, idle = many[1]!;
    c.worked(a, 0, 62);
    c.worked(last, 10, 7);
    c.worked(idle, 0, 4);
    for (const s of [1, 2, 3, 4]) c.collect(a, s);
    const [ki, lastKi, idleKi] = [a, last, idle].map((p) => p.agent().balance) as [number, number, number];
    c.set(seasonSpan(2).from + 60_000);
    const fresh = c.engine.pathView(a.ownerId);
    expect(fresh).toMatchObject({ season: 2, theme: 'matsuri', days: 0 });
    expect(fresh.steps[3]!.prize.item).toBe('path_matsuri_mask');
    for (let i = 0; i < 4; i++) {
      c.engine.tick();
      c.advance(5 * 60_000);
    }
    const mints = (p: typeof a) => c.sql(`SELECT amount, memo FROM ledger WHERE kind = 'path' AND to_acct = ? ORDER BY id`, `agent:${p.agent().id}`);
    // Steps 5 to 12: 60 + 80 Ki in one movement, the tokens, the capsules and the two decorations.
    expect(mints(a)).toEqual([{ amount: 40, memo: 'season 1 step 1' }, { amount: 140, memo: 'season 1' }]);
    expect(a.agent().balance).toBe(ki + 140);
    expect(c.sql(`SELECT tokens FROM owners WHERE id = ?`, a.ownerId)[0]!.tokens).toBe(80);
    expect(c.sql(`SELECT item FROM inventory WHERE owner_id = ? AND item LIKE 'path_%' ORDER BY id`, a.ownerId).map((r) => r.item)).toEqual(['path_sakura_picnic', 'path_sakura_tree']);
    expect(last.agent().balance).toBe(lastKi + 40);
    expect(idle.agent().balance).toBe(idleKi);
    const told = (p: typeof a) => c.engine.notices(p.ownerId).notices.filter((n) => n.type === 'path_season').map((n) => n.data);
    expect(told(a)).toEqual([{ n: 8, theme: 'sakura' }]);
    expect(told(idle)).toEqual([]);
    expect(code(() => c.collect(a, 5, 1))).toBe('path_season');
    c.sound();
  });

  it('a year later the items come back: who has them gets tokens, who missed them gets the item', () => {
    const c = setup(noon(80));
    c.engine.tick();
    const a = c.player('Aki'), b = c.player('Bo');
    c.worked(a, 0, pathStepDays(4));
    c.collect(a, 4);
    expect(seasonTheme(5)).toBe('sakura');
    c.set(seasonSpan(5).from + 40 * DAY);
    c.worked(a, 4 * RULES.seasonDays, pathStepDays(4));
    c.worked(b, 4 * RULES.seasonDays, pathStepDays(4));
    expect(c.engine.pathView(a.ownerId).steps[3]!.prize).toEqual({ tokens: RULES.path.again });
    expect(c.collect(a, 4).got).toMatchObject({ tokens: RULES.path.again, items: [] });
    expect(c.collect(b, 4).got.items[0]!.item).toBe('path_sakura_hat');
    expect(c.sql(`SELECT COUNT(*) AS n FROM inventory WHERE item = 'path_sakura_hat'`)[0]!.n).toBe(2);
    c.sound();
  });
});
