import { MASTERS, PRACTICE_LEVELS, RULES, classOf, fightLevel, moveLevel, packMove, readMoveLook, practiceLevel, styleLevel, styleOf, type ArenaBody, type FightBoard, type FightGrowth, type FightPurse, type FightRow, type FighterInfo, type FightClass, type PracticeLevel, type PracticeView, type Rival, type Side } from '@towncoded/shared';
import { EngineStroll } from './stroll.js';
import { GameError, parseLookSafe, type AgentRow } from './types.js';
import { dayKey, nextDayStart, weekNumber, weekStartAfter } from './util.js';

/** What a human gets when a duel with Ki on it is over. */
export interface FightKi {
  ownerId: number;
  stake: number;
  payout: number;
  /** Their own Ki, given back. */
  back: boolean;
  crowd: boolean;
}

export interface Contender extends FighterInfo {
  ownerId: number;
  island: number;
  rings: number;
}

/** Duels on the island: who may fight and the ranking of the week. The duel itself lives in `FightHall`, in memory. */
export abstract class EngineFights extends EngineStroll {
  contender(ownerId: number): Contender | null {
    const a = this.mainSpirit(ownerId);
    if (!a) return null;
    const island = this.islandOfAgent(a);
    const { style, move } = this.growthOf(ownerId);
    return { ownerId, handle: a.handle, name: a.name, aura: a.aura ?? null, style, ...(move ? { move } : {}), island, rings: this.islandRings(island) };
  }
  /** The spirit of a signed-in human as the arena shows it. The only thing the arena ever reads, and only for them. */
  arenaBody(ownerId: number): ArenaBody | null {
    const a = this.mainSpirit(ownerId);
    if (!a) return null;
    const { style, move } = this.growthOf(ownerId);
    return {
      handle: a.handle, name: a.name, aura: a.aura ?? null, style, ...(move ? { move } : {}), guest: false, look: parseLookSafe(a.look),
      worn: { outfit: a.outfit, head: a.head, accessory: a.accessory, aura: a.aura ?? null, dye: a.dye ?? null },
    };
  }
  /** How much the arena has said in a day: one row, whatever happens there. */
  arenaKept(day: string): number {
    const [on, n] = (this.meta('arena_day') ?? '').split('|');
    return on === day ? Number(n) || 0 : 0;
  }
  keepArena(day: string, n: number): void {
    this.setMeta('arena_day', `${day}|${n}`);
  }
  protected abstract islandRings(island: number): number;
  /** Plots with somebody's home: a shot of energy stops there. */
  homesOn(island: number): number[] {
    return this.all<{ slot: number }>(`SELECT slot FROM plots WHERE island_id = ?`, island).map((p) => p.slot);
  }

  growthOf(ownerId: number): FightGrowth {
    const o = this.get<{ fight_xp: number; fight_style: string | null }>(`SELECT fight_xp, fight_style FROM owners WHERE id = ?`, ownerId);
    const move = this.extra<string | null>(ownerId, 'move', null);
    return { xp: o?.fight_xp ?? 0, style: styleOf(o?.fight_style), ...(move ? { move } : {}) };
  }
  /** The special made by the player. Null: back to the one of the aura. */
  wearMove(ownerId: number, raw: unknown): FightGrowth {
    const m = raw === null ? null : readMoveLook(raw);
    if (raw !== null && !m) throw new GameError(400, 'bad_move', 'No such special move.');
    if (m && fightLevel(this.growthOf(ownerId).xp) < moveLevel(m)) throw new GameError(409, 'style_locked', 'Win more experience in the duels to unlock it.');
    this.tx(() => (m ? this.setExtra(ownerId, 'move', packMove(m)) : this.run(`DELETE FROM extras WHERE owner_id = ? AND kind = 'move'`, ownerId)));
    return this.growthOf(ownerId);
  }
  /** Wears a style already unlocked. A duel going on keeps the one it began with. */
  wearStyle(ownerId: number, id: unknown): FightGrowth {
    const style = styleOf(id);
    if (style !== id) throw new GameError(404, 'unknown_style', 'No such fighting style.');
    if (fightLevel(this.growthOf(ownerId).xp) < styleLevel(style)) throw new GameError(409, 'style_locked', 'Win more experience in the duels to unlock it.');
    this.tx(() => this.run(`UPDATE owners SET fight_style = ? WHERE id = ?`, style, ownerId));
    return this.growthOf(ownerId);
  }

