import { landOf, treeSpots } from './ground.js';
import { RULES } from './rules.js';
import { ISLAND_SOLIDS, STROLL_MOVE, type StrollStep } from './stroll.js';

/**
 * A duel between two spirits walking on the island. The pages steer and send positions as in any walk; this machine,
 * which runs on the server, decides everything that counts: who may strike and when, what lands, damage, energy, who
 * fell off and who won. It knows nothing of sockets or clocks, so tests (and the next island games) can drive it.
 */

export type Side = 0 | 1;
export const other = (s: Side): Side => (s ? 0 : 1);

/** What a page asks for. `charge` starts holding, `strike` lets go; `guard` raises, `drop` lowers. */
export const FIGHT_MOVES = ['fast', 'charge', 'strike', 'guard', 'drop', 'special', 'dodge', 'leave'] as const;
export type FightMove = (typeof FIGHT_MOVES)[number];
export type Blow = 'fast' | 'third' | 'strike' | 'special';
export type RoundEnd = 'hp' | 'fall' | 'time' | 'left';

export type FightEvent =
  | { k: 'move'; who: Side; m: Exclude<FightMove, 'leave'>; /** Place in the chain of quick blows (0-2), or how full the charge was (0-1). */ n?: number }
  /** A blow reached `who`. `push` is x, z, up; `stun` how long the hands are not theirs. */
  | { k: 'hit'; who: Side; blow: Blow; how: 'hit' | 'block' | 'parry' | 'dodge'; damage: number; push: [number, number, number]; stun: number }
  | { k: 'miss'; who: Side; blow: Blow }
  /** The page of `who` stands where the server says from now on. */
  | { k: 'warp'; who: Side; x: number; z: number }
  | { k: 'end'; winner: Side | null; how: RoundEnd; /** Where the loser was. */ x: number; z: number };

export interface FighterInfo {
  handle: string;
  name: string;
  aura: string | null;
}

export interface FightView {
  id: number;
  who: [FighterInfo, FighterInfo];
  /** `wait`: one page is still coming. `pause`: between rounds. */
  phase: 'wait' | 'ready' | 'go' | 'pause' | 'over';
  round: number;
  /** Milliseconds left in this phase. */
  left: number;
  hp: [number, number];
  ki: [number, number];
  wins: [number, number];
  spots: [[number, number], [number, number]];
  end: { winner: Side | null; how: RoundEnd } | null;
}

export type FightMessage = { type: 'fight'; f: FightView; e?: FightEvent };

/** A command from a walking page. Null when it is not one. */
export function readMove(message: unknown): FightMove | null {
  if (typeof message !== 'string' || message.length > 24) return null;
  const word = /^\{"f":"([a-z]+)"\}$/.exec(message)?.[1];
  return FIGHT_MOVES.find((m) => m === word) ?? null;
}

/** How far a push carries on the ground in this many milliseconds. */
export const pushReach = (speed: number, ms: number) => (speed * (1 - Math.exp((-RULES.fight.drag * ms) / 1000))) / RULES.fight.drag;

interface Fighter extends FighterInfo {
  x: number;
  y: number;
  z: number;
  seen: number;
  hp: number;
  ki: number;
  wins: number;
  /** Cannot start a move before this. */
  busy: number;
  stunned: number;
  guard: number | null;
  guardRest: number;
  charge: number | null;
  chain: number;
  chainAt: number;
  dodged: number;
  /** Until when faster steps are believed: a push or a slide. */
  swift: number;
  /** Off the edge since. */
  off: number | null;
  here: boolean;
  gone: number;
  heard: number;
  shove: { at: number; x: number; z: number; dx: number; dz: number; far: number; best: number } | null;
}
interface Pending {
  who: Side;
  blow: Blow;
  at: number;
  power: number;
}

