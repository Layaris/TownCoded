import { RULES, lapCourse, validLap, type LapGhost, type LapRow, type LapView } from '@towncoded/shared';
import { EngineStudio } from './studio.js';
import { fail, type AgentRow } from './types.js';
import { dayKey } from './util.js';

type Lap = { handle: string; name: string; ms: number; agent_id: number; trace: string };

/** Where the best runs of the day are kept: on foot, and in the saddle (its own ranking, never mixed). */
const TABLE = { foot: 'laps', ride: 'rides' } as const;
type How = keyof typeof TABLE;

/** Walking on the island: who a human steers, and the daily lantern run. */
export abstract class EngineStroll extends EngineStudio {
  protected abstract mainSpirit(ownerId: number): AgentRow | undefined;
  protected abstract islandOfAgent(agent: AgentRow): number;

  walker(ownerId: number): { handle: string; name: string; island: number } | null {
    const a = this.mainSpirit(ownerId);
    return a ? { handle: a.handle, name: a.name, island: this.islandOfAgent(a) } : null;
  }

  private laps(day: string, island: number, limit: number, how: How = 'foot'): Lap[] {
    return this.all<Lap>(
      `SELECT l.agent_id, a.handle, a.name, l.ms, l.trace FROM ${TABLE[how]} l JOIN agents a ON a.id = l.agent_id
       WHERE l.day = ? AND l.island = ? AND a.merged_into IS NULL AND a.revoked = 0 ORDER BY l.ms, l.at LIMIT ?`,
      day, island, limit,
    );
  }

  /** Read once per snapshot for every spirit of the island, so the answer is kept until a run or the day changes it. */
  private fastest = new Map<number, { day: string; agent: number | null }>();
  protected fastestLap(island: number): number | null {
    const day = dayKey(this.now(), this.tz);
    const known = this.fastest.get(island);
    if (known?.day === day) return known.agent;
    const agent = this.laps(day, island, 1)[0]?.agent_id ?? null;
    this.fastest.set(island, { day, agent });
    return agent;
  }

  lapView(agent: AgentRow, ride: unknown = false): LapView {
    const how: How = ride === true ? 'ride' : 'foot';
    const day = dayKey(this.now(), this.tz);
    const island = this.islandOfAgent(agent);
    const rows = this.laps(day, island, RULES.stroll.board, how);
    const row = ({ handle, name, ms }: LapRow): LapRow => ({ handle, name, ms });
    const mine = rows.find((r) => r.agent_id === agent.id)
      ?? this.get<{ ms: number }>(`SELECT ms FROM ${TABLE[how]} WHERE day = ? AND island = ? AND agent_id = ?`, day, island, agent.id);
    return {
      day,
      island,
      board: rows.map(row),
      me: mine ? { handle: agent.handle, name: agent.name, ms: Number(mine.ms) } : null,
      ghosts: rows.slice(0, RULES.stroll.ghosts).map((r): LapGhost => ({ ...row(r), trace: JSON.parse(r.trace) as number[] })),
    };
  }

  lapFinish(agent: AgentRow, day: unknown, ms: unknown, trace: unknown, ride: unknown = false): LapView & { best: boolean } {
    const how: How = ride === true ? 'ride' : 'foot';
    const best = this.tx(() => {
      const today = dayKey(this.now(), this.tz);
      if (day !== today) fail(409, 'lap_day', 'A new day has started: the course has changed.');
      const island = this.islandOfAgent(agent);
      if (!validLap(lapCourse(today, island), ms, trace, how === 'ride' ? RULES.stroll.ridePace : 1)) fail(400, 'bad_lap', 'This run does not match the course.');
      if (how === 'ride' && !this.get(`SELECT 1 FROM mounts WHERE agent_id = ? AND egg = 0`, agent.id)) fail(409, 'no_mount', 'This run needs a mount.');
      const time = ms as number;
      const old = this.get<{ ms: number }>(`SELECT ms FROM ${TABLE[how]} WHERE day = ? AND island = ? AND agent_id = ?`, today, island, agent.id);
      if (old && Number(old.ms) <= time) return false;
      const first = this.laps(today, island, 1, how)[0];
      this.run(
        `INSERT INTO ${TABLE[how]} (day, island, agent_id, ms, trace, at) VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT (day, island, agent_id) DO UPDATE SET ms = excluded.ms, trace = excluded.trace, at = excluded.at`,
        today, island, agent.id, time, JSON.stringify(trace), this.now(),
      );
      if (how === 'ride') {
        if (first && time < first.ms && first.agent_id !== agent.id) this.event(island, 'ride_record', agent.id, { ms: time, from: first.name });
      } else if (!first || time < first.ms) {
        this.fastest.delete(island);
        this.markDirty(island);
        // News only when the flag changes hands, not each time its holder shaves a tenth off.
        if (first && first.agent_id !== agent.id) this.event(island, 'lap_record', agent.id, { ms: time, from: first.name });
      }
      return true;
    });
    return { ...this.lapView(agent, ride), best };
  }
}
