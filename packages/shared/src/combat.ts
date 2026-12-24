import { CLASS_SKILLS, bodyOf, type FightClass, type SkillId } from './classes.js';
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
 * With a class: `skill` and `art`, its two abilities.
 */
export const FIGHT_MOVES = ['fast', 'charge', 'strike', 'guard', 'drop', 'special', 'dodge', 'aura', 'relax', 'bolt', 'gather', 'blast', 'skill', 'art', 'leave'] as const;
export type FightMove = (typeof FIGHT_MOVES)[number];
export type Shot = 'bolt' | 'blast' | 'paper';
export type Blow = 'fast' | 'third' | 'strike' | 'special' | Shot | 'slash' | 'mirror' | 'seal' | 'quake' | 'bell';
/** What an ability leaves on the ground. */
export type ZoneKind = 'smoke' | 'seal' | 'circle';
/** Blows that open a raised guard. */
export const heavy = (b: Blow) => b === 'strike' || b === 'special' || b === 'blast';

/** `who` and `by` are places in the list of fighters. */
export type BlowEvent =
  | { k: 'move'; who: number; m: Exclude<FightMove, 'leave' | 'skill' | 'art'>; /** Place in the chain of quick blows (0-2), how full the charge was (0-1), or in how many seconds the special lands. */ n?: number; /** A quick blow from afar: it runs up first. */ rush?: true }
  /** A blow reached `who`. `push` is x, z, up; `stun` how long the hands are not theirs. */
  | { k: 'hit'; who: number; by: number; blow: Blow; how: 'hit' | 'block' | 'parry' | 'dodge'; damage: number; push: [number, number, number]; stun: number; /** The shot that did it. */ shot?: number; /** The shot goes on: it can reach others behind. */ on?: true; /** One blow too many in a row: it no longer holds who takes it. */ breath?: true }
  | { k: 'miss'; who: number; blow: Blow }
  /** A shot in the air, from here and that way. The same `id` again: a perfect guard has sent it back. */
  | { k: 'shot'; id: number; who: number; blow: Shot; x: number; z: number; dx: number; dz: number; speed: number }
  /** It ended without touching anybody: too far, against something, or against another one. */
  | { k: 'gone'; id: number; who: number; blow: Shot; x: number; z: number; how: 'far' | 'wall' | 'clash' }
  /** The energy of who keeps the aura lit. */
  | { k: 'glow'; who: number; n: number }
  /** An ability begins. */
  | { k: 'skill'; who: number; s: SkillId }
  /** An ability has taken `who` there, in `ms`: its page follows. */
  | { k: 'leap'; who: number; s: SkillId; x: number; z: number; ms: number }
  /** Something stays on the ground for `ms`; then it is over, or it was sprung before its time. */
  | { k: 'zone'; id: number; who: number; what: ZoneKind; x: number; z: number; ms: number }
  | { k: 'unzone'; id: number; sprung: boolean }
  /** Health given back. */
  | { k: 'mend'; who: number; n: number }
  /** The page of `who` stands where the server says from now on. */
  | { k: 'warp'; who: number; x: number; z: number };

export interface FighterInfo {
  handle: string;
  name: string;
  aura: string | null;
  /** What the moves look and sound like. */
  style: FightStyle;
  /** The special made by the player (`moves.ts`); without it the aura decides. Looks and sounds only. */
  move?: string;
  /** Only once it is no longer a secret. */
  cls?: FightClass;
}

/** Milliseconds before a special started this far away lands. */
export const specialMs = (far: number): number => {
  const { windup, near, reach, speed } = RULES.fight.special;
  return Math.round(windup + (Math.max(0, Math.min(far, reach) - near) / speed) * 1000);
};
/** Hands busy with this blow can already go up in a guard after so long. The heavy ones must be finished. */
export const coverAfter = (blow: Blow): number => (heavy(blow) ? RULES.fight[blow].busy : RULES.fight[blow].windup + RULES.fight.coverMs);

/** A command from a walking page. Null when it is not one. */
export function readMove(message: unknown): FightMove | null {
  if (typeof message !== 'string' || message.length > 24) return null;
  const word = /^\{"f":"([a-z]+)"\}$/.exec(message)?.[1];
  return FIGHT_MOVES.find((m) => m === word) ?? null;
}

/** How far a push carries on the ground in this many milliseconds. */
export const pushReach = (speed: number, ms: number) => (speed * (1 - Math.exp((-RULES.fight.drag * ms) / 1000))) / RULES.fight.drag;

