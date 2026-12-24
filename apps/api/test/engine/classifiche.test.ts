import { describe, expect, it } from 'vitest';
import { RULES } from '@towncoded/shared';
import { writes } from '../../src/engine/core.js';
import { Engine } from '../../src/engine/engine.js';
import { nodeStorage } from '../node-storage.js';

const WEEK = 7 * 86_400_000;

/** A town where every query is written down, so a test can see what is read again. */
function town() {
  let t = Date.UTC(2026, 11, 16, 11);
  const storage = nodeStorage(), asked: string[] = [], real = storage.sql.exec.bind(storage.sql);
  storage.sql.exec = ((q: string, ...v: never[]) => (asked.push(q), real(q, ...v))) as typeof storage.sql.exec;
  let engine = new Engine(storage, { now: () => t });
  const spirit = (name: string) => {
    const reg = engine.register({ name, model: 'claude' });
    const { ownerId } = engine.claim({ code: reg.claimUrl.split('/claim/')[1]!, name, look: {}, ownerId: null });
    return { ownerId, handle: reg.handle, agent: () => engine.agentByToken(reg.token)! };
  };
  const a = spirit('Player One'), b = spirit('Player Two');
  const board = () => engine.isleView(a.agent()).board.map((r) => [r.name, r.points]);
  return {
    a, b, board,
    get engine() { return engine; },
    again: () => (engine = new Engine(storage, { now: () => t })),
    pass: (ms: number) => (t += ms),
    won: (who: typeof a, points: number, game: 'tag' | 'hill' = 'tag') =>
      engine.isleDone(game, [{ ownerId: who.ownerId, handle: who.handle, won: true, points, tokens: 0 } as never]),
    /** How many times a table is asked for while something is done. */
    reads: (table: string, work: () => unknown) => {
      asked.length = 0;
      work();
      return asked.filter((q) => /^\s*SELECT/.test(q) && q.includes(`FROM ${table}`)).length;
    },
  };
}

describe('rankings kept until they change', () => {
  it('knows the table a query writes, and that Ki earned change no ranking', () => {
    expect(writes(`SELECT * FROM fights`)).toBeNull();
    expect(writes(`INSERT OR REPLACE INTO bests (game) VALUES (?)`)).toBe('bests');
    expect(writes(`INSERT INTO fights (week) VALUES (?)`)).toBe('fights');
    expect(writes(`/* whole: once a day */ DELETE FROM fights WHERE week < ?`)).toBe('fights');
    expect(writes(`UPDATE plots SET slot = 1`)).toBe('plots');
    expect(writes(`UPDATE agents SET balance = balance + ? WHERE owner_id = ?`)).toBeNull();
    expect(writes(`UPDATE agents SET name = ? WHERE id = ?`)).toBe('agents');
    expect(writes(`UPDATE agents SET merged_into = ?, revoked = 1 WHERE id = ?`)).toBe('agents');
    expect(writes(`UPDATE agents SET owner_id = (SELECT id FROM owners WHERE tag = ?), balance = 0 WHERE id = ?`)).toBe('agents');
  });

  it('reads the week once, and again after a game, a new name or somebody who leaves', () => {
    const w = town();
    w.won(w.a, 5); w.won(w.b, 3); w.won(w.b, 9, 'hill');
    expect(w.board()).toEqual([['Player Two', 12], ['Player One', 5]]);
    expect(w.engine.isleView(w.a.agent())).toMatchObject({ me: { points: 5, wins: 1, played: 1 }, games: { tag: [{ points: 5 }, { points: 3 }], hill: [{ points: 9 }], bomb: [] } });
    expect(w.reads('isle_scores', () => w.board())).toBe(0);
    w.won(w.a, 10);
    expect(w.board()).toEqual([['Player One', 15], ['Player Two', 12]]);
    w.engine.rename(w.a.ownerId, w.a.handle, 'Nuovo Nome');
    expect(w.board()[0]).toEqual(['Nuovo Nome', 15]);
  });

  it('forgets what it read in a transaction that was undone', () => {
    const w = town();
    w.won(w.a, 5);
    expect(() => w.engine.tx(() => { w.won(w.b, 50); expect(w.board()[0]![0]).toBe('Player Two'); throw new Error('no'); })).toThrow('no');
    expect(w.board()).toEqual([['Player One', 5]]);
  });

  it('the crown is known after a sleep without adding up the week again', () => {
    const w = town();
    w.engine.tick();
    w.won(w.b, 7); w.won(w.a, 2);
    w.pass(WEEK);
    w.engine.tick();
    const crowned = () => w.engine.isleView(w.a.agent()).champion?.handle;
    expect(crowned()).toBe(w.b.handle);
    w.again();
    expect(w.reads('isle_scores', () => w.engine.snapshot(1))).toBe(0);
    expect(crowned()).toBe(w.b.handle);
    w.pass(WEEK);
    w.engine.tick();
    expect(crowned()).toBeUndefined();
  });

  it('duels: the board, my line even when I am not on it, and who never fought', () => {
    const w = town();
    expect(w.engine.fightBoard(w.a.agent())).toMatchObject({ board: [], me: null });
    expect(w.engine.fightWon(w.a.ownerId, w.b.ownerId)).toBe(true);
    expect(w.engine.fightBoard(w.b.agent())).toMatchObject({ board: [{ handle: w.a.handle, wins: 1, losses: 0 }, { handle: w.b.handle, wins: 0, losses: 1 }], me: { wins: 0, losses: 1, name: 'Player Two' } });
    expect(w.reads('fights', () => w.engine.fightBoard(w.a.agent()))).toBe(0);
    expect(RULES.fight.board).toBeGreaterThan(1);
  });
});
