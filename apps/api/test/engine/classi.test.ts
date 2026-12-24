import { describe, expect, it } from 'vitest';
import { CLASS_SKILLS, DOJO, FIGHT_CLASSES, Fight, RULES, Sparring, bodyOf, masterOf, readPick, seeded, type FightClass, type FightEvent, type FightMessage, type FightMove, type FightView, type FighterInfo, type PracticeLevel, type Side } from '@towncoded/shared';
import type { Contender } from '../../src/engine/fights.js';
import { appendFileSync } from 'node:fs';
import { FightHall } from '../../src/fights.js';

const F = RULES.fight, S = F.skills;

/** Two masters with a class each, from the first bell to the last. */
function duel(classes: [FightClass, FightClass], seed: number, level: PracticeLevel = 'hard') {
  let now = 1_000_000;
  const dice = seeded(`classi-${seed}-${classes}`);
  const masters: Sparring[] = [];
  const events: FightEvent[] = [];
  const fight = new Fight(1, 1 + (seed % 12), 0, masterOf(level, 1), masterOf(level, 2), now, (_, e) => {
    if (e) events.push(e);
    if (e) masters.forEach((m) => m.hear(e, now));
  }, [], () => undefined);
  for (const p of fight.who) Object.assign(p, DOJO);
  masters.push(new Sparring(fight, 0, level, now, dice), new Sparring(fight, 1, level, now, dice));
  fight.arrive(0, now);
  fight.arrive(1, now);
  fight.pick(0, classes[0], now);
  fight.pick(1, classes[1], now);
  for (const from = now; fight.phase !== 'over' && now - from < 400_000; ) {
    now += 50;
    masters.forEach((m) => m.tick(now));
    fight.tick(now);
  }
  return { winner: fight.end?.winner ?? null, events };
}

/** A duel driven by hand, on the open lawn: no trees and no luck. */
function ring(a: FightClass, b: FightClass, far = 1.8) {
  const at = { now: 1_000_000 };
  const said: { f: FightView; e?: FightEvent }[] = [];
  const told: [Side, FightClass][] = [];
  const info = (handle: string): FighterInfo => ({ handle, name: handle, aura: null, style: 'fists' });
  const fight = new Fight(1, 1, 0, info('a'), info('b'), at.now, (f, e) => said.push({ f, ...(e ? { e } : {}) }), [], (s, c) => told.push([s, c]));
  fight.arrive(0, at.now);
  fight.arrive(1, at.now);
  fight.pick(0, a, at.now);
  fight.pick(1, b, at.now);
  const pass = (ms: number) => {
    for (let i = 0; i < ms; i += 25) {
      at.now += 25;
      for (const p of fight.who) p.heard = p.seen = at.now;
      fight.tick(at.now);
    }
  };
  pass(F.readyMs + 50);
  const [p, q] = fight.who;
  // Towards the middle of the lawn, so that nothing ends over the edge.
  const [mx, mz] = [(p.x + q.x) / 2, (p.z + q.z) / 2], long = Math.hypot(p.x - q.x, p.z - q.z);
  const way = [(q.x - p.x) / long, (q.z - p.z) / long] as const;
  const place = (d: number) => {
    Object.assign(p, { x: mx - (way[0] * d) / 2, z: mz - (way[1] * d) / 2, y: 0 });
    Object.assign(q, { x: mx + (way[0] * d) / 2, z: mz + (way[1] * d) / 2, y: 0 });
  };
  place(far);
  p.ki = q.ki = F.ki;
  const act = (s: Side, m: FightMove) => fight.act(s, m, at.now);
  const events = () => said.flatMap((m) => (m.e ? [m.e] : []));
  const hits = (blow?: string) => events().filter((e) => e.k === 'hit' && (!blow || e.blow === blow)) as Extract<FightEvent, { k: 'hit' }>[];
  return { at, fight, p, q, said, told, pass, act, events, hits, place, gap: () => Math.hypot(p.x - q.x, p.z - q.z) };
}

