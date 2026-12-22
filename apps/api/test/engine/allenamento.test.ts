import { describe, expect, it } from 'vitest';
import { DOJO, Fight, PRACTICE_LEVELS, RULES, Sparring, isMaster, landOf, masterOf, seeded, type FightEvent, type FightMessage, type FightView, type PracticeLevel, type StrollStep } from '@towncoded/shared';
import { Engine } from '../../src/engine/engine.js';
import type { Contender } from '../../src/engine/fights.js';
import { FightHall } from '../../src/fights.js';
import { nodeStorage } from '../node-storage.js';

const F = RULES.fight;
const P = F.practice;

/** Two masters against each other, from the first bell to the last. `null`: somebody who only stands there. */
function duel(a: PracticeLevel | null, b: PracticeLevel, seed: number, near: { x: number; z: number } = DOJO) {
  let now = 1_000_000;
  const dice = seeded(`duel-${seed}`);
  const island = 1 + (seed % 12);
  const masters: Sparring[] = [];
  const view: { f?: FightView } = {};
  const how: string[] = [];
  const events: FightEvent[] = [];
  const fight = new Fight(1, island, 0, masterOf(a ?? 'easy', 1), masterOf(b, 2), now, (f, e) => {
    view.f = f;
    if (e?.k === 'end') how.push(`${e.winner}:${e.how}`);
    if (e) events.push(e);
    if (e) masters.forEach((m) => m.hear(e, now));
  });
  for (const p of fight.who) Object.assign(p, near);
  if (a) masters.push(new Sparring(fight, 0, a, now, dice));
  masters.push(new Sparring(fight, 1, b, now, dice));
  fight.arrive(0, now);
  fight.arrive(1, now);
  const land = landOf(island, 0);
  let least = Infinity;
  for (const from = now; fight.phase !== 'over' && now - from < 400_000; ) {
    now += 50;
    masters.forEach((m) => m.tick(now));
    if (!a) {
      const [x, z] = fight.view(now).spots[0];
      if ((now / 100) % 1 === 0) fight.step(0, [Math.round(x * 100), Math.round(z * 100), 0, 0], now);
    }
    fight.tick(now);
    const p = fight.who[1];
    if (fight.phase === 'go') least = Math.min(least, land(p.x * 1.02, p.z * 1.02) ? 1 : 0);
  }
  return { fight, how, least, events };
}

