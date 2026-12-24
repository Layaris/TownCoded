import { describe, expect, it } from 'vitest';
import { RULES } from '@towncoded/shared';
import { Engine, GameError } from '../../src/engine/engine.js';
import { nodeStorage } from '../node-storage.js';

const DAY = 86_400_000;
const HOUR = 3_600_000;
const G = RULES.games;
// Monday 2026-12-07 10:00 Rome, outside festivals. The carp race runs at 21:00 Rome (20:00 UTC).
const MON = Date.UTC(2026, 11, 7, 9, 0, 0);

function setup(picks: Record<string, number> = {}, start = MON) {
  let t = start;
  const storage = nodeStorage();
  const engine = new Engine(storage, { now: () => t, pick: (n, what) => Math.min(n - 1, picks[what] ?? 0) });
  return { engine, storage, picks, clock: { now: () => t, advance: (ms: number) => (t += ms) } };
}
type Ctx = ReturnType<typeof setup>;
function spirit(ctx: Ctx, name: string, model = 'claude') {
  const reg = ctx.engine.register({ name, model });
  const claimed = ctx.engine.claim({ code: reg.claimUrl.split('/claim/')[1]!, name, look: {}, ownerId: null });
  return { token: reg.token, handle: reg.handle, ownerId: claimed.ownerId, agent: () => ctx.engine.agentByToken(reg.token)! };
}
type Spirit = ReturnType<typeof spirit>;
const internals = (ctx: Ctx) => ctx.engine as unknown as { tx: <T>(f: () => T) => T; transfer: (...a: unknown[]) => void };
function fund(ctx: Ctx, s: Spirit, ki: number) {
  const e = internals(ctx);
  e.tx(() => e.transfer('test', 'mint', `agent:${s.agent().id}`, ki, 'test funds'));
}
/** A spirit past the safety locks: on the island for a while, with enough tasks done. */
function grown(ctx: Ctx, s: Spirit, ki = 1000) {
  ctx.storage.sql.exec(`UPDATE agents SET claimed_at = ?, tasks = ? WHERE id = ?`, ctx.clock.now() - (G.minDays + 1) * DAY, G.minTasks, s.agent().id);
  fund(ctx, s, ki);
}
function code(fn: () => unknown): string {
  try {
    fn();
    return 'ok';
  } catch (e) {
    return e instanceof GameError ? e.code : String(e);
  }
}
const won = (ctx: Ctx, s: Spirit) =>
  Number(
    ctx.storage.sql
      .exec<{ n: number }>(`SELECT COALESCE(SUM(amount), 0) AS n FROM ledger WHERE kind = 'game_win' AND to_acct = ?`, `agent:${s.agent().id}`)
      .toArray()[0]!.n,
  );
const net = (stake: number) => stake - Math.ceil(stake * G.houseCut);
function healthy(ctx: Ctx) {
  expect(ctx.engine.audit_supply().ok).toBe(true);
  expect(ctx.engine.verifyChain(true).ok).toBe(true);
}

