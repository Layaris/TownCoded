import { describe, expect, it } from 'vitest';
import { RULES, type FightMessage } from '@towncoded/shared';
import { Engine, GameError } from '../../src/engine/engine.js';
import { FightHall } from '../../src/fights.js';
import { nodeStorage } from '../node-storage.js';

const DAY = 86_400_000;
const G = RULES.games, F = RULES.fight;
// Monday 2026-12-07 10:00 Rome.
const MON = Date.UTC(2026, 11, 7, 9, 0, 0);
const net = (ki: number) => ki - Math.ceil(ki * G.houseCut);

function world() {
  let t = MON;
  const storage = nodeStorage();
  const start = () => new Engine(storage, { now: () => t });
  let engine = start();
  const e = () => engine;
  const player = (name: string, ki = 1000) => {
    const reg = engine.register({ name, model: 'claude' });
    const { ownerId } = engine.claim({ code: reg.claimUrl.split('/claim/')[1]!, name, look: {}, ownerId: null });
    const agent = () => e().agentByToken(reg.token)!;
    storage.sql.exec(`UPDATE agents SET claimed_at = ?, tasks = ? WHERE id = ?`, t - (G.minDays + 1) * DAY, G.minTasks, agent().id);
    const i = engine as unknown as { tx: (f: () => void) => void; transfer: (...a: unknown[]) => void };
    const has = Number(agent().balance), me = `agent:${agent().id}`;
    i.tx(() => (ki > has ? i.transfer('test', 'mint', me, ki - has, 'test') : i.transfer('test', me, 'burn', has - ki, 'test')));
    return { ownerId: ownerId!, handle: reg.handle, agent, ki: () => Number(agent().balance), left: () => e().purse(agent()).left };
  };
  const healthy = () => {
    expect(e().audit_supply()).toMatchObject({ ok: true });
    expect(e().verifyChain(true).ok).toBe(true);
  };
  const pot = () => storage.sql.exec<{ ki: number }>(`SELECT ki FROM pots WHERE game = 'fight'`).toArray()[0]?.ki ?? 0;
  /** A hall whose doors are the real engine, as in `World`. */
  const mail: { to: number; m: Record<string, unknown> }[] = [];
  const seen: FightMessage[] = [];
  const audience = { on: false };
  const hall = new FightHall({
    now: () => t, homes: () => [], watched: () => audience.on, pool: () => e().newPool(), bet: (o, pool, side, ki) => e().betFight(o, pool, side, ki), walking: () => true, elsewhere: () => false, master: () => undefined, practiced: () => undefined,
    toOwner: (to, m) => mail.push({ to, m: m as never }), toIsland: (_, m) => seen.push(m),
    won: (w, l, left) => void e().fightWon(w, l, left),
    stake: (a, b, ki) => e().stakeFight(a, b, ki),
    settle: (id, pool, winner) => void e().settleFight(pool, winner).forEach(({ ownerId, ...k }) => mail.push({ to: ownerId, m: { type: 'fight_ki', id, ...k } })),
  });
  const pass = (ms: number) => {
    for (let i = 0; i < ms; i += 100) {
      t += 100;
      hall.tick();
    }
  };
  return { e, storage, player, healthy, pot, hall, audience, mail, seen, pass, later: (ms: number) => (t += ms), restart: () => (engine = start()) };
}
const code = (fn: () => unknown) => {
  try {
    fn();
    return 'ok';
  } catch (e) {
    return e instanceof GameError ? e.code : String(e);
  }
};

