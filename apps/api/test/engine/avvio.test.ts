import { describe, expect, it } from 'vitest';
import { Engine } from '../../src/engine/engine.js';
import { dayLimit, faultOf, toMidnight } from '../../src/limits.js';
import { nodeStorage } from '../node-storage.js';

/** A storage whose queries can be made to fail, as when the plan's allowance is over or a row is not what we expect. */
function broken(fail: (q: string) => string | null) {
  const s = nodeStorage();
  new Engine(s);
  const exec = s.sql.exec.bind(s.sql);
  s.sql.exec = ((q: string, ...b: never[]) => {
    const why = fail(q);
    if (why) throw new Error(why);
    return exec(q, ...b);
  }) as typeof s.sql.exec;
  return s;
}

describe('the start of the world', () => {
  it('names the daily limit that stopped it', () => {
    expect(dayLimit(new Error('Exceeded allowed rows read in Durable Objects free tier.'))).toBe('rows_read');
    expect(dayLimit(new Error('Exceeded allowed rows written in Durable Objects free tier.'))).toBe('rows_written');
    expect(dayLimit(new Error('Exceeded allowed duration in Durable Objects free tier.'))).toBe('duration');
    expect(dayLimit(new Error('Exceeded allowed volume of requests in Durable Objects free tier.'))).toBe('requests');
    expect(dayLimit(new Error('no such table: agents'))).toBeNull();
    expect(toMidnight(Date.UTC(2026, 11, 22, 23, 59, 0))).toBe(60);
  });
  it('shows a word about an unknown error, never its text', () => {
    expect(faultOf(new Error('start:schema duplicate column name: x'))).toBe('start:schema');
    expect(faultOf(new Error('UNIQUE constraint failed: SQLITE_CONSTRAINT_UNIQUE'))).toBe('SQLITE_CONSTRAINT_UNIQUE');
    expect(faultOf(new Error('secret stuff'))).toBe('unknown');
  });
  it('a data fix that fails does not keep the town shut', () => {
    const e = new Engine(broken((q) => (q.includes('FROM fight_stakes') ? 'odd row' : null)));
    expect(e.snapshot(1).island.id).toBe(1);
    expect(Object.keys(Object.values(JSON.parse((e as never as { meta(k: string): string }).meta('errors')) as object)[0] as object)).toContain('start_stakes');
  });
  it('a limit is passed on as it is', () => {
    let err: unknown;
    try {
      new Engine(broken((q) => (/^\s*SELECT/i.test(q) ? 'Exceeded allowed rows read in Durable Objects free tier.' : null)));
    } catch (e) {
      err = e;
    }
    expect(dayLimit(err)).toBe('rows_read');
  });
});
