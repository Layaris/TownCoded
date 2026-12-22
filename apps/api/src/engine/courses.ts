import { RULES, islandReach, readCourse, ringsOf, validRun, type CourseCard, type CourseList, type CourseResult, type CourseRow, type CourseView } from '@towncoded/shared';
import { EngineClimb } from './climb.js';
import { fail, type AgentRow } from './types.js';

type CourseLine = {
  owner_id: number;
  version: number;
  pieces: string;
  at: number;
  handle: string;
  name: string;
  island: number;
};

/** Courses built by the players: one a human, on the island where they live, with the best time of everyone who ran it. */
export abstract class EngineCourses extends EngineClimb {
  private readonly line = `SELECT c.owner_id, c.version, c.pieces, c.at, a.handle, a.name, p.island_id AS island FROM courses c
    JOIN plots p ON p.owner_id = c.owner_id JOIN agents a ON a.owner_id = c.owner_id AND a.merged_into IS NULL AND a.revoked = 0`;

  private courseOf(island: number, handle: unknown): CourseLine {
    const c = typeof handle === 'string' ? this.get<CourseLine>(`${this.line} WHERE a.handle = ? AND p.island_id = ?`, handle, island) : undefined;
    return c ?? fail(404, 'course_gone', 'That course is not on your island.');
  }
  private times(c: CourseLine, limit: number) {
    return this.all<{ owner_id: number; handle: string; name: string; ms: number }>(
      `SELECT r.owner_id, a.handle, a.name, r.ms FROM course_runs r JOIN agents a ON a.owner_id = r.owner_id AND a.merged_into IS NULL AND a.revoked = 0
       WHERE r.course = ? AND r.version = ? ORDER BY r.ms, r.at LIMIT ?`,
      c.owner_id, c.version, limit,
    );
  }
  private timeOf(c: CourseLine, ownerId: number): number | null {
    const r = this.get<{ ms: number }>(`SELECT ms FROM course_runs WHERE course = ? AND version = ? AND owner_id = ?`, c.owner_id, c.version, ownerId);
    return r ? Number(r.ms) : null;
  }
  private card(c: CourseLine, me: number, pieces = readCourse(c.pieces, Infinity) ?? []): CourseCard {
    const [first] = this.times(c, 1);
    return {
      handle: c.handle,
      name: c.name,
      version: Number(c.version),
      rings: ringsOf(pieces).length,
      start: { x: pieces[0]?.x ?? 0, z: pieces[0]?.z ?? 0 },
      runs: Number(this.get<{ n: number }>(`SELECT COUNT(*) AS n FROM course_runs WHERE course = ? AND version = ? AND owner_id <> ?`, c.owner_id, c.version, c.owner_id)!.n),
      best: first ? { handle: first.handle, name: first.name, ms: Number(first.ms) } : null,
      mine: this.timeOf(c, me),
    };
  }

  courseList(agent: AgentRow): CourseList {
    const all = this.all<CourseLine>(`${this.line} WHERE p.island_id = ? ORDER BY c.at DESC`, this.islandOfAgent(agent));
    return { courses: all.map((c) => this.card(c, agent.owner_id!)) };
  }

  courseView(agent: AgentRow, handle: unknown): CourseView {
    const c = this.courseOf(this.islandOfAgent(agent), handle);
    const ghost = this.get<{ handle: string; name: string; ms: number; trace: string }>(
      `SELECT a.handle, a.name, r.ms, r.trace FROM course_runs r JOIN agents a ON a.owner_id = r.owner_id AND a.merged_into IS NULL AND a.revoked = 0
       WHERE r.course = ? AND r.version = ? AND r.trace IS NOT NULL ORDER BY r.ms, r.at LIMIT 1`,
      c.owner_id, c.version,
    );
    const row = ({ handle: h, name, ms }: CourseRow): CourseRow => ({ handle: h, name, ms: Number(ms) });
    return { card: this.card(c, agent.owner_id!), pieces: c.pieces, board: this.times(c, RULES.courses.board).map(row), ghost: ghost ? { ...row(ghost), trace: ghost.trace } : null };
  }