/** Two places five tiles apart, on free ground, as near as possible to where the two spirits are. */
export function fightSpots(island: number, rings: number, near: { x: number; z: number }): [[number, number], [number, number]] {
  const land = landOf(island, rings);
  const solids = [...ISLAND_SOLIDS, ...treeSpots(`isle-${island}`).map((t) => ({ x: t.x, z: t.z, r: 0.4 }))];
  const free = (x: number, z: number) => land(x * 1.09, z * 1.09) && solids.every((s) => Math.hypot(s.x - x, s.z - z) > s.r + 0.6);
  let best: [[number, number], [number, number]] = [[2.5, 8], [-2.5, 8]];
  let least = Infinity;
  for (const r of [4.6, 8, 13.8, 14.8, 15.6])
    for (let deg = 0; deg < 360; deg += 8) {
      const a = (deg * Math.PI) / 180;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      const side = [-Math.sin(a) * 2.5, Math.cos(a) * 2.5] as const;
      const far = Math.hypot(x - near.x, z - near.z);
      if (far >= least || ![-1, -0.5, 0, 0.5, 1].every((k) => free(x + side[0] * k, z + side[1] * k))) continue;
      least = far;
      const round = (n: number) => Math.round(n * 100) / 100;
      best = [[round(x + side[0]), round(z + side[1])], [round(x - side[0]), round(z - side[1])]];
    }
  return best;
}

export class Fight {
  phase: FightView['phase'] = 'wait';
  round = 1;
  until: number;
  end: FightView['end'] = null;
  readonly who: [Fighter, Fighter];
  private pending: Pending[] = [];
  private readonly land: (x: number, z: number) => boolean;
  private spots: FightView['spots'] = [[0, 0], [0, 0]];

  constructor(
    readonly id: number,
    readonly island: number,
    private readonly rings: number,
    a: FighterInfo,
    b: FighterInfo,
    now: number,
    private readonly tell: (view: FightView, event?: FightEvent) => void,
  ) {
    const fresh = (i: FighterInfo): Fighter => ({
      handle: i.handle, name: i.name, aura: i.aura, x: 0, y: 0, z: 0, seen: now, hp: RULES.fight.hp, ki: 0, wins: 0, busy: 0, stunned: 0, guard: null, guardRest: 0, charge: null,
      chain: 0, chainAt: 0, dodged: -1e9, swift: 0, off: null, here: false, gone: now, heard: now, shove: null,
    });
    this.who = [fresh(a), fresh(b)];
    this.land = landOf(island, rings);
    this.until = now + RULES.fight.joinMs;
  }

  view(now: number): FightView {
    const two = <T>(f: (p: Fighter) => T): [T, T] => [f(this.who[0]), f(this.who[1])];
    return {
      id: this.id,
      who: two(({ handle, name, aura }) => ({ handle, name, aura })),
      phase: this.phase,
      round: this.round,
      left: Math.max(0, this.until - now),
      hp: two((p) => Math.ceil(p.hp)),
      ki: two((p) => Math.floor(p.ki)),
      wins: two((p) => p.wins),
      spots: this.spots,
      end: this.end,
    };
  }
  private say(now: number, event?: FightEvent) {
    this.tell(this.view(now), event);
  }

  /** The page of this side opened its walking socket. */
  arrive(side: Side, now: number) {
    const p = this.who[side];
    p.here = true;
    p.heard = p.seen = now;
    if (this.phase === 'wait' && this.who.every((x) => x.here)) this.ready(now);
    else this.say(now);
  }
  /** Its socket closed: it has a few seconds to come back. */
  away(side: Side, now: number) {
    const p = this.who[side];
    p.here = false;
    p.gone = now;
  }

  private ready(now: number) {
    const f = RULES.fight;
    const [a, b] = this.who;
    // Rounds after the first start again from the same places.
    if (this.round === 1 && !this.spots[0][0] && !this.spots[0][1]) this.spots = fightSpots(this.island, this.rings, { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 });
    this.phase = 'ready';
    this.until = now + f.readyMs;
    this.end = null;
    this.pending = [];
    this.who.forEach((p, i) => {
      const [x, z] = this.spots[i]!;
      Object.assign(p, { x, z, y: 0, hp: f.hp, busy: 0, stunned: 0, guard: null, guardRest: 0, charge: null, chain: 0, dodged: -1e9, swift: 0, off: null, shove: null, seen: now });
    });
    this.say(now);
  }

