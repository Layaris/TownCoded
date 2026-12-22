import { landOf, polar, treeSpots } from './ground.js';
import { RULES } from './rules.js';
import { type FightStyle } from './styles.js';
import { ISLAND_SOLIDS, STROLL_MOVE, type StrollStep } from './stroll.js';

/**
 * Blows between spirits on foot: who may strike and when, what lands, how far it throws. Shared by the duels (two, with
 * health and rounds) and by the king of the hill (any number, no health: only pushes). Pure, driven by the clock it is given.
 */

/**
 * What a page asks for. `charge` starts holding, `strike` lets go; `guard` raises, `drop` lowers. In the duels also: `aura`
 * lights up and fills the energy, `relax` puts it out; `bolt` is a small shot, `gather` starts holding the big one, `blast` lets it go.
 */
export const FIGHT_MOVES = ['fast', 'charge', 'strike', 'guard', 'drop', 'special', 'dodge', 'aura', 'relax', 'bolt', 'gather', 'blast', 'leave'] as const;
export type FightMove = (typeof FIGHT_MOVES)[number];
export type Shot = 'bolt' | 'blast';
export type Blow = 'fast' | 'third' | 'strike' | 'special' | Shot;
/** Blows that open a raised guard. */
export const heavy = (b: Blow) => b === 'strike' || b === 'special' || b === 'blast';

/** `who` and `by` are places in the list of fighters. */
export type BlowEvent =
  | { k: 'move'; who: number; m: Exclude<FightMove, 'leave'>; /** Place in the chain of quick blows (0-2), or how full the charge was (0-1). */ n?: number; /** A quick blow from afar: it runs up first. */ rush?: true }
  /** A blow reached `who`. `push` is x, z, up; `stun` how long the hands are not theirs. */
  | { k: 'hit'; who: number; by: number; blow: Blow; how: 'hit' | 'block' | 'parry' | 'dodge'; damage: number; push: [number, number, number]; stun: number; /** The shot that did it. */ shot?: number }
  | { k: 'miss'; who: number; blow: Blow }
  /** A shot in the air, from here and that way. The same `id` again: a perfect guard has sent it back. */
  | { k: 'shot'; id: number; who: number; blow: Shot; x: number; z: number; dx: number; dz: number; speed: number }
  /** It ended without touching anybody: too far, against something, or against another one. */
  | { k: 'gone'; id: number; who: number; blow: Shot; x: number; z: number; how: 'far' | 'wall' | 'clash' }
  /** The energy of who keeps the aura lit. */
  | { k: 'glow'; who: number; n: number }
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
  /** The aura is lit since, and until when its energy has been counted. */
  lit: number | null;
  litAt: number;
  /** Where: walking away puts it out. */
  litX: number;
  litZ: number;
  told: number;
  /** Holding the big shot since. */
  gather: number | null;
  chain: number;
  chainAt: number;
  dodged: number;
  shove: { at: number; x: number; z: number; dx: number; dz: number; far: number; best: number } | null;
}
export const fighter = (i: FighterInfo, now: number): Fighter => ({ handle: i.handle, name: i.name, aura: i.aura, style: i.style, x: 0, y: 0, z: 0, seen: now, ki: 0, ...rested() });
/** Fresh for a new round: everything but the energy, that stays. */
export const rested = () => ({ hp: RULES.fight.hp as number, busy: 0, stunned: 0, guard: null, guardRest: 0, charge: null, lit: null, litAt: 0, litX: 0, litZ: 0, told: 0, gather: null, chain: 0, chainAt: 0, dodged: -1e9, swift: 0, shove: null });

