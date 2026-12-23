import { DatabaseSync } from 'node:sqlite';
import { lookAtPlan } from './plans.js';
import type { Row, SqlCursor, SqlValue, Storage } from '../src/engine/db.js';

/** A Durable-Object-like storage backed by node:sqlite, for fast engine tests. */
export function nodeStorage(path = ':memory:'): Storage & { db: DatabaseSync } {
  const db = new DatabaseSync(path);
  let depth = 0;
  return {
    db,
    sql: {
      exec<T extends Row = Row>(query: string, ...bindings: SqlValue[]): SqlCursor<T> {
        lookAtPlan(db, query);
        const stmt = db.prepare(query);
        const isRead = /^\s*(?:\/\*.*?\*\/\s*)?(SELECT|WITH|PRAGMA)\b/i.test(query) || /\bRETURNING\b/i.test(query);
        let rows: T[] = [];
        let written = 0;
        if (isRead) rows = stmt.all(...bindings) as T[];
        else written = Number(stmt.run(...bindings).changes);
        return {
          toArray: () => rows,
          one: () => {
            if (rows.length !== 1) throw new Error(`Expected exactly one row, got ${rows.length}`);
            return rows[0]!;
          },
          rowsWritten: written,
        };
      },
    },
    transactionSync<T>(fn: () => T): T {
      const sp = `sp${depth++}`;
      db.exec(`SAVEPOINT ${sp}`);
      try {
        const r = fn();
        db.exec(`RELEASE ${sp}`);
        return r;
      } catch (e) {
        db.exec(`ROLLBACK TO ${sp}`);
        db.exec(`RELEASE ${sp}`);
        throw e;
      } finally {
        depth--;
      }
    },
  };
}