describe('Ki on a duel', () => {
  it('both put the same, the winner takes it less the cut, and every Ki is accounted for', () => {
    const w = world();
    const a = w.player('Hana'), b = w.player('Kuma');
    const pool = w.e().stakeFight(a.ownerId, b.ownerId, 100);
    expect([a.ki(), b.ki(), w.pot()]).toEqual([900, 900, 200]);
    expect([a.left(), b.left()]).toEqual([G.dailyCap - 100, G.dailyCap - 100]);
    w.healthy();
    expect(w.e().settleFight(pool, 1)).toMatchObject([{ ownerId: a.ownerId, payout: 0, back: false }, { ownerId: b.ownerId, payout: 100 + net(100), back: false }]);
    expect([a.ki(), b.ki(), w.pot()]).toEqual([900, 1000 + net(100), 0]);
    // Paid once, whatever is asked again.
    expect(w.e().settleFight(pool, 0)).toEqual([]);
    expect(w.e().settleFight(pool, null)).toEqual([]);
    expect([a.ki(), b.ki()]).toEqual([900, 1000 + net(100)]);
    w.healthy();
  });

  it('a draw gives everything back, without a cut and without using the limit of the day', () => {
    const w = world();
    const a = w.player('Hana'), b = w.player('Kuma');
    w.e().settleFight(w.e().stakeFight(a.ownerId, b.ownerId, 300), null);
    expect([a.ki(), b.ki(), a.left(), b.left(), w.pot()]).toEqual([1000, 1000, G.dailyCap, G.dailyCap, 0]);
    // The limit between the two is free again as well.
    expect(code(() => w.e().stakeFight(a.ownerId, b.ownerId, 300))).toBe('ok');
    w.healthy();
  });

  it('the rules of the shrine games hold: whole sums, minimum, days and tasks, daily cap, enough Ki; a refusal takes nothing from anybody', () => {
    const w = world();
    const a = w.player('Hana'), b = w.player('Kuma'), poor = w.player('Mizu', 50), rich = w.player('Yama', 5000);
    const put = (x: typeof a, y: typeof a, ki: number, dry = false) => code(() => w.e().stakeFight(x.ownerId, y.ownerId, ki, dry));
    for (const ki of [5, -100, 10.5, NaN, Infinity]) expect(put(a, b, ki)).toBe('rival_ki');
    for (const ki of [5, -100, 10.5, NaN, Infinity]) expect(put(a, b, ki, true)).toBe('bad_stake');
    // Said to who asks, before the challenge leaves; how much the other one has is not told.
    expect(put(poor, a, 100, true)).toBe('insufficient_ki');
    expect(put(a, poor, 100, true)).toBe('rival_ki');
    expect(put(a, poor, 100)).toBe('insufficient_ki');
    expect(put(a, b, 100, true)).toBe('ok');
    w.storage.sql.exec(`UPDATE agents SET tasks = 3 WHERE id = ?`, poor.agent().id);
    expect(put(a, poor, 20, true)).toBe('rival_ki');
    expect(put(a, poor, 20)).toBe('games_locked');
    expect(w.e().purse(poor.agent()).lock).toMatchObject({ tasks: G.minTasks - 3 });
    expect([a.ki(), b.ki(), poor.ki(), a.left(), w.pot()]).toEqual([1000, 1000, 50, G.dailyCap, 0]);
    // The same cap as the shrine: what is played there counts here.
    w.e().playGame(rich.agent(), 'race', { pick: 'aka', stake: G.dailyCap - 50 }, false);
    expect(put(rich, a, 100, true)).toBe('game_daily_cap');
    w.healthy();
  });

  it('between the same two at most so much a day, whoever wins and whoever asks', () => {
    const w = world();
    const a = w.player('Hana'), b = w.player('Kuma'), c = w.player('Yama');
    const play = (x: typeof a, y: typeof a, ki: number) => code(() => w.e().settleFight(w.e().stakeFight(x.ownerId, y.ownerId, ki), 0));
    expect(play(a, b, F.stake.pair - 100)).toBe('ok');
    expect(play(b, a, 100)).toBe('ok');
    expect(play(a, b, G.minBet)).toBe('fight_pair_cap');
    expect(play(a, c, 100)).toBe('ok');
    w.later(DAY);
    expect(play(a, b, 100)).toBe('ok');
    // Yesterday's are not kept.
    expect(w.storage.sql.exec(`SELECT * FROM fight_stakes`).toArray()).toHaveLength(2);
    w.healthy();
  });

  it('if the world stops in the middle everybody finds their Ki again, once', () => {
    const w = world();
    const a = w.player('Hana'), b = w.player('Kuma');
    w.e().stakeFight(a.ownerId, b.ownerId, 200);
    w.later(60_000);
    w.restart();
    expect([a.ki(), b.ki(), w.pot(), a.left()]).toEqual([1000, 1000, 0, G.dailyCap]);
    expect(w.e().notices(a.ownerId).notices.some((n) => n.type === 'fight_back' && (n.data as { ki: number }).ki === 200)).toBe(true);
    w.restart();
    expect([a.ki(), b.ki()]).toEqual([1000, 1000]);
    w.healthy();
  });

  it('a spirit joined to another during the duel: the Ki go to the one that stays', () => {
    const w = world();
    const a = w.player('Hana'), b = w.player('Kuma'), c = w.player('Yama');
    const pool = w.e().stakeFight(a.ownerId, b.ownerId, 100);
    const i = w.e() as unknown as { tx: (f: () => void) => void; movePending: (from: number, into: number, owner: number) => void };
    i.tx(() => i.movePending(b.agent().id, c.agent().id, c.ownerId));
    w.e().settleFight(pool, 1);
    // With the rest of its Ki, as when two spirits are joined.
    expect(c.ki()).toBe(1000 + 900 + 100 + net(100));
    w.healthy();
  });
});

