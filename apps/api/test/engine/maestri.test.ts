import { describe, expect, it } from 'vitest';
import { DOJO, FIGHT_CLASSES, Fight, MASTERS, MOVE_SHAPES, MOVE_VOICES, RULES, Sparring, classOf, isMaster, masterClass, masterOf, moveLevel, packMove, readMoveLook, rivalOf, seeded, type FightEvent, type Rival } from '@towncoded/shared';
import { Engine } from '../../src/engine/engine.js';
import { nodeStorage } from '../node-storage.js';

const F = RULES.fight;

/** A tengu with a class of the dice, and one of the five with its own. */
function duel(a: Rival, b: Rival, seed: number) {
  let now = 1_000_000;
  const dice = seeded(`five-${seed}`), masters: Sparring[] = [], events: FightEvent[] = [];
  const fight = new Fight(1, 1 + (seed % 12), 0, masterOf(a, 1), masterOf(b, 2), now, (_, e) => {
    if (e) events.push(e);
    if (e) masters.forEach((m) => m.hear(e, now));
  }, [], () => undefined);
  for (const p of fight.who) Object.assign(p, DOJO);
  fight.pick(0, classOf(a) ?? FIGHT_CLASSES[seed % FIGHT_CLASSES.length]!, now);
  fight.pick(1, classOf(b) ?? FIGHT_CLASSES[seed % FIGHT_CLASSES.length]!, now);
  masters.push(new Sparring(fight, 0, a, now, dice), new Sparring(fight, 1, b, now, dice));
  fight.arrive(0, now);
  fight.arrive(1, now);
  for (const from = now; fight.phase !== 'over' && now - from < 400_000; ) {
    now += 50;
    masters.forEach((m) => m.tick(now));
    fight.tick(now);
  }
  return { won: fight.end?.winner === 1, events, fight };
}

describe('The five masters', () => {
  it('are harder than an easy tengu, and each one uses the abilities of its class', () => {
    const table: Record<string, number[]> = {};
    for (const cls of MASTERS) {
      const wins = (['easy', 'hard'] as const).map((level) => {
        let won = 0;
        for (let i = 0; i < 20; i++) {
          const d = duel(level, cls, i);
          won += Number(d.won);
          if (level === 'hard' && i < 6) table[`${cls} skills`] = [(table[`${cls} skills`]?.[0] ?? 0) + d.events.filter((e) => e.k === 'skill' && e.who === 1).length];
        }
        return won / 20;
      });
      table[cls] = wins;
      expect(wins[0], cls).toBeGreaterThanOrEqual(0.7);
      expect(wins[1], cls).toBeLessThanOrEqual(0.95);
      expect(table[`${cls} skills`]![0], cls).toBeGreaterThan(6);
    }
    if (process.env.SHOW) console.table(table);
  }, 60_000);

  it('say who they are, and nobody else does', () => {
    for (const cls of MASTERS) {
      const m = masterOf(cls, 7);
      expect(isMaster(m.handle)).toBe(true);
      expect(masterClass(m.handle)).toBe(cls);
      expect(m.cls).toBe(cls);
      expect(rivalOf(cls)).toBe(cls);
    }
    expect(masterClass(masterOf('legend', 7).handle)).toBeNull();
    expect(masterOf('legend', 7).cls).toBeUndefined();
    expect(rivalOf('samurai2')).toBeNull();
    // The class of a player is never in what is told before the first ability.
    const { fight } = duel('easy', 'oni', 1);
    const fresh = new Fight(9, 1, 0, masterOf('easy', 1), masterOf('oni', 2), 5, () => undefined, [], () => undefined);
    fresh.pick(0, 'ninja', 5);
    fresh.pick(1, 'oni', 5);
    expect(fresh.view(5).who[0].cls).toBeUndefined();
    expect(fresh.view(5).who[1].cls).toBe('oni');
    expect(fight.phase).toBe('over');
  });

  it('come after the tengu, and give the prize once each; the fifth is told to the island', () => {
    const storage = nodeStorage(), engine = new Engine(storage, { now: () => Date.UTC(2026, 11, 22, 12) });
    const owner = engine.claim({ code: engine.register({ name: 'Aki', model: 'claude' }).claimUrl.split('/claim/')[1]!, name: 'Aki', look: {}, ownerId: null }).ownerId;
    const purse = () => storage.sql.exec(`SELECT tokens, tokens_today AS today, fight_xp AS xp FROM owners WHERE id = ?`, owner).toArray()[0] as { tokens: number; today: number; xp: number };
    expect(engine.mastersOpen(owner)).toBe(false);
    engine.practiceDone(owner, 'easy', true);
    expect(engine.mastersOpen(owner)).toBe(true);
    const start = purse();
    expect(engine.practiceDone(owner, 'oni', false)).toBe(0);
    expect(purse()).toEqual(start);
    let tokens = 0, xp = 0;
    const told = () => storage.sql.exec(`SELECT 1 FROM events WHERE type = 'masters_all'`).toArray().length;
    for (const cls of MASTERS) {
      expect(told()).toBe(0);
      expect(engine.practiceDone(owner, cls, true)).toBe(F.masters[cls].tokens);
      expect(engine.practiceDone(owner, cls, true, true)).toBe(0);
      tokens += F.masters[cls].tokens;
      xp += F.masters[cls].xp;
    }
    expect(told()).toBe(1);
    expect(purse()).toEqual({ tokens: start.tokens + tokens, today: start.today, xp: start.xp + xp });
    expect(engine.practiceView(owner)).toMatchObject({ beaten: [...MASTERS], today: { level: 'easy', won: true } });
  });
});

