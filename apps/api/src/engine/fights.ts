import { RULES, fightLevel, styleLevel, styleOf, type FightBoard, type FightGrowth, type FightRow, type FighterInfo } from '@towncoded/shared';
import { EngineStroll } from './stroll.js';
import { GameError, type AgentRow } from './types.js';
import { dayKey, weekNumber, weekStartAfter } from './util.js';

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
    return { board: rows.slice(0, RULES.fight.board).map(row), me: mine ? row(mine) : null, mine: this.growthOf(agent.owner_id!), endsAt: weekStartAfter(now, 1, this.tz) };
  }

  protected everFought(agentId: number): boolean {
    return !!this.get(`SELECT 1 FROM fights WHERE winner = ? OR loser = ? LIMIT 1`, agentId, agentId);
  }
}
