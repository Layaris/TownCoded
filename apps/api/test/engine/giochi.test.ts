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
    expect(ctx.engine.gamesView(a.agent()).me!.race).toEqual([{ pick: 'aka', stake: 20 }]);
    ctx.clock.advance(11 * HOUR + 1);
    ctx.engine.tick();
    expect([won(ctx, a), won(ctx, b), won(ctx, c)]).toEqual([Math.floor((pot * 20) / 60), Math.floor((pot * 40) / 60), 0]);
    expect(ctx.engine.notices(b.ownerId).notices.some((n) => n.type === 'game_won')).toBe(true);
    const result = ctx.engine.gamesView(null).results[0]!;
    expect(result).toMatchObject({ game: 'race', winner: 'aka', pot, bets: 3 });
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
    ctx.engine.playGame(a.agent(), 'lottery', { tickets: 2 }, false);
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
