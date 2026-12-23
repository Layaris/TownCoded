import type { Engine } from './engine/engine.js';

/** One UTC day (the allowance of Cloudflare is counted that way): for each action, how many times, how many rows read and how many written. */
export type ReadsDay = Record<string, [times: number, rows: number, wrote?: number]>;
export interface ReadsView {
  days: { day: string; rows: number; wrote: number; top: { op: string; times: number; rows: number; wrote: number }[] }[];
  /** What the plan gives in a day, and how much of it went today (the nearer to its end of the two). */
  limits: { read: number; written: number };
  share: number;
}

/** Rows a day of the free plan: past them every request is refused until midnight UTC. With the paid plan these two become far bigger. */
export const DAILY_ROWS = { read: 5_000_000, written: 100_000 };
/**
 * The town never gets to the end of its day: past `spare` who only looks from outside waits for tomorrow, past `last` everything waits but the
 * work of the AIs (their pay must never be lost) and the admins.
 */
export const SAVING = { spare: 0.8, last: 0.9 };

const KEEP_DAYS = 7;
const cost = (o: { rows: number; wrote: number }) => o.rows / DAILY_ROWS.read + o.wrote / DAILY_ROWS.written;
/** Names come from the code, but the action of a request is written by whoever calls: never more than this in a day. */
const NAMES = 150;

/**
 * What reads and writes the database: rows read are what ran out on 2026-12-22, and until then nobody could say who read them. Kept in memory and
 * saved now and then (`meta` row `reads`), so that counting costs next to nothing. Names of actions and numbers only, nothing about people.
 * The little that is not saved yet when the object falls asleep is lost: the total is a bit less than the one of Cloudflare.
 */
export class ReadTally {
  private waiting = new Map<string, [number, number, number]>();
  private rows = 0;
  private wrote = 0;
  /** Rows read and written today, already saved; null = not looked up yet. */
  private saved: [number, number] | null = null;
  private day = '';

  constructor(
    private readonly engine: Engine,
    private readonly now: () => number = Date.now,
  ) {}

  /** What was read and written since the last time goes to `op`. */
  charge(op: string, times = 1): void {
    this.put(op, times, ...this.engine.takeRows());
  }
  /** `work` counted by itself, apart from the action that asked for it. */
  apart<T>(op: string, work: () => T): T {
    const outside = this.engine.takeRows();
    try {
      return work();
    } finally {
      this.charge(op);
      this.engine.giveRows(...outside);
    }
  }

  private today(): string {
    return new Date(this.now()).toISOString().slice(0, 10);
  }
  private sum(day: ReadsDay | undefined): [number, number] {
    return Object.values(day ?? {}).reduce<[number, number]>((s, [, rows, wrote]) => [s[0] + rows, s[1] + (wrote ?? 0)], [0, 0]);
  }
  /** How much of the day is gone, 0 to 1: the nearer to its end between rows read and rows written. One row read after a start, then memory. */
  share(): number {
    const day = this.today();
    if (day !== this.day) {
      this.save();
      this.day = day;
      this.saved = null;
    }
    this.saved ??= this.sum(this.engine.readsKept()[day]);
    return Math.max((this.saved[0] + this.rows) / DAILY_ROWS.read, (this.saved[1] + this.wrote) / DAILY_ROWS.written);
  }

  private put(op: string, times: number, rows: number, wrote: number): void {
    const day = this.today();
    if (day !== this.day) {
      this.save();
      this.day = day;
      this.saved = null;
    }
    if (!rows && !wrote) return;
    const name = op.replace(/[^a-zA-Z0-9_:]/g, '').slice(0, 40) || 'unknown';
    const w = this.waiting.get(name) ?? [0, 0, 0];
    this.waiting.set(name, [w[0] + times, w[1] + rows, w[2] + wrote]);
    this.rows += rows;
    this.wrote += wrote;
    // Seldom when much has been read already: a busy day saves some hundreds of times, not thousands.
    if (this.rows >= Math.max(200, (this.saved?.[0] ?? 0) / 200)) this.save();
  }

  save(): void {
    if (!this.waiting.size) return;
    try {
      const all = this.all();
      this.engine.keepReads(all);
      this.saved = this.sum(all[this.day]);
      this.waiting.clear();
      this.rows = this.wrote = 0;
    } catch {
      // The allowance is over, or the object is closing: the counter is only a help and must never stop anything.
    }
  }

  /** What is saved with what still waits. */
  private all(): Record<string, ReadsDay> {
    const all = this.engine.readsKept();
    if (this.waiting.size) {
      const today = (all[this.day] ??= {});
      for (const [op, [times, rows, wrote]] of this.waiting) {
        const name = today[op] || Object.keys(today).length < NAMES ? op : 'other';
        const had = today[name] ?? [0, 0, 0];
        today[name] = [had[0] + times, had[1] + rows, (had[2] ?? 0) + wrote];
      }
    }
    return Object.fromEntries(Object.keys(all).sort().slice(-KEEP_DAYS).map((d) => [d, all[d]!]));
  }

  /** Looking writes nothing: anybody may ask. */
  view(): ReadsView {
    const all = this.all();
    return {
      limits: DAILY_ROWS,
      share: Math.round(this.share() * 1000) / 1000,
      days: Object.keys(all).sort().reverse().map((day) => {
        const top = Object.entries(all[day]!).map(([op, [times, rows, wrote]]) => ({ op, times, rows, wrote: wrote ?? 0 }))
          // By what costs more of the day, whichever of the two allowances it eats.
          .sort((a, b) => cost(b) - cost(a));
        const [rows, wrote] = this.sum(all[day]);
        return { day, rows, wrote, top: top.slice(0, 25) };
      }),
    };
  }
}