describe('A challenge with Ki, from the question to the end', () => {
  const start = (ki: number) => {
    const w = world();
    const a = w.player('Hana'), b = w.player('Kuma');
    const [A, B] = [a, b].map((p) => w.e().contender(p.ownerId)!) as [never, never];
    const { ask } = w.hall.ask(A, B, ki);
    return { ...w, a, b, A, B, ask };
  };
  const classes = (w: ReturnType<typeof start>) => [w.a, w.b].forEach((p) => w.hall.hear(p.ownerId, '{"c":"oni"}'));

  it('nothing moves until the other one accepts; the page is told the sum; giving up loses it', () => {
    const w = start(100);
    expect(w.mail[0]).toMatchObject({ to: w.b.ownerId, m: { type: 'fight_ask', ask: { stake: 100 } } });
    expect(w.a.ki()).toBe(1000);
    w.hall.answer(w.b.ownerId, w.ask.id, true);
    expect([w.a.ki(), w.b.ki()]).toEqual([900, 900]);
    classes(w);
    expect(w.hall.current(w.ask.island)[0]!.f).toMatchObject({ phase: 'ready', stake: 100 });
    w.hall.hear(w.a.ownerId, '{"f":"leave"}');
    expect([w.a.ki(), w.b.ki(), w.pot()]).toEqual([900, 1000 + net(100), 0]);
    expect(w.seen.at(-1)!.f).toMatchObject({ phase: 'over', stake: 100 });
    expect(w.mail.filter((x) => x.m.type === 'fight_ki')).toMatchObject([{ to: w.a.ownerId, m: { payout: 0 } }, { to: w.b.ownerId, m: { payout: 100 + net(100) } }]);
    w.healthy();
  });

  it('left while choosing the class, or a draw at the last bell: everything back', () => {
    const w = start(100);
    w.hall.answer(w.b.ownerId, w.ask.id, true);
    w.hall.hear(w.b.ownerId, '{"f":"leave"}');
    expect([w.a.ki(), w.b.ki(), w.hall.busy]).toEqual([1000, 1000, false]);
    const d = start(100);
    d.hall.answer(d.b.ownerId, d.ask.id, true);
    classes(d);
    for (let i = 0; i < 260 && d.hall.busy; i++) {
      d.pass(1000);
      for (const p of [d.a, d.b]) d.hall.hear(p.ownerId, '{"f":"drop"}');
    }
    expect(d.seen.at(-1)!.f.end).toMatchObject({ winner: null, how: 'time' });
    expect([d.a.ki(), d.b.ki(), d.pot()]).toEqual([1000, 1000, 0]);
    d.healthy();
  });

  it('who no longer has the Ki cannot accept, and can still say no; another sum is a new offer', () => {
    const w = start(100);
    w.storage.sql.exec(`UPDATE agents SET tasks = 0 WHERE id = ?`, w.b.agent().id);
    expect(code(() => w.hall.answer(w.b.ownerId, w.ask.id, true))).toBe('games_locked');
    expect(w.hall.fighting(w.b.ownerId)).toBe(false);
    w.storage.sql.exec(`UPDATE agents SET tasks = 500 WHERE id = ?`, w.b.agent().id);
    const other = w.hall.ask(w.B, w.A, 50).ask;
    expect(w.hall.fighting(w.a.ownerId)).toBe(false);
    expect(w.mail.some((x) => x.m.how === 'other')).toBe(true);
    // The same sum back: that is a yes.
    w.hall.ask(w.A, w.B, 50);
    expect(w.hall.fighting(w.a.ownerId)).toBe(true);
    expect([w.a.ki(), w.b.ki(), other.stake]).toEqual([950, 950, 50]);
    w.healthy();
  });
});