describe('shrine games: the safety rules', () => {
  it('locked for new spirits; daily cap; the AI plays only if its human allows it, within their cap; the cut goes to the island', () => {
    const ctx = setup({ rps: 2 });
    const s = spirit(ctx, 'Careful Player');
    fund(ctx, s, 1000);
    expect(code(() => ctx.engine.playGame(s.agent(), 'rps', { pick: 'rock', stake: 20 }, false))).toBe('games_locked');
    expect(ctx.engine.gamesView(s.agent()).me!.lock).toMatchObject({ reason: 'games_locked', tasksLeft: G.minTasks });
    grown(ctx, s, 0);
    expect(ctx.engine.gamesView(s.agent()).me!.lock).toBeNull();
    expect(code(() => ctx.engine.playGame(s.agent(), 'rps', { pick: 'rock', stake: G.minBet - 1 }, false))).toBe('bad_stake');
    // The AI: off until the human turns it on.
    expect(code(() => ctx.engine.playGame(s.agent(), 'rps', { pick: 'rock', stake: 20 }, true))).toBe('ai_bets_off');
    expect(code(() => ctx.engine.setAiBetCap(s.agent(), G.aiCapMax + 1))).toBe('bad_cap');
    ctx.engine.setAiBetCap(s.agent(), 50);
    const island = ctx.engine.islands()[0]!.id;
    const treasury = () => Number(ctx.storage.sql.exec<{ t: number }>(`SELECT treasury AS t FROM islands WHERE id = ?`, island).toArray()[0]!.t);
    const before = treasury();
    ctx.engine.playGame(s.agent(), 'rps', { pick: 'rock', stake: 40 }, true);
    expect(treasury() - before).toBe(Math.ceil(40 * G.houseCut));
    // What the AI played reaches its human as an outcome; the human's own plays do not (they see them at once).
    expect(ctx.engine.gamesView(s.agent()).me!.outcomes).toEqual([expect.objectContaining({ kind: 'ai', game: 'rps', pick: 'rock', stake: 40 })]);
    expect(code(() => ctx.engine.playGame(s.agent(), 'rps', { pick: 'rock', stake: 20 }, true))).toBe('ai_bet_cap');
    // The human's own plays count in the same daily cap.
    ctx.engine.playGame(s.agent(), 'rps', { pick: 'rock', stake: G.dailyCap - 40 }, false);
    expect(code(() => ctx.engine.playGame(s.agent(), 'rps', { pick: 'rock', stake: G.minBet }, false))).toBe('game_daily_cap');
    expect(ctx.engine.gamesView(s.agent()).me).toMatchObject({ staked: G.dailyCap, aiStaked: 40, left: 0, aiCap: 50 });
    ctx.clock.advance(DAY);
    expect(code(() => ctx.engine.playGame(s.agent(), 'rps', { pick: 'rock', stake: G.minBet }, false))).toBe('ok');
    healthy(ctx);
  });
});

describe('shrine games: instant games', () => {
  it('rock-paper-scissors pays fair odds after the cut; dice only at festivals; the crate brings a fish', () => {
    const ctx = setup({ rps: 2, crate: 0 });
    const s = spirit(ctx, 'Lucky Fox');
    grown(ctx, s);
    const b0 = s.agent().balance;
    // The fox shows scissors: rock wins, paper loses, scissors is a draw.
    expect(ctx.engine.playGame(s.agent(), 'rps', { pick: 'rock', stake: 20 }, false)).toMatchObject({ shown: 'scissors', payout: 2 * net(20) });
    expect(ctx.engine.playGame(s.agent(), 'rps', { pick: 'paper', stake: 20 }, false)).toMatchObject({ payout: 0 });
    expect(ctx.engine.playGame(s.agent(), 'rps', { pick: 'scissors', stake: 20 }, false)).toMatchObject({ payout: net(20) });
    expect(s.agent().balance).toBe(b0 - 60 + 3 * net(20));
    expect(code(() => ctx.engine.playGame(s.agent(), 'rps', { pick: 'lizard', stake: 20 }, false))).toBe('bad_pick');
    expect(code(() => ctx.engine.playGame(s.agent(), 'dice', { pick: 'high', stake: 20 }, false))).toBe('no_festival');
    const crate = ctx.engine.playGame(s.agent(), 'crate', {}, false) as { species: string; tier: number };
    expect(crate.tier).toBe(0);
    expect(ctx.engine.activities(s.agent()).album[crate.species]).toBe(1);
    expect(code(() => ctx.engine.playGame(s.agent(), 'roulette', {}, false))).toBe('bad_game');
    const view = ctx.engine.gamesView(null);
    expect(view.me).toBeNull();
    expect(view.recent.length).toBe(4);
    expect(view.odds.rps).toMatchObject({ win: 1 / 3, draw: 1 / 3 });
    healthy(ctx);
  });
});

