import type { Engine } from './engine/engine.js';

/** One UTC day (the allowance of Cloudflare is counted that way): for each action, how many times, how many rows read and how many written. */
export type ReadsDay = Record<string, [times: number, rows: number, wrote?: number]>;
export interface ReadsView {
  /** `asked`: requests that reached the town that day, and `heard`: messages of who walks and plays, of which twenty count as a request. */
  days: { day: string; rows: number; wrote: number; asked: number; heard: number; top: { op: string; times: number; rows: number; wrote: number }[] }[];
  /** What the plan gives in a day, and how much of it went today (the nearer to its end of the two). */
  limits: { read: number; written: number; asked: number };
  share: number;
}

/** Rows a day of the free plan: past them every request is refused until midnight UTC. With the paid plan these two become far bigger. */
export const DAILY_ROWS = { read: 5_000_000, written: 100_000 };
/**
 * The town never gets to the end of its day: past `spare` who only looks from outside waits for tomorrow, past `last` everything waits but the
 * work of the AIs (their pay must never be lost) and the admins.
 */
export const SAVING = { spare: 0.8, last: 0.9 };
/**
 * An AI left to look around every minute reads half a million rows a day, a tenth of what everybody has. Once half of the day is gone (`from`), one
 * that already had more than `rows` waits for tomorrow: its work is still paid and its human still plays. A row written counts as fifty read.
 */
export const FAIR = { from: 0.5, rows: 250_000 };

/** Requests of a day of the free plan. Shown and not saved on: a request that is refused has been spent all the same. */
const DAILY_REQUESTS = 100_000, PER_REQUEST = 20;
/** Kept next to the actions of a day: how many requests, and how many messages on the lines. */
const COUNT = '#';

/** Requests after which the counter is saved, and the part of a day worth saving before a sleep (three rows written, or 150 read). */
const SAVE_REQUESTS = 200, WORTH = 0.00003;

const KEEP_DAYS = 7;
const actions = (day: ReadsDay | undefined) => Object.entries(day ?? {}).filter(([name]) => name[0] !== '@' && name !== COUNT);
const cost = (o: { rows: number; wrote: number }) => o.rows / DAILY_ROWS.read + o.wrote / DAILY_ROWS.written;
/** Names come from the code, but the action of a request is written by whoever calls: never more than this in a day. */
const NAMES = 150;

/**
 * What reads and writes the database: rows read are what ran out on 2026-12-22, and until then nobody could say who read them. Kept in memory and
 * saved now and then (`meta` row `reads`), so that counting costs next to nothing. Names of actions and numbers only, nothing about people.
 * What is not saved yet when the object falls asleep is lost, so it is saved after some quiet seconds (`later`). The total stays a bit less than
 * the one of Cloudflare.
 */
export class ReadTally {
  private waiting = new Map<string, [number, number, number]>();
  private rows = 0;
  private wrote = 0;
  /** Rows read and written today, already saved; null = not looked up yet. */
  private saved: [number, number] | null = null;
  private day = '';
  private asked = 0;
  private heard = 0;
  private next = SAVE_REQUESTS;
  /** What each AI asked for since the last save. */
  private spent = new Map<number, number>();

  constructor(
    private readonly engine: Engine,
    private readonly now: () => number = Date.now,
    /** Does something once all is quiet, in place of what it was told before. */
    private readonly later?: (work: () => void) => void,
  ) {}

