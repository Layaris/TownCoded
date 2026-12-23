import type { Engine } from './engine/engine.js';

/** One UTC day (the allowance of Cloudflare is counted that way): for each action, how many times and how many rows read. */
export type ReadsDay = Record<string, [times: number, rows: number]>;
export interface ReadsView {
  days: { day: string; rows: number; top: { op: string; times: number; rows: number }[] }[];
}

const KEEP_DAYS = 7;
/** Names come from the code, but the action of a request is written by whoever calls: never more than this in a day. */
const NAMES = 150;

/**
 * What reads the database: rows read are what ran out on 2026-12-22, and until then nobody could say who read them. Kept in memory and
 * saved now and then (`meta` row `reads`), so that counting costs next to nothing. Names of actions and numbers only, nothing about people.
 * The little that is not saved yet when the object falls asleep is lost: the total is a bit less than the one of Cloudflare.
 */
export class ReadTally {
  private waiting = new Map<string, [number, number]>();
  private rows = 0;
  /** Rows of today already saved; null = not looked up yet. */
  private saved: number | null = null;
  private day = '';

  constructor(
    private readonly engine: Engine,
    private readonly now: () => number = Date.now,
  ) {}

  /** What was read since the last time goes to `op`. */
  charge(op: string, times = 1): void {
    this.put(op, times, this.engine.takeReads());
  }
  /** `work` counted by itself, apart from the action that asked for it. */
  apart<T>(op: string, work: () => T): T {
    const outside = this.engine.takeReads();
    try {
      return work();
    } finally {
      this.charge(op);
      this.engine.giveReads(outside);
    }
  }

  private put(op: string, times: number, rows: number): void {
    const day = new Date(this.now()).toISOString().slice(0, 10);
    if (day !== this.day) {
      this.save();
      this.day = day;
      this.saved = null;
    }
    if (!rows) return;
    const name = op.replace(/[^a-zA-Z0-9_:]/g, '').slice(0, 40) || 'unknown';
    const w = this.waiting.get(name) ?? [0, 0];
    this.waiting.set(name, [w[0] + times, w[1] + rows]);
    this.rows += rows;
    // Seldom when much has been read already: a busy day saves some hundreds of times, not thousands.
    if (this.rows >= Math.max(200, (this.saved ?? 0) / 200)) this.save();
  }

  save(): void {
    if (!this.waiting.size) return;
    try {
      const all = this.engine.readsKept();
      const today = (all[this.day] ??= {});
      for (const [op, [times, rows]] of this.waiting) {
        const name = today[op] || Object.keys(today).length < NAMES ? op : 'other';
        const had = today[name] ?? [0, 0];
        today[name] = [had[0] + times, had[1] + rows];
      }
      this.engine.keepReads(Object.fromEntries(Object.keys(all).sort().slice(-KEEP_DAYS).map((d) => [d, all[d]!])));
      this.saved = Object.values(today).reduce((s, [, rows]) => s + rows, 0);
      this.waiting.clear();
      this.rows = 0;
    } catch {
      // The allowance is over, or the object is closing: the counter is only a help and must never stop anything.
    }
  }

  view(): ReadsView {
    this.save();
    const all = this.engine.readsKept();
    return {
      days: Object.keys(all).sort().reverse().map((day) => {
        const top = Object.entries(all[day]!).map(([op, [times, rows]]) => ({ op, times, rows })).sort((a, b) => b.rows - a.rows);
        return { day, rows: top.reduce((s, o) => s + o.rows, 0), top: top.slice(0, 25) };
      }),
    };
  }
}
