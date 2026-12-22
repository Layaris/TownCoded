import { describe, expect, it } from 'vitest';
import { FIGHT_STYLES, Fight, RULES, fightLevel, fightSpots, landOf, pushReach, readMove, type FightEvent, type FightView, type Side } from '@towncoded/shared';
import { MIGRATIONS, migrate } from '../../src/engine/db.js';
import { Engine } from '../../src/engine/engine.js';
import { FightHall } from '../../src/fights.js';
import type { Contender } from '../../src/engine/fights.js';
import { nodeStorage } from '../node-storage.js';

const F = RULES.fight;
const info = (name: string) => ({ handle: name, name, aura: null, style: 'fists' as const });

/** A duel already past the countdown, the two spirits side by side. */
function duel(gap = 1.5) {
  let now = 1_000_000;
  const said: { f: FightView; e?: FightEvent }[] = [];
  const fight = new Fight(1, 1, 0, info('a'), info('b'), now, (f, e) => said.push({ f, e }));
  const pass = (ms: number) => {
    for (let left = ms; left > 0; left -= 50) fight.tick((now += Math.min(50, left)));
  };
  const at = (s: Side, x: number, z: number, y = 0, move?: number) =>
    fight.step(s, [Math.round(x * 100), Math.round(z * 100), Math.round(y * 100), 0, ...(move ? [move] : [])] as [number, number, number, number], now);
  fight.arrive(0, now);
  fight.arrive(1, now);
  pass(F.readyMs + 50);
  const [ax, az] = fight.view(now).spots[0];
  const [bx, bz] = fight.view(now).spots[1];
  const k = gap / Math.hypot(bx - ax, bz - az);
  const near = { x: ax + (bx - ax) * k, z: az + (bz - az) * k };
  /** Both stand still for a while, as pages do. */
  const stand = (ms = 1000) => {
    for (let i = 0; i < ms / 100; i++) {
      pass(100);
      at(0, ax, az);
      const p = fight.who[1];
      const far = Math.hypot(near.x - p.x, near.z - p.z);
      const step = Math.min(1, 0.5 / (far || 1));
      at(1, p.x + (near.x - p.x) * step, p.z + (near.z - p.z) * step);
    }
  };
  stand(1500);
  return { fight, said, pass, at, stand, now: () => now, act: (s: Side, m: Parameters<Fight['act']>[1]) => fight.act(s, m, now), hits: () => said.flatMap(({ e }) => (e?.k === 'hit' ? [e] : [])) };
}