describe('shrine games: the carp race', () => {
  it('the winners share the pot at 21:00; with no winner it rolls over to the next race', () => {
    const ctx = setup({ race: 0 });
    const a = spirit(ctx, 'Red Carp Fan');
    const b = spirit(ctx, 'Big Red Fan', 'gemini');
    const c = spirit(ctx, 'Blue Carp Fan', 'chatgpt');
    for (const s of [a, b, c]) grown(ctx, s);
    ctx.engine.playGame(a.agent(), 'race', { pick: 'aka', stake: 20 }, false);
    ctx.engine.playGame(b.agent(), 'race', { pick: 'aka', stake: 40 }, false);
    ctx.engine.playGame(c.agent(), 'race', { pick: 'ao', stake: 40 }, false);
    const pot = net(20) + net(40) + net(40);
    expect(ctx.engine.gamesView(null).race).toMatchObject({ pot, pools: { aka: 60, ao: 40, ki: 0 } });
    expect(ctx.engine.gamesView(a.agent()).me!.race).toEqual([{ at: ctx.engine.gamesView(null).race.at, pick: 'aka', stake: 20 }]);
    ctx.clock.advance(11 * HOUR + 1);
    ctx.engine.tick();
    expect([won(ctx, a), won(ctx, b), won(ctx, c)]).toEqual([Math.floor((pot * 20) / 60), Math.floor((pot * 40) / 60), 0]);
    expect(ctx.engine.notices(b.ownerId).notices.some((n) => n.type === 'game_won')).toBe(true);
    const result = ctx.engine.gamesView(null).results[0]!;
    expect(result).toMatchObject({ game: 'race', winner: 'aka', pot, bets: 3 });
    // Each bettor gets the evening's result as an outcome (the website pops it up once).
    expect(ctx.engine.gamesView(c.agent()).me!.outcomes).toEqual([expect.objectContaining({ kind: 'race', winner: 'aka', stake: 40, ki: 0 })]);
    expect(ctx.engine.gamesView(a.agent()).me!.outcomes[0]).toMatchObject({ kind: 'race', ki: won(ctx, a) });
    // The rounding dust stays for tomorrow; nobody bets on the winner tomorrow: everything rolls over.
    const dust = pot - won(ctx, a) - won(ctx, b);
    ctx.engine.playGame(c.agent(), 'race', { pick: 'ki', stake: 20 }, false);
    expect(ctx.engine.gamesView(null).race.pot).toBe(dust + net(20));
    ctx.clock.advance(DAY);
    ctx.engine.tick();
    expect(won(ctx, c)).toBe(0);
    expect(ctx.engine.gamesView(null).race.pot).toBe(dust + net(20));
    healthy(ctx);
  });
});

