import { describe, expect, it } from 'vitest';
import { ITEMS, RULES, SURPRISES, TOWN_TIMEZONE, surpriseOf, type Surprise } from '@towncoded/shared';
import { Engine, GameError } from '../../src/engine/engine.js';
import { dayKey as keyOf } from '../../src/engine/util.js';
import { nodeStorage } from '../node-storage.js';

const DAY = 86_400_000;
const dayKey = (t: number) => keyOf(t, TOWN_TIMEZONE);
const NOON = Date.UTC(2026, 11, 9, 11);
/** Noon of the first day from NOON whose surprise is (or is not) this one. */
const dayOf = (what: Surprise, yes = true) => {
  let t = NOON;
  while ((surpriseOf(dayKey(t)) === what) !== yes) t += DAY;
  return t;
};

function setup(start = NOON) {
  let t = start;
  const storage = nodeStorage();
  const engine = new Engine(storage, { now: () => t, chance: () => false });
  const player = (name: string) => {
    const reg = engine.register({ name, model: 'claude' });
    const { ownerId } = engine.claim({ code: reg.claimUrl.split('/claim/')[1]!, name, look: {}, ownerId: null });
    return { ownerId: ownerId!, handle: reg.handle, agent: () => engine.agentByToken(reg.token)! };
  };
  const e = engine as unknown as { tx: <T>(f: () => T) => T; transfer: (...a: unknown[]) => void };
  const sql = (q: string, ...a: unknown[]) => storage.sql.exec(q, ...(a as never[])).toArray();
  return {
    engine, player, sql,
    advance: (ms: number) => (t += ms),
    pay: (p: { agent: () => { id: number } }, ki: number) => e.tx(() => e.transfer('test', 'mint', `agent:${p.agent().id}`, ki, 'test funds')),
    give: (p: { ownerId: number }, item: string, spot: number | null = null) => sql(`INSERT INTO inventory (item, owner_id, spot, acquired_at) VALUES (?, ?, ?, ?)`, item, p.ownerId, spot, t),
    items: (p: { ownerId: number }) => sql(`SELECT id, item FROM inventory WHERE owner_id = ? ORDER BY id`, p.ownerId) as { id: number; item: string }[],
  };
}
const code = (fn: () => unknown) => {
  try {
    fn();
    return 'ok';
  } catch (e) {
    return e instanceof GameError ? e.code : String(e);
  }
};

describe('the surprise of the day', () => {
  it('turns through every activity in seven days and never repeats the day after', () => {
    const days = Array.from({ length: 700 }, (_, i) => surpriseOf(dayKey(NOON + i * DAY)));
    for (let i = 1; i < days.length; i++) expect(days[i]).not.toBe(days[i - 1]);
    for (const id of Object.keys(SURPRISES)) expect(days.filter((d) => d === id).length).toBeGreaterThanOrEqual(99);
    expect(new Set(days.slice(0, 70).join().match(/omikuji,\w+/g)).size).toBeGreaterThan(2);
  });

  it('greetings, visits and pets count double that day only', () => {
    for (const yes of [true, false]) {
      const c = setup(dayOf('social', yes));
      const [a, b] = [c.player('Aki'), c.player('Bo')];
      c.engine.emote(a.agent(), 'wave', b.handle);
      expect(c.engine.friends(a.agent().id)[0]!.points).toBe(yes ? 2 : 1);
      c.engine.visit(a.agent(), b.handle);
      expect(c.engine.friends(a.agent().id)[0]!.points).toBe(yes ? 6 : 3);

      const p = setup(dayOf('pets', yes));
      const o = p.player('Aki');
      p.give(o, ITEMS.find((i) => i.slot === 'pet')!.id);
      expect(p.engine.petCare(o.agent(), p.items(o)[0]!.id, null).bond).toBe(yes ? 2 : 1);
    }
  });

  it('the first capsule bought holds a second prize, the next one and the free ones do not', () => {
    const c = setup(dayOf('capsule'));
    const a = c.player('Aki');
    c.pay(a, 500);
    expect(c.engine.capsule(a.agent(), true).extra).toBeNull();
    expect(c.engine.capsule(a.agent()).extra).toMatchObject({ item: expect.any(String) });
    expect(c.engine.capsule(a.agent()).extra).toBeNull();
    expect(c.items(a)).toHaveLength(4);
    expect(c.engine.audit_supply().ok).toBe(true);
  });

  it('a pet that leaves that day brings two finds even when it is back the day after', () => {
    for (const yes of [true, false]) {
      const c = setup(dayOf('expedition', yes));
      const a = c.player('Aki');
      c.give(a, ITEMS.find((i) => i.slot === 'pet')!.id);
      const pet = c.items(a)[0]!.id;
      c.engine.expedition(a.agent(), pet);
      c.advance(DAY);
      const r = c.engine.collectExpedition(a.agent(), pet);
      expect(!!r.extra).toBe(yes);
      expect(c.items(a)).toHaveLength(yes ? 3 : 2);
    }
  });

  it('the fortune pays double Ki and the ledger still adds up', () => {
    const c = setup(dayOf('omikuji'));
    const got = Array.from({ length: 30 }, (_, i) => c.engine.omikuji(c.player(`Luck${i}`).agent()).bonus);
    expect(got.every((ki) => [0, 2, 6, 20].includes(ki))).toBe(true);
    expect(c.engine.audit_supply().ok).toBe(true);
  });
});