/** How long the feet slide on when control comes back at this speed: a tap leaves nothing, a throw all of it. */
export const skidOf = (v: { vx: number; vz: number }) => Math.min(RULES.fight.skidMs, Math.hypot(v.vx, v.vz) * 45);
/** How the feet hold right after a push, `left` ms before they hold again as always: from sliding to firm. */
export const gripAfter = (left: number, firm: number) => firm * (1 - 0.86 * Math.min(1, Math.max(0, left / RULES.fight.skidMs)));
/** Thrown against something solid: bounces off it. `x`, `z` point out of the obstacle. Returns how hard it struck, 0 for a graze. */
export function rebound(v: { vx: number; vz: number }, x: number, z: number): number {
  const into = -(v.vx * x + v.vz * z);
  if (into < 3) return 0;
  v.vx = (v.vx + x * into) * 0.8 + x * into * RULES.fight.bounce;
  v.vz = (v.vz + z * into) * 0.8 + z * into * RULES.fight.bounce;
  return into;
}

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
  /** Lives on the server, like the masters: it sees the others where they are, not a moment late. */
  sharp?: true;
  hp: number;
  ki: number;
  /** The class, and if the others know it. */
  own: FightClass | null;
  shown: boolean;
  /** When each of the two abilities can be used again. */
  rests: [number, number];
  /** Until when: the next blow goes back, nothing pushes, a quick blow opens a guard. */
  mirror: number;
  stone: number;
  ambush: number;
  /** An ability took it there: steps from where it was before are old. */
  led: { x: number; z: number; until: number } | null;
  /** Cannot start a move before this. */
  busy: number;
  /** Before this not even the guard goes up. */
  cover: number;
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
  /** Blows taken in a row, and until when the next one still belongs to them. */
  run: number;
  runTo: number;
  /** The guard now up can be a perfect one. */
  sure: boolean;
  /** A press that came a little before the hands were free. */
  early: { move: Exclude<FightMove, 'leave'>; until: number } | null;
  dodged: number;
  shove: { at: number; x: number; z: number; dx: number; dz: number; far: number; best: number } | null;
}
export const fighter = (i: FighterInfo, now: number): Fighter => ({ handle: i.handle, name: i.name, aura: i.aura, style: i.style, ...(i.move ? { move: i.move } : {}), x: 0, y: 0, z: 0, seen: now, ki: 0, own: null, shown: !!i.cls, ...rested() });
/** Fresh for a new round: everything but the energy, that stays. */
export const rested = () => ({ hp: RULES.fight.hp as number, busy: 0, cover: 0, stunned: 0, guard: null, guardRest: 0, charge: null, lit: null, litAt: 0, litX: 0, litZ: 0, told: 0, gather: null, chain: 0, chainAt: 0, run: 0, runTo: 0, sure: true, early: null, dodged: -1e9, swift: 0, shove: null, rests: [0, 0] as [number, number], mirror: 0, stone: 0, ambush: 0, led: null });