describe('Duels on the island', () => {
  it('starts on free ground, five tiles apart, on any island', () => {
    for (let island = 1; island <= 12; island++)
      for (const near of [{ x: 0, z: 0 }, { x: 15, z: 3 }, { x: -10, z: -12 }]) {
        const land = landOf(island, 0);
        const [a, b] = fightSpots(island, 0, near);
        expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeCloseTo(5, 1);
        expect(land(...a) && land(...b)).toBe(true);
      }
  });

  it('a quick blow lands only within reach, once its time has come, and three in a row send the other flying', () => {
    const d = duel();
    d.act(0, 'fast');
    expect(d.hits()).toHaveLength(0);
    d.pass(F.fast.windup + 50);
    expect(d.hits()).toMatchObject([{ who: 1, blow: 'fast', how: 'hit', damage: F.fast.damage }]);
    expect(d.fight.view(d.now()).hp).toEqual([100, 94]);
    // Pressing like mad changes nothing.
    for (let i = 0; i < 10; i++) d.act(0, 'fast');
    d.pass(100);
    expect(d.hits()).toHaveLength(1);
    d.pass(150);
    d.act(0, 'fast');
    d.pass(350);
    d.act(0, 'fast');
    d.pass(200);
    expect(d.hits().map((h) => h.blow)).toEqual(['fast', 'fast', 'third']);
    const far = duel(4.6);
    far.act(0, 'fast');
    far.pass(300);
    expect(far.hits()).toHaveLength(0);
    expect(far.said.at(-1)!.e).toMatchObject({ k: 'miss', who: 0 });
  });

  it('guard beats quick blows, a charged blow beats the guard, a quick blow stops the charge', () => {
    const late = duel();
    late.act(1, 'guard');
    late.pass(500);
    late.act(0, 'fast');
    late.pass(200);
    expect(late.hits()[0]).toMatchObject({ how: 'block', damage: 1 });

    const perfect = duel();
    perfect.act(0, 'fast');
    perfect.act(1, 'guard');
    perfect.pass(200);
    expect(perfect.hits()[0]).toMatchObject({ how: 'parry', damage: 0 });
    // The one turned back cannot move for a moment, the other strikes.
    perfect.act(0, 'fast');
    perfect.act(1, 'fast');
    perfect.pass(200);
    expect(perfect.hits().slice(1)).toMatchObject([{ who: 0, how: 'hit' }]);

    const broken = duel();
    broken.act(0, 'charge');
    broken.pass(F.strike.fullMs);
    broken.act(1, 'guard');
    broken.pass(400);
    broken.act(0, 'strike');
    broken.pass(200);
    expect(broken.hits()[0]).toMatchObject({ blow: 'strike', how: 'block', damage: Math.round(F.strike.damage[1]! * F.guard.strike) });
    broken.act(1, 'fast');
    broken.pass(300);
    expect(broken.hits()).toHaveLength(1);

    const stopped = duel();
    stopped.act(0, 'charge');
    stopped.pass(500);
    stopped.act(1, 'fast');
    stopped.pass(200);
    stopped.act(0, 'strike');
    stopped.pass(300);
    expect(stopped.hits().map((h) => h.blow)).toEqual(['fast']);
  });

  it('a slide dodges everything, but only as often as the server says', () => {
    const d = duel();
    d.act(0, 'fast');
    d.act(1, 'dodge');
    d.pass(200);
    expect(d.hits()[0]).toMatchObject({ how: 'dodge', damage: 0 });
    d.stand(500);
    d.act(0, 'fast');
    d.act(1, 'dodge');
    d.pass(200);
    expect(d.hits()[1]).toMatchObject({ how: 'hit' });
  });

  it('the special move needs all the energy, which grows with blows given and taken', () => {
    const d = duel();
    d.act(0, 'special');
    d.pass(1500);
    expect(d.hits()).toHaveLength(0);
    d.fight.who[0].ki = F.ki;
    d.act(0, 'special');
    d.pass(F.special.windup + 100);
    expect(d.hits()[0]).toMatchObject({ blow: 'special', how: 'hit', damage: F.special.damage });
    const { ki } = d.fight.view(d.now());
    expect(ki[0]).toBe(0);
    expect(ki[1]).toBe(Math.floor(F.special.damage * F.kiTake));
  });

  it('falling off the island loses the round at once, and two rounds win the duel', () => {
    const d = duel();
    const fall = () => {
      d.fight.who[1].swift = d.now() + 60_000;
      const p = d.fight.who[1];
      const long = Math.hypot(p.x, p.z);
      for (let r = long; r < 23 && d.fight.phase === 'go'; r += 0.8) {
        d.pass(50);
        d.at(1, (p.x / Math.hypot(p.x, p.z)) * r, (p.z / Math.hypot(p.x, p.z)) * r, r > 21 ? -1.5 : 0);
      }
    };
    fall();
    expect(d.fight.view(d.now())).toMatchObject({ phase: 'pause', wins: [1, 0], end: { winner: 0, how: 'fall' } });
    d.pass(F.pauseMs + 50);
    expect(d.fight.view(d.now())).toMatchObject({ phase: 'ready', round: 2, hp: [100, 100] });
    d.pass(F.readyMs + 50);
    fall();
    d.pass(F.pauseMs + 50);
    expect(d.fight.view(d.now())).toMatchObject({ phase: 'over', wins: [2, 0], end: { winner: 0 } });
  });

  it('time over: more health wins, the same health is a draw', () => {
    const d = duel();
    d.act(0, 'fast');
    d.stand(F.roundMs);
    expect(d.fight.view(d.now())).toMatchObject({ phase: 'pause', wins: [1, 0], end: { how: 'time' } });
    const even = duel();
    even.stand(F.roundMs);
    expect(even.fight.view(even.now())).toMatchObject({ phase: 'pause', wins: [0, 0], end: { winner: null } });
  });

  it('believes no page that jumps around, floats over the void or refuses to be pushed', () => {
    const d = duel();
    const p = { ...d.fight.who[1] };
    expect(d.at(1, p.x + 6, p.z)).toBe(false);
    expect(d.fight.who[1].x).toBe(p.x);
    // Standing on nothing, at height zero.
    d.fight.who[1].swift = d.now() + 60_000;
    for (let r = Math.hypot(p.x, p.z); r < 22; r += 0.8) {
      d.pass(50);
      d.at(1, (p.x / Math.hypot(p.x, p.z)) * r, (p.z / Math.hypot(p.x, p.z)) * r, 0);
    }
    d.pass(F.airMs + 100);
    expect(d.fight.view(d.now())).toMatchObject({ phase: 'pause', end: { winner: 0, how: 'fall' } });

    const rock = duel();
    rock.fight.who[0].ki = F.ki;
    // Pushed towards the middle of nowhere: along the free line between the two starting places.
    const from = { x: rock.fight.who[1].x, z: rock.fight.who[1].z };
    rock.act(0, 'special');
    for (let i = 0; i < 20; i++) {
      rock.pass(100);
      rock.at(1, from.x, from.z);
    }
    const v = rock.fight.who[1];
    const moved = Math.hypot(v.x - from.x, v.z - from.z);
    const told = rock.said.some(({ e }) => e?.k === 'warp');
    // Either something solid was behind it (then nothing happens) or it went where the blow sent it.
    expect(told ? moved > pushReach(F.special.push, F.special.stun) * 0.5 : moved < 0.1).toBe(true);
  });

  it('leaving loses, a dropped line has a few seconds to come back', () => {
    const d = duel();
    d.fight.away(1, d.now());
    d.pass(F.graceMs - 500);
    expect(d.fight.phase).toBe('go');
    d.fight.arrive(1, d.now());
    d.pass(3000);
    expect(d.fight.phase).toBe('go');
    d.act(1, 'leave');
    expect(d.fight.view(d.now())).toMatchObject({ phase: 'over', end: { winner: 0, how: 'left' } });
  });

  it('reads only its own commands', () => {
    expect(readMove('{"f":"fast"}')).toBe('fast');
    for (const bad of ['{"f":"win"}', '{"f":"fast","who":1}', '[1,2,3,4]', '', 7, null]) expect(readMove(bad)).toBe(null);
  });
});

