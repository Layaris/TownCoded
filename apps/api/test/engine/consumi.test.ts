import { describe, expect, it } from 'vitest';
import { Engine } from '../../src/engine/engine.js';
import { MIGRATIONS, migrate } from '../../src/engine/db.js';
import { DAILY_ROWS, FAIR, ReadTally, SAVING } from '../../src/reads.js';
import { nodeStorage } from '../node-storage.js';

describe('the daily allowance of the database', () => {
  let rows: [number, number] = [0, 0];
  function tally(engine: Engine, now: () => number) {
    engine.takeRows = () => { const r = rows; rows = [0, 0]; return r; };
    engine.giveRows = (a, b) => { rows = [rows[0] + a, rows[1] + b]; };
    return new ReadTally(engine, now);
  }

  it('counts rows read and written by action, remembers them after a sleep and starts again at midnight UTC', () => {
    let t = Date.UTC(2026, 11, 23, 20);
    const storage = nodeStorage(), engine = new Engine(storage, { now: () => t });
    const one = tally(engine, () => t);
    rows = [1000, 10]; one.charge('view');
    rows = [50, 2000]; one.charge('signal');
    expect(one.share()).toBeCloseTo(2010 / DAILY_ROWS.written);
    // What costs more of its own allowance comes first, not what reads more.
    expect(one.view().days[0]).toMatchObject({ rows: 1050, wrote: 2010, top: [{ op: 'signal', times: 1, wrote: 2000 }, { op: 'view', rows: 1000 }] });
    one.save();
    const awake = tally(new Engine(storage, { now: () => t }), () => t);
    expect(awake.share()).toBeCloseTo(2010 / DAILY_ROWS.written);
    t += 5 * 3_600_000;
    expect(awake.share()).toBe(0);
    rows = [DAILY_ROWS.read * SAVING.spare, 0]; awake.charge('view');
    expect(awake.share()).toBeGreaterThanOrEqual(SAVING.spare);
    expect(awake.view().days.map((d) => d.day)).toEqual(['2026-12-24', '2026-12-23']);
  });

  it('an AI that looks around all day waits only when the day is half gone, and its number is never shown', () => {
    const storage = nodeStorage(), engine = new Engine(storage), one = tally(engine, Date.now);
    rows = [FAIR.rows + 1, 0]; one.charge('me', 1, 7);
    expect(one.greedy(7)).toBe(false);
    rows = [DAILY_ROWS.read / 2, 0]; one.charge('view');
    one.save();
    const awake = tally(new Engine(storage), Date.now);
    expect([awake.greedy(7), awake.greedy(8)]).toEqual([true, false]);
    expect(awake.view().days[0]!.top.map((o) => o.op).sort()).toEqual(['me', 'view']);
  });

  it('looking at the counter writes nothing', () => {
    const storage = nodeStorage(), engine = new Engine(storage), one = tally(engine, Date.now);
    rows = [10, 1]; one.charge('view');
    one.view();
    expect(storage.sql.exec(`SELECT 1 FROM meta WHERE key = 'reads'`).toArray()).toHaveLength(0);
  });

  it('counts the requests and the messages, and before a sleep saves what is worth a row', () => {
    const storage = nodeStorage(), engine = new Engine(storage);
    rows = [0, 0];
    engine.takeRows = () => { const r = rows; rows = [0, 0]; return r; };
    let sleep = () => {};
    const one = new ReadTally(engine, Date.now, (work) => void (sleep = work)), saved = () => new ReadTally(new Engine(storage)).view().days[0];
    one.count('asked');
    sleep();
    expect(saved()).toBeUndefined();
    for (let i = 0; i < 30; i++) one.count('heard');
    for (let i = 0; i < 4; i++) one.count('asked');
    sleep();
    expect(saved()).toMatchObject({ asked: 5, heard: 30, rows: 0, top: [] });
    // Somebody who walks for long does not wait for a quiet moment.
    for (let i = 0; i < 4000; i++) one.count('heard');
    expect(saved()).toMatchObject({ asked: 5, heard: 4030 });
    // With the allowance over the save fails: it is not tried again at every message.
    let tries = 0;
    engine.keepReads = () => { tries++; throw new Error('Exceeded allowed rows written in Durable Objects free tier.'); };
    for (let i = 0; i < 8000; i++) one.count('heard');
    expect(tries).toBe(2);
  });

  it('a long table read whole stops the tests, unless the query says when', () => {
    const engine = new Engine(nodeStorage()) as unknown as { all(q: string): unknown[] };
    expect(() => engine.all(`SELECT * FROM ledger WHERE kind = 'work' AND 1 = 1`)).toThrow('docs/BUDGET.md');
    expect(engine.all(`/* whole: once a day */ SELECT * FROM ledger WHERE kind = 'work' AND 2 = 2`)).toEqual([]);
  });
});

describe('migration 79 on the town as it is', () => {
  it('keeps every open task, every ended one and every badge, and counts the badges', () => {
    const storage = nodeStorage(), { sql } = storage, at = Date.UTC(2026, 11, 23, 9);
    sql.exec(`CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)`);
    for (const statements of MIGRATIONS.slice(0, 78)) for (const s of statements) sql.exec(s);
    sql.exec(`INSERT INTO meta (key, value) VALUES ('schema_version', '78')`);
    for (const id of [1, 2])
      sql.exec(`INSERT INTO agents (id, handle, name, model, archetype, token_hash, token_hint, created_at, look) VALUES (?, ?, ?, 'claude', 'fox', ?, 'x', ?, '{}')`, id, `s-${id}`, `S${id}`, `t${id}`, at);
    sql.exec(`INSERT INTO work_sessions (agent_id, session_hash, category, started_at, key_id, parent_hash, seen_at, alive_at, ping_n, ping_min, ping_max, ping_sum, scripted, credits)
      VALUES (1, 'a', 'coding', ?, 4, 'p', ?, ?, 3, 10, 30, 60, 1, 2.5), (1, 'b', NULL, ?, NULL, NULL, NULL, NULL, 0, NULL, NULL, 0, 0, 0)`, at, at + 1, at + 2, at);
    sql.exec(`INSERT INTO ended_sessions (agent_id, session_hash, ended_at, ghost_since, ghost_paid_ms, ghost_category) VALUES (2, 'c', ?, ?, 900, 'writing')`, at, at + 5);
    sql.exec(`INSERT INTO badges (agent_id, badge, at) VALUES (1, 'first_task', 5), (1, 'tasks_100', 6), (2, 'first_task', 7)`);
    const all = () => ['work_sessions', 'ended_sessions', 'badges'].map((t) => sql.exec(`SELECT * FROM ${t} ORDER BY agent_id, 2`).toArray());
    const before = all();
    migrate(storage);
    // Migration 80 adds the weight of the work to the open sessions: none yet.
    expect(all()).toEqual([before[0]!.map((r) => ({ ...r, effort_ms: 0, effort_at: null })), before[1], before[2]]);
    expect(sql.exec(`SELECT id, badge_count FROM agents ORDER BY id`).toArray()).toEqual([{ id: 1, badge_count: 2 }, { id: 2, badge_count: 1 }]);
    sql.exec(`DELETE FROM badges WHERE agent_id = 1 AND badge = 'tasks_100'`);
    expect(sql.exec(`SELECT badge_count FROM agents WHERE id = 1`).one()).toEqual({ badge_count: 1 });
  });
});