describe('Practice with the tengu master', () => {
  it('each level fights clearly better than the one before, with the same strength', () => {
    for (const [i, level] of PRACTICE_LEVELS.slice(0, -1).entries()) {
      let won = 0;
      for (let seed = 0; seed < 16; seed++) if (duel(level, PRACTICE_LEVELS[i + 1]!, seed).fight.end?.winner === 1) won++;
      expect(won, PRACTICE_LEVELS[i + 1]).toBeGreaterThanOrEqual(11);
    }
  }, 30_000);

  it('beats who stands still, but never walks off the island by himself, not even at the edge', () => {
    for (const level of PRACTICE_LEVELS)
      for (let seed = 0; seed < 5; seed++) {
        const a = (seed / 5) * Math.PI * 2;
        const { fight, how, least } = duel(null, level, seed, { x: Math.cos(a) * 16, z: Math.sin(a) * 16 });
        expect(how).not.toContain('0:fall');
        expect(least).toBe(1);
        expect(fight.end?.winner).toBe(1);
      }
  }, 30_000);

  it('uses the aura and the shots too, more on the harder levels', () => {
    const count = (level: PracticeLevel) => {
      const n = { aura: 0, bolt: 0, blast: 0, back: 0 };
      for (let i = 0; i < 6; i++)
        for (const e of duel(level, level, i).events) {
          if (e.k === 'move' && (e.m === 'aura' || e.m === 'bolt' || e.m === 'blast')) n[e.m]++;
          if (e.k === 'hit' && e.shot && e.how === 'parry') n.back++;
        }
      return n;
    };
    const easy = count('easy'), legend = count('legend');
    for (const k of ['aura', 'bolt', 'blast'] as const) expect(legend[k]).toBeGreaterThan(0);
    expect(easy.bolt + easy.aura).toBeGreaterThan(0);
    expect(legend.bolt + legend.aura).toBeGreaterThan(easy.bolt + easy.aura);
    expect(legend.back).toBeGreaterThan(0);
  });

  it('is thrown by blows like everybody, down from the island too', () => {
    let now = 1_000_000;
    const master: { it?: Sparring } = {};
    const fight = new Fight(1, 1, 0, masterOf('easy', 1), masterOf('easy', 2), now, (_, e) => e && master.it?.hear(e, now));
    for (const p of fight.who) Object.assign(p, { x: 16, z: 0 });
    master.it = new Sparring(fight, 1, 'easy', now, seeded('x'));
    fight.arrive(0, now);
    fight.arrive(1, now);
    const pass = (ms: number) => {
      for (let i = 0; i < ms; i += 50) {
        now += 50;
        master.it!.tick(now);
        fight.tick(now);
      }
    };
    pass(F.readyMs + 100);
    expect(fight.phase).toBe('go');
    // Pushed out by a full charged blow, at the edge.
    const p = fight.who[1];
    const out = Math.hypot(p.x, p.z);
    p.swift = now + 1500;
    for (let i = 0; i < 6 && fight.phase === 'go'; i++) {
      master.it.hear({ k: 'hit', who: 1, by: 0, blow: 'strike', how: 'hit', damage: 1, push: [(p.x / out) * 15.5, (p.z / out) * 15.5, 4.4], stun: 560 }, now);
      p.swift = now + 1500;
      pass(700);
    }
    expect(fight.end).toMatchObject({ winner: 0, how: 'fall' });
  });

  function hall() {
    let now = 1_000_000;
    const done: [number, string, boolean][] = [];
    const steps: { handle: string; at: StrollStep | null }[] = [];
    const said: FightMessage[] = [];
    const h = new FightHall({ homes: () => [], watched: () => false, pool: () => 1, bet: () => undefined, stake: () => 1, settle: () => undefined,
      walking: () => true, elsewhere: () => false, now: () => now, toOwner: () => undefined, toIsland: (_, m) => said.push(m), won: () => expect.unreachable('not a duel of the ranking'),
      master: (_, handle, at) => steps.push({ handle, at }), practiced: (o, l, w) => done.push([o, l, w]),
    });
    const who = (ownerId: number): Contender => ({ ownerId, handle: `s${ownerId}`, name: `S${ownerId}`, aura: null, style: 'fists', island: 1, rings: 0 });
    const pass = (ms: number, each?: () => void) => {
      for (let i = 0; i < ms; i += 50) {
        now += 50;
        if (i % 100 === 0) each?.();
        h.tick();
      }
    };
    return { h, done, steps, said, who, pass };
  }

  it('comes to where the player is, everybody sees him walk, and he goes away at the end', () => {
    const { h, done, steps, said, who, pass } = hall();
    h.practice(who(1), 'medium', { x: -7, z: 3 });
    expect(() => h.practice(who(1), 'easy', null)).toThrow(/already/);
    expect(() => h.ask(who(2), who(1))).toThrow(/already/);
    // Somebody else can train at the same time, with a master of their own.
    h.practice(who(2), 'easy', null);
    for (const o of [1, 2]) h.hear(o, '{"c":"oni"}');
    const { f } = said.find((m) => m.f.phase === 'ready')!;
    expect(f.phase).toBe('ready');
    expect(Math.hypot(f.spots[0][0] + 7, f.spots[0][1] - 3)).toBeLessThan(6);
    const master = f.who[1].handle;
    expect(isMaster(master)).toBe(true);
    pass(1000);
    expect(new Set(steps.map((s) => s.handle)).size).toBe(2);
    expect(steps.length).toBeLessThanOrEqual(22);
    h.hear(1, '{"f":"leave"}');
    expect(done).toEqual([[1, 'medium', false]]);
    pass(6000);
    expect(steps.filter((s) => s.handle === master).at(-1)!.at).toBeNull();
    h.hear(2, '{"f":"leave"}');
    pass(6000);
    expect(h.busy).toBe(false);
  });

  it('a challenge that never began is not spent', () => {
    const { done, who } = hall();
    const late = new FightHall({ homes: () => [], watched: () => false, pool: () => 1, bet: () => undefined, stake: () => 1, settle: () => undefined, walking: () => false, elsewhere: () => false, now: () => 5, toOwner: () => undefined, toIsland: () => undefined, won: () => undefined, master: () => undefined, practiced: () => done.push([0, '', true]) });
    late.practice(who(1), 'easy', null);
    expect(late.current(1)[0]!.f.phase).toBe('wait');
    late.hear(1, '{"f":"leave"}');
    expect(done).toEqual([]);
  });

  it('pays the prize of the level once a day, outside the cap of the games, and remembers the best', () => {
    let now = Date.UTC(2026, 11, 22, 12);
    const storage = nodeStorage();
    const engine = new Engine(storage, { now: () => now });
    const owner = engine.claim({ code: engine.register({ name: 'Aki', model: 'claude' }).claimUrl.split('/claim/')[1]!, name: 'Aki', look: {}, ownerId: null }).ownerId;
    const purse = () => (storage.sql.exec(`SELECT tokens, tokens_today AS today, fight_xp AS xp FROM owners WHERE id = ?`, owner).toArray()[0] as { tokens: number; today: number; xp: number });
    expect(engine.practiceView(owner)).toMatchObject({ today: null, best: null });
    expect(engine.practiceDone(owner, 'medium', true)).toBe(P.levels.medium.tokens);
    expect(purse()).toEqual({ tokens: P.levels.medium.tokens, today: 0, xp: P.levels.medium.xp });
    expect(engine.practiceView(owner)).toMatchObject({ today: { level: 'medium', won: true }, best: 'medium' });
    expect(engine.practiceView(owner).nextAt).toBeGreaterThan(now);
    // The same day nothing more.
    expect(engine.practiceDone(owner, 'legend', true)).toBe(0);
    expect(purse().tokens).toBe(P.levels.medium.tokens);
    // More of them are free: nothing is given and nothing is spent, only the hardest level won is remembered.
    expect(engine.practiceDone(owner, 'hard', true, true)).toBe(0);
    expect(purse()).toEqual({ tokens: P.levels.medium.tokens, today: 0, xp: P.levels.medium.xp });
    expect(engine.practiceView(owner)).toMatchObject({ today: { level: 'medium', won: true }, best: 'legend' });
    now += 24 * 3_600_000;
    // One that began free yesterday and ends today is still free.
    expect(engine.practiceDone(owner, 'hard', true, true)).toBe(0);
    expect(engine.practiceView(owner).today).toBeNull();
    expect(engine.practiceDone(owner, 'legend', false)).toBe(0);
    expect(purse()).toEqual({ tokens: P.levels.medium.tokens, today: 0, xp: P.levels.medium.xp + P.lose });
    now += 24 * 3_600_000;
    engine.practiceDone(owner, 'easy', true);
    expect(engine.practiceView(owner)).toMatchObject({ today: { level: 'easy', won: true }, best: 'legend' });
  });
});
