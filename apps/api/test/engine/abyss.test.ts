import { describe, expect, it } from 'vitest';
import {
  FIGHT_CLASSES, ABYSS_CURSES, AbyssRun, HEROES, ITEMS, RULES, YOKAI, PALS, FAMILIARS, abyssFloor, abyssLand, abyssWeek, deepScore,
  palKind, readDeep, readAbyss, sayAbyss, startOfFloor, type AbyssEvent, type AbyssMessage, type Pal, type StrollStep,
} from '@towncoded/shared';
import { AbyssHall } from '../../src/abyss.js';
import { Engine, GameError } from '../../src/engine/engine.js';
import { nodeStorage } from '../node-storage.js';
import { SKILLS, descend } from './abyssBot.js';

const R = RULES.abyss;
const DAY = 86_400_000;
const code = (fn: () => unknown) => {
  try {
    fn();
    return 'ok';
  } catch (e) {
    return e instanceof GameError ? e.code : String(e);
  }
};

describe('the pagoda of a week', () => {
  it('is the same for everybody, changes on monday, and shows every boss and every curse', () => {
    expect(abyssWeek(120)).toEqual(abyssWeek(120));
    expect(abyssWeek(120).floors).not.toEqual(abyssWeek(121).floors);
    const weeks = Array.from({ length: 36 }, (_, i) => abyssWeek(100 + i));
    expect(new Set(weeks.map((w) => w.boss)).size).toBe(YOKAI.length);
    expect(new Set(weeks.map((w) => `${w.boss} ${w.curse}`)).size).toBe(YOKAI.length * ABYSS_CURSES.length);
  });

  it('puts firm floor under whoever arrives, under the doors, the fires and the way down', () => {
    for (let week = 1; week <= 80; week++)
      for (const plan of abyssWeek(week).floors) {
        const land = abyssLand(plan, new Set());
        for (let i = 0; i < HEROES; i++) {
          const at = startOfFloor(plan, i);
          expect(land(at.x, at.z), `week ${week} ${plan.kind} start ${i}`).toBe(true);
        }
        for (const [x, z] of plan.doors) expect(land(x, z), `week ${week} ${plan.kind} door ${x} ${z}`).toBe(true);
        for (const [x, z] of plan.fires ?? []) expect(land(x, z)).toBe(true);
        if (plan.goal) expect(land(plan.goal.x, plan.goal.z)).toBe(true);
        expect(new Set(plan.slabs.map((s) => s.id)).size).toBe(plan.slabs.length);
      }
  });

  it('has bridges one can walk to the end of', () => {
    for (let week = 1; week <= 40; week++) {
      const plan = abyssWeek(week).floors[1]!, land = abyssLand(plan, new Set());
      const seen = new Set<string>(), next = [[Math.round(plan.start.x / 0.3), Math.round(plan.start.z / 0.3)]];
      let there = false;
      while (next.length && !there) {
        const [x, z] = next.pop()!;
        const key = `${x},${z}`;
        if (seen.has(key) || !land(x! * 0.3, z! * 0.3)) continue;
        seen.add(key);
        there = Math.hypot(x! * 0.3 - plan.goal!.x, z! * 0.3 - plan.goal!.z) < 1;
        next.push([x! + 1, z!], [x! - 1, z!], [x!, z! + 1], [x!, z! - 1]);
      }
      expect(there, `week ${week}`).toBe(true);
    }
  });
});

