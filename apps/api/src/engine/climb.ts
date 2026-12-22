import { RULES, climbCourse, medalOf, medalTokens, validClimb, type ClimbResult, type ClimbView } from '@towncoded/shared';
import { EngineCompany } from './company.js';
import { fail, type AgentRow } from './types.js';
import { weekNumber } from './util.js';

const TROPHY = 'sky_bell';

/** The sky course: the best climb of the week of each spirit, tokens for the medals, and a bell for who gets up there the first time. */
export abstract class EngineClimb extends EngineCompany {
  protected abstract claimPrize(agentId: number, key: string): boolean;
  protected abstract givePrize(ownerId: number, item: string): void;

  private climbs(week: number, island: number, limit: number) {
    return this.all<{ agent_id: number; handle: string; name: string; ms: number }>(
      `SELECT c.agent_id, a.handle, a.name, c.ms FROM climbs c JOIN agents a ON a.id = c.agent_id
       WHERE c.week = ? AND c.island = ? AND a.merged_into IS NULL AND a.revoked = 0 ORDER BY c.ms, c.at LIMIT ?`,
      week, island, limit,
    );
  }
  private climbOf(week: number, agentId: number) {
    return this.get<{ island: number; ms: number; paid: number }>(`SELECT island, ms, paid FROM climbs WHERE week = ? AND agent_id = ?`, week, agentId);
  }
  protected everClimbed(agentId: number): boolean {
    return !!this.get(`SELECT 1 FROM prizes WHERE agent_id = ? AND key = 'climb:first'`, agentId);
  }

  climbView(agent: AgentRow): ClimbView {
    const week = weekNumber(this.now(), this.tz);
    const island = this.islandOfAgent(agent);
    const mine = this.climbOf(week, agent.id);
    return {
      week,
      island,
      board: this.climbs(week, island, RULES.sky.board).map(({ handle, name, ms }) => ({ handle, name, ms: Number(ms) })),
      me: mine && Number(mine.island) === island ? { handle: agent.handle, name: agent.name, ms: Number(mine.ms) } : null,
      tokens: { paid: Number(mine?.paid ?? 0), all: medalTokens('gold') },
      ever: this.everClimbed(agent.id),
    };
  }

  climbFinish(agent: AgentRow, asked: unknown, ms: unknown, trace: unknown): ClimbResult {
    const done = this.tx(() => {
      const now = this.now();
      const week = weekNumber(now, this.tz);
      if (asked !== week) fail(409, 'climb_week', 'A new week has started: the course has changed.');
      const island = this.islandOfAgent(agent);
      if (!validClimb(climbCourse(week, island), ms, trace)) fail(400, 'bad_climb', 'This climb does not match the course.');
      const time = ms as number;
      const old = this.climbOf(week, agent.id);
      // After a move to another island the time starts again there; the tokens of the week stay the same.
      const before = old && Number(old.island) === island ? Number(old.ms) : Infinity;
      const best = time < before;
      const leader = this.climbs(week, island, 1)[0];
      const medal = medalOf(time);
      const owed = Math.max(0, medalTokens(medalOf(Math.min(time, before))) - Number(old?.paid ?? 0));
      const got = this.giveTokens(agent.owner_id!, owed);
      this.run(
        `INSERT INTO climbs (week, agent_id, island, ms, paid, at) VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT (week, agent_id) DO UPDATE SET island = excluded.island, ms = excluded.ms, paid = paid + excluded.paid, at = CASE WHEN ? THEN excluded.at ELSE at END`,
        week, agent.id, island, Math.min(time, before), got, now, best ? 1 : 0,
      );
      let trophy: string | null = null;
      if (this.claimPrize(agent.id, 'climb:first')) {
        this.givePrize(agent.owner_id!, TROPHY);
        trophy = TROPHY;
        this.event(island, 'climb_first', agent.id, {});
      } else if (leader && leader.agent_id !== agent.id && time < Number(leader.ms)) {
        // News only when the first place changes hands.
        this.event(island, 'climb_record', agent.id, { ms: time, from: leader.name });
      }
      return { best, medal, got, later: owed - got, trophy };
    });
    return { ...this.climbView(agent), ...done };
  }
}