interface Pending {
  who: number;
  blow: Blow;
  at: number;
  power: number;
  /** Tiles more than the rules say: it runs up. */
  more: number;
}
interface Flying {
  id: number;
  who: number;
  blow: Shot;
  x: number;
  z: number;
  dx: number;
  dz: number;
  speed: number;
  left: number;
  at: number;
  /** Who slid past it. */
  past: Set<number>;
}
export interface CombatDoors {
  /** Blows count now. */
  on(): boolean;
  say(now: number, event: BlowEvent): void;
  /** Auras and shots: the duels only. */
  ranged?: boolean;
  /** Plots with a home on them: shots stop there. */
  homes?: readonly number[];
  /** Still in it. Whoever left the game, or was never in it, is not struck. Everybody, when not given. */
  plays?(who: number): boolean;
  /** Out of health (never asked when blows do not hurt). */
  ko?(who: number, by: number, now: number): void;
  /** A page that would not let its spirit be pushed: it ended over the edge. */
  fell(who: number, now: number): void;
  /** Somewhere else than on an island: its floor, and what stops shots and pushes. */
  place?: { land(x: number, z: number): boolean; walls: readonly { x: number; z: number; r: number }[] };
  /** May one strike the other? Everybody strikes everybody, when not given. */
  foe?(who: number, other: number): boolean;
  /** Can this blow get there (someone in the air)? */
  reach?(who: number, other: number, blow: Blow): boolean;
  /** What a blow that landed really does: the damage, and whether it was stopped by armour. */
  weigh?(who: number, by: number, blow: Blow, damage: number, now: number): { damage: number; stopped?: boolean; /** Another push than the one of the rules. */ push?: number };
}
/** The numbers of a blow that is not in the rules of the duels. */
export interface Harm {
  damage: number;
  push: number;
  lift: number;
  stun: number;
  /** Opens a raised guard. */
  heavy?: boolean;
  /** Where it comes from, when it is not from who strikes. */
  from?: { x: number; z: number };
  /** Which way it throws. */
  dir?: { x: number; z: number };
}

const cent = (n: number) => Math.round(n * 100) / 100;
/** How many tiles more a quick blow reaches when it starts from a little too far. */
export const runsUp = (far: number, blow: 'fast' | 'third'): number => (far > RULES.fight[blow].reach - 0.2 && far <= RULES.fight[blow].reach + RULES.fight.lunge.far ? RULES.fight.lunge.far : 0);
/** The way of a shot, bent by at most `most` radians towards someone still in front of it. Pages draw it with the same sum. */
export function bend(s: { x: number; z: number; dx: number; dz: number }, to: { x: number; z: number }, most: number): [number, number] {
  const x = to.x - s.x, z = to.z - s.z;
  const far = Math.hypot(x, z);
  if (far < 0.05 || x * s.dx + z * s.dz < far * 0.25) return [s.dx, s.dz];
  const off = Math.atan2(s.dz * x - s.dx * z, s.dx * x + s.dz * z);
  const a = Math.atan2(s.dx, s.dz) + Math.max(-most, Math.min(most, off));
  return [Math.sin(a), Math.cos(a)];
}

/** Everything solid that stands on an island for good, for the server. */
export const rocksOf = (island: number) => [...ISLAND_SOLIDS, ...treeSpots(`isle-${island}`).map((t) => ({ x: t.x, z: t.z, r: 0.4 }))];

/** What stops a shot: the tall things of the island and the homes really built (`homes` are their plots). An empty plot stops nobody's. */
export const wallsOf = (island: number, homes: readonly number[]) => [
  { x: 0, z: 0, r: 1.1 }, // the great tree
  { x: 4.8, z: -2.4, r: 0.8 }, // well
  { x: -4.6, z: 2.6, r: 0.7 }, // notice board
  ...treeSpots(`isle-${island}`).map((t) => ({ x: t.x, z: t.z, r: 0.32 })),
  ...homes.filter((i) => i < RULES.plotsPerIsland).map((i) => ({ ...polar((i * 360) / RULES.plotsPerIsland + 15, 12.5), r: 1.5 })),
];

export class Combat {
  private pending: Pending[] = [];
  private shots: Flying[] = [];
  private serial = 0;
  private readonly walls: { x: number; z: number; r: number }[];
  private readonly land: (x: number, z: number) => boolean;
  constructor(readonly who: readonly Fighter[], private readonly island: number, rings: number, private readonly doors: CombatDoors) {
    this.land = doors.place?.land ?? landOf(island, rings);
    this.walls = doors.place ? [...doors.place.walls] : wallsOf(island, doors.homes ?? []);
  }