describe('a descent', () => {
  it('always comes to an end, with every boss, every curse, alone and together', () => {
    for (let week = 200; week < 212; week++)
      for (const [party, hard, skill] of [[1, false, 'great'], [4, true, 'good']] as const) {
        const t = descend(week, party, SKILLS[skill], week, hard);
        expect(t.stuck, `week ${week} x${party}`).toBeUndefined();
        expect(t.floor).toBeGreaterThanOrEqual(0);
        // Each boss straight from its door too, or the good ones would seldom be seen.
        expect(descend(week, party, SKILLS.great, week + 7, hard, 5).stuck, `boss of week ${week} x${party}`).toBeUndefined();
      }
  }, 120_000);

  it('is safe with the abilities of every class, also when one blow brings down many or comes back to who has gone', () => {
    for (const cls of FIGHT_CLASSES)
      for (let i = 0; i < 6; i++) expect(descend(300 + i, 1 + (i % 3), SKILLS.good, 11 + i * 7, false, 0, false, cls).stuck, `${cls} ${i}`).toBeUndefined();
  }, 120_000);

  it('is super hard but not impossible: a good player wins now and then, a new one never at the first try', () => {
    let good = 0, fresh = 0;
    for (let i = 0; i < 48; i++) {
      if (descend(300 + (i % 6), 1, SKILLS.great, i).won) good++;
      if (descend(300 + (i % 6), 1, SKILLS.new, i).won) fresh++;
    }
    expect(good).toBeGreaterThan(1);
    expect(good).toBeLessThan(30);
    expect(fresh).toBeLessThan(4);
  }, 120_000);

  it('goes on below the bottom, with firm floor and another boss each time', () => {
    for (let week = 1; week <= 30; week++)
      for (let n = 6; n < 20; n++) {
        const { plan, boss } = abyssFloor(week, n), land = abyssLand(plan, new Set());
        expect(plan.kind).toBe(abyssWeek(week).floors[n % 6]!.kind);
        for (let i = 0; i < HEROES; i++) expect(land(startOfFloor(plan, i).x, startOfFloor(plan, i).z)).toBe(true);
        expect(boss === abyssWeek(week).boss).toBe(false);
      }
    // Straight to the boss, then as deep as they get: harder and harder, so it always ends.
    const deep = Array.from({ length: 24 }, (_, i) => descend(300 + (i % 6), 1 + (i % 2), SKILLS.great, i, false, 5, false, 'samurai', { deep: true }));
    expect(deep.every((t) => t.stuck === undefined)).toBe(true);
    const floors = deep.map((t) => t.floor);
    expect(Math.max(...floors)).toBeGreaterThan(6);
    expect(Math.max(...floors)).toBeLessThan(20);
  }, 120_000);
  it('has one help of the familiar for each stretch of six floors, whatever the familiar', () => {
    expect(new Set(Object.keys(FAMILIARS).map(palKind)).size).toBe(PALS.length);
    for (const model of Object.keys(FAMILIARS)) {
      const c = alone(2, { model, stage: 2 });
      c.run.word(0, 'pal', c.now());
      expect(c.run.heroes[0]!.pal!.used, 'before it begins').toBe(false);
      c.stay(R.readyMs + 4000);
      const h = c.run.heroes[0]!;
      Object.assign(h.f, { hp: 40, ki: 10 });
      for (const f of c.run.standing()) Object.assign(f.f, { x: h.f.x + 1.5, z: h.f.z });
      expect(c.run.standing().length).toBeGreaterThan(0);
      c.run.word(0, 'pal', c.now());
      expect(h.pal!.used, model).toBe(true);
      const said = c.said.filter((e) => e.k === 'pal').length;
      c.run.word(0, 'pal', c.now());
      expect(c.said.filter((e) => e.k === 'pal').length).toBe(said);
      expect(c.run.view(c.now()).who[0]!.pal).toEqual({ model, stage: 2, used: true });
      (c.run as unknown as { enter(n: number): void }).enter(6);
      expect(h.pal!.used).toBe(false);
    }
  });
  it('helps, but does not win by itself', () => {
    const wins = (pal?: { model: string; stage: 3 }) => Array.from({ length: 36 }, (_, i) => descend(300 + (i % 6), 1, SKILLS.great, i, false, 0, false, undefined, { pal })).filter((t) => t.won).length;
    for (const model of ['claude', 'gemini', 'grok']) expect(wins({ model, stage: 3 })).toBeLessThan(26);
  }, 120_000);

  const alone = (n = 1, pal?: Pal, week = 200) => {
    const said: AbyssEvent[] = [];
    let now = 1e6;
    const run = new AbyssRun(week, false, Array.from({ length: n }, (_, i) => ({ handle: `p${i}`, name: `P${i}`, aura: null, style: 'fists' as const, pal })), now, { say: (e) => void said.push(e), changed: () => undefined, cleared: () => undefined, over: () => undefined, random: () => 0.5 });
    run.begin(now);
    const stay = (ms: number) => {
      for (const end = now + ms; now < end; ) {
        now += 50;
        for (const h of run.heroes) h.f.seen = now;
        run.tick(now);
      }
    };
    return { run, said, stay, now: () => now };
  };
  it('gives back whoever falls alone once, then it is over', () => {
    const c = alone();
    c.stay(R.readyMs + 200);
    const off = () => c.run.step(0, [4000, 0, -300, 0], c.now());
    const fall = () => {
      // One long step at a time would not be believed: the void is reached from the edge.
      Object.assign(c.run.heroes[0]!.f, { x: 40, z: 0, y: -2.9, seen: c.now() - 500 });
      off();
    };
    fall();
    expect(c.run.heroes[0]!).toMatchObject({ state: 'up', charm: false });
    expect(c.said.some((e) => e.k === 'warp')).toBe(true);
    c.stay(3000);
    fall();
    expect(c.run.phase).toBe('over');
    expect(c.run.end).toEqual({ won: false, floor: 0 });
  });
  it('lets a friend lift who is down', () => {
    const c = alone(2);
    c.stay(R.readyMs + 200);
    for (const f of c.run.standing()) c.run.remove(f, 'gone');
    const [a, b] = c.run.heroes;
    (c.run as unknown as { fallen(i: number): void }).fallen(0);
    expect(a!.state).toBe('down');
    for (let i = 0; i < R.down.liftMs / 50 + 2 && a!.state === 'down'; i++) {
      Object.assign(b!.f, { x: a!.f.x + 1, z: a!.f.z, hp: 100 });
      c.stay(50);
    }
    expect(a!).toMatchObject({ state: 'up', lifts: R.down.lifts - 1 });
  });
  it('friends never hurt each other', () => {
    const c = alone(2);
    c.stay(R.readyMs + 200);
    const [a, b] = c.run.heroes;
    Object.assign(a!.f, { x: 0, z: 0 });
    Object.assign(b!.f, { x: 0, z: 1 });
    a!.yaw = 0;
    const hp = b!.f.hp;
    for (const f of c.run.standing()) c.run.remove(f, 'gone');
    c.run.press(0, 'fast', c.now());
    c.stay(200);
    expect(b!.f.hp).toBe(hp);
  });
  /** Foes of this kind around the player, who looks at them; everybody else is sent away. */
  const among = (kind: 'lantern' | 'armour' | 'double', at: [number, number][]) => {
    const c = alone();
    c.stay(R.readyMs + 200);
    for (const f of c.run.standing()) c.run.remove(f, 'gone');
    const me = c.run.heroes[0]!;
    Object.assign(me.f, { x: 0, z: 0, y: 0, ki: 100 });
    const foes = at.map(([x, z]) => {
      const f = c.run.spawn(kind, x, z, { risen: true, hp: 500 })!;
      // They only stand there.
      Object.assign(f, { wake: Infinity, stun: Infinity });
      return f;
    });
    const lost = () => foes.map((f) => Math.round(500 - f.f.hp));
    return { ...c, foes, lost };
  };
  it('a quick blow strikes every foe within reach, and nobody farther', () => {
    const c = among('lantern', [[0, 1.2], [1.4, 0], [-1, -1], [0, 4]]);
    c.run.press(0, 'fast', c.now());
    c.stay(250);
    const [a, b, d, far] = c.lost();
    expect(a).toBeGreaterThan(0);
    expect([b, d]).toEqual([a, a]);
    expect(far).toBe(0);
  });
  it('the aura fills up to the top also in the weeks of the veil, only slower, and the pages hear it all the time', () => {
    const veil = Array.from({ length: 60 }, (_, i) => i).find((i) => abyssWeek(200 + i).curse === 'veil')! + 200;
    const plain = abyssWeek(200).curse === 'veil' ? 201 : 200;
    const ms = (week: number) => {
      const c = alone(1, undefined, week);
      c.stay(R.readyMs + 200);
      for (const f of c.run.standing()) c.run.remove(f, 'gone');
      const me = c.run.heroes[0]!;
      Object.assign(me, { safe: Infinity });
      me.f.ki = 60;
      c.run.press(0, 'aura', c.now());
      let n = 0;
      for (; me.f.ki < 100 && n < 6000; n += 50) c.stay(50);
      expect(c.run.places().k[0]).toBe(100);
      return n;
    };
    const slow = ms(veil);
    expect(slow).toBeLessThan(6000);
    expect(slow).toBeGreaterThan(ms(plain));
  });
  it('a blow that something stops does not put out the aura, nor an ability on its way', () => {
    const c = among('lantern', [[0, 3]]);
    const me = c.run.heroes[0]!;
    me.f.own = 'miko';
    c.run.press(0, 'aura', c.now());
    me.safe = c.now() + 1000;
    c.run.combat.harm(c.foes[0]!.slot, 0, { damage: 10, push: 6, lift: 1, stun: 400 }, c.now());
    expect(c.said.at(-1)).toMatchObject({ k: 'hit', how: 'block', stun: 0 });
    expect(me.f.lit).not.toBeNull();
    expect(me.f.stunned).toBe(0);
    c.run.press(0, 'skill', c.now());
    c.run.combat.harm(c.foes[0]!.slot, 0, { damage: 10, push: 6, lift: 1, stun: 400 }, c.now());
    c.stay(300);
    expect(c.said.some((e) => e.k === 'hit' && e.blow === 'bell')).toBe(true);
  });
  it('an ability pressed a moment before the hands are free is not lost', () => {
    const c = among('lantern', [[0, 3]]);
    c.run.heroes[0]!.f.own = 'miko';
    c.run.press(0, 'bolt', c.now());
    c.stay(RULES.fight.bolt.busy - 100);
    c.run.press(0, 'skill', c.now());
    c.stay(200);
    expect(c.said.some((e) => e.k === 'skill' && e.s === 'bell')).toBe(true);
  });
  it('a small shot goes through the small ones, and armour stops it', () => {
    const c = among('lantern', [[0, 2], [0, 3.6], [0, 5.2]]);
    c.run.press(0, 'bolt', c.now());
    c.stay(900);
    expect(c.lost().every((n) => n > 0 && n === c.lost()[0])).toBe(true);
    expect(c.said.filter((e) => e.k === 'hit' && e.on)).toHaveLength(3);
    const d = among('armour', [[0, 2], [0, 4]]);
    d.foes.forEach((f) => (f.stun = Infinity));
    d.run.press(0, 'bolt', d.now());
    d.stay(900);
    expect(d.lost()[0]).toBeGreaterThan(0);
    expect(d.lost()[1]).toBe(0);
  });
  it('a big shot bursts on who stands close to where it lands', () => {
    const c = among('lantern', [[0, 3], [1.5, 3.4], [0, 8]]);
    c.run.combat.shoot(0, 'blast', c.foes[0]!.f, c.now());
    c.stay(700);
    const [a, b, far] = c.lost();
    expect(a).toBeGreaterThan(0);
    expect(b).toBe(a);
    expect(far).toBe(0);
  });
  it('a seal takes everybody who stands on it', () => {
    const c = among('lantern', [[0.5, 0.5], [-0.5, 0.5], [0, 3]]);
    c.run.heroes[0]!.f.own = 'onmyoji';
    c.run.press(0, 'skill', c.now());
    c.stay(2500);
    const [a, b, far] = c.lost();
    expect(a).toBeGreaterThan(0);
    expect(b).toBe(a);
    expect(far).toBe(0);
  });
  it('a wide blow does not find the real one among the false faces', () => {
    const c = among('double', [[0, 1.2], [1.4, 0], [-1.3, 0]]);
    c.run.press(0, 'fast', c.now());
    c.stay(250);
    expect(c.lost().filter((n) => n > 0)).toHaveLength(1);
  });
  it('reads only its own words', () => {
    expect(readAbyss(sayAbyss('join', 12))).toEqual({ word: 'join', id: 12 });
    for (const bad of ['{"d":"open "}', '{"d":"win"}', '{"d":"join","i":-1}', 7, null, '{"d":"leave"}x']) expect(readAbyss(bad)).toBeNull();
  });
});