describe('Challenges and the weekly ranking', () => {
  function hall() {
    let now = 5_000_000;
    const mail: { to: number; m: { type: string; how?: string; ask?: { id: number } } }[] = [];
    const won: [number, number][] = [];
    const onFoot = new Set<number>();
    const h = new FightHall({ walking: (o) => onFoot.has(o), now: () => now, toOwner: (to, m) => mail.push({ to, m: m as never }), toIsland: () => undefined, won: (w, l) => won.push([w, l]), master: () => undefined, practiced: () => undefined });
    const who = (ownerId: number, island = 1): Contender => ({ ownerId, handle: `s${ownerId}`, name: `S${ownerId}`, aura: null, style: 'fists' as const, island, rings: 0 });
    const pass = (ms: number) => {
      for (let i = 0; i < ms; i += 200) {
        now += 200;
        h.tick();
      }
    };
    return { h, mail, won, who, pass, onFoot };
  }

  it('a challenge waits half a minute; a no is respected; a yes starts the duel when both are walking', () => {
    const { h, mail, won, who, pass } = hall();
    const { ask } = h.ask(who(1), who(2));
    expect(mail).toMatchObject([{ to: 2, m: { type: 'fight_ask' } }]);
    expect(() => h.answer(3, ask.id, true)).toThrow();
    expect(() => h.answer(1, ask.id, true)).toThrow();
    h.answer(2, ask.id, false);
    expect(() => h.ask(who(1), who(2))).toThrow(/said no/);
    expect(() => h.ask(who(1), who(3, 2))).toThrow(/another island/);
    const late = h.ask(who(3), who(4)).ask;
    pass(F.askMs + 400);
    expect(() => h.answer(4, late.id, true)).toThrow();
    expect(h.busy).toBe(false);
    // Two challenges that cross are a yes.
    h.ask(who(5), who(6));
    h.ask(who(6), who(5));
    expect(h.fighting(5) && h.fighting(6)).toBe(true);
    expect(() => h.ask(who(1), who(6))).toThrow(/already/);
    h.arrive(5);
    h.arrive(6);
    expect(h.current(1)[0]!.f.phase).toBe('ready');
    h.hear(5, '{"f":"leave"}');
    expect(won).toEqual([[6, 5]]);
    expect(h.busy).toBe(false);
  });

  it('who is already walking does not have to arrive again', () => {
    const { h, who, onFoot } = hall();
    onFoot.add(1);
    h.answer(2, h.ask(who(1), who(2)).ask.id, true);
    expect(h.current(1)[0]!.f.phase).toBe('wait');
    h.arrive(2);
    expect(h.current(1)[0]!.f.phase).toBe('ready');
  });

  it('nobody comes: nobody wins', () => {
    const { h, won, who, pass } = hall();
    h.answer(2, h.ask(who(1), who(2)).ask.id, true);
    h.arrive(1);
    pass(F.joinMs + 400);
    expect(h.busy).toBe(false);
    expect(won).toEqual([]);
  });

  it('counts at most a few duels a day between the same two, and starts again every week', () => {
    let t = Date.UTC(2026, 11, 22, 11);
    const engine = new Engine(nodeStorage(), { now: () => t });
    const spirit = (name: string) => {
      const reg = engine.register({ name, model: 'claude' });
      const { ownerId } = engine.claim({ code: reg.claimUrl.split('/claim/')[1]!, name, look: {}, ownerId: null });
      return { ownerId, handle: reg.handle, agent: () => engine.agentByToken(reg.token)! };
    };
    const [a, b, c] = [spirit('Aki'), spirit('Bo'), spirit('Cho')];
    for (let i = 0; i < F.countedPerDay; i++) expect(engine.fightWon(a.ownerId, b.ownerId)).toBe(true);
    expect(engine.fightWon(a.ownerId, b.ownerId)).toBe(false);
    expect(engine.fightWon(b.ownerId, a.ownerId)).toBe(false);
    expect(engine.fightWon(c.ownerId, a.ownerId)).toBe(true);
    expect(engine.fightBoard(b.agent())).toMatchObject({
      board: [{ handle: a.handle, wins: 3, losses: 1 }, { handle: c.handle, wins: 1, losses: 0 }, { handle: b.handle, wins: 0, losses: 3 }],
      me: { handle: b.handle },
    });
    t += 7 * 86_400_000;
    expect(engine.fightBoard(b.agent())).toMatchObject({ board: [], me: null });
    t += 8 * 7 * 86_400_000;
    engine.tick();
    expect(engine.contender(a.ownerId)).toMatchObject({ handle: a.handle, island: 1, rings: 0 });
    expect(engine.audit_supply()).toMatchObject({ ok: true });
  });

  it('experience unlocks the styles one level at a time; leaving teaches nothing; every style hits the same', () => {
    let t = Date.UTC(2026, 11, 22, 11);
    const engine = new Engine(nodeStorage(), { now: () => t });
    const owner = (name: string) => engine.claim({ code: engine.register({ name, model: 'claude' }).claimUrl.split('/claim/')[1]!, name, look: {}, ownerId: null }).ownerId;
    const [a, b] = [owner('Aki'), owner('Bo')];
    const G = F.growth;
    expect(G.levels).toHaveLength(FIGHT_STYLES.length);
    expect(engine.growthOf(a)).toEqual({ xp: 0, style: 'fists' });
    expect(() => engine.wearStyle(a, 'bokken')).toThrow(/unlock/);
    expect(() => engine.wearStyle(a, 'katana')).toThrow(/No such/);
    engine.fightWon(a, b, true);
    expect([engine.growthOf(a).xp, engine.growthOf(b).xp]).toEqual([G.win, 0]);
    for (let i = 0; i < F.countedPerDay + 2; i++) engine.fightWon(a, b);
    expect([engine.growthOf(a).xp, engine.growthOf(b).xp]).toEqual([G.win * F.countedPerDay, G.lose * (F.countedPerDay - 1)]);
    expect(engine.wearStyle(a, 'bokken')).toMatchObject({ style: 'bokken' });
    expect(engine.contender(a)).toMatchObject({ style: 'bokken' });
    expect(() => engine.wearStyle(a, 'fan')).toThrow(/unlock/);
    for (const day of [1, 2, 3, 4, 5, 6, 7, 8, 9]) {
      t += 86_400_000 * day;
      for (let i = 0; i < F.countedPerDay; i++) engine.fightWon(a, b);
    }
    expect(fightLevel(engine.growthOf(a).xp)).toBe(FIGHT_STYLES.length);
    expect(engine.wearStyle(a, 'beads')).toMatchObject({ style: 'beads' });
    expect(engine.wearStyle(a, 'fists')).toMatchObject({ style: 'fists' });
  });

  it('the duels won before the styles existed count as experience', () => {
    const storage = nodeStorage();
    storage.sql.exec(`CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)`);
    for (const m of MIGRATIONS.slice(0, 63)) for (const s of m) storage.sql.exec(s);
    storage.sql.exec(`INSERT INTO meta (key, value) VALUES ('schema_version', '63')`);
    const need = (table: string) => storage.sql.exec<{ name: string; type: string; notnull: number; dflt_value: string | null }>(`PRAGMA table_info(${table})`).toArray().filter((c) => c.notnull && c.dflt_value == null && c.name !== 'id');
    const add = (table: string, id: number, known: Record<string, unknown> = {}) => {
      const cols = need(table).map((c) => [c.name, known[c.name] ?? (/INT|REAL/.test(c.type) ? id : `${table}${id}`)] as const);
      const all = [['id', id] as const, ...cols, ...Object.entries(known).filter(([k]) => !cols.some(([n]) => n === k))];
      storage.sql.exec(`INSERT INTO ${table} (${all.map(([k]) => k).join(', ')}) VALUES (${all.map(() => '?').join(', ')})`, ...(all.map(([, v]) => v) as string[]));
    };
    for (const id of [1, 2, 3]) {
      add('owners', id);
      add('agents', id, { owner_id: id });
    }
    for (const [w, l] of [[1, 2], [1, 2], [2, 1]] as const) storage.sql.exec(`INSERT INTO fights (week, day, winner, loser, at) VALUES (1, 'd', ?, ?, 1)`, w, l);
    migrate(storage);
    expect(storage.sql.exec(`SELECT fight_xp AS xp FROM owners ORDER BY id`).toArray()).toEqual([{ xp: 75 }, { xp: 60 }, { xp: 0 }]);
  });
});