  clear() {
    this.pending = [];
    this.shots = [];
  }
  private foe(who: number, i: number) {
    return i !== who && this.doors.plays?.(i) !== false && (this.doors.foe?.(who, i) ?? true);
  }
  /** Forgets what this one was about to do. */
  calm(who: number, now: number) {
    this.free(this.who[who]!, now);
    this.pending = this.pending.filter((b) => b.who !== who);
  }
  /** A believed step: how far a push has really carried, and an aura burns only standing still. */
  moved(p: Fighter, now: number) {
    if (p.lit != null && Math.hypot(p.x - p.litX, p.z - p.litZ) > RULES.fight.aura.stray) this.press(this.who.indexOf(p), 'relax', now);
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
      this.free(p, now);
      // Sliding away calls back a blow that has not landed yet.
      this.pending = this.pending.filter((b) => b.who !== who || b.blow === 'special');
      return moved();
    }
    if (move === 'relax') {
      if (p.lit == null && p.gather == null) return;
      this.free(p, now);
      return moved();
    }
    if (!free) return;
    if (move === 'guard') {
      if (p.guard != null || now < p.guardRest) return;
      this.free(p, now);
      p.guard = now;
      return moved();
    }
    if (move === 'fast') {
      this.free(p, now);
      p.chain = now - p.chainAt <= f.chainMs ? (p.chain + 1) % 3 : 0;
      p.chainAt = now;
      const blow = p.chain === 2 ? 'third' : 'fast';
      const rush = runsUp(this.nearest(who), blow);
      if (rush) p.swift = Math.max(p.swift, now + 450);
      this.launch(who, blow, now, 0, rush);
      return this.doors.say(now, { k: 'move', who, m: move, n: p.chain, ...(rush ? { rush: true as const } : {}) });
    }
    if (move === 'charge') {
      if (p.charge != null) return;
      this.free(p, now);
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
      this.free(p, now);
      p.ki = 0;
      this.launch(who, 'special', now, 1);
      return moved();
    }
    if (!this.doors.ranged) return;
    if (move === 'aura') {
      if (p.lit != null) return;
      this.free(p, now);
      p.lit = p.told = now;
      p.litAt = now + f.aura.startMs;
      [p.litX, p.litZ] = [p.x, p.z];
      return moved();
    }
    if (move === 'gather') {
      if (p.gather != null || p.ki < f.blast.ki) return;
      this.free(p, now);
      p.gather = now;
      return moved();
    }
    if (move === 'blast' && (p.gather == null || p.ki < f.blast.ki)) return;
    // Let go too early: a small one.
    const shot = move === 'blast' && now - p.gather! >= f.blast.holdMs - 80 ? 'blast' : 'bolt';
    this.free(p, now);
    if (p.ki < f[shot].ki) return;
    p.ki -= f[shot].ki;
    this.launch(who, shot, now, 1);
    this.doors.say(now, { k: 'move', who, m: shot });
  }

  /** Empty hands: whatever was being held is let go. The energy gathered so far stays. */
  private free(p: Fighter, now: number) {
    this.fill(p, now);
    p.guard = p.charge = p.lit = p.gather = null;
  }
  private fill(p: Fighter, now: number) {
    if (p.lit == null || now <= p.litAt) return;
    p.ki = Math.min(RULES.fight.ki, p.ki + ((now - p.litAt) / 1000) * RULES.fight.aura.perSecond);
    p.litAt = now;
  }
  private nearest(who: number): number {
    const a = this.who[who]!;
    return Math.min(...this.who.map((v, i) => (!this.foe(who, i) || this.doors.reach?.(who, i, 'fast') === false ? Infinity : Math.hypot(v.x - a.x, v.z - a.z))));
  }

  private launch(who: number, blow: Blow, now: number, power: number, more = 0) {
    const b = RULES.fight[blow];
    this.who[who]!.busy = now + b.busy;
    this.pending.push({ who, blow, at: now + b.windup + (more ? RULES.fight.lunge.windup : 0), power, more });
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
      if (p.lit != null && now - p.told >= f.aura.tellMs) {
        p.told = now;
        this.fill(p, now);
        this.doors.say(now, { k: 'glow', who: i, n: Math.floor(p.ki) });
      }
      this.checkShove(i, now);
    }
    this.fly(now);
    for (let i; (i = this.pending.findIndex((b) => b.at <= now)) >= 0 && this.doors.on(); ) this.resolve(this.pending.splice(i, 1)[0]!, now);
  }

  /** A shot leaves the hand, straight at the nearest one. */
  private throwShot(who: number, blow: Shot, now: number) {
    const a = this.who[who]!, b = RULES.fight[blow];
    const to = this.who.filter((_, i) => this.foe(who, i)).sort((x, y) => Math.hypot(x.x - a.x, x.z - a.z) - Math.hypot(y.x - a.x, y.z - a.z))[0];
    if (!to) return;
    this.shoot(who, blow, to, now);
  }
  /** A shot towards a point. */
  shoot(who: number, blow: Shot, to: { x: number; z: number }, now: number, pace = 1) {
    const a = this.who[who]!, b = RULES.fight[blow];
    const far = Math.hypot(to.x - a.x, to.z - a.z);
    const [dx, dz] = far > 0.05 ? [(to.x - a.x) / far, (to.z - a.z) / far] : [0, 1];
    const s: Flying = { id: ++this.serial, who, blow, x: a.x + dx * 0.5, z: a.z + dz * 0.5, dx, dz, speed: b.speed * pace, left: b.reach, at: now, past: new Set() };
    this.shots.push(s);
    this.sayShot(s, now);
  }
  private sayShot(s: Flying, now: number) {
    this.doors.say(now, { k: 'shot', id: s.id, who: s.who, blow: s.blow, x: cent(s.x), z: cent(s.z), dx: cent(s.dx), dz: cent(s.dz), speed: s.speed });
  }
  private drop(s: Flying, how: 'far' | 'wall' | 'clash', now: number) {
    this.shots = this.shots.filter((o) => o !== s);
    this.doors.say(now, { k: 'gone', id: s.id, who: s.who, blow: s.blow, x: cent(s.x), z: cent(s.z), how });
  }
  /** Everything in the air moves on, a small step at a time. */
  private fly(now: number) {
    const f = RULES.fight;
    for (const s of [...this.shots]) {
      let time = Math.min(0.3, Math.max(0, (now - s.at) / 1000));
      s.at = now;
      while (time > 0 && this.doors.on() && this.shots.includes(s)) {
        const dt = Math.min(time, 0.02);
        time -= dt;
        const b = f[s.blow];
        const v = this.who.map((p, i) => ({ p, i, far: Math.hypot(p.x - s.x, p.z - s.z) })).filter(({ i }) => this.foe(s.who, i)).sort((x, y) => x.far - y.far)[0];
        if (v) [s.dx, s.dz] = bend(s, v.p, b.turn * dt);
        s.x += s.dx * s.speed * dt;
        s.z += s.dz * s.speed * dt;
        s.left -= s.speed * dt;
        if (s.left <= 0) this.drop(s, 'far', now);
        else if (this.walls.some((o) => Math.hypot(o.x - s.x, o.z - s.z) < o.r)) this.drop(s, 'wall', now);
        else if (!this.clash(s, now) && v && !s.past.has(v.i) && Math.hypot(v.p.x - s.x, v.p.z - s.z) <= b.size && v.p.y < b.top && v.p.y > -1) this.arrive(s, v.i, now);
      }
    }
  }
  /** Two shots of different hands meet: the big one goes on, equals burst together. */
  private clash(s: Flying, now: number): boolean {
    const o = this.shots.find((x) => this.foe(s.who, x.who) && Math.hypot(x.x - s.x, x.z - s.z) < (RULES.fight[x.blow].size + RULES.fight[s.blow].size) * 0.6);
    if (!o) return false;
    if (o.blow === s.blow || s.blow === 'blast') this.drop(o, 'clash', now);
    if (o.blow === s.blow || o.blow === 'blast') this.drop(s, 'clash', now);
    return !this.shots.includes(s);
  }
  private arrive(s: Flying, who: number, now: number) {
    const f = RULES.fight;
    const v = this.who[who]!;
    if (now - v.dodged < f.dodgeMs) s.past.add(who);
    else if (v.guard != null && now - v.guard <= f.guard.perfectMs) {
      // Sent back to who threw it.
      this.land1(s.who, who, s.blow, 1, now, s);
      Object.assign(s, { who, dx: -s.dx, dz: -s.dz, speed: s.speed * f.backSpeed, left: f[s.blow].reach, past: new Set() });
      return this.sayShot(s, now);
    } else this.shots = this.shots.filter((o) => o !== s);
    this.land1(s.who, who, s.blow, 1, now, s);
  }

  private resolve({ who, blow, power, more }: Pending, now: number) {
    if (this.doors.plays?.(who) === false) return;
    if (blow === 'bolt' || blow === 'blast') return this.throwShot(who, blow, now);
    const a = this.who[who]!;
    const b = RULES.fight[blow];
    const near = this.who
      .map((v, i) => ({ v, i, far: Math.hypot(v.x - a.x, v.z - a.z) }))
      .filter(({ v, i, far }) => this.foe(who, i) && (this.doors.reach?.(who, i, blow) ?? true) && far <= b.reach + more && (blow === 'special' || Math.abs(v.y - a.y) <= 1.7))
      .sort((x, y) => x.far - y.far);
    if (!near.length) return this.doors.say(now, { k: 'miss', who, blow });
    // Quick blows reach the nearest one; the big ones everybody around.
    for (const { i } of blow === 'fast' || blow === 'third' ? near.slice(0, 1) : near) {
      // The blow before may have taken this one away too.
      if (this.doors.plays?.(i) === false) continue;
      this.land1(who, i, blow, power, now);
      if (!this.doors.on()) return;
    }
  }

  /** A blow with numbers of its own: what lives in the pagoda does not fight like a spirit. Returns how it went. */
  harm(who: number, side: number, b: Harm, now: number, blow: Blow = b.heavy ? 'strike' : 'fast'): 'hit' | 'block' | 'parry' | 'dodge' {
    return this.land1(who, side, blow, 1, now, undefined, b);
  }

  private land1(who: number, side: number, blow: Blow, power: number, now: number, shot?: Flying, own?: Harm): 'hit' | 'block' | 'parry' | 'dodge' {
    const f = RULES.fight;
    const a = this.who[who]!, v = this.who[side]!;
    const b: Pick<Harm, 'damage' | 'push' | 'lift' | 'stun'> | (typeof f)[Blow] = own ?? f[blow];
    const from = own?.from ?? a;
    const dx = v.x - from.x, dz = v.z - from.z;
    const far = Math.hypot(dx, dz);
    const of = (n: number | readonly number[]) => (typeof n === 'number' ? n : n[0]! + (n[1]! - n[0]!) * power);
    const dir = own?.dir ? own.dir : shot ? { x: shot.dx, z: shot.dz } : far > 0.05 ? { x: dx / far, z: dz / far } : { x: 0, z: 1 };
    const hit = (how: 'hit' | 'block' | 'parry' | 'dodge', damage: number, push: number, lift: number, stun: number) => {
      const w = how === 'hit' ? this.doors.weigh?.(side, who, blow, damage, now) : undefined;
      if (w) [damage, push] = [w.damage, w.push ?? push];
      if (w?.stopped) [how, push, lift, stun] = ['block', 0, 0, 0];
      const dealt = this.doors.ko ? Math.min(v.hp, damage) : damage;
      if (this.doors.ko) v.hp -= dealt;
      a.ki = Math.min(f.ki, a.ki + (blow === 'special' || shot ? 0 : dealt * f.kiGive));
      v.ki = Math.min(f.ki, v.ki + dealt * f.kiTake + (how === 'parry' ? f.kiPerfect : 0));
      const round = (n: number) => Math.round(n * 100) / 100;
      if (push) {
        v.swift = now + stun + 900;
        v.shove = { at: now, x: v.x, z: v.z, dx: dir.x, dz: dir.z, far: pushReach(push, stun), best: 0 };
      }
      this.doors.say(now, { k: 'hit', who: side, by: who, blow, how, damage: Math.round(dealt), push: [round(dir.x * push), round(dir.z * push), lift], stun, ...(shot ? { shot: shot.id } : {}) });
      if (v.hp <= 0) this.doors.ko?.(side, who, now);
      return how;
    };
    if (now - v.dodged < f.dodgeMs) return hit('dodge', 0, 0, 0, 0);
    if (v.guard != null) {
      if (shot && now - v.guard <= f.guard.perfectMs) return hit('parry', 0, 0, 0, 0);
      if ((blow === 'fast' || blow === 'third') && now - v.guard <= f.guard.perfectMs) {
        a.stunned = now + f.guard.perfectStun;
        a.chainAt = 0;
        this.free(a, now);
        this.pending = this.pending.filter((p) => p.who !== who);
        return hit('parry', 0, 0, 0, f.guard.perfectStun);
      }
      if (own && now - v.guard <= f.guard.perfectMs) return hit('parry', 0, 0, 0, 0);
      const kind = blow === 'third' ? 'fast' : blow;
      const broken = heavy(kind);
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
      this.free(v, now);
      v.chainAt = 0;
      this.pending = this.pending.filter((p) => p.who !== side);
    }
    // A blow that lands lets the next one follow.
    if (!shot && blow !== 'special') a.busy = Math.min(a.busy, now + f.flowMs);
    return hit('hit', of(b.damage), armoured ? 0 : of(b.push), armoured ? 0 : of(b.lift), armoured ? 0 : b.stun);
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