function world() {
  // A wednesday at noon.
  let t = Date.UTC(2026, 11, 23, 11);
  const storage = nodeStorage();
  const engine = new Engine(storage, { now: () => t, chance: () => false });
  const player = (name: string) => {
    const reg = engine.register({ name, model: 'claude' });
    const { ownerId } = engine.claim({ code: reg.claimUrl.split('/claim/')[1]!, name, look: {}, ownerId: null });
    return { o: ownerId!, agent: () => engine.agentByToken(reg.token)! };
  };
  const sql = (q: string, ...a: unknown[]) => storage.sql.exec(q, ...(a as never[])).toArray() as Record<string, any>[];
  const sound = () => {
    expect(engine.audit_supply().ok).toBe(true);
    expect(engine.verifyChain(true).ok).toBe(true);
  };
  return { engine, player, sql, sound, now: () => t, pass: (ms: number) => (t += ms) };
}

describe('what it pays', () => {
  it('pays each floor once a week, and the mask of a boss once and for all', () => {
    const c = world(), a = c.player('Aki'), week = c.engine.abyssWeekNow(), { boss } = abyssWeek(week);
    const before = a.agent().balance;
    const all = () => [1, 2, 3, 4, 5, 6].map((f) => c.engine.abyssCleared([a.o], week, f, false).get(a.o)!);
    const got = all();
    expect(got.map((g) => g.ki)).toEqual(R.prize.ki);
    expect(got[5]).toMatchObject({ tokens: R.prize.tokens, seals: R.prize.seals, item: `abyss_mask_${boss}` });
    expect(a.agent().balance - before).toBe(R.prize.ki.reduce((x, y) => x + y, 0));
    expect(a.agent().head).toBe(`abyss_mask_${boss}`);
    expect(all().every((g) => !g.ki && !g.tokens && !g.seals && !g.item)).toBe(true);
    // Another week with another master: everything again, and a new mask.
    expect(c.engine.abyssCleared([a.o], week + 1, 6, false).get(a.o)).toMatchObject({ ki: R.prize.ki[5], item: `abyss_mask_${abyssWeek(week + 1).boss}` });
    c.sound();
  });
  it('pays a little below the bottom, once a week, and ranks who gets deepest and fastest', () => {
    const c = world(), a = c.player('Aki'), b = c.player('Ben'), week = c.engine.abyssWeekNow();
    expect(readDeep(deepScore(9, 123_456))).toEqual({ floor: 9, ms: 123_456 });
    const before = c.engine.abyssCard(a.agent()).seals;
    expect(c.engine.abyssDeeper([a.o, b.o], week, 7, 500_000).get(a.o)).toEqual({ ki: 0, tokens: R.deep.tokens, seals: 0, deepest: true });
    expect(c.engine.abyssDeeper([a.o], week, 7, 600_000).get(a.o)).toEqual({ ki: 0, tokens: 0, seals: 0 });
    expect(c.engine.abyssDeeper([a.o], week, 12, 900_000).get(a.o)).toMatchObject({ seals: R.deep.seals, deepest: true });
    expect(c.engine.abyssDeeper([a.o], week, 13, 950_000).get(a.o)).toEqual({ ki: 0, tokens: 0, seals: 0, deepest: true });
    c.engine.abyssBack([a.o], 13);
    const card = c.engine.abyssCard(a.agent());
    expect(card.deep.map((r) => [r.name, r.floor, r.ms])).toEqual([['Aki', 13, 950_000], ['Ben', 7, 500_000]]);
    expect(card.seals - before).toBe(R.deep.seals);
    c.sound();
  });
  it('takes along the familiar whose AI has worked the most', () => {
    const c = world(), a = c.player('Aki');
    expect(c.engine.abyssPal(a.o)).toEqual({ model: 'claude', stage: 0 });
    c.sql(`INSERT INTO agent_keys (agent_id, token_hash, hint, model, created_at, minutes) VALUES (?, 'x', 'x', 'gemini', 1, 3500)`, a.agent().id);
    expect(c.engine.abyssPal(a.o)).toEqual({ model: 'gemini', stage: 2 });
  });
  it('pays the nightmare besides, and who helps a friend win for the first time', () => {
    const c = world(), a = c.player('Aki'), b = c.player('Ben'), week = c.engine.abyssWeekNow();
    c.engine.abyssCleared([a.o], week, 6, false);
    const hard = c.engine.abyssCleared([a.o], week, 6, true).get(a.o)!;
    expect(hard).toMatchObject({ ki: R.prize.hardKi, tokens: R.prize.hardTokens, seals: R.prize.hardSeals });
    const both = c.engine.abyssCleared([a.o, b.o], week, 6, false);
    expect(both.get(b.o)).toMatchObject({ ki: R.prize.ki[5], tokens: R.prize.tokens });
    expect(both.get(a.o)).toMatchObject({ ki: 0, tokens: R.prize.help, help: true });
    // Once a day.
    expect(c.engine.abyssCleared([a.o, c.player('Cho').o], week, 6, false).get(a.o)!.tokens).toBe(0);
    c.sound();
  });
  it('opens one descent a day, one more for each task of the AI, two at most', () => {
    const c = world(), a = c.player('Aki');
    const down = () => {
      c.engine.abyssAllowed(a.o, false);
      c.engine.abyssEnd(c.engine.abyssStart([a.o], false).get(a.o)!, 2, false, 60_000);
    };
    down();
    expect(code(down)).toBe('abyss_spent');
    c.sql(`INSERT INTO daily (agent_id, day, tasks, minutes) VALUES (?, '2026-12-23', 9, 30)`, a.agent().id);
    down();
    down();
    expect(code(down)).toBe('abyss_spent');
    c.pass(DAY);
    down();
    // A descent cut by a restart is not counted.
    c.pass(DAY);
    c.engine.abyssStart([a.o], false);
    expect(code(() => c.engine.abyssAllowed(a.o, false))).toBe('ok');
    expect(code(() => c.engine.abyssAllowed(a.o, true))).toBe('abyss_locked');
    c.engine.abyssCleared([a.o], 5, 6, false);
    expect(code(() => c.engine.abyssAllowed(a.o, true))).toBe('ok');
  });
  it('ranks the best time alone and of each group, and forgets old weeks', () => {
    const c = world(), a = c.player('Aki'), b = c.player('Ben');
    const run = (who: number[], ms: number) => who.map((o, i) => c.engine.abyssEnd([...c.engine.abyssStart(who, false).values()][i]!, 6, true, ms));
    expect(run([a.o], 300_000)).toEqual([true]);
    expect(run([a.o], 320_000)).toEqual([false]);
    expect(run([b.o], 200_000)).toEqual([true]);
    // Too fast to be true: paid like the others, never ranked.
    run([b.o], R.minMs - 1);
    const rows = c.engine.abyssStart([a.o, b.o], false);
    for (const id of rows.values()) c.engine.abyssEnd(id, 6, true, 250_000);
    const card = c.engine.abyssCard(a.agent());
    expect(card.solo.map((r) => [r.names, r.ms])).toEqual([[['Ben'], 200_000], [['Aki'], 300_000]]);
    expect(card.team.map((r) => [r.names, r.ms])).toEqual([[['Aki', 'Ben'], 250_000]]);
    expect(card.best).toEqual({ solo: 300_000, team: 250_000 });
    c.pass((R.keepWeeks + 2) * 7 * DAY);
    c.engine.tick();
    expect(c.sql(`SELECT * FROM abyss_runs`)).toHaveLength(0);
  });
  it('sells its things for seals only, one each, and nothing else sells them', () => {
    const c = world(), a = c.player('Aki');
    const items = ITEMS.filter((i) => i.seals || i.mask);
    expect(items).toHaveLength(10);
    for (const i of items) {
      expect([i.price, i.tradable, i.capsule, i.found, i.tokens]).toEqual([0, false, undefined, undefined, undefined]);
      expect(code(() => c.engine.purchase(a.agent(), i.id))).toBe('abyss_only');
    }
    expect(code(() => c.engine.abyssBuy(a.agent(), 'abyss_lantern'))).toBe('few_seals');
    expect(code(() => c.engine.abyssBuy(a.agent(), 'abyss_mask_kappa'))).toBe('unknown_item');
    c.sql(`UPDATE owners SET seals = 40 WHERE id = ?`, a.o);
    for (const i of items.filter((i) => i.seals)) c.engine.abyssBuy(a.agent(), i.id);
    expect(c.engine.abyssCard(a.agent())).toMatchObject({ seals: 40 - 2 - 5 - 8 - 15 });
    expect(c.engine.abyssCard(a.agent()).shop.every((i) => i.owned)).toBe(true);
    expect(code(() => c.engine.abyssBuy(a.agent(), 'aura_abyss'))).toBe('already_owned');
    // The Nue is an egg first.
    expect(c.sql(`SELECT kind FROM mounts`).map((r) => r.kind)).toContain('nue_abyss');
    c.sound();
  });
});