describe('The special move of one’s own', () => {
  it('is read only when every part exists', () => {
    for (const shape of MOVE_SHAPES) for (const voice of MOVE_VOICES) expect(readMoveLook(packMove({ shape, color: 7, voice }))).toEqual({ shape, color: 7, voice });
    for (const bad of ['', 'ray', 'ray.8.sun', 'ray.1.sun.x', 'ray.-1.sun', 'ray.1.boo', 'cone.1.sun', 'ray..sun', null, 3, 'ray.1e0.sun']) expect(readMoveLook(bad)).toBeNull();
  });

  it('needs the fight level of its parts, goes with the fighter, and can be taken off', () => {
    const storage = nodeStorage(), engine = new Engine(storage, { now: () => Date.UTC(2026, 11, 22, 12) });
    const owner = engine.claim({ code: engine.register({ name: 'Aki', model: 'claude' }).claimUrl.split('/claim/')[1]!, name: 'Aki', look: {}, ownerId: null }).ownerId;
    expect(engine.wearMove(owner, 'ray.0.sun').move).toBe('ray.0.sun');
    expect(engine.contender(owner)).toMatchObject({ move: 'ray.0.sun' });
    expect(() => engine.wearMove(owner, 'rain.0.sun')).toThrow(/unlock/);
    expect(() => engine.wearMove(owner, 'ray.7.sun')).toThrow(/unlock/);
    expect(() => engine.wearMove(owner, '<b>')).toThrow(/No such/);
    storage.sql.exec(`UPDATE owners SET fight_xp = ? WHERE id = ?`, F.growth.levels.at(-1)!, owner);
    expect(moveLevel({ shape: 'rain', color: 7, voice: 'sun' })).toBe(5);
    expect(engine.wearMove(owner, 'rain.7.abyss').move).toBe('rain.7.abyss');
    expect(engine.wearMove(owner, null).move).toBeUndefined();
    expect(engine.contender(owner)!.move).toBeUndefined();
    // What is sent about the duel tells it to everybody, so everybody sees it.
    const f = new Fight(1, 1, 0, { handle: 'a', name: 'A', aura: null, style: 'fists', move: 'orb.1.sun' }, { handle: 'b', name: 'B', aura: null, style: 'fists' }, 5, () => undefined);
    expect(f.view(5).who[0].move).toBe('orb.1.sun');
    expect(f.view(5).who[1].move).toBeUndefined();
  });
});
