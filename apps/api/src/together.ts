import { RULES, readTogether, type CompanyMessage, type StrollStep, type TogetherMessage } from '@towncoded/shared';

export interface Stroller {
  owner: number;
  handle: string;
  name: string;
  island: number;
  /** The home they are in; missing on the island. */
  home?: string;
}
export interface TogetherDoors {
  now(): number;
  toOwner(ownerId: number, message: CompanyMessage): void;
  toIsland(island: number, message: TogetherMessage): void;
  /** In a duel or in a game: hands and shoulders are busy. */
  busy(ownerId: number): boolean;
  clapped(a: number, b: number): void;
}
interface Walker {
  who: Stroller;
  x: number;
  y: number;
  z: number;
  /** A raised hand, until when. */
  five: number;
  /** Whoever asked to climb up, and until when the answer counts. */
  ask: { from: number; until: number } | null;
  uses: { from: number; n: number };
}
const far = (a: Walker, b: Walker) => (a.who.island === b.who.island && a.who.home === b.who.home ? Math.hypot(a.x - b.x, a.z - b.z) : Infinity);

/** Gestures, high fives, decorations used and rides on the shoulders, among the spirits on foot. In memory only. */
export class Together {
  private walkers = new Map<number, Walker>();
  /** Who sits on whose shoulders: rider to carrier. */
  private rides = new Map<number, number>();
  private greeted = new Map<number, number>();

  constructor(private readonly doors: TogetherDoors) {}

  /** For a page that has just opened: who is on whose shoulders. Gestures are repeated by whoever holds them. */
  current(island: number): TogetherMessage[] {
    return [...this.rides].flatMap(([rider, carrier]) => {
      const a = this.walkers.get(rider), b = this.walkers.get(carrier);
      return a && b && a.who.island === island ? [{ type: 'carry' as const, by: b.who.handle, who: a.who.handle, how: 'up' as const }] : [];
    });
  }

  step(who: Stroller, at: StrollStep): void {
    const w = this.walkers.get(who.owner);
    const spot = { x: at[0] / 100, z: at[1] / 100, y: at[2] / 100 };
    if (w) Object.assign(w, spot, { who });
    else this.walkers.set(who.owner, { who, ...spot, five: 0, ask: null, uses: { from: 0, n: 0 } });
    if (this.rides.size && (who.home || this.doors.busy(who.owner))) this.drop(who.owner);
  }
  /** Where a walking player was last seen. */
  spotOf(ownerId: number): { x: number; z: number } | null {
    const w = this.walkers.get(ownerId);
    return w ? { x: w.x, z: w.z } : null;
  }
  away(ownerId: number): void {
    this.drop(ownerId);
    this.walkers.delete(ownerId);
  }

  /** Ends any ride this player is part of. */
  drop(ownerId: number, how: 'off' | 'throw' = 'off', push?: [number, number, number]): boolean {
    for (const [rider, carrier] of this.rides) {
      if (rider !== ownerId && carrier !== ownerId) continue;
      this.rides.delete(rider);
      const a = this.walkers.get(rider), b = this.walkers.get(carrier);
      if (a && b) this.doors.toIsland(a.who.island, { type: 'carry', by: b.who.handle, who: a.who.handle, how, ...(push ? { push } : {}) });
      return true;
    }
    return false;
  }
  private taken = (o: number) => this.rides.has(o) || [...this.rides.values()].includes(o);

  /** True when the message was one of these words, whether or not something came of it. */
  hear(who: Stroller, message: unknown): boolean {
    const word = readTogether(message);
    if (!word) return false;
    const r = RULES.together;
    const now = this.doors.now();
    const w = this.walkers.get(who.owner);
    if (!w || this.doors.busy(who.owner)) return true;
    if ('pose' in word) {
      w.five = word.pose === 'five' ? now + r.fiveMs : 0;
      const other = w.five ? [...this.walkers.values()].filter((o) => o !== w && o.five > now && far(o, w) <= r.fiveReach).sort((a, b) => far(a, w) - far(b, w))[0] : null;
      if (!other) this.doors.toIsland(who.island, { type: 'pose', handle: who.handle, pose: word.pose });
      else {
        w.five = other.five = 0;
        this.doors.toIsland(who.island, { type: 'five', who: [other.who.handle, who.handle] });
        this.doors.clapped(other.who.owner, who.owner);
      }
    } else if ('use' in word) {
      if (now - w.uses.from >= 1000) w.uses = { from: now, n: 0 };
      if (++w.uses.n <= r.usesPerSecond) this.doors.toIsland(who.island, { type: 'use', handle: who.handle, at: word.use });
    } else if (word.carry === 'ask') {
      // Ceilings are low.
      if (who.home) return true;
      const other = [...this.walkers.values()].find((o) => o.who.handle === word.to);
      if (!other || other === w || far(other, w) > r.carryReach || this.doors.busy(other.who.owner) || this.taken(other.who.owner) || this.taken(who.owner)) return true;
      // One question at a time: a second one waits for the first to be answered or to expire.
      if (other.ask && other.ask.until > now && other.ask.from !== who.owner) return true;
      other.ask = { from: who.owner, until: now + r.carryAskMs };
      this.doors.toOwner(other.who.owner, { type: 'carry_ask', from: { handle: who.handle, name: who.name } });
    } else if (word.carry === 'yes' || word.carry === 'no') {
      const ask = w.ask;
      w.ask = null;
      if (!ask || ask.until <= now) return true;
      const rider = this.walkers.get(ask.from);
      if (!rider) return true;
      if (word.carry === 'no') this.doors.toOwner(ask.from, { type: 'carry_no', name: who.name });
      else if (!this.taken(who.owner) && !this.taken(ask.from) && !this.doors.busy(ask.from) && far(rider, w) <= r.carryReach * 2) {
        this.rides.set(ask.from, who.owner);
        this.doors.toIsland(who.island, { type: 'carry', by: who.handle, who: rider.who.handle, how: 'up' });
      }
    } else if (word.carry === 'throw') {
      // Only the one below throws.
      if ([...this.rides.values()].includes(who.owner)) this.drop(who.owner, 'throw', [Math.sin(word.yaw) * r.throw[0], Math.cos(word.yaw) * r.throw[0], r.throw[1]].map((n) => Math.round(n * 100) / 100) as [number, number, number]);
    } else this.drop(who.owner);
    return true;
  }

  /** Somebody started walking: which of their friends should hear it now. */
  greet(who: Stroller, friends: () => number[]): number[] {
    const now = this.doors.now();
    if (now - (this.greeted.get(who.owner) ?? -1e12) < RULES.together.hereRestMs) return [];
    this.greeted.set(who.owner, now);
    if (this.greeted.size > 500) for (const [o, at] of this.greeted) if (now - at > RULES.together.hereRestMs) this.greeted.delete(o);
    return friends();
  }
}