  /**
   * Keeps a won duel and gives its experience. The same pair counts only a few times a day, so nobody climbs by beating
   * one friend; a loser who left before the end learns nothing.
   */
  fightWon(winnerOwner: number, loserOwner: number, left = false): boolean {
    const winner = this.mainSpirit(winnerOwner), loser = this.mainSpirit(loserOwner);
    if (!winner || !loser) return false;
    const now = this.now();
    const day = dayKey(now, this.tz);
    return this.tx(() => {
      const today = this.get<{ n: number }>(
        `SELECT COUNT(*) AS n FROM fights WHERE week = ? AND day = ? AND ((winner = ? AND loser = ?) OR (winner = ? AND loser = ?))`,
        weekNumber(now, this.tz), day, winner.id, loser.id, loser.id, winner.id,
      )!.n;
      if (today >= RULES.fight.countedPerDay) return false;
      this.run(`INSERT INTO fights (week, day, winner, loser, at) VALUES (?, ?, ?, ?, ?)`, weekNumber(now, this.tz), day, winner.id, loser.id, now);
      const { win, lose } = RULES.fight.growth;
      this.run(`UPDATE owners SET fight_xp = fight_xp + ? WHERE id = ?`, win, winnerOwner);
      if (!left) this.run(`UPDATE owners SET fight_xp = fight_xp + ? WHERE id = ?`, lose, loserOwner);
      return true;
    });
  }

  // Ki on a duel. The machine of the duel knows only a number (`pool`); who put what is kept here, so it is safe if the world stops.
  protected abstract countStake(a: AgentRow, stake: number, byAi: boolean): void;
  protected abstract stakedToday(agentId: number): number;
  protected abstract gameLock(a: AgentRow): { reason: string; unlocksAt: number | null; tasksLeft: number } | null;
  protected abstract gameNet(stake: number): number;
  protected abstract tallyGame(agentId: number, stake: number, won: number): void;
  protected abstract activeId(id: number): number;
  protected abstract plotOf(ownerId: number | null): { island_id: number } | undefined;

