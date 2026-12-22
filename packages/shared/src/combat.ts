import { landOf, treeSpots } from './ground.js';
import { RULES } from './rules.js';
import { type FightStyle } from './styles.js';
import { ISLAND_SOLIDS, STROLL_MOVE, type StrollStep } from './stroll.js';

/**
 * Blows between spirits on foot: who may strike and when, what lands, how far it throws. Shared by the duels (two, with
 * health and rounds) and by the king of the hill (any number, no health: only pushes). Pure, driven by the clock it is given.
 */

/** What a page asks for. `charge` starts holding, `strike` lets go; `guard` raises, `drop` lowers. */
export const FIGHT_MOVES = ['fast', 'charge', 'strike', 'guard', 'drop', 'special', 'dodge', 'leave'] as const;
export type FightMove = (typeof FIGHT_MOVES)[number];
export type Blow = 'fast' | 'third' | 'strike' | 'special';

/** `who` and `by` are places in the list of fighters. */
export type BlowEvent =
  | { k: 'move'; who: number; m: Exclude<FightMove, 'leave'>; /** Place in the chain of quick blows (0-2), or how full the charge was (0-1). */ n?: number }
  /** A blow reached `who`. `push` is x, z, up; `stun` how long the hands are not theirs. */
  | { k: 'hit'; who: number; by: number; blow: Blow; how: 'hit' | 'block' | 'parry' | 'dodge'; damage: number; push: [number, number, number]; stun: number }
  | { k: 'miss'; who: number; blow: Blow }
  /** The page of `who` stands where the server says from now on. */
  | { k: 'warp'; who: number; x: number; z: number };

export interface FighterInfo {
  handle: string;
  name: string;
  aura: string | null;
  /** What the moves look and sound like. */
  style: FightStyle;
}

/** A command from a walking page. Null when it is not one. */
export function readMove(message: unknown): FightMove | null {
  if (typeof message !== 'string' || message.length > 24) return null;
  const word = /^\{"f":"([a-z]+)"\}$/.exec(message)?.[1];
  return FIGHT_MOVES.find((m) => m === word) ?? null;
}

/** How far a push carries on the ground in this many milliseconds. */
export const pushReach = (speed: number, ms: number) => (speed * (1 - Math.exp((-RULES.fight.drag * ms) / 1000))) / RULES.fight.drag;

/** A spirit on foot as the server knows it. */
export interface Foot {
  x: number;
  y: number;
  z: number;
  /** Time of the last believed step. */
  seen: number;
  /** Until when faster steps are believed: a push or a slide. */
  swift: number;
}
/** Can the spirit really be there? Late steps come in bunches: the clock of the last believed one gives the room. */
export function believable(p: Foot, at: StrollStep, now: number, pace = 1): boolean {
  const top = now < p.swift ? 21 : RULES.stroll.speed * 1.2 * pace;
  return at[4] !== STROLL_MOVE.cloud && Math.hypot(at[0] / 100 - p.x, at[1] / 100 - p.z) <= (Math.min(1000, now - p.seen) / 1000) * top + 0.9;
}

export interface Fighter extends FighterInfo, Foot {
  hp: number;
  ki: number;
  /** Cannot start a move before this. */
  busy: number;
  stunned: number;
  guard: number | null;
  guardRest: number;
  charge: number | null;
  chain: number;
  chainAt: number;
  dodged: number;
  shove: { at: number; x: number; z: number; dx: number; dz: number; far: number; best: number } | null;
}
export const fighter = (i: FighterInfo, now: number): Fighter => ({ handle: i.handle, name: i.name, aura: i.aura, style: i.style, x: 0, y: 0, z: 0, seen: now, ki: 0, ...rested() });
/** Fresh for a new round: everything but the energy, that stays. */
export const rested = () => ({ hp: RULES.fight.hp as number, busy: 0, stunned: 0, guard: null, guardRest: 0, charge: null, chain: 0, chainAt: 0, dodged: -1e9, swift: 0, shove: null });

interface Pending {
  who: number;
  blow: Blow;
  at: number;
  power: number;
}
export interface CombatDoors {
  /** Blows count now. */
  on(): boolean;
  say(now: number, event: BlowEvent): void;
  /** Still in it. Whoever left the game, or was never in it, is not struck. Everybody, when not given. */
  plays?(who: number): boolean;
  /** Out of health (never asked when blows do not hurt). */
  ko?(who: number, by: number, now: number): void;
  /** A page that would not let its spirit be pushed: it ended over the edge. */
  fell(who: number, now: number): void;
}

/** Everything solid that stands on an island for good, for the server. */
export const rocksOf = (island: number) => [...ISLAND_SOLIDS, ...treeSpots(`isle-${island}`).map((t) => ({ x: t.x, z: t.z, r: 0.4 }))];

export class Combat {
  private pending: Pending[] = [];
  private readonly land: (x: number, z: number) => boolean;
  constructor(readonly who: readonly Fighter[], private readonly island: number, rings: number, private readonly doors: CombatDoors) {
    this.land = landOf(island, rings);
  }

  clear() {
    this.pending = [];
  }
  /** A believed step: how far a push has really carried. */
  moved(p: Fighter) {
    if (p.shove) p.shove.best = Math.max(p.shove.best, (p.x - p.shove.x) * p.shove.dx + (p.z - p.shove.z) * p.shove.dz);
  }