describe('tips', () => {
  it('one at a time, with a pause, resting longer each time and never more than allowed', () => {
    const c = setup();
    const a = c.player('Aki');
    const tip = () => c.engine.guideView(a.ownerId)!.tip;
    const first = tip()!.id;
    c.engine.guideAct(a.agent(), 'seen', first);
    expect(tip()).toBeNull();
    c.advance(RULES.guide.gapMinutes * 60_000);
    expect(tip()!.id).not.toBe(first);
    const seen: Record<string, number> = { [first]: 1 };
    for (let i = 0; i < 2000; i++) {
      const next = tip();
      if (next) {
        seen[next.id] = (seen[next.id] ?? 0) + 1;
        c.engine.guideAct(a.agent(), 'seen', next.id);
      }
      c.advance(3 * 3_600_000);
    }
    expect(Math.max(...Object.values(seen))).toBe(RULES.guide.maxShown);
    expect(tip()).toBeNull();
  }, 20_000); // two thousand reads of the guide: near the default limit on a busy machine

  it('can be turned off and on again', () => {
    const c = setup();
    const a = c.player('Aki');
    expect(c.engine.guideAct(a.agent(), 'off', null).guide).toMatchObject({ off: true, tip: null });
    expect(c.engine.guideAct(a.agent(), 'on', null).guide!.tip).not.toBeNull();
    expect(code(() => c.engine.guideAct(a.agent(), 'seen', 'nope'))).toBe('bad_tip');
  });

  it('a spirit with Ki and no home hears about the home first, a full storage comes right after the tour', () => {
    const c = setup();
    const a = c.player('Aki');
    c.pay(a, 200);
    expect(c.engine.guideView(a.ownerId)!.tip).toMatchObject({ id: 'home', item: 'home_hut', n: expect.any(Number) });
    c.engine.purchase(a.agent(), 'home_hut');
    expect(c.engine.guideView(a.ownerId)!.tip!.id).toBe('tour');
    c.engine.guideAct(a.agent(), 'reached', 'moves');
    c.engine.guideAct(a.agent(), 'collect', 'moves');
    const decor = ITEMS.find((i) => i.slot === 'decor')!.id;
    const cap = RULES.decorSpots + RULES.storageSlots;
    for (let i = 0; i < cap - 1; i++) c.give(a, decor, i < RULES.decorSpots ? i : null);
    expect(c.engine.guideView(a.ownerId)!.tip).toEqual({ id: 'storage', n: cap - 1, of: cap });
  });
});

describe('the island tour', () => {
  it('pays each step once, only when tried, and ends with a capsule', () => {
    const c = setup(dayOf('omikuji', false));
    const a = c.player('Aki');
    const collect = (s: string) => c.engine.guideAct(a.agent(), 'collect', s) as { ki: number; capsule: unknown };
    expect(code(() => collect('fish'))).toBe('guide_not_done');
    c.engine.guideAct(a.agent(), 'reached', 'moves');
    c.engine.guideAct(a.agent(), 'reached', 'home');
    expect(code(() => c.engine.guideAct(a.agent(), 'reached', 'fish'))).toBe('bad_step');
    c.pay(a, 50);
    c.engine.garden(a.agent(), 'plant', 'quick');
    c.engine.fishCast(a.agent());
    c.engine.omikuji(a.agent());
    // Nobody else lives here: greeting is not asked.
    expect(c.engine.guideView(a.ownerId)!.tour.steps.find((s) => s.id === 'greet')).toMatchObject({ open: false });
    for (const s of ['moves', 'home', 'garden', 'fish']) expect(collect(s)).toMatchObject({ ki: RULES.guide.stepKi, capsule: null });
    expect(collect('fish').ki).toBe(0);
    expect(collect('omikuji')).toMatchObject({ ki: RULES.guide.stepKi, capsule: { item: expect.any(String) } });
    expect(collect('omikuji')).toMatchObject({ ki: 0, capsule: null });
    expect(c.engine.guideView(a.ownerId)!.tour.done).toBe(true);
    expect(c.engine.audit_supply().ok).toBe(true);
  });

  it('points at a neighbour never greeted', () => {
    const c = setup();
    const [a, b, d] = [c.player('Aki'), c.player('Bo'), c.player('Chie')];
    expect(c.engine.guideView(a.ownerId)!.neighbour).toBe(b.handle);
    c.engine.emote(a.agent(), 'wave', b.handle);
    expect(c.engine.guideView(a.ownerId)).toMatchObject({ neighbour: d.handle });
    expect(c.engine.guideView(a.ownerId)!.tour.steps.find((s) => s.id === 'greet')).toMatchObject({ open: true, ready: true });
  });
});