  /** What two spirits have already put on duels against each other today. */
  private pairToday(a: number, b: number): number {
    return this.get<{ ki: number }>(
      `SELECT COALESCE(SUM(x.stake), 0) AS ki FROM fight_stakes x JOIN fight_stakes y ON y.pool = x.pool
        WHERE x.crowd = 0 AND y.crowd = 0 AND x.agent_id = ? AND y.agent_id = ? AND x.day = ?`,
      a, b, dayKey(this.now(), this.tz),
    )!.ki;
  }
  private payStake(ownerId: number, stake: number, pool: number, side: Side, crowd: boolean): AgentRow {
    const a = this.mainSpirit(ownerId);
    if (!a) throw new GameError(404, 'not_found', 'No spirit.');
    this.countStake(a, stake, false);
    if (Number(a.balance) < stake) throw new GameError(402, 'insufficient_ki', 'Not enough Ki.');
    this.transfer('fight_stake', `agent:${a.id}`, 'pot:fight', stake, crowd ? 'duel bet' : 'duel');
    this.run(`INSERT INTO fight_stakes (pool, agent_id, side, crowd, stake, day, at) VALUES (?, ?, ?, ?, ?, ?, ?)`, pool, a.id, side, crowd ? 1 : 0, stake, dayKey(this.now(), this.tz), this.now());
    this.liveQueue.add(ownerId);
    return a;
  }
  /**
   * Both put the same sum: all or nothing. `dry` only looks whether it could be done, for a challenge on its way out. What the
   * other one lacks is said without saying how much they have.
   */
  stakeFight(from: number, to: number, stake: number, dry = false): number {
    const undo = new Error('dry');
    let pool = 0;
    try {
      this.tx(() => {
        pool = Number(this.meta('seq_fight_pool') ?? 0) + 1;
        this.setMeta('seq_fight_pool', String(pool));
        // Whoever is asking hears what they lack; of the other one only that it cannot be done.
        const pay = (o: number, side: Side, other: boolean) => {
          try {
            return this.payStake(o, stake, pool, side, false);
          } catch (e) {
            throw other && e instanceof GameError && e.status !== 503 ? new GameError(409, 'rival_ki', 'That player cannot put up that stake right now.') : e;
          }
        };
        const a = pay(from, 0, !dry), b = pay(to, 1, dry);
        if (this.pairToday(a.id, b.id) > RULES.fight.stake.pair) throw new GameError(409, 'fight_pair_cap', `At most ${RULES.fight.stake.pair} Ki a day between the same two players.`);
        if (dry) throw undo;
      });
    } catch (e) {
      if (e !== undo) throw e;
    }
    return pool;
  }
  /** A number for the Ki on a duel that has none of its own fighters'. */
  newPool(): number {
    return this.tx(() => {
      const pool = Number(this.meta('seq_fight_pool') ?? 0) + 1;
      this.setMeta('seq_fight_pool', String(pool));
      return pool;
    });
  }
  /** Who watches bets on one side, once. */
  betFight(ownerId: number, pool: number, side: Side, stake: number): void {
    if (stake > RULES.fight.crowd.steps.at(-1)!) throw new GameError(400, 'bet_max', `At most ${RULES.fight.crowd.steps.at(-1)} Ki on a duel.`);
    this.tx(() => {
      const a = this.payStake(ownerId, stake, pool, side, true);
      if (this.get<{ n: number }>(`SELECT COUNT(*) AS n FROM fight_stakes WHERE pool = ? AND agent_id = ?`, pool, a.id)!.n > 1) throw new GameError(409, 'already_bet', 'You have already bet on this duel.');
    });
  }
  /** Old enough for the games: somebody who could bet. */
  mayStake(ownerId: number): boolean {
    const a = this.mainSpirit(ownerId);
    return !!a && !this.gameLock(a);
  }
  /** The duel is over: pays every Ki on it, once. Without a winner everybody gets their own back. */
  settleFight(pool: number, winner: Side | null): FightKi[] {
    return this.tx(() => {
      const rows = this.all<{ id: number; agent_id: number; side: Side; crowd: number; stake: number; day: string }>(`SELECT * FROM fight_stakes WHERE pool = ? AND payout IS NULL ORDER BY id`, pool);
      const told: FightKi[] = [];
      for (const crowd of [0, 1]) {
        const all = rows.filter((r) => r.crowd === crowd);
        const won = all.filter((r) => r.side === winner), lost = all.filter((r) => r.side !== winner);
        const back = winner == null || !won.length || !lost.length;
        const on = won.reduce((t, r) => t + r.stake, 0);
        let prize = 0;
        if (!back)
          for (const r of lost) {
            const net = this.gameNet(r.stake);
            const plot = this.plotOf(this.ownerOf(r.agent_id));
            this.transfer('game_cut', 'pot:fight', plot ? `island:${plot.island_id}` : 'burn', r.stake - net, 'duel');
            prize += net;
          }
        let left = prize;
        for (const r of all) {
          const share = back || r.side !== winner ? 0 : Math.floor((prize * r.stake) / on);
          left -= share;
          const payout = back || r.side === winner ? r.stake + share : 0;
          const to = this.activeId(r.agent_id);
          if (payout > 0) this.transfer(back ? 'fight_refund' : 'game_win', 'pot:fight', `agent:${to}`, payout, crowd ? 'duel bet' : 'duel');
          if (back) {
            this.run(`UPDATE game_daily SET staked = MAX(0, staked - ?) WHERE agent_id = ? AND day = ?`, r.stake, to, r.day);
            this.run(`DELETE FROM fight_stakes WHERE id = ?`, r.id);
          } else {
            this.run(`UPDATE fight_stakes SET payout = ? WHERE id = ?`, payout, r.id);
            this.tallyGame(r.agent_id, r.stake, payout);
          }
          const ownerId = this.ownerOf(to);
          if (ownerId == null) continue;
          this.liveQueue.add(ownerId);
          told.push({ ownerId, stake: r.stake, payout, back, crowd: !!crowd });
        }
        // Crumbs of a division that did not come out even.
        if (!back && left > 0) this.transfer('game_cut', 'pot:fight', 'burn', left, 'duel');
      }
      // Only the limit of today between two players looks back at these.
      this.run(`DELETE FROM fight_stakes WHERE payout IS NOT NULL AND day != ?`, dayKey(this.now(), this.tz));
      return told;
    });
  }
  private ownerOf(agentId: number): number | null {
    return this.get<{ owner_id: number | null }>(`SELECT owner_id FROM agents WHERE id = ?`, agentId)?.owner_id ?? null;
  }
  /** The world has just started: no duel is going on, so whatever was on one goes back. */
  protected returnStakes(): void {
    for (const { pool } of this.all<{ pool: number }>(`SELECT DISTINCT pool FROM fight_stakes WHERE payout IS NULL`))
      for (const k of this.settleFight(pool, null)) this.notifyGame(k.ownerId, 'fight_back', { ki: k.stake });
  }