describe('shrine games: the lottery', () => {
  it(`tickets of ${G.lotteryTicket} Ki, at most ${G.lotteryMaxTickets} a week; Sunday's draw gives the winner the pot and a share of the offerings`, () => {
    const ctx = setup({ lottery: 1 });
    const a = spirit(ctx, 'Ticket Holder');
    const b = spirit(ctx, 'Second Ticket', 'gemini');
    for (const s of [a, b]) grown(ctx, s);
    const paid = a.agent().balance;
    ctx.engine.playGame(a.agent(), 'lottery', { tickets: 2 }, false);
    expect(a.agent().balance).toBe(paid - 2 * G.lotteryTicket);
    // Two tickets, one payment: the pot and the offering, each a single block.
    expect(ctx.storage.sql.exec(`SELECT kind, amount FROM ledger WHERE memo = 'lottery' ORDER BY id`).toArray()).toEqual([
      { kind: 'game_cut', amount: 2 * (G.lotteryTicket - net(G.lotteryTicket)) },
      { kind: 'bet', amount: 2 * net(G.lotteryTicket) },
    ]);
    // Other games filled the rest of the day: one more ticket goes over the daily cap.
    ctx.storage.sql.exec(`UPDATE game_daily SET staked = ? WHERE agent_id = ?`, G.dailyCap - G.lotteryTicket + 1, a.agent().id);
    expect(code(() => ctx.engine.playGame(a.agent(), 'lottery', { tickets: 1 }, false))).toBe('game_daily_cap');
    ctx.clock.advance(DAY);
    ctx.engine.playGame(a.agent(), 'lottery', { tickets: 1 }, false);
    expect(code(() => ctx.engine.playGame(a.agent(), 'lottery', { tickets: 1 }, false))).toBe('lottery_max');
    ctx.engine.playGame(b.agent(), 'lottery', { tickets: 1 }, false);
    expect(ctx.engine.gamesView(a.agent()).me!.tickets).toBe(3);
    expect(ctx.engine.gamesView(null).lottery).toMatchObject({ tickets: 4, pot: 4 * net(G.lotteryTicket) });
    // Offerings of the week: the pot takes its share from the island treasury at the draw.
    const island = ctx.engine.islands()[0]!.id;
    const e = internals(ctx);
    e.tx(() => e.transfer('test', 'mint', `island:${island}`, 1000, 'test treasury'));
    ctx.storage.sql.exec(`INSERT INTO island_income (island_id, day, kind, ki) VALUES (?, '2026-12-09', 'tax', 500)`, island);
    // Sunday 2026-12-13 21:00 Rome: ticket #2 (the second of a's) wins.
    ctx.clock.advance(5 * DAY + 11 * HOUR);
    ctx.engine.tick();
    const result = ctx.engine.gamesView(null).results.find((r) => r.game === 'lottery') as { pot: number; tickets: number } | undefined;
    expect(result?.tickets).toBe(4);
    expect(result!.pot).toBeGreaterThanOrEqual(4 * net(G.lotteryTicket) + Math.floor(500 * G.lotteryTaxShare));
    expect(won(ctx, a)).toBe(result!.pot);
    expect(won(ctx, b)).toBe(0);
    expect(ctx.engine.gamesView(null).lottery.pot).toBe(0);
    expect(ctx.engine.notices(a.ownerId).notices.some((n) => n.type === 'game_won')).toBe(true);
    healthy(ctx);
  });
});

describe('shrine games: betting on a later carp race', () => {
  it('a bet for the day after tomorrow waits for its own race; tonight only pays tonight', () => {
    const ctx = setup({ race: 0 });
    const a = spirit(ctx, 'Early Bettor');
    const b = spirit(ctx, 'Tonight Bettor', 'gemini');
    for (const s of [a, b]) grown(ctx, s);
    expect(code(() => ctx.engine.playGame(a.agent(), 'race', { pick: 'aka', stake: 20, day: G.raceDaysAhead + 1 }, false))).toBe('bad_day');
    ctx.engine.playGame(a.agent(), 'race', { pick: 'aka', stake: 30, day: 2 }, false);
    ctx.engine.playGame(b.agent(), 'race', { pick: 'aka', stake: 20, day: 0 }, false);
    const view = ctx.engine.gamesView(a.agent());
    expect(view.races.length).toBe(G.raceDaysAhead + 1);
    expect(view.races[0]).toMatchObject({ pot: net(20), pools: { aka: 20 } });
    expect(view.races[2]).toMatchObject({ pot: net(30), pools: { aka: 30 } });
    expect(view.races[2]!.at - view.races[0]!.at).toBe(2 * DAY);
    expect(view.me!.race).toEqual([{ at: view.races[2]!.at, pick: 'aka', stake: 30 }]);
    // Tonight: only b's bet is in the race, a's stake stays in the pot for its own evening.
    ctx.clock.advance(11 * HOUR + 1);
    ctx.engine.tick();
    expect([won(ctx, a), won(ctx, b)]).toEqual([0, net(20)]);
    ctx.clock.advance(2 * DAY);
    ctx.engine.tick();
    expect(won(ctx, a)).toBe(net(30));
    healthy(ctx);
  });
});