describe('only what can be done now', () => {
  const step = (c: ReturnType<typeof setup>, a: { ownerId: number }, id: string) => c.engine.guideView(a.ownerId)!.tour.steps.find((s) => s.id === id)!;

  it('a stop that cannot be done says why, and no longer once it can', () => {
    const c = setup();
    const a = c.player('Aki');
    c.sql('UPDATE agents SET balance = 0 WHERE id = ?', a.agent().id);
    expect(step(c, a, 'garden')).toMatchObject({ ready: false, blocked: 'ki' });
    expect(step(c, a, 'home').blocked).toBeUndefined();
    expect(step(c, a, 'fish').blocked).toBeUndefined();
    c.sql('UPDATE agents SET balance = 50 WHERE id = ?', a.agent().id);
    expect(step(c, a, 'garden').blocked).toBeUndefined();
    c.engine.fishCast(a.agent());
    expect(step(c, a, 'fish')).toMatchObject({ ready: true });
    expect(step(c, a, 'fish').blocked).toBeUndefined();
  });

  it('the island order: pieces to deliver, pieces to make, pieces of others from Friday, order complete', () => {
    // A Tuesday, before the last days of the week.
    let start = dayOf('order');
    while (new Date(start).getUTCDay() !== 2) do start += DAY; while (surpriseOf(dayKey(start)) !== 'order');
    const c = setup(start);
    const a = c.player('Aki');
    const now = () => c.engine.guideView(a.ownerId)!.surpriseNow;
    const order = (need: Record<string, number>, got: Record<string, number> = {}, done = 0) => {
      const island = c.sql('SELECT island_id FROM plots WHERE owner_id = ?', a.ownerId)[0]!.island_id;
      const week = (c.engine as unknown as { islandOrder: (id: unknown) => { week: number } }).islandOrder(island).week;
      c.sql('INSERT OR REPLACE INTO island_orders (island_id, week, need, got, done_at) VALUES (?, ?, ?, ?, ?)', island, week, JSON.stringify(need), JSON.stringify(got), done || null);
    };
    const own = c.engine.workshopView(a.agent()).trade;
    const other = own === 'code' ? 'data' : 'code';
    const mats = (m: Record<string, number>, ki = 0) => c.sql('UPDATE agents SET materials = ?, material_ki = ? WHERE id = ?', JSON.stringify(m), ki, a.agent().id);
    order({ [own]: 3 });
    mats({}, 10);
    expect(now()).toEqual({ ok: false, why: 'order_piece', n: RULES.materialKi - 10 });
    mats({ [own]: 5 });
    expect(now()).toEqual({ ok: true, n: 3 });
    order({ [other]: 3 });
    expect(now()).toMatchObject({ ok: false, why: 'order_other', trades: [other], at: expect.any(Number) });
    const at = now().at!;
    order({ [other]: 3 }, { [other]: 3 }, 1);
    expect(now()).toMatchObject({ ok: false, why: 'order_done' });
    // The same order on a surprise day from Friday on: two own pieces cover one.
    order({ [other]: 3 });
    c.advance(at - start + 1);
    const surprise = (c.engine as unknown as { orderNow: (a: unknown) => unknown }).orderNow.bind(c.engine);
    expect(surprise(a.agent())).toEqual({ ok: true });
    mats({ [own]: 1 });
    expect(surprise(a.agent())).toMatchObject({ ok: false, why: 'order_help' });
  });

  it('capsule, pets, trips, kitchen and fortune say what is missing', () => {
    const at = (what: Surprise) => {
      const c = setup(dayOf(what));
      const a = c.player('Aki');
      return { c, a, now: () => c.engine.guideView(a.ownerId)!.surpriseNow };
    };
    const cap = at('capsule');
    cap.c.sql('UPDATE agents SET balance = 0 WHERE id = ?', cap.a.agent().id);
    expect(cap.now()).toEqual({ ok: false, why: 'ki', n: RULES.capsulePrice });
    cap.c.pay(cap.a, 500);
    expect(cap.now()).toEqual({ ok: true });
    cap.c.engine.capsule(cap.a.agent());
    expect(cap.now()).toEqual({ ok: false, why: 'used' });
    for (const what of ['pets', 'expedition'] as const) {
      const p = at(what);
      expect(p.now()).toEqual({ ok: false, why: 'no_pet' });
      p.c.give(p.a, ITEMS.find((i) => i.slot === 'pet')!.id);
      expect(p.now()).toEqual({ ok: true });
      p.c.engine.expedition(p.a.agent(), p.c.items(p.a)[0]!.id);
      expect(p.now()).toMatchObject({ ok: false });
    }
    expect(at('cook').now()).toEqual({ ok: false, why: 'food' });
    expect(at('social').now()).toEqual({ ok: false, why: 'alone' });
    const o = at('omikuji');
    expect(o.now()).toEqual({ ok: true });
    o.c.engine.omikuji(o.a.agent());
    expect(o.now()).toEqual({ ok: false, why: 'used' });
  });
});