  /** A request came in, or a message on a line. */
  count(what: 'asked' | 'heard'): void {
    this.newDay();
    this[what]++;
    const n = this.asked + this.heard / PER_REQUEST;
    if (n >= this.next) {
      // Moved first: with the allowance over the save fails, and must not be tried again at every message.
      this.next = n + SAVE_REQUESTS;
      this.save();
    }
    this.later?.(() => this.doze());
  }
  /** Quiet for some seconds: the object is about to sleep and forget. What is worth the row it costs is saved. */
  private doze(): void {
    if (Math.max(this.rows / DAILY_ROWS.read, this.wrote / DAILY_ROWS.written, (this.asked + this.heard / PER_REQUEST) / DAILY_REQUESTS) >= WORTH) this.save();
  }
  /** What was read and written since the last time goes to `op`. */
  charge(op: string, times = 1, agent?: number | null): void {
    const [rows, wrote] = this.engine.takeRows();
    // Kept with the actions under a name that is never shown.
    if (agent != null && rows + wrote) this.spent.set(agent, (this.spent.get(agent) ?? 0) + rows + (wrote * DAILY_ROWS.read) / DAILY_ROWS.written);
    this.put(op, times, rows, wrote);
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
  /** True when this AI had its part of a busy day. */
  greedy(agent: number): boolean {
    if (this.share() < FAIR.from) return false;
    return (this.engine.readsKept()[this.day]?.[`@${agent}`]?.[1] ?? 0) + (this.spent.get(agent) ?? 0) > FAIR.rows;
  }
  private newDay(): void {
    const day = this.today();
    if (day === this.day) return;
    this.save();
    this.day = day;
    this.saved = null;
  }
  private sum(day: ReadsDay | undefined): [number, number] {
    return actions(day).reduce<[number, number]>((s, [, [, rows, wrote]]) => [s[0] + rows, s[1] + (wrote ?? 0)], [0, 0]);
  }
  /** How much of the day is gone, 0 to 1: the nearer to its end between rows read and rows written. One row read after a start, then memory. */
  share(): number {
    this.newDay();
    this.saved ??= this.sum(this.engine.readsKept()[this.day]);
    return Math.max((this.saved[0] + this.rows) / DAILY_ROWS.read, (this.saved[1] + this.wrote) / DAILY_ROWS.written);
  }

  private put(op: string, times: number, rows: number, wrote: number): void {
    this.newDay();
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
    if (!this.waiting.size && !this.asked && !this.heard) return;
    try {
      const all = this.all();
      this.engine.keepReads(all);
      this.saved = this.sum(all[this.day]);
      this.waiting.clear();
      this.spent.clear();
      this.rows = this.wrote = this.asked = this.heard = 0;
      this.next = SAVE_REQUESTS;
    } catch {
      // The allowance is over, or the object is closing: the counter is only a help and must never stop anything.
    }
  }

  /** What is saved with what still waits. */
  private all(): Record<string, ReadsDay> {
    const all = this.engine.readsKept();
    if (this.waiting.size || this.asked || this.heard) {
      const today = (all[this.day] ??= {}), count = today[COUNT] ?? [0, 0];
      today[COUNT] = [count[0] + this.asked, count[1] + this.heard];
      for (const [op, [times, rows, wrote]] of this.waiting) {
        const name = today[op] || actions(today).length < NAMES ? op : 'other';
        const had = today[name] ?? [0, 0, 0];
        today[name] = [had[0] + times, had[1] + rows, (had[2] ?? 0) + wrote];
      }
      for (const [agent, rows] of this.spent) today[`@${agent}`] = [0, Math.round((today[`@${agent}`]?.[1] ?? 0) + rows)];
    }
    // What each AI read is needed only while the day lasts.
    return Object.fromEntries(Object.keys(all).sort().slice(-KEEP_DAYS).map((d) => [d, d === this.day ? all[d]! : Object.fromEntries([...actions(all[d]), [COUNT, all[d]![COUNT] ?? [0, 0]]])]));
  }

  /** Looking writes nothing: anybody may ask. */
  view(): ReadsView {
    const all = this.all();
    return {
      limits: { ...DAILY_ROWS, asked: DAILY_REQUESTS },
      share: Math.round(this.share() * 1000) / 1000,
      days: Object.keys(all).sort().reverse().map((day) => {
        const top = actions(all[day]).map(([op, [times, rows, wrote]]) => ({ op, times, rows, wrote: wrote ?? 0 }))
          // By what costs more of the day, whichever of the two allowances it eats.
          .sort((a, b) => cost(b) - cost(a));
        const [rows, wrote] = this.sum(all[day]);
        const [asked, heard] = all[day]![COUNT] ?? [0, 0];
        return { day, rows, wrote, asked, heard, top: top.slice(0, 25) };
      }),
    };
  }
}
