import { RULES, anglingSpot, readAngling, type AnglingNews, type Bait, type LineMessage, type SkyFish, type StrollStep } from '@towncoded/shared';
import type { Stroller } from './together.js';

export interface AnglingDoors {
  now(): number;
  random(): number;
  toOwner(ownerId: number, message: AnglingNews): void;
  toIsland(island: number, message: LineMessage): void;
  /** In a duel or in a game. */
  busy(ownerId: number): boolean;
  rings(island: number): number;
  has(ownerId: number, bait: Bait): boolean;
  /** Takes the bait and says what bit. */
  bite(ownerId: number, bait: Bait): SkyFish | null;
  land(ownerId: number, fish: string, size: number): Extract<AnglingNews, { type: 'caught' }> | null;
}
interface Line {
  who: Stroller;
  bait: Bait;
  /** Where the spirit stood when it cast. */
  from: { x: number; z: number };
  at: [number, number];
  /** `wait`: nothing yet. `bite`: pull now. `rest`: hooked, quiet. `tug`: it pulls, pull back. */
  phase: 'wait' | 'bite' | 'rest' | 'tug';
  /** When the phase ends. */
  until: number;
  since: number;
  fish: SkyFish | null;
  done: number;
  left: number;
}

/** The lines in the water, one per human. The clock is the one of the duels and games. */
export class Angling {
  private lines = new Map<number, Line>();
  private at = new Map<number, { x: number; z: number }>();

  constructor(private readonly doors: AnglingDoors) {}

  get busy() {
    return this.lines.size > 0;
  }
  fishing(ownerId: number) {
    return this.lines.has(ownerId);
  }
  current(island: number): LineMessage[] {
    return [...this.lines.values()].filter((l) => l.who.island === island).map((l) => ({ type: 'line', handle: l.who.handle, how: 'cast', at: l.at, bait: l.bait }));
  }

  step(who: Stroller, at: StrollStep): void {
    const spot = { x: at[0] / 100, z: at[1] / 100 };
    this.at.set(who.owner, spot);
    const l = this.lines.get(who.owner);
    if (l && Math.hypot(spot.x - l.from.x, spot.z - l.from.z) > RULES.angling.drift) this.end(who.owner, 'in');
  }
  away(ownerId: number): void {
    this.end(ownerId, 'in');
    this.at.delete(ownerId);
  }
  private end(ownerId: number, how: 'in' | 'lost'): void {
    const l = this.lines.get(ownerId);
    if (!l) return;
    this.lines.delete(ownerId);
    this.doors.toIsland(l.who.island, { type: 'line', handle: l.who.handle, how });
  }
  private between = ([a, b]: readonly number[]) => a! + this.doors.random() * (b! - a!);

  hear(who: Stroller, message: unknown): boolean {
    const word = readAngling(message);
    if (!word) return false;
    const r = RULES.angling;
    const now = this.doors.now();
    const l = this.lines.get(who.owner);
    if (word.rod === 'in') this.end(who.owner, 'in');
    else if (word.rod === 'cast') {
      const from = this.at.get(who.owner);
      if (l || !from || this.doors.busy(who.owner)) return true;
      const { pool, stand } = anglingSpot(who.island, this.doors.rings(who.island));
      if (Math.hypot(from.x - stand.x, from.z - stand.z) > r.reach + 0.5) this.doors.toOwner(who.owner, { type: 'line_no', why: 'far' });
      else if (!this.doors.has(who.owner, word.bait)) this.doors.toOwner(who.owner, { type: 'line_no', why: 'bait' });
      else {
        const round = (n: number) => Math.round(n * 100) / 100;
        const at: [number, number] = [round(pool.x + (this.doors.random() - 0.5) * 1.3), round(pool.z + (this.doors.random() - 0.5) * 1.1)];
        this.lines.set(who.owner, { who, bait: word.bait, from, at, phase: 'wait', since: now, until: now + this.between(r.waitMs), fish: null, done: 0, left: r.slack });
        this.doors.toIsland(who.island, { type: 'line', handle: who.handle, how: 'cast', at, bait: word.bait });
      }
    } else if (l) this.pull(l, now);
    return true;
  }

  private pull(l: Line, now: number): void {
    const r = RULES.angling;
    if (l.phase === 'bite') {
      // Hooked, and said at once: a page that still showed "pull!" had it pulled again, and that was a mistake.
      this.doors.toIsland(l.who.island, { type: 'line', handle: l.who.handle, how: 'ok' });
      return this.next(l, now);
    }
    if (l.phase === 'tug') {
      l.done++;
      this.doors.toIsland(l.who.island, { type: 'line', handle: l.who.handle, how: 'ok' });
      if (l.done < r.tugs[l.fish!.tier]!) return this.next(l, now);
      this.lines.delete(l.who.owner);
      const [least, most] = l.fish!.size;
      // The largest are rare.
      const size = Math.round(least + (most - least) * this.doors.random() ** 1.7);
      const news = this.doors.land(l.who.owner, l.fish!.id, size);
      this.doors.toIsland(l.who.island, { type: 'line', handle: l.who.handle, how: 'catch', fish: l.fish!.id, size });
      if (news) this.doors.toOwner(l.who.owner, news);
      return;
    }
    // Two quick presses are one: right after a good pull nothing is wrong yet.
    if (now - l.since < r.calmMs) return;
    // Nothing is biting: the float jumps out of the water, and the wait starts again.
    if (l.phase === 'wait') {
      Object.assign(l, { since: now, until: now + this.between(r.waitMs) });
      this.doors.toIsland(l.who.island, { type: 'line', handle: l.who.handle, how: 'slip', left: l.left });
    } else this.slip(l, now);
  }
  /** Quiet, then the next tug. */
  private next(l: Line, now: number): void {
    Object.assign(l, { phase: 'rest', since: now, until: now + this.between(RULES.angling.restMs) });
  }
  private slip(l: Line, now: number): void {
    if (--l.left < 0) return this.end(l.who.owner, 'lost');
    this.doors.toIsland(l.who.island, { type: 'line', handle: l.who.handle, how: 'slip', left: l.left });
    this.next(l, now);
  }

  tick(): void {
    const r = RULES.angling;
    const now = this.doors.now();
    for (const [owner, l] of this.lines) {
      if (this.doors.busy(owner)) {
        this.end(owner, 'in');
        continue;
      }
      if (now < l.until) continue;
      if (l.phase === 'wait') {
        l.fish = this.doors.bite(owner, l.bait);
        if (!l.fish) {
          this.end(owner, 'in');
          continue;
        }
        Object.assign(l, { phase: 'bite', since: now, until: now + r.biteMs + r.late });
        this.doors.toIsland(l.who.island, { type: 'line', handle: l.who.handle, how: 'bite', ms: r.biteMs });
      } else if (l.phase === 'bite') this.end(owner, 'lost');
      else if (l.phase === 'rest') {
        const ms = r.tugMs[l.fish!.tier]!;
        Object.assign(l, { phase: 'tug', since: now, until: now + ms + r.late });
        this.doors.toIsland(l.who.island, { type: 'line', handle: l.who.handle, how: 'tug', n: l.done + 1, of: r.tugs[l.fish!.tier]!, ms });
      } else this.slip(l, now);
    }
  }
}