  /** A position from the page. False when the spirit cannot be there: nobody is told. */
  step(side: Side, at: StrollStep, now: number): boolean {
    const p = this.who[side];
    p.heard = now;
    const x = at[0] / 100, z = at[1] / 100, y = at[2] / 100;
    if (this.phase === 'ready' && Math.hypot(x - p.x, z - p.z) > 1.5) return false;
    if (this.phase === 'go') {
      const top = now < p.swift ? 21 : RULES.stroll.speed * 1.2;
      // Late steps come in bunches: the clock of the last believed one gives the room.
      if (Math.hypot(x - p.x, z - p.z) > (Math.min(1000, now - p.seen) / 1000) * top + 0.9) return false;
      if (at[4] === STROLL_MOVE.cloud) return false;
    }
    Object.assign(p, { x, z, y, seen: now });
    if (this.phase !== 'go') return true;
    if (p.shove) p.shove.best = Math.max(p.shove.best, (x - p.shove.x) * p.shove.dx + (z - p.shove.z) * p.shove.dz);
    p.off = this.land(x, z) ? null : p.off ?? now;
    if (y < RULES.fight.fallen) this.finish(other(side), 'fall', now);
    return true;
  }

  /** What the player presses. Presses that cannot be done now are simply ignored. */
  act(side: Side, move: FightMove, now: number): void {
    if (move === 'leave') return this.leave(side, now);
    if (this.phase !== 'go') return;
    this.tick(now);
    if ((this.phase as string) !== 'go') return;
    const f = RULES.fight;
    const p = this.who[side];
    // A press may come a moment early: the network is not even.
    const free = now >= p.stunned - 60 && now >= p.busy - 60;
    const moved = (n?: number) => this.say(now, n === undefined ? { k: 'move', who: side, m: move } : { k: 'move', who: side, m: move, n });
    if (move === 'drop') {
      if (p.guard == null) return;
      p.guard = null;
      p.guardRest = now + 120;
      return moved();
    }
    if (move === 'dodge') {
      if (now < p.stunned - 60 || now - p.dodged < RULES.stroll.slide.cooldown * 1000 - 150) return;
      p.dodged = now;
      p.swift = Math.max(p.swift, now + 800);
      p.guard = p.charge = null;
      // Sliding away calls back a blow that has not landed yet.
      this.pending = this.pending.filter((b) => b.who !== side || b.blow === 'special');
      return moved();
    }
    if (!free) return;
    if (move === 'guard') {
      if (p.guard != null || now < p.guardRest) return;
      p.charge = null;
      p.guard = now;
      return moved();
    }
    if (move === 'fast') {
      p.guard = p.charge = null;
      p.chain = now - p.chainAt <= f.chainMs ? (p.chain + 1) % 3 : 0;
      p.chainAt = now;
      this.launch(side, p.chain === 2 ? 'third' : 'fast', now, 0);
      return moved(p.chain);
    }
    if (move === 'charge') {
      if (p.charge != null) return;
      p.guard = null;
      p.charge = now;
      return moved();
    }
    if (move === 'strike') {
      if (p.charge == null) return;
      const held = now - p.charge;
      p.charge = null;
      if (held < f.strike.holdMs - 80) return moved(0);
      const power = Math.min(1, Math.max(0, (held - f.strike.holdMs) / (f.strike.fullMs - f.strike.holdMs)));
      this.launch(side, 'strike', now, power);
      return moved(Math.max(0.01, Math.round(power * 100) / 100));
    }
    if (move === 'special') {
      if (p.ki < f.ki) return;
      p.ki = 0;
      p.guard = p.charge = null;
      this.launch(side, 'special', now, 1);
      return moved();
    }
  }

  private launch(who: Side, blow: Blow, now: number, power: number) {
    const b = RULES.fight[blow];
    this.who[who].busy = now + b.busy;
    this.pending.push({ who, blow, at: now + b.windup, power });
  }