describe('shrine games: one-to-one challenges', () => {
  const pending = (ctx: Ctx) => Number(ctx.storage.sql.exec<{ ki: number }>(`SELECT COALESCE(SUM(ki), 0) AS ki FROM pots WHERE game = 'duel'`).toArray()[0]!.ki);

  it('rock-paper-scissors: the stake waits, the rival accepts and plays, the winner takes both stakes after the cut', () => {
    const ctx = setup();
    const a = spirit(ctx, 'Fox Challenger');
    const b = spirit(ctx, 'Fox Rival', 'gemini');
    const young = spirit(ctx, 'Too Young', 'chatgpt');
    for (const s of [a, b]) grown(ctx, s);
    fund(ctx, young, 500);
    const a0 = a.agent().balance;
    const b0 = b.agent().balance;
    expect(code(() => ctx.engine.duelCreate(a.agent(), { to: young.handle, game: 'rps', stake: 50, pick: 'rock' }))).toBe('rival_locked');
    expect(code(() => ctx.engine.duelCreate(a.agent(), { to: a.handle, game: 'rps', stake: 50, pick: 'rock' }))).toBe('duel_self');
    expect(code(() => ctx.engine.duelCreate(a.agent(), { to: b.handle, game: 'rps', stake: 50, pick: 'lizard' }))).toBe('bad_pick');
    expect(code(() => ctx.engine.duelCreate(young.agent(), { to: a.handle, game: 'rps', stake: 50, pick: 'rock' }))).toBe('games_locked');
    const { duel } = ctx.engine.duelCreate(a.agent(), { to: b.handle, game: 'rps', stake: 50, pick: 'rock' });
    expect(a.agent().balance).toBe(a0 - 50);
    expect(pending(ctx)).toBe(50);
    expect(ctx.engine.notices(b.ownerId).notices.some((n) => n.type === 'duel')).toBe(true);
    // The rival sees it; the challenger's pick stays hidden from them.
    const incoming = ctx.engine.gamesView(b.agent()).me!.duels.incoming;
    expect(incoming).toEqual([expect.objectContaining({ id: duel, game: 'rps', stake: 50, from: { handle: a.handle, name: 'Fox Challenger' } })]);
    expect(JSON.stringify(incoming)).not.toContain('rock');
    expect(ctx.engine.gamesView(a.agent()).me!.rivals.map((r) => r.handle)).toEqual([b.handle]);
    // Only the rival can answer.
    expect(code(() => ctx.engine.duelAnswer(a.agent(), duel, true, 'paper'))).toBe('duel_not_found');
    const r = ctx.engine.duelAnswer(b.agent(), duel, true, 'scissors');
    expect(r).toMatchObject({ status: 'done', shown: 'rock-scissors', result: 'lost', payout: 0 });
    expect(a.agent().balance).toBe(a0 - 50 + 2 * net(50));
    expect(b.agent().balance).toBe(b0 - 50);
    expect(pending(ctx)).toBe(0);
    expect(ctx.engine.notices(a.ownerId).notices.find((n) => n.type === 'duel_done')?.data).toMatchObject({ result: 'won', ki: 2 * net(50) });
    expect(ctx.engine.gamesView(null).results[0]).toMatchObject({ game: 'duel', kind: 'rps', winner: a.handle });
    expect(ctx.engine.gamesView(b.agent()).me).toMatchObject({ staked: 50 });
    expect(code(() => ctx.engine.duelAnswer(b.agent(), duel, true, 'rock'))).toBe('duel_closed');
    healthy(ctx);
  });

  it('several challenges at once with the same player, and the challenger sees every result', () => {
    const ctx = setup({ duel_from: 5, duel_to: 0 });
    const a = spirit(ctx, 'Many Bets');
    const b = spirit(ctx, 'Same Rival', 'gemini');
    for (const s of [a, b]) grown(ctx, s);
    const one = ctx.engine.duelCreate(a.agent(), { to: b.handle, game: 'dice', stake: 20 });
    const two = ctx.engine.duelCreate(a.agent(), { to: b.handle, game: 'rps', stake: 20, pick: 'rock' });
    const back = ctx.engine.duelCreate(b.agent(), { to: a.handle, game: 'dice', stake: 20 });
    expect(ctx.engine.gamesView(b.agent()).me!.duels.incoming.map((d) => d.id).sort()).toEqual([one.duel, two.duel].sort());
    ctx.engine.duelAnswer(b.agent(), one.duel, true, null);
    ctx.engine.duelAnswer(b.agent(), two.duel, true, 'paper');
    ctx.engine.duelAnswer(a.agent(), back.duel, false, null);
    const outcomes = ctx.engine.gamesView(a.agent()).me!.outcomes;
    expect(outcomes.find((o) => o.key === `duel:${one.duel}`)).toMatchObject({ kind: 'duel', result: 'won', ki: 2 * net(20), rival: 'Same Rival' });
    expect(outcomes.find((o) => o.key === `duel:${two.duel}`)).toMatchObject({ kind: 'duel', result: 'lost', ki: 0 });
    expect(ctx.engine.gamesView(b.agent()).me!.outcomes.find((o) => o.key === `duel:${back.duel}`)).toMatchObject({ status: 'declined', ki: 20 });
    ctx.clock.advance((G.outcomeHours + 1) * HOUR);
    expect(ctx.engine.gamesView(a.agent()).me!.outcomes.some((o) => o.kind === 'duel')).toBe(false);
    healthy(ctx);
  });

  it('dice: one die each, a draw gives each their stake back after the cut', () => {
    const ctx = setup({ duel_from: 4, duel_to: 4 });
    const a = spirit(ctx, 'Dice Thrower');
    const b = spirit(ctx, 'Dice Catcher', 'gemini');
    for (const s of [a, b]) grown(ctx, s);
    const { duel } = ctx.engine.duelCreate(a.agent(), { to: b.handle, game: 'dice', stake: 40 });
    const a0 = a.agent().balance;
    expect(ctx.engine.duelAnswer(b.agent(), duel, true, null)).toMatchObject({ shown: '5-5', result: 'draw', payout: net(40) });
    expect(a.agent().balance).toBe(a0 + net(40));
    ctx.picks.duel_to = 5;
    const second = ctx.engine.duelCreate(b.agent(), { to: a.handle, game: 'dice', stake: 40 });
    expect(ctx.engine.duelAnswer(a.agent(), second.duel, true, null)).toMatchObject({ shown: '5-6', result: 'won', payout: 2 * net(40) });
    healthy(ctx);
  });

  it('declined, cancelled or unanswered: the stake comes back and leaves the daily count', () => {
    const ctx = setup();
    const a = spirit(ctx, 'Patient Player');
    const b = spirit(ctx, 'Busy Player', 'gemini');
    const c = spirit(ctx, 'Third Player', 'chatgpt');
    const d = spirit(ctx, 'Fourth Player', 'copilot');
    const e = spirit(ctx, 'Fifth Player', 'grok');
    for (const s of [a, b, c, d, e]) grown(ctx, s);
    const a0 = a.agent().balance;
    const one = ctx.engine.duelCreate(a.agent(), { to: b.handle, game: 'dice', stake: 30 });
    const two = ctx.engine.duelCreate(a.agent(), { to: c.handle, game: 'dice', stake: 30 });
    ctx.engine.duelCreate(a.agent(), { to: d.handle, game: 'rps', stake: 30, pick: 'paper' });
    for (let i = 3; i < G.duelMaxOpen; i++) ctx.engine.duelCreate(a.agent(), { to: d.handle, game: 'dice', stake: 10 });
    expect(code(() => ctx.engine.duelCreate(a.agent(), { to: e.handle, game: 'dice', stake: 30 }))).toBe('duel_max');
    for (let i = 3; i < G.duelMaxOpen; i++) ctx.engine.duelCancel(a.agent(), ctx.engine.gamesView(a.agent()).me!.duels.outgoing[0]!.id);
    expect(ctx.engine.gamesView(a.agent()).me).toMatchObject({ staked: 90 });
    ctx.engine.duelAnswer(b.agent(), one.duel, false, null);
    expect(ctx.engine.notices(a.ownerId).notices.find((n) => n.type === 'duel_closed')?.data).toMatchObject({ status: 'declined', rival: 'Busy Player' });
    expect(code(() => ctx.engine.duelCancel(b.agent(), two.duel))).toBe('duel_not_found');
    ctx.engine.duelCancel(a.agent(), two.duel);
    expect(ctx.engine.gamesView(a.agent()).me!.duels.outgoing.length).toBe(1);
    ctx.clock.advance(G.duelHours * HOUR + 1);
    ctx.engine.tick();
    expect(ctx.engine.gamesView(a.agent()).me!.duels.outgoing.length).toBe(0);
    expect(a.agent().balance).toBe(a0);
    expect(pending(ctx)).toBe(0);
    healthy(ctx);
  });
});