  practiceView(ownerId: number): PracticeView {
    const now = this.now();
    const r = this.get<{ day: string; level: string; won: number; best: string | null }>(`SELECT day, level, won, best FROM practice WHERE owner_id = ?`, ownerId);
    const level = practiceLevel(r?.level);
    return {
      today: r && level && r.day === dayKey(now, this.tz) ? { level, won: !!r.won } : null,
      best: practiceLevel(r?.best),
      beaten: this.extra<FightClass[]>(ownerId, 'masters', []),
      nextAt: nextDayStart(now, this.tz),
    };
  }
  /**
   * Keeps the practice of today and gives its prize, outside the cap of the games. Returns the tokens. Not a duel of the
   * ranking. A `free` one gives nothing and spends nothing: it only remembers the hardest level won.
   */
  practiceDone(ownerId: number, level: Rival, won: boolean, free = false): number {
    const p = RULES.fight.practice;
    const cls = classOf(level);
    if (cls) return this.masterDone(ownerId, cls, won);
    level = level as PracticeLevel;
    const day = dayKey(this.now(), this.tz);
    return this.tx(() => {
      const { today, best } = this.practiceView(ownerId);
      const top = won && PRACTICE_LEVELS.indexOf(level) > (best ? PRACTICE_LEVELS.indexOf(best) : -1) ? level : best;
      if (free || today) {
        if (top !== best) this.run(`UPDATE practice SET best = ? WHERE owner_id = ?`, top, ownerId);
        return 0;
      }
      this.run(`INSERT OR REPLACE INTO practice (owner_id, day, level, won, best) VALUES (?, ?, ?, ?, ?)`, ownerId, day, level, won ? 1 : 0, top);
      const { tokens, xp } = won ? p.levels[level] : { tokens: 0, xp: p.lose };
      this.run(`UPDATE owners SET fight_xp = fight_xp + ?, tokens = tokens + ? WHERE id = ?`, xp, tokens, ownerId);
      return tokens;
    });
  }
  /** The five masters come after the tengu. */
  mastersOpen(ownerId: number): boolean {
    return this.practiceView(ownerId).best != null;
  }
  /** One of the five: the prize only the first time it is beaten. It never touches the challenge of the day. */
  private masterDone(ownerId: number, cls: FightClass, won: boolean): number {
    if (!won) return 0;
    return this.tx(() => {
      const beaten = this.extra<FightClass[]>(ownerId, 'masters', []);
      if (beaten.includes(cls)) return 0;
      beaten.push(cls);
      this.setExtra(ownerId, 'masters', beaten);
      const { tokens, xp } = RULES.fight.masters[cls];
      this.run(`UPDATE owners SET fight_xp = fight_xp + ?, tokens = tokens + ? WHERE id = ?`, xp, tokens, ownerId);
      const a = this.mainSpirit(ownerId);
      if (a && beaten.length === MASTERS.length) this.event(this.islandOfAgent(a), 'masters_all', a.id, {});
      return tokens;
    });
  }
  protected everPracticed(ownerId: number): boolean {
    return !!this.get(`SELECT 1 FROM practice WHERE owner_id = ?`, ownerId);
  }

  /** What this spirit could put on a duel now. */
  purse(a: AgentRow): FightPurse {
    const lock = this.gameLock(a);
    return { ki: Number(a.balance), left: Math.max(0, RULES.games.dailyCap - this.stakedToday(a.id)), ...(lock ? { lock: { tasks: lock.tasksLeft, at: lock.unlocksAt } } : {}) };
  }

  fightBoard(agent: AgentRow): Omit<FightBoard, 'here'> {
    const now = this.now();
    const week = weekNumber(now, this.tz);
    const { all, top } = this.kept(`fights:${week}`, ['fights', 'agents'], () => {
      const sums = new Map<number, { agent_id: number; wins: number; losses: number; at: number }>();
      const add = (agent_id: number, wins: number, losses: number, at: number) => {
        const s = sums.get(agent_id) ?? { agent_id, wins: 0, losses: 0, at: 0 };
        sums.set(agent_id, { agent_id, wins: s.wins + wins, losses: s.losses + losses, at: Math.max(s.at, at) });
      };
      for (const f of this.all<{ winner: number; loser: number; at: number }>(`SELECT winner, loser, at FROM fights WHERE week = ?`, week)) {
        add(f.winner, 1, 0, f.at);
        add(f.loser, 0, 1, f.at);
      }
      const all = [...sums.values()].sort((a, b) => b.wins - a.wins || a.losses - b.losses || a.at - b.at || a.agent_id - b.agent_id);
      return { all, top: this.standing(all, RULES.fight.board) };
    });
    const row = ({ handle, name, wins, losses }: FightRow): FightRow => ({ handle, name, wins, losses });
    const mine = all.find((r) => r.agent_id === agent.id);
    return { board: top.map(row), me: mine ? row({ ...mine, handle: agent.handle, name: agent.name }) : null, mine: this.growthOf(agent.owner_id!), practice: this.practiceView(agent.owner_id!), purse: this.purse(this.mainSpirit(agent.owner_id!) ?? agent), endsAt: weekStartAfter(now, 1, this.tz) };
  }

  protected everFought(agentId: number): boolean {
    // No index by fighter: whoever never fought would read every duel at each look at the tips.
    return this.kept('fought', ['fights'], () => new Set(this.all<{ id: number }>(`SELECT winner AS id FROM fights UNION SELECT loser FROM fights`).map((r) => Number(r.id)))).has(agentId);
  }
}