  /** Lets time pass: blows land, rounds end. Called at every message and by a short timer. */
  tick(now: number): void {
    const f = RULES.fight;
    if (this.phase === 'over') return;
    if (this.phase !== 'wait' && !(this.phase === 'pause' && now >= this.until))
      for (const s of [0, 1] as const) {
        const p = this.who[s];
        if ((!p.here && now - p.gone > f.graceMs) || (p.here && now - p.heard > f.silenceMs + f.graceMs)) return this.leave(s, now);
      }
    if (this.phase === 'go') {
      for (const s of [0, 1] as const) {
        const p = this.who[s];
        if (p.off != null && now - p.off > f.airMs) return this.finish(other(s), 'fall', now);
        if (p.guard != null && now - p.guard > f.guard.maxMs) {
          p.guard = null;
          p.guardRest = now + f.guard.restMs;
          this.say(now, { k: 'move', who: s, m: 'drop' });
        }
        this.checkShove(s, now);
        if (this.phase !== 'go') return;
      }
      for (let i; (i = this.pending.findIndex((b) => b.at <= now)) >= 0 && this.phase === 'go'; ) this.resolve(this.pending.splice(i, 1)[0]!, now);
    }
    if (now < this.until) return;
    if (this.phase === 'wait') {
      // Someone never came: nobody wins.
      this.phase = 'over';
      this.end = { winner: null, how: 'left' };
      this.say(now, { k: 'end', winner: null, how: 'left', x: 0, z: 0 });
    } else if (this.phase === 'ready') {
      this.phase = 'go';
      this.until = now + f.roundMs;
      this.say(now);
    } else if (this.phase === 'go') {
      const [a, b] = this.who;
      this.finish(Math.ceil(a.hp) === Math.ceil(b.hp) ? null : a.hp > b.hp ? 0 : 1, 'time', now);
    } else if (this.phase === 'pause') {
      const [a, b] = this.who;
      if (Math.max(a.wins, b.wins) > f.rounds / 2 || this.round >= f.rounds) {
        this.phase = 'over';
        this.until = now;
        this.end = { winner: a.wins === b.wins ? null : a.wins > b.wins ? 0 : 1, how: this.end?.how ?? 'time' };
        this.say(now);
      } else {
        this.round++;
        this.ready(now);
      }
    }
  }

  private resolve({ who, blow, power }: Pending, now: number) {
    const f = RULES.fight;
    const a = this.who[who];
    const side = other(who);
    const v = this.who[side];
    const b = f[blow];
    const dx = v.x - a.x, dz = v.z - a.z;
    const far = Math.hypot(dx, dz);
    if (far > b.reach || (blow !== 'special' && Math.abs(v.y - a.y) > 1.7)) return this.say(now, { k: 'miss', who, blow });
    const of = (n: number | readonly number[]) => (typeof n === 'number' ? n : n[0]! + (n[1]! - n[0]!) * power);
    const dir = far > 0.05 ? { x: dx / far, z: dz / far } : { x: 0, z: 1 };
    const hit = (how: 'hit' | 'block' | 'parry' | 'dodge', damage: number, push: number, lift: number, stun: number) => {
      const dealt = Math.min(v.hp, damage);
      v.hp -= dealt;
      a.ki = Math.min(f.ki, a.ki + (blow === 'special' ? 0 : dealt * f.kiGive));
      v.ki = Math.min(f.ki, v.ki + dealt * f.kiTake + (how === 'parry' ? f.kiPerfect : 0));
      const round = (n: number) => Math.round(n * 100) / 100;
      if (push) {
        v.swift = now + stun + 900;
        v.shove = { at: now, x: v.x, z: v.z, dx: dir.x, dz: dir.z, far: pushReach(push, stun), best: 0 };
      }
      this.say(now, { k: 'hit', who: side, blow, how, damage: Math.round(dealt), push: [round(dir.x * push), round(dir.z * push), lift], stun });
      if (v.hp <= 0) this.finish(who, 'hp', now);
    };
    if (now - v.dodged < f.dodgeMs) return hit('dodge', 0, 0, 0, 0);
    if (v.guard != null) {
      if ((blow === 'fast' || blow === 'third') && now - v.guard <= f.guard.perfectMs) {
        a.stunned = now + f.guard.perfectStun;
        a.chainAt = 0;
        this.pending = this.pending.filter((p) => p.who !== who);
        return hit('parry', 0, 0, 0, f.guard.perfectStun);
      }
      const kind = blow === 'third' ? 'fast' : blow;
      const broken = kind !== 'fast';
      if (broken) {
        v.guard = null;
        v.guardRest = now + f.guard.restMs;
        v.stunned = now + f.guard.breakStun;
      }
      return hit('block', of(b.damage) * f.guard[kind], of(b.push) * f.guard.push, 0, broken ? f.guard.breakStun : 160);
    }
    // Whoever is struck drops what they were doing, except a special already on its way.
    const armoured = this.pending.some((p) => p.who === side && p.blow === 'special');
    if (!armoured) {
      v.stunned = now + b.stun;
      v.charge = null;
      v.chainAt = 0;
      this.pending = this.pending.filter((p) => p.who !== side);
    }
    hit('hit', of(b.damage), armoured ? 0 : of(b.push), armoured ? 0 : of(b.lift), armoured ? 0 : b.stun);
  }

