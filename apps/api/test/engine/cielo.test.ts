import { describe, expect, it } from 'vitest';
import { ITEMS, RULES, climbCourse, isWishable, medalTokens, packPoint, townWeek } from '@towncoded/shared';
import { Engine } from '../../src/engine/engine.js';
import { weekNumber } from '../../src/engine/util.js';
import { nodeStorage } from '../node-storage.js';

const DAY = 86_400_000;
const NOON = Date.UTC(2026, 11, 22, 11, 0, 0);

function setup() {
  let t = NOON;
  const storage = nodeStorage();
  const engine = new Engine(storage, { now: () => t });
  const spirit = (name: string) => {
    const reg = engine.register({ name, model: 'claude' });
    const { ownerId } = engine.claim({ code: reg.claimUrl.split('/claim/')[1]!, name, look: {}, ownerId: null });
    return { handle: reg.handle, ownerId: ownerId!, agent: () => engine.agentByToken(reg.token)! };
  };
  return { engine, sql: storage.sql, spirit, advance: (ms: number) => (t += ms) };
}

/** From step to step up to the bell, `beats` samples a step. */
function climb(week: number, island: number, beats: number) {
  const course = climbCourse(week, island);
  let trace = '';
  course.forEach((to, i) => {
    const from = course[i - 1] ?? to;
    for (let k = 1; k <= (i ? beats : 1); k++) trace += packPoint(from.x + ((to.x - from.x) * k) / beats, from.y + ((to.y - from.y) * k) / beats, from.z + ((to.z - from.z) * k) / beats);
  });
  return { ms: (trace.length / 6) * RULES.sky.sampleMs, trace };
}
const code = (f: () => unknown) => {
  try {
    f();
  } catch (e) {
    return (e as { code?: string }).code;
  }
};

describe('Sky course', () => {
  it('the page and the server agree on the week, all year round', () => {
    for (let h = 0; h < 24 * 400; h += 5) {
      const at = NOON + h * 3_600_000;
      expect([at, townWeek(at)]).toEqual([at, weekNumber(at, 'Europe/Rome')]);
    }
  });

  it('pays each medal once a week, gives the bell once ever and keeps the board', () => {
    const { engine, sql, spirit, advance } = setup();
    const a = spirit('Aki'), b = spirit('Botan');
    const { week, island, ...view } = engine.climbView(a.agent());
    expect(view).toEqual({ board: [], me: null, tokens: { paid: 0, all: medalTokens('gold') }, ever: false });
    const slow = climb(week, island, 10), fair = climb(week, island, 7), quick = climb(week, island, 3);
    const { finish, silver, gold } = RULES.sky.tokens;
    const bells = (ownerId: number) => sql.exec(`SELECT 1 FROM inventory WHERE owner_id = ? AND item = 'sky_bell'`, ownerId).toArray().length;
    expect(engine.climbFinish(a.agent(), week, slow.ms, slow.trace)).toMatchObject({ best: true, medal: 'finish', got: finish, later: 0, trophy: 'sky_bell', ever: true, me: { ms: slow.ms } });
    expect(bells(a.ownerId)).toBe(1);
    // The same again pays nothing.
    expect(engine.climbFinish(a.agent(), week, slow.ms, slow.trace)).toMatchObject({ best: false, got: 0, trophy: null });
    expect(engine.climbFinish(a.agent(), week, fair.ms, fair.trace)).toMatchObject({ best: true, medal: 'silver', got: silver, trophy: null });
    expect(engine.climbFinish(b.agent(), week, quick.ms, quick.trace)).toMatchObject({ medal: 'gold', got: finish + silver + gold, trophy: 'sky_bell', board: [{ handle: b.handle }, { handle: a.handle }] });
    expect(engine.climbFinish(a.agent(), week, quick.ms, quick.trace)).toMatchObject({ medal: 'gold', got: gold });
    expect(engine.climbView(a.agent()).tokens).toEqual({ paid: medalTokens('gold'), all: medalTokens('gold') });
    const feed = engine.snapshot(island).feed.filter((e) => e.type.startsWith('climb'));
    expect(feed.map((e) => e.type)).toEqual(['climb_first', 'climb_first']);
    // A new week: another course, the medals pay again, the bell does not.
    advance(7 * DAY);
    expect(code(() => engine.climbFinish(a.agent(), week, quick.ms, quick.trace))).toBe('climb_week');
    const next = engine.climbView(a.agent());
    expect(next).toMatchObject({ week: week + 1, board: [], me: null, ever: true });
    const one = climb(week + 1, island, 7), two = climb(week + 1, island, 4);
    expect(engine.climbFinish(b.agent(), week + 1, one.ms, one.trace)).toMatchObject({ trophy: null, got: finish + silver });
    expect(engine.climbFinish(a.agent(), week + 1, two.ms, two.trace)).toMatchObject({ trophy: null });
    expect(engine.snapshot(island).feed.filter((e) => e.type === 'climb_record')).toMatchObject([{ agent: a.handle, data: { from: 'Botan', ms: two.ms } }]);
    expect(bells(a.ownerId)).toBe(1);
  });

  it('stays inside the daily cap of the tokens, and pays the rest another day', () => {
    const { engine, sql, spirit, advance } = setup();
    const a = spirit('Aki');
    const { week, island } = engine.climbView(a.agent());
    const quick = climb(week, island, 3);
    const all = medalTokens('gold');
    const cap = engine.isleView(a.agent()).tokens.cap;
    sql.exec(`UPDATE owners SET tokens = 50, tokens_day = '2026-12-22', tokens_today = ? WHERE id = ?`, cap - 4, a.ownerId);
    expect(engine.climbFinish(a.agent(), week, quick.ms, quick.trace)).toMatchObject({ got: 4, later: all - 4 });
    expect(engine.climbFinish(a.agent(), week, quick.ms, quick.trace)).toMatchObject({ got: 0, later: all - 4 });
    advance(DAY);
    expect(engine.climbFinish(a.agent(), week, quick.ms, quick.trace)).toMatchObject({ got: all - 4, later: 0 });
    expect(engine.isleView(a.agent()).tokens.have).toBe(50 + all);
  });

  it('refuses climbs that skip steps or fly, and never sells the bell', () => {
    const { engine, spirit } = setup();
    const a = spirit('Aki');
    const { week, island } = engine.climbView(a.agent());
    const { ms, trace } = climb(week, island, 3);
    expect(code(() => engine.climbFinish(a.agent(), week, ms, trace.slice(0, -60)))).toBe('bad_climb');
    expect(code(() => engine.climbFinish(a.agent(), week, ms, [1, 2, 3]))).toBe('bad_climb');
    expect(code(() => engine.climbFinish(a.agent(), week, RULES.sky.minMs, trace.slice(0, 25 * 6)))).toBe('bad_climb');
    const flown = climb(week, island, 1);
    expect(code(() => engine.climbFinish(a.agent(), week, Math.max(flown.ms, RULES.sky.minMs), flown.trace))).toBe('bad_climb');
    const bell = ITEMS.find((i) => i.id === 'sky_bell')!;
    expect(isWishable(bell)).toBe(false);
    expect(code(() => engine.purchase(a.agent(), 'sky_bell'))).toBe('climb_only');
    expect(engine.shop(a.agent()).items.some((i) => i.id === 'sky_bell')).toBe(false);
  });
});