describe('the gate', () => {
  function gate() {
    const c = world(), box = new Map<number, AbyssMessage[]>(), island: unknown[] = [], away = new Set<number>();
    const hall = new AbyssHall({
      now: c.now, toWalker: (o, m) => void box.set(o, [...(box.get(o) ?? []), m]), toIsland: (_, m) => void island.push(m),
      who: (o) => c.engine.contender(o), free: (o) => !away.has(o), allowed: (o, h) => c.engine.abyssAllowed(o, h), week: () => c.engine.abyssWeekNow(), moved: () => undefined,
      start: (o, h) => c.engine.abyssStart(o, h), end: (...a) => c.engine.abyssEnd(...a), cleared: (...a) => c.engine.abyssCleared(...a),
      deeper: (...a) => c.engine.abyssDeeper(...a), back: (...a) => c.engine.abyssBack(...a), pal: (o) => c.engine.abyssPal(o),
    });
    const say = (p: { o: number }, w: Parameters<typeof sayAbyss>[0], id?: number) => hall.hear(p.o, sayAbyss(w, id));
    const last = (p: { o: number }, type: string) => (box.get(p.o) ?? []).filter((m) => m.type === type).at(-1) as any;
    const run = (ms: number, keep: { o: number }[] = []) => {
      for (let i = 0; i < ms; i += 50) {
        c.pass(50);
        for (const p of keep) hall.step(p.o, [0, 0, 0, 0, 0] as StrollStep);
        hall.tick();
      }
    };
    return { ...c, hall, say, last, run, island, away };
  }
  it('a descent that cannot be written down leaves nobody waiting at the gate', () => {
    const c = gate(), a = c.player('Aki'), b = c.player('Ben');
    c.say(a, 'open');
    c.say(b, 'join', c.last(a, 'abyss').v.id);
    c.engine.abyssStart = () => { throw new Error('the allowance of the day is over'); };
    expect(() => c.say(a, 'go')).toThrow('allowance');
    expect([c.hall.busy, c.hall.waiting(a.o), c.hall.waiting(b.o), c.hall.inside(a.o)]).toEqual([false, false, false, false]);
    expect(c.last(b, 'abyss_off')).toBeTruthy();
    // When time is up they go by themselves: the clock must not stop there either.
    c.say(a, 'open');
    c.say(b, 'join', c.last(a, 'abyss').v.id);
    expect(() => c.run(R.gatherMs + 100)).toThrow('allowance');
    c.hall.tick();
    expect(c.hall.busy).toBe(false);
  });
  it('gathers friends, goes when the first says so, and tells everybody the same floor', () => {
    const c = gate(), a = c.player('Aki'), b = c.player('Ben');
    c.say(a, 'open');
    const { id } = c.last(a, 'abyss').v;
    c.say(b, 'join', id);
    expect(c.last(b, 'abyss')).toMatchObject({ me: 1, v: { phase: 'gather', who: [{ name: 'Aki' }, { name: 'Ben' }] } });
    expect(c.hall.current(1)).toHaveLength(1);
    c.say(b, 'go');
    expect(c.last(b, 'abyss_no').code).toBe('abyss_host');
    c.say(a, 'go');
    expect(c.hall.inside(a.o) && c.hall.inside(b.o)).toBe(true);
    expect(c.hall.current(1)).toHaveLength(0);
    c.run(R.readyMs + 2500, [a, b]);
    expect(c.last(a, 'abyss').v).toMatchObject({ phase: 'play', floor: 1 });
    expect(c.last(a, 'abyss_at').f.length).toBeGreaterThan(0);
    // The view never says what only the server knows.
    expect(JSON.stringify(c.last(a, 'abyss'))).not.toContain(`"ownerId"`);
    c.say(b, 'leave');
    expect(c.hall.inside(b.o)).toBe(false);
    expect(c.last(b, 'abyss_off')).toBeTruthy();
    c.run(R.silenceMs + R.overMs + 11_000);
    expect(c.hall.busy).toBe(false);
    expect(c.sql(`SELECT done FROM abyss_runs`)).toEqual([{ done: 1 }, { done: 1 }]);
  });
  it('sends home who only looks, and who is busy cannot come in', () => {
    const c = gate(), a = c.player('Aki');
    c.away.add(a.o);
    c.say(a, 'open');
    expect(c.last(a, 'abyss_no').code).toBe('fight_busy');
    c.away.clear();
    c.say(a, 'open-hard');
    expect(c.last(a, 'abyss_no').code).toBe('abyss_locked');
    c.say(a, 'open');
    c.run(R.gatherMs + 100);
    expect(c.hall.busy).toBe(false);
  });
  it('gives everything again to whoever comes back in time', () => {
    const c = gate(), a = c.player('Aki');
    c.say(a, 'open');
    c.say(a, 'go');
    c.run(R.readyMs + 3000, [a]);
    expect(c.hall.arrive(a.o)).toBe(true);
    expect(c.last(a, 'abyss').foes.length).toBeGreaterThan(0);
  });
});