  /** A page that does not let its spirit be pushed is not believed: the spirit goes where the blow sent it. */
  private checkShove(side: Side, now: number) {
    const p = this.who[side];
    const s = p.shove;
    if (!s || now - s.at < 900) return;
    p.shove = null;
    if (s.far < 1.2 || s.best > s.far * 0.3) return;
    const solids = [...ISLAND_SOLIDS, ...treeSpots(`isle-${this.island}`).map((t) => ({ x: t.x, z: t.z, r: 0.4 }))];
    for (let d = 0; d <= s.far; d += 0.3) if (solids.some((o) => Math.hypot(o.x - s.x - s.dx * d, o.z - s.z - s.dz * d) < o.r + 0.6)) return;
    Object.assign(p, { x: s.x + s.dx * s.far, z: s.z + s.dz * s.far, y: 0, seen: now });
    if (!this.land(p.x, p.z)) return this.finish(other(side), 'fall', now);
    this.say(now, { k: 'warp', who: side, x: Math.round(p.x * 100) / 100, z: Math.round(p.z * 100) / 100 });
  }

  private finish(winner: Side | null, how: RoundEnd, now: number) {
    if (this.phase !== 'go') return;
    const loser = this.who[winner == null ? 0 : other(winner)];
    if (winner != null) this.who[winner].wins++;
    if (how === 'fall') loser.hp = 0;
    this.phase = 'pause';
    this.pending = [];
    this.until = now + RULES.fight.pauseMs;
    this.end = { winner, how };
    for (const p of this.who) p.guard = p.charge = null;
    this.say(now, { k: 'end', winner, how, x: Math.round(loser.x * 100) / 100, z: Math.round(loser.z * 100) / 100 });
  }

  /** Gives up, or never came back. Before the first round starts nobody wins. */
  leave(side: Side, now: number): void {
    if (this.phase === 'over') return;
    const [a, b] = this.who;
    if (this.phase === 'pause' && (Math.max(a.wins, b.wins) > RULES.fight.rounds / 2 || this.round >= RULES.fight.rounds)) {
      // The duel was already decided: closing the page early changes nothing.
      this.until = now;
      return this.tick(now);
    }
    const winner = this.phase === 'wait' ? null : other(side);
    this.phase = 'over';
    this.until = now;
    this.end = { winner, how: 'left' };
    this.say(now, { k: 'end', winner, how: 'left', x: this.who[side].x, z: this.who[side].z });
  }
}

export interface FightRow {
  handle: string;
  name: string;
  wins: number;
  losses: number;
}
export interface FightBoard {
  board: FightRow[];
  me: FightRow | null;
  /** When this week's ranking closes. */
  endsAt: number;
  /** Players of the same island with the site open. */
  here: { handle: string; name: string; busy: boolean }[];
}
/** A challenge on its way to the other player's page. */
export interface FightAsk {
  id: number;
  from: { handle: string; name: string };
  to: { handle: string; name: string };
  island: number;
  left: number;
}