describe('Classes of the duels', () => {
  it('nobody learns the class of the other before its first ability: not from the messages, not from who asks again', () => {
    const d = ring('oni', 'ninja');
    expect(d.told).toEqual([[0, 'oni'], [1, 'ninja']]);
    d.act(0, 'fast');
    d.pass(400);
    d.act(1, 'charge');
    d.pass(500);
    const words = JSON.stringify([d.said, d.fight.view(d.at.now)]);
    for (const c of FIGHT_CLASSES) expect(words).not.toContain(c);
    for (const c of FIGHT_CLASSES) for (const s of CLASS_SKILLS[c]) expect(words).not.toContain(`"${s}"`);
    expect(d.fight.view(d.at.now).picked).toEqual([true, true]);
    d.pass(500);
    d.act(0, 'art');
    expect(d.fight.view(d.at.now).who.map((w) => w.cls)).toEqual(['oni', undefined]);
    d.fight.leave(1, d.at.now);
    expect(d.fight.view(d.at.now).who.map((w) => w.cls)).toEqual(['oni', 'ninja']);
  });

  it('the hall tells a class to its owner only, takes the first choice, and chance chooses for who does not', () => {
    let now = 1_000_000;
    const mine: [number, unknown][] = [], all: FightMessage[] = [];
    const h = new FightHall({ now: () => now, homes: () => [], watched: () => false, pool: () => 1, bet: () => undefined, stake: () => 1, settle: () => undefined, walking: () => true, elsewhere: () => false, toOwner: (o, m) => mine.push([o, m]), toIsland: (_, m) => all.push(m), won: () => undefined, master: () => undefined, practiced: () => undefined });
    const who = (ownerId: number): Contender => ({ ownerId, handle: `s${ownerId}`, name: `S${ownerId}`, aura: null, style: 'fists', island: 1, rings: 0 });
    h.answer(2, h.ask(who(1), who(2)).ask.id, true);
    expect(all.at(-1)!.f).toMatchObject({ phase: 'pick', picked: [false, false] });
    expect(h.hear(1, '{"c":"miko"}')).toBe(true);
    h.hear(1, '{"c":"oni"}');
    expect(all.at(-1)!.f).toMatchObject({ phase: 'pick', picked: [true, false] });
    now += F.pickMs + 50;
    h.tick();
    expect(all.at(-1)!.f.phase).toBe('ready');
    const told = mine.filter(([, m]) => (m as { type: string }).type === 'fight_class') as [number, { cls: FightClass }][];
    expect(told.map(([o]) => o)).toEqual([1, 2]);
    expect(told[0]![1].cls).toBe('miko');
    expect(FIGHT_CLASSES).toContain(told[1]![1].cls);
    expect(JSON.stringify(all)).not.toContain('"cls"');
    // A page opened again is told once more, still alone.
    h.away(1);
    h.arrive(1);
    expect(mine.at(-1)).toMatchObject([1, { type: 'fight_class', cls: 'miko' }]);
    // The master chooses too, and nobody is told.
    h.practice(who(3), 'easy', null);
    expect(all.at(-1)!.f).toMatchObject({ phase: 'pick', picked: [false, true] });
    expect(JSON.stringify(all)).not.toContain('"cls"');
  });

  it('reads only the names of the classes', () => {
    expect(readPick('{"c":"oni"}')).toBe('oni');
    for (const bad of ['{"c":"wizard"}', '{"c":"oni","x":1}', 'oni', 7, null]) expect(readPick(bad)).toBeNull();
  });

  it('life, strength and speed differ: the same blow hurts more or less, and only who is fast is believed when running', () => {
    const plain = (a: FightClass, b: FightClass) => {
      const d = ring(a, b);
      d.act(0, 'fast');
      d.pass(200);
      return 100 - d.q.hp;
    };
    expect(plain('ninja', 'ninja')).toBeCloseTo((F.fast.damage * bodyOf('ninja').power) / bodyOf('ninja').life);
    expect(plain('ninja', 'oni')).toBeLessThan(plain('ninja', 'ninja'));
    const run = (c: FightClass) => {
      const d = ring(c, 'miko', 5);
      const { x, z } = d.p;
      const pace = RULES.stroll.speed * 1.2 * F.pace * (bodyOf('ninja').pace - 0.01);
      const out = Math.hypot(x, z) || 1;
      d.at.now += 1000;
      return d.fight.step(0, [Math.round((x - (x / out) * (pace + 0.85)) * 100), Math.round((z - (z / out) * (pace + 0.85)) * 100), 0, 0], d.at.now);
    };
    expect(run('ninja')).toBe(true);
    expect(run('oni')).toBe(false);
  });

  it('an ability costs energy, has to rest, and does nothing without a class', () => {
    const d = ring('oni', 'miko', 6);
    d.act(0, 'skill');
    expect(d.p.ki).toBe(F.ki - S.quake.ki);
    d.pass(1000);
    d.act(0, 'skill');
    expect(d.events().filter((e) => e.k === 'skill')).toHaveLength(1);
    d.pass(S.quake.restMs);
    d.p.ki = S.quake.ki - 1;
    d.act(0, 'skill');
    expect(d.events().filter((e) => e.k === 'skill')).toHaveLength(1);
    const plain = new Fight(1, 1, 0, { handle: 'a', name: 'a', aura: null, style: 'fists' }, { handle: 'b', name: 'b', aura: null, style: 'fists' }, 0, () => undefined);
    plain.arrive(0, 0);
    plain.arrive(1, 0);
    expect(plain.phase).toBe('ready');
  });

  it('ninja: ends behind the other, opens a guard once, old steps are not believed; shots into the smoke go astray', () => {
    const d = ring('ninja', 'samurai', 4);
    const before = { x: d.p.x, z: d.p.z };
    d.act(1, 'guard');
    d.act(0, 'skill');
    d.pass(S.shadow.windup + 50);
    expect(Math.hypot(d.p.x - before.x, d.p.z - before.z)).toBeGreaterThan(4);
    expect(d.gap()).toBeCloseTo(S.shadow.behind, 1);
    expect(d.fight.step(0, [Math.round(before.x * 100), Math.round(before.z * 100), 0, 0], d.at.now + 300)).toBe(false);
    d.pass(150);
    d.act(0, 'fast');
    d.pass(200);
    expect(d.hits('fast').at(-1)).toMatchObject({ who: 1, how: 'hit' });
    const e = ring('ninja', 'onmyoji', 6);
    e.act(0, 'art');
    e.pass(300);
    expect(e.events()).toContainEqual(expect.objectContaining({ k: 'zone', what: 'smoke' }));
    e.act(1, 'bolt');
    e.pass(1400);
    expect(e.hits()).toHaveLength(0);
    e.pass(S.smoke.ms);
    expect(e.events()).toContainEqual(expect.objectContaining({ k: 'unzone', sprung: false }));
  });

  it('samurai: runs through who is on the line and never off the edge; the mirror sends one blow back', () => {
    const d = ring('samurai', 'miko', 3);
    d.act(0, 'skill');
    d.pass(S.slash.windup + 25);
    expect(d.hits('slash')).toMatchObject([{ who: 1, how: 'hit' }]);
    const e = ring('samurai', 'oni', 3);
    const out = Math.hypot(e.p.x, e.p.z) || 1;
    Object.assign(e.p, { x: (e.p.x / out) * 14, z: (e.p.z / out) * 14 });
    Object.assign(e.q, { x: (e.p.x / 14) * 15.6, z: (e.p.z / 14) * 15.6 });
    e.act(0, 'skill');
    e.pass(1500);
    expect(e.fight.phase).toBe('go');
    const m = ring('samurai', 'oni');
    m.act(0, 'art');
    m.act(1, 'fast');
    m.pass(200);
    expect(m.p.hp).toBe(100);
    expect(m.hits()).toMatchObject([{ who: 0, how: 'parry' }, { who: 1, by: 0, blow: 'mirror', how: 'hit' }]);
    // Two mirrors do not play for ever, and a mirror nobody strikes is wasted.
    const w = ring('samurai', 'samurai');
    w.act(0, 'art');
    w.pass(S.mirror.ms + 20);
    w.act(1, 'fast');
    w.pass(200);
    expect(w.p.hp).toBeLessThan(100);
  });

  it('onmyoji: a seal holds who steps on it, not who left it; at most two; three spirits of paper', () => {
    const d = ring('onmyoji', 'oni', 4);
    d.act(0, 'skill');
    d.pass(S.seal.windup + S.seal.armMs + 50);
    expect(d.hits('seal')).toHaveLength(0);
    Object.assign(d.q, { x: d.p.x + 0.4, z: d.p.z });
    d.pass(50);
    expect(d.hits('seal')).toMatchObject([{ who: 1, stun: F.seal.stun, push: [0, 0, 0] }]);
    d.pass(500);
    d.act(1, 'fast');
    d.pass(200);
    expect(d.hits('fast')).toHaveLength(0);
    const e = ring('onmyoji', 'oni', 6);
    for (let i = 0; i < 3; i++) {
      e.p.ki = 100;
      e.act(0, 'skill');
      e.pass(S.seal.restMs + 50);
      expect(e.fight.phase).toBe('go');
    }
    const down = e.events().filter((x) => x.k === 'zone').length - e.events().filter((x) => x.k === 'unzone').length;
    expect(down).toBeLessThanOrEqual(S.seal.most);
    e.p.ki = 100;
    e.act(0, 'art');
    e.pass(300);
    expect(e.events().filter((x) => x.k === 'shot' && x.blow === 'paper')).toHaveLength(3);
  });

  it('oni: the stamp misses who jumps, and in stone he is hurt but not moved', () => {
    const d = ring('oni', 'miko', 2.5);
    d.act(0, 'skill');
    d.pass(200);
    d.q.y = 0.8;
    d.pass(300);
    expect(d.hits('quake')).toHaveLength(0);
    const e = ring('oni', 'samurai');
    e.act(0, 'art');
    e.pass(150);
    e.act(1, 'fast');
    e.pass(200);
    expect(e.hits('fast')).toMatchObject([{ who: 0, stun: 0 }]);
    expect(Math.hypot(...e.hits('fast')[0]!.push)).toBe(0);
    expect(e.p.hp).toBeLessThan(100);
  });

  it('miko: the bell puts out what flies at her, the circle heals up to its amount and never above the top', () => {
    const d = ring('miko', 'oni', 5.5);
    d.act(1, 'gather');
    d.pass(F.blast.holdMs);
    d.act(1, 'blast');
    d.pass(F.blast.windup + 60);
    d.act(0, 'skill');
    d.pass(500);
    expect(d.events()).toContainEqual(expect.objectContaining({ k: 'gone', how: 'clash' }));
    expect(d.p.hp).toBe(100);
    const e = ring('miko', 'oni', 6);
    e.p.hp = 40;
    e.act(0, 'art');
    e.pass(S.circle.ms + 400);
    expect(e.p.hp).toBeGreaterThan(48);
    expect(e.p.hp).toBeLessThanOrEqual(40 + S.circle.heal / bodyOf('miko').life + 0.01);
    e.p.hp = 99;
    e.p.ki = 100;
    e.pass(S.circle.restMs);
    e.act(0, 'art');
    e.pass(3000);
    expect(e.p.hp).toBe(100);
  });

  it('nobody is held for ever: after three blows in a row the next one leaves the hands free, and a guard held through it is no perfect guard', () => {
    const d = ring('samurai', 'ninja');
    // As a page far away does it: a press a little after the hands are free again.
    const strike = () => {
      while (d.at.now < Math.max(d.p.busy, d.p.stunned) + 50) d.pass(25);
      d.place(1.6);
      d.act(0, 'fast');
      d.pass(F.third.windup + 25);
    };
    for (let i = 0; i < 3; i++) strike();
    expect(d.hits()).toMatchObject([{ blow: 'fast' }, { blow: 'fast' }, { blow: 'third', stun: F.third.stun }]);
    strike();
    const fourth = d.hits().at(-1)!;
    expect(fourth).toMatchObject({ how: 'hit', breath: true, stun: 0 });
    expect(Math.hypot(...fourth.push)).toBe(0);
    expect(fourth.damage).toBeLessThan(d.hits()[0]!.damage);
    // The one who strikes has no quick follow-up this time.
    expect(d.p.busy - d.at.now).toBeGreaterThan(F.flowMs);
    d.pass(Math.max(25, d.q.stunned - d.at.now));
    d.act(1, 'guard');
    expect(d.q.guard).not.toBeNull();
    strike();
    expect(d.hits().at(-1)).toMatchObject({ how: 'block' });
    // Left alone for a moment, the count begins again; and a guard raised calmly just in time is perfect.
    d.act(1, 'drop');
    d.pass(1200);
    strike();
    expect(d.hits().at(-1)).toMatchObject({ how: 'hit', stun: F.fast.stun });
    d.pass(1000);
    d.place(1.6);
    d.act(0, 'fast');
    d.act(1, 'guard');
    d.pass(150);
    expect(d.hits().at(-1)).toMatchObject({ how: 'parry' });
  });

  it('a press the network brings a little early waits for the hands; one much too early, or followed by a blow taken, is lost', () => {
    const d = ring('samurai', 'miko', 6);
    d.act(0, 'fast');
    const from = d.at.now, moves = () => d.events().filter((e) => e.k === 'move' && e.who === 0 && e.m === 'fast').length;
    d.pass(100);
    d.act(0, 'fast');
    d.pass(300);
    expect(moves()).toBe(1);
    d.act(0, 'fast');
    d.pass(F.fast.busy - 125);
    d.act(0, 'fast');
    expect(moves()).toBe(2);
    d.pass(150);
    expect(moves()).toBe(3);
    expect(d.at.now - from).toBeLessThan(1000);
    // Struck while it was waiting.
    d.pass(1000);
    d.place(1.6);
    d.act(1, 'fast');
    d.act(0, 'bolt');
    d.pass(F.bolt.busy - 100);
    d.p.early = null;
    d.act(0, 'special');
    d.pass(400);
    expect(d.events().filter((e) => e.k === 'move' && e.who === 0 && e.m === 'special')).toHaveLength(0);
  });

  it('an ability asked again a moment before it has rested waits, and is not lost', () => {
    const d = ring('miko', 'samurai', 6);
    d.act(0, 'skill');
    d.pass(F.skills.bell.restMs - 100);
    d.p.ki = F.ki;
    d.act(0, 'skill');
    d.pass(200);
    expect(d.events().filter((e) => e.k === 'skill')).toHaveLength(2);
  });

  it('no class wins or loses too often', () => {
    const won = Object.fromEntries(FIGHT_CLASSES.map((c) => [c, 0])) as Record<FightClass, number>;
    for (const [i, a] of FIGHT_CLASSES.entries()) for (const b of FIGHT_CLASSES.slice(i + 1)) for (let n = 0; n < 16; n++) {
      const sides: [FightClass, FightClass] = n % 2 ? [a, b] : [b, a];
      const { winner } = duel(sides, n);
      if (winner != null) won[sides[winner]]++;
    }
    const each = 64;
    for (const c of FIGHT_CLASSES) {
      expect(won[c], c).toBeGreaterThan(each * 0.28);
      expect(won[c], c).toBeLessThan(each * 0.72);
    }
  }, 60_000);

  // By hand, after a change of the numbers: BALANCE=/tmp/out LEVEL=hard npx vitest run -c vitest.engine.config.ts classi
  it.runIf(process.env.BALANCE)('prints the balance', () => {
    const out = (...w: unknown[]) => appendFileSync(process.env.BALANCE!, w.join(' ') + '\n');
    for (const level of [process.env.LEVEL as PracticeLevel]) {
      const rate: Record<string, number[]> = {};
      for (const a of FIGHT_CLASSES) for (const b of FIGHT_CLASSES) {
        if (a >= b) continue;
        let won = 0, n = 0;
        for (let i = 0; i < Number(process.env.EACH ?? 40); i++) {
          const r = duel(i % 2 ? [a, b] : [b, a], i, level).winner;
          if (r == null) continue;
          n++;
          if ((i % 2 ? 0 : 1) === r) won++;
        }
        (rate[a] ??= []).push(won / n);
        (rate[b] ??= []).push(1 - won / n);
        out(level, a, b, Math.round((won / n) * 100));
      }
      out(level, Object.entries(rate).map(([k, v]) => `${k} ${Math.round((v.reduce((x, y) => x + y) / v.length) * 100)}`).join(' · '));
    }
  }, 600_000);
});
