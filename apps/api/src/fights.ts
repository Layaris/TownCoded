import { FIGHT_CLASSES, Fight, RULES, Sparring, classOf, masterOf, readMove, readPick, type FightAsk, type FightBetNews, type FightClass, type FightClassNews, type FightMessage, type FightView, type Rival, type Side, type StrollStep } from '@towncoded/shared';
import type { Contender } from './engine/fights.js';
import { GameError } from './engine/types.js';

interface Ask {
  id: number;
  from: Contender;
  to: Contender;
  at: number;
  /** Ki each of them puts on it; 0 for a duel without. */
  stake: number;
}
interface Live {
  fight: Fight;
  /** In a practice duel the second one is the master, who is nobody. */
  owners: [number, number];
  /** Ki on it: what each put, and the number the engine knows it by. */
  stake: number;
  pool?: number;
  /** Bets of who watches: what is on each side and who put what. Only when somebody was there to bet. */
  crowd?: { on: [number, number]; bets: Map<number, { side: Side; stake: number }> };
  practice?: { level: Rival; master: Sparring; free: boolean };
}
const NOBODY = -1;
/** The master stays this long on the field after the last bell, then walks away. */
const LINGER_MS = 5000;
export interface HallDoors {
  now(): number;
  /** To every page of one human. */
  toOwner(ownerId: number, message: unknown): void;
  /** To everyone looking at an island. */
  toIsland(island: number, message: FightMessage): void;
  /** `left`: the loser went away before the end. */
  won(winnerOwner: number, loserOwner: number, left: boolean): void;
  /** Takes the same Ki from both, or from nobody (it throws). Returns the number to settle it with. */
  stake(from: number, to: number, stake: number): number;
  /** Somebody else on the island could bet on this duel. */
  watched(island: number, fighters: readonly number[]): boolean;
  pool(): number;
  /** Takes the Ki of a bet (it throws). */
  bet(ownerId: number, pool: number, side: Side, stake: number): void;
  /** Pays the Ki of a duel that is over; without a winner they go back. */
  settle(id: number, pool: number, winner: Side | null): void;
  /** Plots of an island with a home on them. */
  homes(island: number): number[];
  /** Already on their feet on the island. */
  walking(ownerId: number): boolean;
  /** Down in the pagoda or in a game of the island: whoever challenged and then went there cannot be pulled into a duel. */
  elsewhere(ownerId: number): boolean;
  /** Where the master of a practice duel is now; null when he goes. */
  master(island: number, handle: string, at: StrollStep | null): void;
  /** A practice duel is over: its challenge of the day is spent, unless it was `free`. */
  practiced(ownerId: number, level: Rival, won: boolean, free: boolean): void;
}

/**
 * The duels going on right now and the challenges waiting for an answer. Everything is in memory: a duel lasts four
 * minutes at most, and if the world restarts in the middle it simply ends. Only wins are written down, and the Ki on a duel:
 * the engine keeps them and gives them back if it never sees the end.
 */
export class FightHall {
  private asks = new Map<number, Ask>();
  private live = new Map<number, Live>();
  private refused = new Map<string, number>();
  /** Not from one: the world falls asleep and forgets, but the pages still open remember the numbers of the duels they saw. */
  private last = Math.floor(Math.random() * 1e6);
  private leaving: { at: number; island: number; handle: string }[] = [];

  constructor(private readonly doors: HallDoors) {}

