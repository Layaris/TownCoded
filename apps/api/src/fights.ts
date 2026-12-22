import { Fight, RULES, readMove, type FightAsk, type FightMessage, type Side, type StrollStep } from '@towncoded/shared';
import type { Contender } from './engine/fights.js';
import { GameError } from './engine/types.js';

interface Ask {
  id: number;
  from: Contender;
  to: Contender;
  at: number;
}
interface Live {
  fight: Fight;
  owners: [number, number];
}
export interface HallDoors {
  now(): number;
  /** To every page of one human. */
  toOwner(ownerId: number, message: unknown): void;
  /** To everyone looking at an island. */
  toIsland(island: number, message: FightMessage): void;
  /** `left`: the loser went away before the end. */
  won(winnerOwner: number, loserOwner: number, left: boolean): void;
  /** Already on their feet on the island. */
  walking(ownerId: number): boolean;
}

/**
 * The duels going on right now and the challenges waiting for an answer. Everything is in memory: a duel lasts four
 * minutes at most, and if the world restarts in the middle it simply ends. Only wins are written down.
 */
export class FightHall {
  private asks = new Map<number, Ask>();
  private live = new Map<number, Live>();
  private refused = new Map<string, number>();
  private last = 0;

  constructor(private readonly doors: HallDoors) {}

  /** Time must pass by itself only while something is going on (a timer keeps the world awake). */
  get busy(): boolean {
    return this.live.size > 0 || this.asks.size > 0;
  }
  private of(ownerId: number): { live: Live; side: Side } | null {
    for (const live of this.live.values()) {
      const side = live.owners.indexOf(ownerId);
      if (side >= 0) return { live, side: side as Side };
    }
    return null;
  }
  fighting(ownerId: number): boolean {
    return !!this.of(ownerId);
  }

  ask(from: Contender, to: Contender): { ask: FightAsk } {
    const now = this.doors.now();
    if (from.ownerId === to.ownerId) throw new GameError(400, 'fight_self', 'You cannot fight yourself.');
    if (from.island !== to.island) throw new GameError(409, 'fight_far', 'That player lives on another island.');
    if (this.fighting(from.ownerId) || this.fighting(to.ownerId)) throw new GameError(409, 'fight_busy', 'One of you is already fighting.');
    if (now - (this.refused.get(`${from.ownerId}:${to.ownerId}`) ?? -1e12) < RULES.fight.refusedMs) throw new GameError(409, 'fight_refused', 'They said no. Try again in a while.');
    // Two players challenging each other: that is a yes.
    for (const a of this.asks.values()) if (a.from.ownerId === to.ownerId && a.to.ownerId === from.ownerId) return this.answer(from.ownerId, a.id, true);
    for (const a of this.asks.values()) if (a.from.ownerId === from.ownerId) this.close(a, 'gone');
    const ask: Ask = { id: ++this.last, from, to, at: now };
    this.asks.set(ask.id, ask);
    this.doors.toOwner(to.ownerId, { type: 'fight_ask', ask: this.view(ask) });
    return { ask: this.view(ask) };
  }
  private view(a: Ask): FightAsk {
    const who = ({ handle, name }: Contender) => ({ handle, name });
    return { id: a.id, from: who(a.from), to: who(a.to), island: a.from.island, left: Math.max(0, a.at + RULES.fight.askMs - this.doors.now()) };
  }
  private close(a: Ask, how: 'yes' | 'no' | 'gone') {
    this.asks.delete(a.id);
    for (const o of [a.from.ownerId, a.to.ownerId]) this.doors.toOwner(o, { type: 'fight_answer', id: a.id, how, name: a.to.name, island: a.from.island });
  }

  answer(ownerId: number, id: unknown, yes: boolean): { ask: FightAsk } {
    const a = this.asks.get(Number(id));
    if (!a || (a.to.ownerId !== ownerId && !(a.from.ownerId === ownerId && !yes))) throw new GameError(404, 'fight_gone', 'That challenge is over.');
    if (!yes) {
      if (a.to.ownerId === ownerId) this.refused.set(`${a.from.ownerId}:${ownerId}`, this.doors.now());
      if (this.refused.size > 500) this.refused.clear();
      this.close(a, a.to.ownerId === ownerId ? 'no' : 'gone');
      return { ask: this.view(a) };
    }
    if (this.fighting(a.from.ownerId) || this.fighting(ownerId)) throw new GameError(409, 'fight_busy', 'One of you is already fighting.');
    const now = this.doors.now();
    const owners: [number, number] = [a.from.ownerId, a.to.ownerId];
    const live: Live = {
      owners,
      fight: new Fight(a.id, a.from.island, a.from.rings, a.from, a.to, now, (f, e) => this.doors.toIsland(a.from.island, { type: 'fight', f, ...(e ? { e } : {}) })),
    };
    this.live.set(a.id, live);
    this.close(a, 'yes');
    owners.forEach((o, side) => this.doors.walking(o) && live.fight.arrive(side as Side, now));
    // Other challenges of the two are void now.
    for (const o of [...this.asks.values()]) if (owners.includes(o.from.ownerId) || owners.includes(o.to.ownerId)) this.close(o, 'gone');
    return { ask: this.view(a) };
  }

  /** A walking socket opened: is this human expected somewhere? */
  arrive(ownerId: number): void {
    const at = this.of(ownerId);
    at?.live.fight.arrive(at.side, this.doors.now());
  }
  away(ownerId: number): void {
    const at = this.of(ownerId);
    at?.live.fight.away(at.side, this.doors.now());
  }
  /** False: a position to keep quiet about. */
  step(ownerId: number, step: StrollStep): boolean {
    const at = this.of(ownerId);
    if (!at) return true;
    const now = this.doors.now();
    const ok = at.live.fight.step(at.side, step, now);
    this.pass(at.live, now);
    return ok;
  }
  /** True when the message was a command for a duel. */
  hear(ownerId: number, message: unknown): boolean {
    const move = readMove(message);
    if (!move) return false;
    const at = this.of(ownerId);
    if (at) {
      const now = this.doors.now();
      at.live.fight.act(at.side, move, now);
      this.pass(at.live, now);
    }
    return true;
  }
  tick(): void {
    const now = this.doors.now();
    for (const a of [...this.asks.values()]) if (now - a.at > RULES.fight.askMs) this.close(a, 'gone');
    for (const l of [...this.live.values()]) this.pass(l, now);
  }
  private pass(l: Live, now: number) {
    l.fight.tick(now);
    if (l.fight.phase !== 'over' || !this.live.delete(l.fight.id)) return;
    const w = l.fight.end?.winner;
    if (w != null) this.doors.won(l.owners[w], l.owners[w ? 0 : 1], l.fight.end?.how === 'left');
  }

  /** For a page that has just opened: the duels of its island. */
  current(island: number): FightMessage[] {
    return [...this.live.values()].filter((l) => l.fight.island === island).map((l) => ({ type: 'fight', f: l.fight.view(this.doors.now()) }));
  }
  /** For a chat socket that has just opened: a challenge that is still waiting. */
  waiting(ownerId: number): unknown[] {
    return [...this.asks.values()].filter((a) => a.to.ownerId === ownerId).map((a) => ({ type: 'fight_ask', ask: this.view(a) }));
  }
}