  /** Publishes a course. Its builder has just finished it: it can be done, and there is a time to beat at once. */
  courseSave(agent: AgentRow, pieces: unknown, ms: unknown, trace: unknown): CourseView {
    const island = this.islandOfAgent(agent);
    const rings = Number(this.get<{ rings: number }>(`SELECT rings FROM islands WHERE id = ?`, island)?.rings ?? 0);
    const course = readCourse(pieces, islandReach(rings));
    if (!course) return fail(400, 'bad_course', 'These pieces do not make a course.');
    if (!validRun(course, ms, trace)) return fail(400, 'bad_run', 'This run does not go through the course.');
    const owner = agent.owner_id!;
    this.tx(() => {
      const now = this.now();
      const old = this.get<{ told: number }>(`SELECT told FROM courses WHERE owner_id = ?`, owner);
      const news = !old || now - Number(old.told) > RULES.courses.newsMs;
      // The runs of the course before stay only to remember which tokens were given.
      this.run(`UPDATE course_runs SET trace = NULL WHERE course = ?`, owner);
      this.run(
        `INSERT INTO courses (owner_id, version, pieces, at, told) VALUES (?, ?, ?, ?, ?)
         ON CONFLICT (owner_id) DO UPDATE SET version = MAX(excluded.version, version + 1), pieces = excluded.pieces, at = excluded.at, told = CASE WHEN ? THEN excluded.told ELSE told END`,
        owner, now, pieces as string, now, now, news ? 1 : 0,
      );
      const { version } = this.get<{ version: number }>(`SELECT version FROM courses WHERE owner_id = ?`, owner)!;
      this.keepRun(owner, Number(version), owner, ms as number, trace);
      if (news) this.event(island, 'course_new', agent.id, { rings: ringsOf(course).length });
    });
    return this.courseView(agent, agent.handle);
  }

  private keepRun(course: number, version: number, ownerId: number, ms: number, trace: string) {
    this.run(
      `INSERT INTO course_runs (course, owner_id, version, ms, trace, paid, at) VALUES (?, ?, ?, ?, ?, 0, ?)
       ON CONFLICT (course, owner_id) DO UPDATE SET version = excluded.version, ms = excluded.ms, trace = excluded.trace, at = excluded.at`,
      course, ownerId, version, ms, trace, this.now(),
    );
    // Only the record needs its way kept, for the ghost.
    this.run(
      `UPDATE course_runs SET trace = NULL WHERE course = ? AND trace IS NOT NULL AND owner_id NOT IN
       (SELECT owner_id FROM course_runs WHERE course = ? AND version = ? ORDER BY ms, at LIMIT ?)`,
      course, course, version, RULES.courses.traces,
    );
  }

  courseFinish(agent: AgentRow, handle: unknown, version: unknown, ms: unknown, trace: unknown): CourseResult {
    const island = this.islandOfAgent(agent);
    const c = this.courseOf(island, handle);
    if (version !== Number(c.version)) return fail(409, 'course_changed', 'This course has just been built again.');
    if (!validRun(readCourse(c.pieces, Infinity) ?? [], ms, trace)) return fail(400, 'bad_run', 'This run does not go through the course.');
    const me = agent.owner_id!, time = ms as number;
    const done = this.tx(() => {
      const { tokens } = RULES.courses;
      const [leader] = this.times(c, 1);
      const mine = this.timeOf(c, me);
      const best = mine == null || time < mine;
      if (best) this.keepRun(c.owner_id, Number(c.version), me, time, trace);
      const beat = leader && leader.owner_id !== me && time < Number(leader.ms) ? leader : null;
      if (beat) {
        this.notifyGame(beat.owner_id, 'course_beaten', { agent: agent.handle, name: agent.name, ms: time, builder: c.name });
        this.event(island, 'course_record', agent.id, { ms: time, from: beat.name, builder: c.name });
      }
      let got = 0;
      if (me !== c.owner_id) {
        // Bits: 1 the first time ever on a course of this builder, 2 their time beaten. Building again gives nothing more.
        const paid = Number(this.get<{ paid: number }>(`SELECT paid FROM course_runs WHERE course = ? AND owner_id = ?`, c.owner_id, me)!.paid);
        const theirs = this.timeOf(c, c.owner_id);
        const now = paid | 1 | (theirs != null && time < theirs ? 2 : 0);
        if (now !== paid) {
          got = this.giveTokens(me, (now & ~paid & 1 ? tokens.finish : 0) + (now & ~paid & 2 ? tokens.beat : 0));
          if (!(paid & 1)) this.giveTokens(c.owner_id, tokens.builder);
          this.run(`UPDATE course_runs SET paid = ? WHERE course = ? AND owner_id = ?`, now, c.owner_id, me);
        }
      }
      return { best, beat: beat?.name ?? null, got };
    });
    return { ...this.courseView(agent, handle), ...done };
  }

  courseRemove(agent: AgentRow): CourseList {
    this.tx(() => {
      this.run(`DELETE FROM courses WHERE owner_id = ?`, agent.owner_id);
      this.run(`UPDATE course_runs SET trace = NULL WHERE course = ?`, agent.owner_id);
    });
    return this.courseList(agent);
  }
}
