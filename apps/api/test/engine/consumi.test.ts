import { describe, expect, it } from 'vitest';
import { Engine } from '../../src/engine/engine.js';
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

  it('a long table read whole stops the tests, unless the query says when', () => {
    const engine = new Engine(nodeStorage()) as unknown as { all(q: string): unknown[] };
    expect(() => engine.all(`SELECT * FROM ledger WHERE kind = 'work' AND 1 = 1`)).toThrow('docs/BUDGET.md');
    expect(engine.all(`/* whole: once a day */ SELECT * FROM ledger WHERE kind = 'work' AND 2 = 2`)).toEqual([]);
  });
});