interface Pending {
  who: number;
  blow: Blow;
  at: number;
  power: number;
  /** Tiles more than the rules say: it runs up. */
  more: number;
}
/** An ability on its way. */
interface Casting {
  who: number;
  skill: SkillId;
  at: number;
}
interface Zone {
  id: number;
  who: number;
  kind: ZoneKind;
  x: number;
  z: number;
  from: number;
  until: number;
  told: number;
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
  /** Who it has already struck, when it goes on. */
  struck?: Set<number>;
}
export interface CombatDoors {
  /** Blows count now. */
  on(): boolean;
  say(now: number, event: BlowEvent): void;
  /** Auras and shots: the duels only. */
  ranged?: boolean;
  /** Whoever is struck again and again gets a moment to answer (`RULES.fight.breath`): the duels only. */
  breath?: boolean;
  /** A press a little too early waits for the hands to be free (`RULES.fight.earlyMs`): the duels and the pagoda. */
  early?: boolean;
  /** Share of the usual energy that a lit aura gives. */
  glow?(who: number): number;
  /** Plots with a home on them: shots stop there. */
  homes?: readonly number[];
  /** Still in it. Whoever left the game, or was never in it, is not struck. Everybody, when not given. */
  plays?(who: number): boolean;
  /** On the same side: they never strike each other, and their circles heal both. Nobody, when not given. */
  friends?(a: number, b: number): boolean;
  /** Out of health (never asked when blows do not hurt). */
  ko?(who: number, by: number, now: number): void;
  /** A page that would not let its spirit be pushed: it ended over the edge. */
  fell(who: number, now: number): void;
  /** Somewhere else than on an island: its floor, and what stops shots and pushes. */
  place?: { land(x: number, z: number): boolean; walls: readonly { x: number; z: number; r: number }[] };
  /** The most health this one can have: that of the duels, when not given. */
  most?(who: number): number;
  /** Can this blow get there (someone in the air)? */
  reach?(who: number, other: number, blow: Blow): boolean;
  /**
   * Quick blows, shots and seals of `who` take more than one: is `other` struck too, when it is not the nearest?
   * Nobody, when not given: in the duels and on the hill they stop at the first.
   */
  many?(who: number, other: number): boolean;
  /** A small shot of `who` that struck `other` goes on behind it. */
  pierces?(who: number, other: number): boolean;
  /** How far a big shot bursts from where it lands, for the others of `many`. */
  burst?: number;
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
  private casts: Casting[] = [];
  private zones: Zone[] = [];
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
    this.casts = [];
    this.zones = [];
  }
  /** The guard went up just in time. */
  private perfect = (v: Fighter, now: number) => v.guard != null && v.sure && now - v.guard <= RULES.fight.guard.perfectMs;
  private foe(who: number, i: number) {
    return i !== who && this.doors.plays?.(i) !== false && !this.doors.friends?.(who, i);
  }
  /** Forgets what this one was about to do. */
  calm(who: number, now: number) {
    this.free(this.who[who]!, now);
    this.pending = this.pending.filter((b) => b.who !== who);
    this.casts = this.casts.filter((c) => c.who !== who);
    this.who[who]!.mirror = 0;
    this.who[who]!.early = null;
  }
  /** The last few steps of each one, the newest at the end. */
  private readonly trails = new Map<Fighter, { x: number; z: number; at: number }[]>();
  /**
   * How far the other one is for a blow given with the hands. Who strikes sees it where it was a moment ago, because its steps
   * take time to get there: if a fist reached it `lagMs` ago it counts, or blows seen landing would go through the air. Not
   * when it was sent somewhere else in the meantime, by a push or by an ability.
   */
  private arm(a: Fighter, v: Fighter, now: number): number {
    const far = Math.hypot(v.x - a.x, v.z - a.z), then = now - RULES.fight.lagMs;
    const steps = this.trails.get(v), end = steps?.at(-1);
    if (a.sharp || !steps || !end || end.x !== v.x || end.z !== v.z || (v.shove && v.shove.at > then) || now - v.dodged < RULES.fight.dodgeMs + RULES.fight.lagMs) return far;
    let i = steps.length - 1;
    while (i > 0 && steps[i]!.at > then) i--;
    const p = steps[i]!, q = steps[i + 1];
    if (now - p.at > 400) return far;
    const k = q && q.at > p.at ? Math.max(0, Math.min(1, (then - p.at) / (q.at - p.at))) : 0;
    return Math.min(far, Math.hypot(p.x + (q ? (q.x - p.x) * k : 0) - a.x, p.z + (q ? (q.z - p.z) * k : 0) - a.z));
  }

  /** A believed step: how far a push has really carried, and an aura burns only standing still. */
  moved(p: Fighter, now: number) {
    const steps = this.trails.get(p) ?? [];
    this.trails.set(p, steps);
    steps.push({ x: p.x, z: p.z, at: now });
    if (steps.length > 6) steps.shift();
    if (p.lit != null && Math.hypot(p.x - p.litX, p.z - p.litZ) > RULES.fight.aura.stray) this.press(this.who.indexOf(p), 'relax', now);
    if (p.shove) p.shove.best = Math.max(p.shove.best, (p.x - p.shove.x) * p.shove.dx + (p.z - p.shove.z) * p.shove.dz);
  }

  /** What the player presses. Presses that cannot be done now are simply ignored. */
  press(who: number, move: Exclude<FightMove, 'leave'>, now: number): void {
    const p = this.who[who]!, wait = this.wait(p, move);
    p.early = this.doors.early && !p.sharp && now < wait - 60 && wait - now <= RULES.fight.earlyMs ? { move, until: wait } : null;
    if (!p.early) this.start(who, move, now);
  }
  /** When the hands can do this. What lets go of something never waits. */
  private wait(p: Fighter, move: FightMove): number {
    if (move === 'drop' || move === 'relax' || move === 'strike' || move === 'blast') return 0;
    if (move === 'dodge') return p.stunned;
    if (move === 'skill' || move === 'art') return Math.max(p.stunned, p.busy, p.rests[move === 'art' ? 1 : 0]);
    return Math.max(p.stunned, move === 'guard' ? Math.max(p.guardRest, Math.min(p.busy, p.cover)) : p.busy);
  }
  private start(who: number, move: Exclude<FightMove, 'leave'>, now: number): void {
    if (move === 'skill' || move === 'art') return this.cast(who, move === 'art' ? 1 : 0, now);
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
      this.casts = this.casts.filter((c) => c.who !== who);
      p.mirror = 0;
      return moved();
    }
    if (move === 'relax') {
      if (p.lit == null && p.gather == null) return;
      this.free(p, now);
      return moved();
    }
    if (move === 'guard') {
      if (p.guard != null || now < p.guardRest || now < p.stunned - 60 || now < Math.min(p.busy, p.cover) - 60) return;
      this.free(p, now);
      p.guard = now;
      p.sure = !this.doors.breath || now - p.stunned > f.guard.calmMs;
      return moved();
    }
    if (!free) return;
    // What the aura has gathered up to now counts for what is asked now.
    this.fill(p, now);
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
      const ms = this.launch(who, 'special', now, 1);
      return moved(ms / 1000);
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

  /** One of the two abilities of the class: the first one used gives the class away. */
  private cast(who: number, which: 0 | 1, now: number) {
    const p = this.who[who]!;
    if (!p.own || now < p.stunned - 60 || now < p.busy - 60 || now < p.rests[which] - 60) return;
    const skill = CLASS_SKILLS[p.own][which], s = RULES.fight.skills[skill];
    this.fill(p, now);
    if (p.ki < s.ki || (skill === 'shadow' && !this.behind(who))) return;
    this.free(p, now);
    p.ki -= s.ki;
    p.busy = p.cover = now + s.busy;
    p.rests[which] = now + s.restMs;
    p.shown = true;
    if (skill === 'mirror') p.mirror = now + RULES.fight.skills.mirror.ms;
    else this.casts.push({ who, skill, at: now + s.windup });
    this.doors.say(now, { k: 'skill', who, s: skill });
  }
  /** A place to stand near `x`, `z`: ground around it and nothing on it. */
  private clear1(x: number, z: number): boolean {
    const far = Math.hypot(x, z) || 1;
    return this.land(x + (x / far) * 0.5, z + (z / far) * 0.5) && (this.solids ??= [...this.rocks(), ...this.walls]).every((o) => Math.hypot(o.x - x, o.z - z) > o.r + 0.4);
  }
  private rocks = () => (this.doors.place ? this.walls : rocksOf(this.island));
  private solids: { x: number; z: number; r: number }[] | null = null;
  private target(who: number): Fighter | null {
    const a = this.who[who]!;
    return this.who.filter((_, i) => this.foe(who, i)).sort((x, y) => Math.hypot(x.x - a.x, x.z - a.z) - Math.hypot(y.x - a.x, y.z - a.z))[0] ?? null;
  }
  /** Where the shadow step ends: on the far side of the nearest one, or beside when there is no ground there. */
  private behind(who: number): [number, number] | null {
    const a = this.who[who]!, v = this.target(who), s = RULES.fight.skills.shadow;
    if (!v || Math.hypot(v.x - a.x, v.z - a.z) > s.reach) return null;
    const way = Math.atan2(v.x - a.x, v.z - a.z);
    for (const turn of [0, 0.7, -0.7, 1.4, -1.4]) {
      const x = v.x + Math.sin(way + turn) * s.behind, z = v.z + Math.cos(way + turn) * s.behind;
      if (this.clear1(x, z)) return [x, z];
    }
    return null;
  }
  private leap(who: number, skill: SkillId, x: number, z: number, ms: number, now: number) {
    const p = this.who[who]!;
    Object.assign(p, { x, z, y: 0, seen: now, shove: null, swift: now + 700, led: { x, z, until: now + 900 } });
    this.doors.say(now, { k: 'leap', who, s: skill, x: cent(x), z: cent(z), ms });
  }
  private zone(who: number, kind: ZoneKind, now: number) {
    const p = this.who[who]!, s = RULES.fight.skills[kind];
    if (kind === 'seal') {
      const mine = this.zones.filter((o) => o.who === who && o.kind === 'seal');
      if (mine.length >= RULES.fight.skills.seal.most) this.unzone(mine[0]!, false, now);
    }
    const o: Zone = { id: ++this.serial, who, kind, x: p.x, z: p.z, from: now, until: now + s.ms, told: now };
    this.zones.push(o);
    this.doors.say(now, { k: 'zone', id: o.id, who, what: kind, x: cent(o.x), z: cent(o.z), ms: s.ms });
  }
  private unzone(o: Zone, sprung: boolean, now: number) {
    this.zones = this.zones.filter((x) => x !== o);
    this.doors.say(now, { k: 'unzone', id: o.id, sprung });
  }
  /** In somebody's smoke. */
  veiled = (p: { x: number; z: number }) => this.zones.some((o) => o.kind === 'smoke' && Math.hypot(o.x - p.x, o.z - p.z) < RULES.fight.skills.smoke.r);

  /** The ability happens. */
  private perform({ who, skill }: Casting, now: number) {
    if (this.doors.plays?.(who) === false) return;
    const p = this.who[who]!, S = RULES.fight.skills;
    if (skill === 'shadow') {
      const to = this.behind(who);
      if (!to) return;
      p.ambush = now + S.shadow.openMs;
      return this.leap(who, skill, ...to, 0, now);
    }
    if (skill === 'slash') {
      const v = this.target(who);
      const far = v ? Math.hypot(v.x - p.x, v.z - p.z) : 0;
      const way = v && far > 0.05 ? { x: (v.x - p.x) / far, z: (v.z - p.z) / far } : { x: 0, z: 1 };
      const from = { x: p.x, z: p.z };
      let long = 0;
      const most = Math.min(S.slash.reach, far + S.slash.past);
      while (long < most && this.clear1(from.x + way.x * (long + 0.25), from.z + way.z * (long + 0.25))) long += 0.25;
      const struck = this.who.map((o, i) => ({ o, i })).filter(({ o, i }) => {
        if (!this.foe(who, i) || this.doors.reach?.(who, i, 'slash') === false) return false;
        const along = Math.max(0, Math.min(long, (o.x - from.x) * way.x + (o.z - from.z) * way.z));
        return Math.abs(o.y - p.y) < 1.4 && Math.hypot(from.x + way.x * along - o.x, from.z + way.z * along - o.z) <= S.slash.wide;
      });
      this.leap(who, skill, from.x + way.x * long, from.z + way.z * long, 140, now);
      if (!struck.length) return this.doors.say(now, { k: 'miss', who, blow: 'slash' });
      for (const { i } of struck) {
        this.land1(who, i, 'slash', 1, now, undefined, way);
        if (!this.doors.on()) return;
      }
      return;
    }
    if (skill === 'stone') return void (p.stone = now + S.stone.ms);
    if (skill === 'smoke' || skill === 'seal' || skill === 'circle') return this.zone(who, skill, now);
    if (skill === 'paper') {
      for (let i = 0; i < S.paper.count; i++) this.throwShot(who, 'paper', now, (i - (S.paper.count - 1) / 2) * S.paper.spread);
      return;
    }
    if (skill === 'bell') {
      const near = (o: { x: number; z: number }) => Math.hypot(o.x - p.x, o.z - p.z) <= RULES.fight.bell.reach;
      for (const s of this.shots.filter((x) => this.foe(who, x.who) && near(x))) this.drop(s, 'clash', now);
      for (const o of this.zones.filter((x) => x.kind === 'seal' && this.foe(who, x.who) && near(x))) this.unzone(o, false, now);
    }
    if (skill === 'bell' || skill === 'quake') this.resolve({ who, blow: skill, at: now, power: 1, more: 0 }, now);
  }
  /** What lies on the ground: seals wait for a foot, circles heal, everything ends. */
  private watch(now: number) {
    const S = RULES.fight.skills, most = (k: number) => this.doors.most?.(k) ?? RULES.fight.hp;
    for (const o of [...this.zones]) {
      if (!this.doors.on()) return;
      const inside = (p: Fighter, r: number) => Math.hypot(p.x - o.x, p.z - o.z) <= r && p.y < 0.6 && p.y > -1;
      if (now >= o.until) this.unzone(o, false, now);
      else if (o.kind === 'seal' && now - o.from >= S.seal.armMs) {
        const on = this.who.flatMap((p, k) => (this.foe(o.who, k) && this.doors.reach?.(o.who, k, 'seal') !== false && inside(p, S.seal.r) && now - p.dodged >= RULES.fight.dodgeMs ? [k] : []));
        if (!on.length) continue;
        this.unzone(o, true, now);
        for (const i of on.filter((i, n) => !n || this.doors.many?.(o.who, i))) {
          this.land1(o.who, i, 'seal', 1, now);
          if (!this.doors.on()) return;
        }
      } else if (o.kind === 'circle' && now - o.told >= S.circle.everyMs) {
        o.told = now;
        this.who.forEach((p, k) => {
          if ((k !== o.who && !this.doors.friends?.(o.who, k)) || this.doors.plays?.(k) === false || !inside(p, S.circle.r) || p.hp >= most(k)) return;
          const n = (S.circle.heal * S.circle.everyMs) / S.circle.ms / bodyOf(p.own).life;
          p.hp = Math.min(most(k), p.hp + n);
          this.doors.say(now, { k: 'mend', who: k, n: cent(n) });
        });
      }
    }
  }

  /** Empty hands: whatever was being held is let go. The energy gathered so far stays. */
  private free(p: Fighter, now: number) {
    this.fill(p, now);
    p.guard = p.charge = p.lit = p.gather = null;
  }
  private fill(p: Fighter, now: number) {
    if (p.lit == null || now <= p.litAt) return;
    p.ki = Math.min(RULES.fight.ki, p.ki + ((now - p.litAt) / 1000) * RULES.fight.aura.perSecond * (this.doors.glow?.(this.who.indexOf(p)) ?? 1));
    p.litAt = now;
  }
  private nearest(who: number): number {
    const a = this.who[who]!;
    return Math.min(...this.who.map((v, i) => (!this.foe(who, i) || this.doors.reach?.(who, i, 'fast') === false ? Infinity : Math.hypot(v.x - a.x, v.z - a.z))));
  }

  private launch(who: number, blow: Blow, now: number, power: number, more = 0): number {
    const b = RULES.fight[blow];
    const late = more ? RULES.fight.lunge.windup : 0;
    const ms = blow === 'special' && this.doors.ranged ? specialMs(this.nearest(who)) : b.windup + late;
    this.who[who]!.busy = now + b.busy;
    this.who[who]!.cover = now + coverAfter(blow) + late;
    this.pending.push({ who, blow, at: now + ms, power, more });
    return ms;
  }

  /** Lets time pass: guards tire, blows land. */
  tick(now: number): void {
    const f = RULES.fight;
    for (let i = 0; i < this.who.length && this.doors.on(); i++) {
      const p = this.who[i]!;
      if (p.early && now >= p.early.until) {
        const { move } = p.early;
        p.early = null;
        this.start(i, move, now);
      }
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
    this.watch(now);
    this.fly(now);
    for (let i; (i = this.casts.findIndex((c) => c.at <= now)) >= 0 && this.doors.on(); ) this.perform(this.casts.splice(i, 1)[0]!, now);
    for (let i; (i = this.pending.findIndex((b) => b.at <= now)) >= 0 && this.doors.on(); ) this.resolve(this.pending.splice(i, 1)[0]!, now);
  }

  /** A shot leaves the hand, straight at the nearest one. */
  private throwShot(who: number, blow: Shot, now: number, turn = 0) {
    const a = this.who[who]!;
    const to = this.who.filter((_, i) => this.foe(who, i)).sort((x, y) => Math.hypot(x.x - a.x, x.z - a.z) - Math.hypot(y.x - a.x, y.z - a.z))[0];
    if (!to) return;
    this.shoot(who, blow, to, now, 1, turn);
  }
  /** A shot towards a point. */
  shoot(who: number, blow: Shot, to: { x: number; z: number }, now: number, pace = 1, turn = 0) {
    const a = this.who[who]!, b = RULES.fight[blow];
    const far = Math.hypot(to.x - a.x, to.z - a.z);
    // Nobody aims well at who stands in the smoke.
    const off = turn + (this.veiled(to) ? (this.serial % 2 ? 1 : -1) * RULES.fight.skills.smoke.stray : 0);
    const way = (far > 0.05 ? Math.atan2(to.x - a.x, to.z - a.z) : 0) + off;
    const [dx, dz] = [Math.sin(way), Math.cos(way)];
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
        const v = this.who.map((p, i) => ({ p, i, far: Math.hypot(p.x - s.x, p.z - s.z) })).filter(({ i }) => this.foe(s.who, i) && !(s.struck?.has(i))).sort((x, y) => x.far - y.far)[0];
        if (v && !this.veiled(v.p)) [s.dx, s.dz] = bend(s, v.p, b.turn * dt);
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
    // Paper burns as small shots do.
    const big = (x: Flying) => x.blow === 'blast';
    if (big(o) === big(s) || big(s)) this.drop(o, 'clash', now);
    if (big(o) === big(s) || big(o)) this.drop(s, 'clash', now);
    return !this.shots.includes(s);
  }
  private arrive(s: Flying, who: number, now: number) {
    const f = RULES.fight;
    const v = this.who[who]!;
    if (now - v.dodged < f.dodgeMs) s.past.add(who);
    else if (this.perfect(v, now) || now < v.mirror) {
      // Sent back to who threw it.
      this.land1(s.who, who, s.blow, 1, now, s);
      Object.assign(s, { who, dx: -s.dx, dz: -s.dz, speed: s.speed * f.backSpeed, left: f[s.blow].reach, past: new Set() });
      return this.sayShot(s, now);
    } else {
      // Through the small ones, one after the other; what stops it (armour, somebody big) stops it for good.
      if (s.blow !== 'blast' && this.doors.pierces?.(s.who, who)) {
        (s.struck ??= new Set()).add(who);
        if (this.land1(s.who, who, s.blow, 1, now, s, undefined, undefined, true) !== 'hit') this.shots = this.shots.filter((o) => o !== s);
        return;
      }
      this.shots = this.shots.filter((o) => o !== s);
    }
    const at = { x: v.x, z: v.z };
    const how = this.land1(s.who, who, s.blow, 1, now, s);
    if (s.blow !== 'blast' || !this.doors.burst || how === 'dodge') return;
    // The big one bursts: whoever stands close is thrown away from there.
    for (const [i, o] of this.who.entries()) {
      const far = Math.hypot(o.x - at.x, o.z - at.z);
      if (!this.doors.on()) return;
      if (i === who || !this.foe(s.who, i) || !this.doors.many?.(s.who, i) || far > this.doors.burst || o.y >= f.blast.top || o.y <= -1) continue;
      this.land1(s.who, i, s.blow, 1, now, s, far > 0.05 ? { x: (o.x - at.x) / far, z: (o.z - at.z) / far } : undefined);
    }
  }

  private resolve({ who, blow, power, more }: Pending, now: number) {
    const f = RULES.fight;
    if (this.doors.plays?.(who) === false) return;
    if (blow === 'bolt' || blow === 'blast' || blow === 'paper') return this.throwShot(who, blow, now);
    const a = this.who[who]!;
    const reach = blow === 'special' && !this.doors.ranged ? RULES.fight.special.near : RULES.fight[blow].reach;
    const near = this.who
      .map((v, i) => ({ v, i, far: blow === 'fast' || blow === 'third' || blow === 'strike' ? this.arm(a, v, now) : Math.hypot(v.x - a.x, v.z - a.z) }))
      .filter(({ v, i, far }) => this.foe(who, i) && (this.doors.reach?.(who, i, blow) ?? true) && far <= reach + more && (blow === 'quake' ? v.y <= f.quake.top : blow === 'special' || Math.abs(v.y - a.y) <= 1.7))
      .sort((x, y) => x.far - y.far);
    if (!near.length) return this.doors.say(now, { k: 'miss', who, blow });
    // Quick blows reach the nearest one (in the pagoda also the others within the arm, without the run); the big ones everybody around.
    // The super move flies to the nearest from afar: of the others, only those really around.
    const hit = blow === 'fast' || blow === 'third' ? near.filter((n, k) => !k || (n.far <= reach && this.doors.many?.(who, n.i))) : blow === 'special' ? near.filter((n, k) => !k || n.far <= f.special.near) : near;
    for (const { i } of hit) {
      // The blow before may have taken this one away too.
      if (this.doors.plays?.(i) === false) continue;
      this.land1(who, i, blow, power, now);
      if (!this.doors.on()) return;
    }
  }

  /** A blow with numbers of its own: what lives in the pagoda does not fight like a spirit. Returns how it went. */
  harm(who: number, side: number, b: Harm, now: number, blow: Blow = b.heavy ? 'strike' : 'fast'): 'hit' | 'block' | 'parry' | 'dodge' {
    return this.land1(who, side, blow, 1, now, undefined, undefined, b);
  }

  private land1(who: number, side: number, blow: Blow, power: number, now: number, shot?: Flying, way?: { x: number; z: number }, own?: Harm, on = false): 'hit' | 'block' | 'parry' | 'dodge' {
    const f = RULES.fight;
    // Gone in the meantime: one blow can bring down several, or come back from a mirror to somebody who has already left.
    if (this.doors.plays?.(side) === false) return 'dodge';
    const a = this.who[who]!, v = this.who[side]!;
    const b: Pick<Harm, 'damage' | 'push' | 'lift' | 'stun'> | (typeof f)[Blow] = own ?? f[blow];
    const from = own?.from ?? a;
    const dx = v.x - from.x, dz = v.z - from.z;
    const far = Math.hypot(dx, dz);
    const of = (n: number | readonly number[]) => (typeof n === 'number' ? n : n[0]! + (n[1]! - n[0]!) * power);
    const dir = own?.dir ?? way ?? (shot ? { x: shot.dx, z: shot.dz } : far > 0.05 ? { x: dx / far, z: dz / far } : { x: 0, z: 1 });
    const strong = bodyOf(a.own).power / bodyOf(v.own).life;
    let w: ReturnType<NonNullable<CombatDoors['weigh']>> | undefined;
    const hit = (how: 'hit' | 'block' | 'parry' | 'dodge', damage: number, push: number, lift: number, stun: number, breath = false) => {
      if (w) [damage, push] = [w.damage, w.push ?? push];
      if (w?.stopped) [how, push, lift, stun] = ['block', 0, 0, 0];
      const dealt = this.doors.ko ? Math.min(v.hp, damage * strong) : damage;
      if (this.doors.ko) v.hp -= dealt;
      a.ki = Math.min(f.ki, a.ki + (blow === 'special' || shot || blow in f.skills ? 0 : dealt * f.kiGive));
      v.ki = Math.min(f.ki, v.ki + dealt * f.kiTake + (how === 'parry' ? f.kiPerfect : 0));
      const round = (n: number) => Math.round(n * 100) / 100;
      if (push) {
        v.swift = now + stun + 900;
        v.shove = { at: now, x: v.x, z: v.z, dx: dir.x, dz: dir.z, far: pushReach(push, stun), best: 0 };
      }
      this.doors.say(now, { k: 'hit', who: side, by: who, blow, how, damage: Math.round(dealt), push: [round(dir.x * push), round(dir.z * push), lift], stun, ...(shot ? { shot: shot.id } : {}), ...(on && how === 'hit' ? { on: true as const } : {}), ...(breath ? { breath: true as const } : {}) });
      if (v.hp <= 0) this.doors.ko?.(side, who, now);
      return how;
    };
    if (now - v.dodged < f.dodgeMs) return hit('dodge', 0, 0, 0, 0);
    // The mirror: the blow goes back to who gave it. What lies on the ground is nobody's blow.
    if (now < v.mirror && blow !== 'seal') {
      if (shot) {
        return hit('parry', 0, 0, 0, 0);
      }
      if (blow !== 'mirror') {
        v.mirror = 0;
        v.busy = Math.min(v.busy, now + f.flowMs);
        hit('parry', 0, 0, 0, 0);
        if (this.doors.on()) this.land1(side, who, 'mirror', 1, now);
        return 'parry';
      }
    }
    const through = now < a.ambush && (blow === 'fast' || blow === 'third');
    if (through) a.ambush = 0;
    if (v.guard != null && !through) {
      if (shot && this.perfect(v, now)) return hit('parry', 0, 0, 0, 0);
      if ((blow === 'fast' || blow === 'third') && this.perfect(v, now)) {
        a.stunned = now + f.guard.perfectStun;
        a.chainAt = 0;
        this.free(a, now);
        this.pending = this.pending.filter((p) => p.who !== who);
        return hit('parry', 0, 0, 0, f.guard.perfectStun);
      }
      if (own && this.perfect(v, now)) return hit('parry', 0, 0, 0, 0);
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
    // One blow too many in a row does not even do that: there is always a way out. A seal holds whoever steps on it.
    let breath = false;
    if (this.doors.breath && blow !== 'seal') {
      v.run = now <= v.runTo ? v.run + 1 : 1;
      breath = v.run > f.breath.blows;
      v.runTo = now + (breath ? 0 : b.stun) + f.breath.graceMs;
    }
    const damage = of(b.damage) * (through ? f.skills.shadow.times : 1) * (breath ? f.breath.damage : 1);
    // Asked before the hands are taken: a blow that something stops does not put out the aura, nor call back what was starting.
    w = this.doors.weigh?.(side, who, blow, damage, now);
    const armoured = !!w?.stopped || breath || now < v.stone || this.pending.some((p) => p.who === side && p.blow === 'special');
    if (!armoured) {
      v.stunned = now + b.stun;
      v.early = null;
      this.free(v, now);
      v.chainAt = 0;
      this.pending = this.pending.filter((p) => p.who !== side);
      this.casts = this.casts.filter((c) => c.who !== side);
      v.mirror = 0;
    }
    // A blow that lands lets the next one follow.
    if (!breath && !shot && (blow === 'fast' || blow === 'third' || blow === 'strike')) a.busy = Math.min(a.busy, now + f.flowMs);
    return hit('hit', damage, armoured ? 0 : of(b.push), armoured ? 0 : of(b.lift), armoured ? 0 : b.stun, breath);
  }

  /** A page that does not let its spirit be pushed is not believed: the spirit goes where the blow sent it. */
  private checkShove(who: number, now: number) {
    const p = this.who[who]!;
    const s = p.shove;
    if (!s || now - s.at < 900) return;
    p.shove = null;
    if (s.far < 1.2 || s.best > s.far * 0.3) return;
    const solids = this.rocks();
    for (let d = 0; d <= s.far; d += 0.3) if (solids.some((o) => Math.hypot(o.x - s.x - s.dx * d, o.z - s.z - s.dz * d) < o.r + 0.6)) return;
    Object.assign(p, { x: s.x + s.dx * s.far, z: s.z + s.dz * s.far, y: 0, seen: now });
    if (!this.land(p.x, p.z)) return this.doors.fell(who, now);
    this.doors.say(now, { k: 'warp', who, x: Math.round(p.x * 100) / 100, z: Math.round(p.z * 100) / 100 });
  }
}