  /** Time must pass by itself only while something is going on (a timer keeps the world awake). */
  get busy(): boolean {
    return this.live.size > 0 || this.asks.size > 0 || this.leaving.length > 0;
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

  ask(from: Contender, to: Contender, stake = 0): { ask: FightAsk } {
    const now = this.doors.now();
    if (from.ownerId === to.ownerId) throw new GameError(400, 'fight_self', 'You cannot fight yourself.');
    if (from.island !== to.island) throw new GameError(409, 'fight_far', 'That player lives on another island.');
    if (this.fighting(from.ownerId) || this.fighting(to.ownerId)) throw new GameError(409, 'fight_busy', 'One of you is already fighting.');
    if (now - (this.refused.get(`${from.ownerId}:${to.ownerId}`) ?? -1e12) < RULES.fight.refusedMs) throw new GameError(409, 'fight_refused', 'They said no. Try again in a while.');
    // Two players challenging each other for the same Ki: that is a yes. For another sum it is a new offer.
    for (const a of this.asks.values())
      if (a.from.ownerId === to.ownerId && a.to.ownerId === from.ownerId) {
        if (a.stake === stake) return this.answer(from.ownerId, a.id, true);
        this.close(a, 'other');
      }
    for (const a of this.asks.values()) if (a.from.ownerId === from.ownerId) this.close(a, 'gone');
    const ask: Ask = { id: ++this.last, from, to, at: now, stake };
    this.asks.set(ask.id, ask);
    this.doors.toOwner(to.ownerId, { type: 'fight_ask', ask: this.view(ask) });
    return { ask: this.view(ask) };
  }
  private view(a: Ask): FightAsk {
    const who = ({ handle, name }: Contender) => ({ handle, name });
    return { id: a.id, from: who(a.from), to: who(a.to), island: a.from.island, left: Math.max(0, a.at + RULES.fight.askMs - this.doors.now()), ...(a.stake ? { stake: a.stake } : {}) };
  }
  private close(a: Ask, how: 'yes' | 'no' | 'gone' | 'other') {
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
    if ([a.from.ownerId, ownerId].some((o) => this.fighting(o) || this.doors.elsewhere(o))) throw new GameError(409, 'fight_busy', 'One of you is already fighting.');
    const now = this.doors.now();
    const owners: [number, number] = [a.from.ownerId, a.to.ownerId];
    const pool = a.stake ? this.doors.stake(...owners, a.stake) : undefined;
    const live: Live = {
      owners,
      stake: a.stake,
      pool,
      fight: new Fight(a.id, a.from.island, a.from.rings, a.from, a.to, now, (f, e) => this.doors.toIsland(a.from.island, { type: 'fight', f: this.seen(live, f), ...(e ? { e } : {}) }), this.doors.homes(a.from.island), this.whisper(a.id, owners)),
    };
    if (this.doors.watched(a.from.island, owners)) {
      live.crowd = { on: [0, 0], bets: new Map() };
      live.fight.openMs = RULES.fight.crowd.openMs;
    }
    this.live.set(a.id, live);
    this.close(a, 'yes');
    owners.forEach((o, side) => this.doors.walking(o) && live.fight.arrive(side as Side, now));
    // Other challenges of the two are void now.
    for (const o of [...this.asks.values()]) if (owners.includes(o.from.ownerId) || owners.includes(o.to.ownerId)) this.close(o, 'gone');
    return { ask: this.view(a) };
  }

  /** The duel as everybody sees it, with what is on it. */
  private seen(l: Live, f: FightView): FightView {
    return l.stake || l.crowd ? { ...f, ...(l.stake ? { stake: l.stake } : {}), ...(l.crowd ? { crowd: l.crowd.on } : {}) } : f;
  }

  /** Who watches puts Ki on one of the two, before the first round. */
  bet(ownerId: number, id: unknown, sideRaw: unknown, stake: number): void {
    const l = this.live.get(Number(id));
    if (!l?.crowd || (l.fight.phase !== 'wait' && l.fight.phase !== 'pick')) throw new GameError(409, 'bets_closed', 'Bets on this duel are closed.');
    if (l.owners.includes(ownerId)) throw new GameError(403, 'bet_own', 'You cannot bet on your own duel.');
    if (sideRaw !== 0 && sideRaw !== 1) throw new GameError(400, 'bad_side', 'side must be 0 or 1.');
    if (l.crowd.bets.has(ownerId)) throw new GameError(409, 'already_bet', 'You have already bet on this duel.');
    l.pool ??= this.doors.pool();
    this.doors.bet(ownerId, l.pool, sideRaw, stake);
    l.crowd.bets.set(ownerId, { side: sideRaw, stake });
    l.crowd.on[sideRaw] += stake;
    this.doors.toOwner(ownerId, { type: 'fight_bet', id: l.fight.id, side: sideRaw, stake } satisfies FightBetNews);
    this.doors.toIsland(l.fight.island, { type: 'fight', f: this.seen(l, l.fight.view(this.doors.now())) });
  }

  /** A duel with the master, who comes to where the player is. `free`: the prize of today has been played for, this one is only to train. */
  practice(me: Contender, level: Rival, spot: { x: number; z: number } | null, free = false): void {
    if (this.fighting(me.ownerId)) throw new GameError(409, 'fight_busy', 'You are already fighting.');
    const now = this.doors.now();
    for (const a of [...this.asks.values()]) if (a.from.ownerId === me.ownerId || a.to.ownerId === me.ownerId) this.close(a, 'gone');
    const id = ++this.last;
    const fight = new Fight(id, me.island, me.rings, me, masterOf(level, id), now, (f, e) => {
      if (e) live.practice!.master.hear(e, this.doors.now());
      this.doors.toIsland(me.island, { type: 'fight', f, ...(e ? { e } : {}) });
    }, this.doors.homes(me.island), this.whisper(id, [me.ownerId, NOBODY]));
    // The tengu has a secret class too, a different one every time. The five masters have their own, known to all.
    fight.pick(1, classOf(level) ?? FIGHT_CLASSES[Math.floor(Math.random() * FIGHT_CLASSES.length)]!, now);
    if (spot) for (const p of fight.who) Object.assign(p, spot);
    const live: Live = { fight, owners: [me.ownerId, NOBODY], stake: 0, practice: { level, master: new Sparring(fight, 1, level, now), free } };
    this.live.set(id, live);
    fight.arrive(1, now);
    if (this.doors.walking(me.ownerId)) fight.arrive(0, now);
  }

  /** The class of each one is told to its own human only; everybody else learns it from the duel, when it is used. */
  private whisper = (id: number, owners: [number, number]) => (side: Side, cls: FightClass) => {
    if (owners[side] !== NOBODY) this.doors.toOwner(owners[side], { type: 'fight_class', id, cls } satisfies FightClassNews);
  };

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
    const move = readMove(message), cls = move ? null : readPick(message);
    if (cls) {
      const at = this.of(ownerId);
      at?.live.fight.pick(at.side, cls, this.doors.now());
      return true;
    }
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
    for (const l of [...this.live.values()]) {
      const at = l.practice?.master.tick(now);
      if (at) this.doors.master(l.fight.island, l.fight.who[1].handle, at);
      this.pass(l, now);
    }
    for (const m of this.leaving.filter((x) => x.at <= now)) this.doors.master(m.island, m.handle, null);
    this.leaving = this.leaving.filter((x) => x.at > now);
  }
  private pass(l: Live, now: number) {
    l.fight.tick(now);
    if (l.fight.phase !== 'over' || !this.live.delete(l.fight.id)) return;
    const w = l.fight.end?.winner;
    if (l.practice) {
      this.leaving.push({ at: now + LINGER_MS, island: l.fight.island, handle: l.fight.who[1].handle });
      // Never begun, because the page went away before the first round: today's challenge is still there.
      if (l.fight.end?.how !== 'left' || w != null) this.doors.practiced(l.owners[0], l.practice.level, w === 0, l.practice.free);
      return;
    }
    if (l.pool != null) this.doors.settle(l.fight.id, l.pool, w ?? null);
    if (w != null) this.doors.won(l.owners[w], l.owners[w ? 0 : 1], l.fight.end?.how === 'left');
  }

  /** For a page that has just opened: the duels of its island. */
  current(island: number): FightMessage[] {
    return [...this.live.values()].filter((l) => l.fight.island === island).map((l) => ({ type: 'fight', f: this.seen(l, l.fight.view(this.doors.now())) }));
  }
  /** For a chat socket that has just opened: a challenge that is still waiting, and the bets it had made. */
  waiting(ownerId: number): unknown[] {
    const bets = [...this.live.values()].flatMap((l) => (l.crowd?.bets.has(ownerId) ? [{ type: 'fight_bet', id: l.fight.id, ...l.crowd.bets.get(ownerId)! } satisfies FightBetNews] : []));
    return [...bets, ...[...this.asks.values()].filter((a) => a.to.ownerId === ownerId).map((a) => ({ type: 'fight_ask', ask: this.view(a) }))];
  }
}