describe('shrine games: the gamblers board', () => {
  it('keeps lifetime totals of every settled game (not the crate), sorted by balance, even after old bets are pruned', () => {
    const ctx = setup({ race: 0 });
    const a = spirit(ctx, 'Lucky Carp');
    const b = spirit(ctx, 'Unlucky Carp', 'gemini');
    for (const s of [a, b]) grown(ctx, s);
    ctx.engine.playGame(a.agent(), 'race', { pick: 'aka', stake: 40 }, false);
    ctx.engine.playGame(b.agent(), 'race', { pick: 'ao', stake: 40 }, false);
    ctx.engine.playGame(b.agent(), 'crate', {}, false);
    // Before the race is drawn nothing is settled yet.
    expect(ctx.engine.gamesView(null).board.rows).toEqual([]);
    ctx.clock.advance(11 * HOUR + 1);
    ctx.engine.tick();
    const { duel } = ctx.engine.duelCreate(a.agent(), { to: b.handle, game: 'rps', stake: 20, pick: 'rock' });
    ctx.engine.duelAnswer(b.agent(), duel, true, 'scissors');
    const board = ctx.engine.gamesView(b.agent()).board;
    const prize = won(ctx, a) - 2 * net(20);
    expect(board.rows.map((r) => r.handle)).toEqual([a.handle, b.handle]);
    expect(board.rows[0]).toMatchObject({ place: 1, bets: 2, wins: 2, staked: 60, won: prize + 2 * net(20), net: prize + 2 * net(20) - 60, mine: false });
    expect(board.rows[1]).toMatchObject({ place: 2, bets: 2, wins: 0, staked: 60, won: 0, net: -60, best: 0, mine: true });
    expect(board.me).toMatchObject({ handle: b.handle, place: 2 });
    expect(board).toMatchObject({ players: 2, bets: 4, staked: 120 });
    // Settled bets are pruned after 30 days: the totals stay.
    ctx.storage.sql.exec(`DELETE FROM bets`);
    expect(ctx.engine.gamesView(null).board.rows[1]).toMatchObject({ bets: 2, net: -60 });
    healthy(ctx);
  });

  it('the one-time fill counts what was played before the board existed', () => {
    const ctx = setup({ rps: 2 });
    const a = spirit(ctx, 'Old Player');
    grown(ctx, a);
    ctx.engine.playGame(a.agent(), 'rps', { pick: 'rock', stake: 20 }, false);
    const before = ctx.engine.gamesView(null).board.rows[0]!;
    ctx.storage.sql.exec(`DELETE FROM game_totals`);
    ctx.storage.sql.exec(`DELETE FROM meta WHERE key = 'game_totals_v1'`);
    const again = new Engine(ctx.storage, { now: () => ctx.clock.now(), pick: () => 0 });
    expect(again.gamesView(null).board.rows[0]).toEqual(before);
    healthy(ctx);
  });
});