describe('Bets of who watches', () => {
  const start = (ki = 0) => {
    const w = world();
    w.audience.on = true;
    const [a, b, c, d, f] = ['Hana', 'Kuma', 'Mizu', 'Yama', 'Sora'].map((n) => w.player(n));
    const [A, B] = [a!, b!].map((p) => w.e().contender(p.ownerId)!) as [never, never];
    const { ask } = w.hall.ask(A, B, ki);
    w.hall.answer(b!.ownerId, ask.id, true);
    const bet = (p: typeof a, side: unknown, stake: number) => code(() => w.hall.bet(p!.ownerId, ask.id, side, stake));
    const begin = () => {
      for (const p of [a, b]) w.hall.hear(p!.ownerId, '{"c":"oni"}');
      w.pass(F.crowd.openMs + 200);
    };
    const leave = (p: typeof a) => w.hall.hear(p!.ownerId, '{"f":"leave"}');
    return { ...w, a: a!, b: b!, c: c!, d: d!, f: f!, ask, bet, begin, leave };
  };
  const news = (w: ReturnType<typeof start>, p: { ownerId: number }) => w.mail.filter((x) => x.m.type === 'fight_ki' && x.to === p.ownerId).map((x) => x.m);

  it('who guessed shares the Ki of who did not, in proportion, and always gets their own back', () => {
    const w = start(100);
    expect([w.bet(w.c, 0, 100), w.bet(w.d, 0, 20), w.bet(w.f, 1, 50)]).toEqual(['ok', 'ok', 'ok']);
    expect(w.hall.current(1)[0]!.f).toMatchObject({ phase: 'pick', stake: 100, crowd: [120, 50] });
    expect([w.a.ki(), w.b.ki(), w.c.ki(), w.d.ki(), w.f.ki(), w.pot()]).toEqual([900, 900, 900, 980, 950, 370]);
    w.healthy();
    w.begin();
    w.leave(w.b);
    const prize = net(50);
    expect([w.a.ki(), w.b.ki(), w.c.ki(), w.d.ki(), w.f.ki()]).toEqual([1000 + net(100), 900, 1000 + Math.floor((prize * 100) / 120), 1000 + Math.floor((prize * 20) / 120), 950]);
    expect(w.pot()).toBe(0);
    expect(news(w, w.c)).toMatchObject([{ crowd: true, back: false, stake: 100 }]);
    expect(news(w, w.f)).toMatchObject([{ crowd: true, payout: 0 }]);
    w.healthy();
  });

  it('with nobody on the other side, or without a winner, everything goes back', () => {
    const w = start();
    w.bet(w.c, 0, 50);
    w.bet(w.d, 0, 20);
    w.begin();
    w.leave(w.b);
    expect([w.c.ki(), w.d.ki(), w.c.left(), w.pot()]).toEqual([1000, 1000, G.dailyCap, 0]);
    expect(news(w, w.c)).toMatchObject([{ back: true, payout: 50 }]);
    w.healthy();
    const v = start(100);
    v.bet(v.c, 0, 50);
    v.bet(v.d, 1, 20);
    v.leave(v.a);
    expect([v.a.ki(), v.b.ki(), v.c.ki(), v.d.ki(), v.pot()]).toEqual([1000, 1000, 1000, 1000, 0]);
    v.healthy();
  });

  it('bets close when the first round is about to start, and there is time to make one even if the two choose at once', () => {
    const w = start();
    for (const p of [w.a, w.b]) w.hall.hear(p.ownerId, '{"c":"oni"}');
    w.pass(F.crowd.openMs - 1000);
    expect(w.bet(w.c, 1, 10)).toBe('ok');
    w.pass(1200);
    expect(w.hall.current(1)[0]!.f.phase).toBe('ready');
    expect(w.bet(w.d, 1, 10)).toBe('bets_closed');
    expect(w.d.ki()).toBe(1000);
    // Nobody around: no waiting and no bets.
    const v = world();
    const [x, y, z] = ['Hana', 'Kuma', 'Mizu'].map((n) => v.player(n));
    const { ask } = v.hall.ask(v.e().contender(x!.ownerId)!, v.e().contender(y!.ownerId)!);
    v.hall.answer(y!.ownerId, ask.id, true);
    expect(code(() => v.hall.bet(z!.ownerId, ask.id, 0, 10))).toBe('bets_closed');
    for (const p of [x, y]) v.hall.hear(p!.ownerId, '{"c":"oni"}');
    expect(v.hall.current(1)[0]!.f).toMatchObject({ phase: 'ready' });
    expect(v.hall.current(1)[0]!.f.crowd).toBeUndefined();
  });

  it('once each, never on one\'s own duel, within the limits, never against the master', () => {
    const w = start();
    expect(w.bet(w.a, 0, 10)).toBe('bet_own');
    expect(w.bet(w.c, 2, 10)).toBe('bad_side');
    for (const ki of [5, 12.5, -10, NaN]) expect(w.bet(w.c, 0, ki)).toBe('bad_stake');
    expect(w.bet(w.c, 0, F.crowd.steps.at(-1)! + 10)).toBe('bet_max');
    w.storage.sql.exec(`UPDATE agents SET tasks = 0 WHERE id = ?`, w.d.agent().id);
    expect(w.bet(w.d, 0, 10)).toBe('games_locked');
    expect(w.e().mayStake(w.d.ownerId)).toBe(false);
    expect(w.bet(w.c, 0, 10)).toBe('ok');
    expect(w.bet(w.c, 1, 10)).toBe('already_bet');
    expect(w.bet(w.c, 0, 10)).toBe('already_bet');
    expect([w.c.ki(), w.d.ki(), w.pot()]).toEqual([990, 1000, 10]);
    // A page opened again is told its bet.
    expect(w.hall.waiting(w.c.ownerId)).toEqual([{ type: 'fight_bet', id: w.ask.id, side: 0, stake: 10 }]);
    w.hall.practice(w.e().contender(w.f.ownerId)!, 'easy', null);
    expect(code(() => w.hall.bet(w.d.ownerId, w.ask.id + 1, 0, 10))).toBe('bets_closed');
    w.healthy();
  });

  it('the class stays secret while the bets are open, and a stop of the world gives the bets back', () => {
    const w = start(50);
    w.hall.hear(w.a.ownerId, '{"c":"ninja"}');
    w.bet(w.c, 0, 20);
    w.bet(w.d, 1, 20);
    expect(JSON.stringify(w.seen)).not.toMatch(/ninja/);
    w.restart();
    expect([w.a.ki(), w.b.ki(), w.c.ki(), w.d.ki(), w.pot()]).toEqual([1000, 1000, 1000, 1000, 0]);
    w.healthy();
  });

  it('many bets of every size: no Ki is made or lost', () => {
    const w = world();
    const all = Array.from({ length: 8 }, (_, i) => w.player(`Tester ${'ABCDEFGH'[i]}`, 900));
    let seed = 7;
    const dice = (n: number) => (seed = (seed * 16807) % 2147483647) % n;
    for (let round = 0; round < 25; round++) {
      const pool = w.e().newPool();
      for (const p of all) if (dice(3)) code(() => w.e().betFight(p.ownerId, pool, dice(2) as 0 | 1, 10 + dice(91)));
      const before = all.map((p) => p.ki());
      const told = w.e().settleFight(pool, dice(5) ? (dice(2) as 0 | 1) : null);
      for (const k of told) expect(k.payout === 0 || k.payout >= k.stake).toBe(true);
      expect(all.every((p, i) => p.ki() >= before[i]!)).toBe(true);
      expect(w.pot()).toBe(0);
      w.later(DAY / 4);
    }
    w.healthy();
  });
});