  /** What the player presses. Presses that cannot be done now are simply ignored. */
  press(who: number, move: Exclude<FightMove, 'leave'>, now: number): void {
    const f = RULES.fight;
    const p = this.who[who]!;
    // A press may come a moment early: the network is not even.
    const free = now >= p.stunned - 60 && now >= p.busy - 60;
    const moved = (n?: number) => this.doors.say(now, n === undefined ? { k: 'move', who, m: move } : { k: 'move', who, m: move, n });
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
      this.pending = this.pending.filter((b) => b.who !== who || b.blow === 'special');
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
      this.launch(who, p.chain === 2 ? 'third' : 'fast', now, 0);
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
      this.launch(who, 'strike', now, power);
      return moved(Math.max(0.01, Math.round(power * 100) / 100));
    }
    if (move === 'special') {
      if (p.ki < f.ki) return;
      p.ki = 0;
      p.guard = p.charge = null;
      this.launch(who, 'special', now, 1);
      return moved();
    }
  }

  private launch(who: number, blow: Blow, now: number, power: number) {
    const b = RULES.fight[blow];
    this.who[who]!.busy = now + b.busy;
    this.pending.push({ who, blow, at: now + b.windup, power });
  }

  /** Lets time pass: guards tire, blows land. */
  tick(now: number): void {
    const f = RULES.fight;
    for (let i = 0; i < this.who.length && this.doors.on(); i++) {
      const p = this.who[i]!;
      if (p.guard != null && now - p.guard > f.guard.maxMs) {
        p.guard = null;
        p.guardRest = now + f.guard.restMs;
        this.doors.say(now, { k: 'move', who: i, m: 'drop' });
      }
      this.checkShove(i, now);
    }
    for (let i; (i = this.pending.findIndex((b) => b.at <= now)) >= 0 && this.doors.on(); ) this.resolve(this.pending.splice(i, 1)[0]!, now);
  }

  private resolve({ who, blow, power }: Pending, now: number) {
    if (this.doors.plays?.(who) === false) return;
    const a = this.who[who]!;
    const b = RULES.fight[blow];
    const near = this.who
      .map((v, i) => ({ v, i, far: Math.hypot(v.x - a.x, v.z - a.z) }))
      .filter(({ v, i, far }) => i !== who && (this.doors.plays?.(i) ?? true) && far <= b.reach && (blow === 'special' || Math.abs(v.y - a.y) <= 1.7))
      .sort((x, y) => x.far - y.far);
    if (!near.length) return this.doors.say(now, { k: 'miss', who, blow });
    // Quick blows reach the nearest one; the big ones everybody around.
    for (const { i } of blow === 'fast' || blow === 'third' ? near.slice(0, 1) : near) {
      this.land1(who, i, blow, power, now);
      if (!this.doors.on()) return;
    }
  }

  private land1(who: number, side: number, blow: Blow, power: number, now: number) {
    const f = RULES.fight;
    const a = this.who[who]!, v = this.who[side]!;
    const b = f[blow];
    const dx = v.x - a.x, dz = v.z - a.z;
    const far = Math.hypot(dx, dz);
    const of = (n: number | readonly number[]) => (typeof n === 'number' ? n : n[0]! + (n[1]! - n[0]!) * power);
    const dir = far > 0.05 ? { x: dx / far, z: dz / far } : { x: 0, z: 1 };
    const hit = (how: 'hit' | 'block' | 'parry' | 'dodge', damage: number, push: number, lift: number, stun: number) => {
      const dealt = this.doors.ko ? Math.min(v.hp, damage) : damage;
      if (this.doors.ko) v.hp -= dealt;
      a.ki = Math.min(f.ki, a.ki + (blow === 'special' ? 0 : dealt * f.kiGive));
      v.ki = Math.min(f.ki, v.ki + dealt * f.kiTake + (how === 'parry' ? f.kiPerfect : 0));
      const round = (n: number) => Math.round(n * 100) / 100;
      if (push) {
        v.swift = now + stun + 900;
        v.shove = { at: now, x: v.x, z: v.z, dx: dir.x, dz: dir.z, far: pushReach(push, stun), best: 0 };
      }
      this.doors.say(now, { k: 'hit', who: side, by: who, blow, how, damage: Math.round(dealt), push: [round(dir.x * push), round(dir.z * push), lift], stun });
      if (v.hp <= 0) this.doors.ko?.(side, who, now);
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
  private checkShove(who: number, now: number) {
    const p = this.who[who]!;
    const s = p.shove;
    if (!s || now - s.at < 900) return;
    p.shove = null;
    if (s.far < 1.2 || s.best > s.far * 0.3) return;
    const solids = rocksOf(this.island);
    for (let d = 0; d <= s.far; d += 0.3) if (solids.some((o) => Math.hypot(o.x - s.x - s.dx * d, o.z - s.z - s.dz * d) < o.r + 0.6)) return;
    Object.assign(p, { x: s.x + s.dx * s.far, z: s.z + s.dz * s.far, y: 0, seen: now });
    if (!this.land(p.x, p.z)) return this.doors.fell(who, now);
    this.doors.say(now, { k: 'warp', who, x: Math.round(p.x * 100) / 100, z: Math.round(p.z * 100) / 100 });
  }
}
