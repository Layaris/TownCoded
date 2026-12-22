import { PRACTICE_LEVELS, RULES, fightLevel, practiceLevel, styleLevel, styleOf, type FightBoard, type FightGrowth, type FightRow, type FighterInfo, type PracticeLevel, type PracticeView } from '@towncoded/shared';
import { EngineStroll } from './stroll.js';
import { GameError, type AgentRow } from './types.js';
import { dayKey, nextDayStart, weekNumber, weekStartAfter } from './util.js';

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
    return { ownerId, handle: a.handle, name: a.name, aura: a.aura ?? null, style: this.growthOf(ownerId).style, island, rings: this.islandRings(island) };
  }
  protected abstract islandRings(island: number): number;
  /** Plots with somebody's home: a shot of energy stops there. */
  homesOn(island: number): number[] {
    return this.all<{ slot: number }>(`SELECT slot FROM plots WHERE island_id = ?`, island).map((p) => p.slot);
  }

  growthOf(ownerId: number): FightGrowth {
    const o = this.get<{ fight_xp: number; fight_style: string | null }>(`SELECT fight_xp, fight_style FROM owners WHERE id = ?`, ownerId);
    return { xp: o?.fight_xp ?? 0, style: styleOf(o?.fight_style) };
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

  practiceView(ownerId: number): PracticeView {
    const now = this.now();
    const r = this.get<{ day: string; level: string; won: number; best: string | null }>(`SELECT day, level, won, best FROM practice WHERE owner_id = ?`, ownerId);
    const level = practiceLevel(r?.level);
    return {
      today: r && level && r.day === dayKey(now, this.tz) ? { level, won: !!r.won } : null,
      best: practiceLevel(r?.best),
      nextAt: nextDayStart(now, this.tz),
    };
  }
  /**
   * Keeps the practice of today and gives its prize, outside the cap of the games. Returns the tokens. Not a duel of the
   * ranking. A `free` one gives nothing and spends nothing: it only remembers the hardest level won.
   */
  practiceDone(ownerId: number, level: PracticeLevel, won: boolean, free = false): number {
    const p = RULES.fight.practice;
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
  protected everPracticed(ownerId: number): boolean {
    return !!this.get(`SELECT 1 FROM practice WHERE owner_id = ?`, ownerId);
  }

  fightBoard(agent: AgentRow): Omit<FightBoard, 'here'> {
    const now = this.now();
    const rows = this.all<{ id: number; handle: string; name: string; wins: number; losses: number }>(
      `SELECT a.id, a.handle, a.name, SUM(f.winner = a.id) AS wins, SUM(f.loser = a.id) AS losses
         FROM fights f JOIN agents a ON a.id IN (f.winner, f.loser)
        WHERE f.week = ? AND a.revoked = 0 AND a.merged_into IS NULL
        GROUP BY a.id ORDER BY wins DESC, losses, MAX(f.at) LIMIT 200`,
      weekNumber(now, this.tz),
    );
    const row = ({ handle, name, wins, losses }: FightRow): FightRow => ({ handle, name, wins, losses });
    const mine = rows.find((r) => r.id === agent.id);
    return { board: rows.slice(0, RULES.fight.board).map(row), me: mine ? row(mine) : null, mine: this.growthOf(agent.owner_id!), practice: this.practiceView(agent.owner_id!), endsAt: weekStartAfter(now, 1, this.tz) };
  }

  protected everFought(agentId: number): boolean {
    return !!this.get(`SELECT 1 FROM fights WHERE winner = ? OR loser = ? LIMIT 1`, agentId, agentId);
  }
}
