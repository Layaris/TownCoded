import {
  FOE_POSES, FOE_SLOTS, HEROES, OFUDA, abyssFloor, abyssLand, abyssWeek, depthOf, isSmallFoe as small, smallFoe, type AbyssBoss, type AbyssEvent, type AbyssPhase,
  type AbyssView, type AbyssWord, type FloorPlan, type FoeAt, type FoeKind, type FoePose, type HeroState, type NextFoe, type NextLord, type Ofuda, type ZoneShape,
  type WeekPlan, type ZoneLook,
} from './abyss.js';
import { bossBrain, bossFloor, bossStruck } from './abyssBoss.js';
import { palHelps, type Pal } from './abyssPals.js';
import { BRAINS, FLOOR_SCRIPTS } from './abyssFoes.js';
import { HEAVY_NEXT, NEXT_BRAINS, nextSlain, nextWeigh } from './abyssNext.js';
import {
  Combat, believable, fighter, rested, type Blow, type BlowEvent, type Fighter, type FightMove, type FighterInfo, type Harm,
} from './combat.js';
import { type StrollStep } from './stroll.js';
import { bodyOf } from './classes.js';
import { RULES } from './rules.js';

/**
 * One descent into the upside-down pagoda. Pure, driven by the clock it is given: the server ticks it twenty times a second
 * and decides every blow. Players strike with the same `Combat` of the duels; what lives here strikes with zones, drawn on
 * the floor before they land. Foes and floors are little scripts: a generator that gives back how long to wait.
 */

const A = RULES.abyss;
/** Waits for the milliseconds it yields. */
export type Script = Generator<number, void, void>;

export interface Hero {
  f: Fighter;
  state: HeroState;
  max: number;
  /** Down since, how long somebody has been lifting. */
  downAt: number;
  lifted: number;
  lifts: number;
  charm: boolean;
  ofuda: Ofuda[];
  picked: boolean;
  /** Nothing touches it before this. */
  safe: number;
  shell: boolean;
  /** Off the site: out for good. */
  left: boolean;
  trail: number;
  moveCode: number;
  yaw: number;
  pal: (Pal & { used: boolean }) | null;
}

export interface Foe {
  slot: number;
  kind: FoeKind;
  f: Fighter;
  max: number;
  r: number;
  speed: number;
  yaw: number;
  y: number;
  pose: FoePose;
  /** Where it goes: a player, a point, or nowhere. `keep`: how near is enough. */
  goal: { who?: number; x?: number; z?: number; keep: number; pace: number } | null;
  /** Turns towards this player while it stands. */
  eyes: number | null;
  brain: Script;
  wake: number;
  stun: number;
  /** Too heavy to be thrown or stopped by a blow. */
  heavy: boolean;
  /** In the air: hands do not reach it. */
  high: boolean;
  /** Not here for now (it rises, it hides): nothing touches it. */
  veiled: boolean;
  /** Takes more until then. */
  exposed: number;
  knock: { x: number; z: number };
  /** Is about to strike: it holds one of the turns. */
  striking: number;
  blast: { who: number; at: number } | null;
  /** Whatever its script wants to remember. */
  mind: Record<string, number>;
  like?: number;
  real?: true;
}

interface Zone {
  id: number;
  /** Who made it: a foe's place, or a player's for the fire of a charm. */
  by: number;
  shape: ZoneShape;
  look: ZoneLook;
  at: number;
  end: number;
  every: number;
  harm: Harm;
  /** Whoever is higher than this has jumped over it. */
  low: number;
  next: Map<number, number>;
  then?: (who: number, how: string) => void;
  /** Its foe is gone: so is this. */
  tied: boolean;
}

export interface RunDoors {
  say(e: AbyssEvent): void;
  /** The view must be told again. */
  changed(): void;
  cleared(floor: number): void;
  over(won: boolean): void;
  random?(): number;
  /** What happens in the rooms, in place of what the pagoda does: for the tests and the development pages. */
  script?(r: AbyssRun): Script | null;
}

const NOBODY: FighterInfo = { handle: '', name: '', aura: null, style: 'fists' };
export const SMALL = Object.keys(A.foes) as (keyof typeof A.foes)[];
const isNext = (k: FoeKind): k is NextFoe => k in A.next.foes;
const isLord = (k: FoeKind): k is NextLord => k in A.next.lords;
/** Where each player stands when a floor begins. */
export const startOfFloor = (plan: FloorPlan, i: number) => ({ x: plan.start.x + [0, 1.3, -1.3, 0][i % 4]!, z: plan.start.z + (i === 3 ? 1.1 : 0), yaw: plan.start.yaw });

/** Is this point inside, `age` milliseconds after it landed? */
export function inShape(s: ZoneShape, x: number, z: number, age: number, wide = 0.3): boolean {
  const dx = x - s.x, dz = z - s.z, far = Math.hypot(dx, dz);
  if (s.s === 'disc') return far <= s.r + wide * 0.5;
  if (s.s === 'cone') {
    if (far > s.r + wide * 0.5) return false;
    if (far < 0.7) return true;
    return Math.abs(angle(Math.atan2(dx, dz) - s.yaw)) <= s.half + wide / far;
  }
  if (s.s === 'line') {
    const c = Math.cos(s.yaw), n = Math.sin(s.yaw);
    const along = dx * n + dz * c, off = dx * c - dz * n;
    return along >= -0.2 && along <= s.long + 0.2 && Math.abs(off) <= s.wide / 2 + wide * 0.5;
  }
  if (s.s === 'wave') {
    const r = s.r + (s.speed * age) / 1000;
    return r <= s.max && Math.abs(far - r) < 0.5;
  }
  if (far > s.r || far < 0.8) return false;
  const off = angle(Math.atan2(dx, dz) - s.yaw - (s.spin * age) / 1000);
  return Math.abs(Math.sin(off)) * far < s.wide / 2 + wide * 0.5 && Math.cos(off) > 0;
}
export const angle = (a: number) => a - Math.round(a / (Math.PI * 2)) * Math.PI * 2;

export class AbyssRun {
  readonly plan: WeekPlan;
  /** The room of now, and who waits at the bottom of these six. */
  map: FloorPlan;
  boss: AbyssBoss;
  readonly heroes: Hero[];
  readonly foes: (Foe | null)[] = Array.from({ length: FOE_SLOTS }, () => null);
  phase: AbyssPhase = 'gather';
  floor = 0;
  /** When the phase ends by itself. */
  until = Infinity;
  now = 0;
  /** Milliseconds really played, waits left out. */
  played = 0;
  gone = new Set<number>();
  fires = new Set<number>();
  lamp: { x: number; z: number; by: number | null; fill: number; at: number } | null = null;
  offer: Ofuda[] = [];
  end: { won: boolean; floor: number } | null = null;
  /** Foes the floor has still to send. */
  toCome = 0;
  wet = 0;
  thread: { a: number; b: number | null; x: number; z: number; until: number; boss: Foe } | null = null;
  combat!: Combat;
  readonly who: Fighter[];
  private zones: Zone[] = [];
  private serial = 0;
  private script: Script | null = null;
  private wake = 0;
  private cracks = new Map<number, { at: number; back: boolean }>();
  private last = 0;
  private nextGust = 0;
  private readonly random: () => number;

  constructor(week: number, readonly hard: boolean, infos: readonly (FighterInfo & { pal?: Pal | null })[], now: number, private readonly doors: RunDoors) {
    this.plan = abyssWeek(week);
    ({ plan: this.map, boss: this.boss } = abyssFloor(week, 0));
    this.random = doors.random ?? Math.random;
    this.now = this.last = now;
    this.who = Array.from({ length: HEROES + FOE_SLOTS }, (_, i) => fighter(infos[i] ?? NOBODY, now));
    this.heroes = infos.map(({ pal }, i) => ({ pal: pal ? { ...pal, used: false } : null, f: this.who[i]!, state: 'up', max: RULES.fight.hp, downAt: 0, lifted: 0, lifts: A.down.lifts, charm: infos.length === 1, ofuda: [], picked: false, safe: 0, shell: false, left: false, trail: 0, moveCode: 0, yaw: Math.PI }));
    for (const [i, h] of this.heroes.entries()) Object.assign(h.f, { ki: RULES.fight.aura.start, own: infos[i]!.cls ?? null, shown: true });
  }

  // -------------------------------------------------------------------------
  // For the scripts

  /** Floors below the bottom: each one is harder. */
  get deep() {
    return depthOf(this.floor);
  }
  /** How fast everything here lives. */
  get pace() {
    return (this.hard ? A.hard.pace : 1) * (this.plan.curse === 'swift' ? 1.12 : 1) * (1 + Math.min(A.deep.most, this.deep * A.deep.pace));
  }
  /** Players in the descent, whoever left included: the pagoda does not get easier when one goes. */
  get party() {
    return this.heroes.length;
  }
  random01() {
    return this.random();
  }
  chance(p: number) {
    return this.random() < p;
  }
  between(a: number, b: number) {
    return a + this.random() * (b - a);
  }
  pick<T>(list: readonly T[]): T {
    return list[Math.floor(this.random() * list.length)]!;
  }
  say(e: AbyssEvent) {
    this.doors.say(e);
  }
  land(x: number, z: number) {
    return abyssLand(this.map, this.gone)(x, z);
  }
  up(): number[] {
    return this.heroes.flatMap((h, i) => (h.state === 'up' ? [i] : []));
  }
  standing(): Foe[] {
    return this.foes.filter((f): f is Foe => !!f);
  }
  /** The player a foe goes for: the nearest, a little stubborn. */
  prey(f: Foe): number | null {
    let best: number | null = null, least = Infinity;
    for (const i of this.up()) {
      // Who stands in smoke is not seen from far.
      const real = this.far(f, i), far = real - (f.mind.prey === i ? 2 : 0) + (real > 1.6 && this.combat.veiled(this.who[i]!) ? 50 : 0);
      if (far < least) [best, least] = [i, far];
    }
    if (best != null) f.mind.prey = best;
    return best;
  }
  far(f: Foe, i: number) {
    return Math.hypot(this.who[i]!.x - f.f.x, this.who[i]!.z - f.f.z);
  }
  way(f: Foe, i: number) {
    return Math.atan2(this.who[i]!.x - f.f.x, this.who[i]!.z - f.f.z);
  }
  /** Not everybody strikes together: true when it is its turn, kept for `ms`. */
  turn(f: Foe, ms: number): boolean {
    if (this.standing().filter((o) => o !== f && o.striking > this.now).length >= 1 + this.party) return false;
    f.striking = this.now + ms;
    return true;
  }

  /** Danger on the floor: seen for `ms`, then it lands, and stays `stay` more hurting every `every`. */
  zone(by: Foe, shape: ZoneShape, look: ZoneLook, ms: number, harm: Partial<Harm> & { damage: number }, more: { stay?: number; every?: number; low?: number; then?: (who: number, how: string) => void; tied?: boolean } = {}): number {
    const id = ++this.serial, wait = ms / this.pace, stay = more.stay ?? (shape.s === 'wave' ? ((shape.max - shape.r) / shape.speed) * 1000 : 0);
    const low = more.low ?? (shape.s === 'wave' || shape.s === 'sweep' ? 0.42 : 2.4);
    this.zones.push({ id, by: by.slot, shape, look, at: this.now + wait, end: this.now + wait + stay, every: more.every ?? 1e9, harm: { push: 6, lift: 1.6, stun: 380, ...harm }, low, next: new Map(), then: more.then, tied: more.tied ?? true });
    this.say({ k: 'danger', id, by: by.slot, shape, look, ms: Math.round(wait), stay: Math.round(stay) });
    return id;
  }
  unzone(id: number) {
    if (!this.zones.some((z) => z.id === id)) return;
    this.zones = this.zones.filter((z) => z.id !== id);
    this.say({ k: 'safe', id });
  }
  /** The dangers of a foe that have not landed yet go with it. */
  hush(f: Foe, all = false) {
    for (const z of this.zones.filter((z) => z.by === f.slot && z.tied && (all || z.at > this.now))) this.unzone(z.id);
  }
  pose(f: Foe, p: FoePose) {
    f.pose = p;
  }
  halt(f: Foe, yaw?: number) {
    f.goal = null;
    if (yaw !== undefined) [f.yaw, f.eyes] = [yaw, null];
  }

  spawn(kind: FoeKind, x: number, z: number, more: Partial<Pick<Foe, 'like' | 'real'>> & { hp?: number; risen?: boolean } = {}): Foe | null {
    const slot = this.foes.findIndex((f) => !f);
    if (slot < 0) return null;
    const twin = kind === 'red' || kind === 'blue';
    const base = small(kind) ? smallFoe(kind) : isLord(kind) ? A.next.lords[kind] : twin ? A.twins : { ...A.boss, speed: 2.9 };
    const crowd = 1 + (this.party - 1) * (small(kind) ? A.share * 0.35 : A.share);
    const max = more.hp ?? Math.round(base.hp * crowd * (this.hard ? A.hard.hp : 1) * (1 + this.deep * A.deep.hp));
    const place = HEROES + slot;
    const p = this.who[place]!;
    Object.assign(p, rested(), { handle: `~${kind}-${slot}`, name: kind, x, z, y: 0, ki: 0, hp: max, seen: this.now, aura: null });
    const near = this.up().sort((a, b) => Math.hypot(this.who[a]!.x - x, this.who[a]!.z - z) - Math.hypot(this.who[b]!.x - x, this.who[b]!.z - z))[0];
    const yaw = near === undefined ? 0 : Math.atan2(this.who[near]!.x - x, this.who[near]!.z - z);
    const rise = more.risen ? 0 : 900;
    const foe: Foe = { slot: place, kind, f: p, max, r: base.r, speed: base.speed, yaw, y: 0, pose: more.risen ? 'idle' : 'rise', goal: null, eyes: null, brain: null!, wake: this.now + rise, stun: 0, heavy: !small(kind) || kind === 'armour' || HEAVY_NEXT.has(kind), high: false, veiled: !more.risen, exposed: 0, knock: { x: 0, z: 0 }, striking: 0, blast: null, mind: {}, like: more.like, real: more.real };
    foe.brain = this.think(foe);
    this.foes[slot] = foe;
    this.say(this.about(foe));
    return foe;
  }
  about(f: Foe): Extract<AbyssEvent, { k: 'foe' }> {
    return { k: 'foe', slot: f.slot, kind: f.kind, x: cent(f.f.x), z: cent(f.f.z), hp: f.f.hp, max: f.max, ...(f.like === undefined ? {} : { like: f.like }), ...(f.real ? { real: true as const } : {}) };
  }
  private think(f: Foe): Script {
    if (isNext(f.kind)) return NEXT_BRAINS[f.kind](this, f);
    return small(f.kind) || f.kind === 'red' || f.kind === 'blue' ? BRAINS[f.kind](this, f) : bossBrain(this, f);
  }
  /** Stops it: what it was doing is lost. */
  daze(f: Foe, ms: number, pose: FoePose = 'stun') {
    this.hush(f);
    f.stun = Math.max(f.stun, this.now + ms);
    // A heap of bones stays a heap until it gets up.
    f.pose = f.mind.heap ? 'down' : pose;
    f.goal = f.eyes = null;
    f.striking = 0;
    f.high = false;
    f.brain = this.think(f);
    f.wake = f.stun;
  }
  /** Open to blows for a while: that is when to strike. */
  expose(f: Foe, ms: number) {
    f.exposed = this.now + ms;
    this.daze(f, ms);
    this.say({ k: 'word', what: 'exposed' });
  }
  remove(f: Foe, how: Extract<AbyssEvent, { k: 'dead' }>['how']) {
    if (this.foes[f.slot - HEROES] !== f) return;
    this.hush(f, true);
    this.foes[f.slot - HEROES] = null;
    this.say({ k: 'dead', slot: f.slot, how });
    this.doors.changed();
  }
  /** Damage without a blow: fire, a burst, a companion's trail. */
  wound(f: Foe, by: number, damage: number) {
    if (f.veiled || this.foes[f.slot - HEROES] !== f) return;
    if (f.mind.down) return;
    f.f.hp -= damage * (f.exposed > this.now ? A.boss.exposed : 1);
    this.say({ k: 'hp', slot: f.slot, hp: Math.max(0, Math.round(f.f.hp)) });
    if (f.f.hp <= 0) this.slain(f, by);
  }
  heal(i: number, n: number) {
    const h = this.heroes[i]!;
    if (h.state !== 'up' || n <= 0 || h.f.hp >= h.max) return;
    h.f.hp = Math.min(h.max, h.f.hp + n);
    this.say({ k: 'heal', who: i, n: Math.round(n) });
  }
  /** The board under this point, when it can fall and leave somewhere to stand. */
  under(x: number, z: number): number | null {
    if (this.map.kind === 'boss' || this.map.kind === 'bridges' || this.map.slabs.length <= 4) return null;
    return this.map.slabs.find((s) => s.id !== 0 && !this.gone.has(s.id) && abyssLand({ ...this.map, slabs: [s] }, new Set())(x, z))?.id ?? null;
  }
  /** Pieces of floor fall after a warning. */
  crack(ids: number[], ms: number, back = false) {
    const fresh = ids.filter((id) => !this.gone.has(id) && !this.cracks.has(id));
    if (!fresh.length) return;
    for (const id of fresh) this.cracks.set(id, { at: this.now + ms, back });
    this.say({ k: 'crack', ids: fresh, ms });
  }
  gust(dx: number, dz: number, force: number, ms: number) {
    for (const i of this.up()) this.who[i]!.swift = Math.max(this.who[i]!.swift, this.now + ms + 400);
    this.say({ k: 'gust', dx: cent(dx), dz: cent(dz), force, ms });
  }

  // -------------------------------------------------------------------------
  // Floors

  begin(now: number) {
    this.now = this.last = now;
    this.enter(0);
  }
  private enter(floor: number) {
    this.floor = floor;
    ({ plan: this.map, boss: this.boss } = abyssFloor(this.plan.week, floor));
    // Past a boss the familiars have rested.
    if (this.map.kind === 'lanterns') for (const h of this.heroes) if (h.pal) h.pal.used = false;
    this.zones = [];
    this.gone.clear();
    this.fires.clear();
    this.cracks.clear();
    this.foes.fill(null);
    this.lamp = null;
    this.thread = null;
    this.wet = 0;
    this.toCome = 0;
    const at = this.map;
    if (at.kind === 'dark') this.lamp = { x: at.start.x, z: at.start.z - 1.6, by: null, fill: 0, at: -1 };
    this.combat = new Combat(this.who, 0, 0, {
      on: () => this.phase === 'play',
      say: (_, e) => this.heard(e),
      ranged: true,
      place: { land: (x, z) => this.land(x, z), walls: at.posts },
      plays: (i) => (i < HEROES ? this.heroes[i]?.state === 'up' : !!this.foes[i - HEROES] && !this.foes[i - HEROES]!.veiled),
      friends: (a, b) => a < HEROES === b < HEROES,
      most: (i) => this.heroes[i]?.max ?? RULES.fight.hp,
      reach: (a, b, blow) => b < HEROES || !this.foes[b - HEROES]!.high || blow === 'special' || blow === 'bolt' || blow === 'blast',
      // Every foe within reach is struck. Only the false faces are left out: a wide blow must not find the real one by chance.
      many: (a, b) => a < HEROES && b >= HEROES && this.foes[b - HEROES]?.kind !== 'double',
      pierces: (a, b) => a < HEROES && b >= HEROES && !this.foes[b - HEROES]?.heavy,
      burst: A.burst,
      weigh: (side, by, blow, damage) => (side < HEROES ? this.weighHero(side, by, blow, damage) : this.weigh(this.foes[side - HEROES]!, by, blow, damage)),
      ko: (side, by) => (side < HEROES ? this.fallen(side) : this.foes[side - HEROES] && this.slain(this.foes[side - HEROES]!, by)),
      fell: () => undefined,
    });
    this.heroes.forEach((h, i) => {
      if (h.left) return;
      const late = h.state !== 'up';
      const { hp, ki } = h.f;
      Object.assign(h.f, rested(), startOfFloor(at, i), { y: 0, seen: this.now + 1e4, ki, hp: late ? Math.min(h.max, A.late) : hp });
      Object.assign(h, { state: 'up', shell: h.ofuda.includes('shell'), safe: 0, picked: false, lifted: 0 });
    });
    this.phase = 'ready';
    this.until = this.now + A.readyMs;
    this.nextGust = this.now + A.readyMs + 9000;
    this.doors.changed();
  }
  /** The floor is won. */
  private clear() {
    for (const f of this.standing()) this.remove(f, 'gone');
    this.zones = [];
    this.script = null;
    this.combat.clear();
    this.doors.cleared(this.floor + 1);
    if (this.floor === 5) return this.finish(true);
    this.rest();
  }
  /** Between one floor and the next: a little health, and a talisman out of three. */
  private rest() {
    // Whoever is down or was left behind comes back with everybody at the next floor.
    for (const i of this.up()) this.heal(i, A.rest);
    const spring = this.map.kind === 'twins' && !this.hard ? A.spring * (this.plan.curse === 'thirst' ? 0.5 : 1) : 0;
    if (spring) for (const i of this.up()) this.heal(i, this.heroes[i]!.max * spring);
    const free = OFUDA.filter((o) => !this.heroes.some((h) => h.ofuda.includes(o)));
    const from = free.length >= 3 ? [...free] : [...OFUDA];
    this.offer = Array.from({ length: 3 }, () => from.splice(Math.floor(this.random() * from.length), 1)[0]!);
    // Whoever has them all already can at least drink.
    if (free.length < 3 && !this.offer.includes('tea')) this.offer[0] = 'tea';
    for (const h of this.heroes) h.picked = h.left;
    this.phase = 'pick';
    this.until = this.now + A.pickMs;
    this.doors.changed();
  }
  private finish(won: boolean) {
    this.phase = 'over';
    this.until = this.now + A.overMs;
    this.end = { won, floor: this.floor + (won ? 1 : 0) };
    for (const h of this.heroes) h.picked = false;
    this.script = null;
    this.zones = [];
    this.doors.changed();
    this.doors.over(won);
  }
  /** The bottom is won: this one wants to see what is below. */
  private wish(i: number) {
    const h = this.heroes[i]!;
    if (this.phase !== 'over' || !this.end?.won || h.left || h.picked) return;
    h.picked = true;
    this.doors.changed();
  }
  /** Everybody has chosen, or the time is over: whoever wants goes on, the others go home. */
  private below() {
    for (const h of this.heroes) if (!h.picked) h.left = true;
    this.end = null;
    for (const i of this.up()) this.heal(i, this.heroes[i]!.max * A.deep.spring);
    this.enter(this.floor + 1);
  }
  private choose(i: number, which: number) {
    const h = this.heroes[i]!, o = this.offer[which];
    if (this.phase !== 'pick' || h.picked || !o) return;
    h.picked = true;
    const fresh = !h.ofuda.includes(o);
    if (fresh) h.ofuda.push(o);
    if (o === 'glass' && fresh) {
      h.max = Math.round(h.max / 2);
      h.f.hp = Math.min(h.f.hp, h.max);
    }
    if (o === 'tea') h.f.hp = Math.min(h.max, Math.max(0, h.f.hp) + 30);
    this.doors.changed();
  }

  // -------------------------------------------------------------------------
  // What the pages say

  step(i: number, at: StrollStep, now: number) {
    const h = this.heroes[i];
    if (!h || h.left) return;
    const p = h.f;
    // A new floor: the first step says where it stands, near the start.
    if (p.seen > now) p.seen = now - 900;
    if (h.state !== 'up' || (this.phase !== 'play' && this.phase !== 'ready')) return void (p.seen = now);
    if (!believable(p, at, now, RULES.fight.pace * bodyOf(p.own).pace * (h.ofuda.includes('wind') ? 1.1 : 1) + (this.wet > now ? 0.4 : 0))) return;
    Object.assign(p, { x: at[0] / 100, z: at[1] / 100, y: at[2] / 100, seen: now });
    h.yaw = at[3] / 100;
    h.moveCode = at[4] ?? 0;
    this.combat.moved(p, now);
    if (this.phase === 'play' && p.y < A.fallen) return this.drop(i);
    if (this.phase === 'play' && p.y > -0.05 && p.y < 0.06)
      for (const s of this.map.slabs) if (s.thin && Math.hypot(s.x - p.x, s.z - p.z) < 1.05 && !this.cracks.has(s.id)) this.crack([s.id], A.crumble.crackMs, true);
  }
  press(i: number, move: FightMove, now: number) {
    const h = this.heroes[i];
    if (!h || h.state !== 'up' || this.phase !== 'play' || move === 'leave') return;
    // Both hands hold the lantern.
    if (this.lamp?.by === i && move !== 'dodge') return;
    this.now = Math.max(this.now, now);
    this.combat.press(i, move, now);
  }
  word(i: number, word: AbyssWord, now: number) {
    const h = this.heroes[i];
    if (!h) return;
    if (word.startsWith('pick')) return this.choose(i, Number(word[4]));
    if (word === 'leave') return this.leave(i, now);
    if (word === 'deep') return this.wish(i);
    if (word === 'pal') {
      if (!h.pal || h.pal.used || h.state !== 'up' || this.phase !== 'play') return;
      this.now = Math.max(this.now, now);
      if (!palHelps(this, i, h.pal)) return;
      h.pal.used = true;
      this.say({ k: 'pal', who: i, model: h.pal.model, x: cent(h.f.x), z: cent(h.f.z) });
      return this.doors.changed();
    }
    if (word !== 'lamp' || !this.lamp || h.state !== 'up' || this.phase !== 'play') return;
    const l = this.lamp;
    if (l.by === i) this.setDown(l, h.f);
    else if (l.by == null && Math.hypot(l.x - h.f.x, l.z - h.f.z) < A.light.reach) {
      l.by = i;
      this.combat.calm(i, now);
      this.say({ k: 'lamp', x: cent(l.x), z: cent(l.z), by: i });
    }
  }
  private setDown(l: NonNullable<AbyssRun['lamp']>, at: { x: number; z: number }) {
    // Never into the void: back to the middle.
    const ok = this.land(at.x, at.z);
    Object.assign(l, { by: null, x: ok ? at.x : this.map.start.x, z: ok ? at.z : this.map.start.z });
    this.say({ k: 'lamp', x: cent(l.x), z: cent(l.z), by: null });
  }
  leave(i: number, now: number) {
    const h = this.heroes[i]!;
    if (h.left) return;
    this.now = Math.max(this.now, now);
    h.left = h.picked = true;
    if (this.lamp?.by === i) this.setDown(this.lamp, h.f);
    if (h.state !== 'out') {
      h.state = 'out';
      if (this.phase !== 'over') this.say({ k: 'out', who: i, how: 'time' });
    }
    this.doors.changed();
    if (this.phase !== 'over') this.lost();
  }

  // -------------------------------------------------------------------------
  // Blows

  /** Everything `Combat` says goes out; foes react to what reaches them. */
  private heard(e: BlowEvent) {
    if (e.k === 'glow' && this.plan.curse === 'veil') {
      // The energy comes back slowly this week.
      const p = this.who[e.who]!;
      p.ki = Math.max(0, p.ki - RULES.fight.aura.perSecond * 0.4 * (RULES.fight.aura.tellMs / 1000));
      e = { ...e, n: Math.floor(p.ki) };
    }
    if (e.k === 'hit' && e.who >= HEROES) {
      const f = this.foes[e.who - HEROES];
      if (!f) return this.say(e);
      f.f.shove = null;
      f.f.stunned = 0;
      if (f.heavy) e = { ...e, push: [0, 0, 0] };
      this.say(e);
      this.say({ k: 'hp', slot: f.slot, hp: Math.max(0, Math.round(f.f.hp)) });
      return this.struck(f, e);
    }
    if (e.k === 'hit' && e.how === 'parry' && !e.shot && e.by >= HEROES && this.foes[e.by - HEROES]) this.foes[e.by - HEROES]!.f.stunned = 0;
    this.say(e);
    if (e.k === 'hit' && e.how === 'parry' && this.heroes[e.who]?.ofuda.includes('echo')) {
      const to = this.foes[e.by - HEROES];
      if (to) this.combat.shoot(e.who, 'bolt', to.f, this.now, 1.3);
    }
    if (e.k === 'move' && e.m === 'dodge' && this.heroes[e.who]?.ofuda.includes('trail')) this.heroes[e.who]!.trail = this.now + 620;
  }
  private struck(f: Foe, e: Extract<BlowEvent, { k: 'hit' }>) {
    const by = this.heroes[e.by];
    if (e.how === 'hit' && by) {
      if (by.ofuda.includes('spark')) by.f.ki = Math.min(RULES.fight.ki, by.f.ki + e.damage * RULES.fight.kiGive * 0.5);
      if (e.blow === 'third' && by.ofuda.includes('frost')) this.daze(f, f.heavy ? 500 : 1000);
      if (e.blow === 'blast') this.unison(f, e.by);
    }
    if (this.foes[f.slot - HEROES] !== f || f.f.hp <= 0) return;
    if (!small(f.kind) && f.kind !== 'red' && f.kind !== 'blue') bossStruck(this, f, e);
    if (e.how !== 'hit' || f.heavy) return;
    if ((f.kind === 'crow' || f.kind === 'cloth') && f.high) {
      f.high = false;
      this.daze(f, 2600);
    } else this.daze(f, e.stun + (e.blow === 'fast' ? 0 : 250), 'hurt');
    f.knock = { x: e.push[0] * 0.75, z: e.push[1] * 0.75 };
  }
  /** Two big shots of two players on the same foe, together. */
  private unison(f: Foe, by: number) {
    const b = f.blast;
    f.blast = { who: by, at: this.now };
    if (!b || b.who === by || this.now - b.at > A.unison.ms) return;
    f.blast = null;
    this.say({ k: 'unison', who: by, x: cent(f.f.x), z: cent(f.f.z) });
    const at = { x: f.f.x, z: f.f.z };
    if (f.heavy) this.daze(f, A.unison.stun);
    for (const o of this.standing()) if (Math.hypot(o.f.x - at.x, o.f.z - at.z) < A.unison.r + o.r) this.wound(o, by, A.unison.damage);
  }
  /** What a blow of a player does to a foe. */
  private weigh(f: Foe, by: number, blow: Blow, damage: number): { damage: number; stopped?: boolean; push?: number } {
    const o = this.heroes[by]?.ofuda ?? [];
    let n = damage * (o.includes('glass') ? 1.4 : 1) * (o.includes('heavy') && blow === 'strike' ? 1.35 : 1);
    if (f.exposed > this.now) n *= A.boss.exposed;
    if (f.kind === 'armour' && f.stun < this.now && (blow === 'fast' || blow === 'third' || blow === 'bolt')) {
      // The shield is always in front of it.
      const p = this.who[by]!;
      const front = Math.abs(angle(Math.atan2(p.x - f.f.x, p.z - f.f.z) - f.yaw)) < 1.25;
      if (front) return { damage: 0, stopped: true };
    }
    if (isNext(f.kind)) {
      const own = nextWeigh(this, f, by, blow, n);
      if (own) return own;
    }
    if (f.kind === 'nurikabe' && f.exposed <= this.now) {
      const p = this.who[by]!;
      if (Math.abs(angle(Math.atan2(p.x - f.f.x, p.z - f.f.z) - f.yaw)) < 1.2) n *= 0.35;
    }
    if ((f.kind === 'red' || f.kind === 'blue') && f.mind.down) n = 0;
    return { damage: n };
  }
  private weighHero(i: number, by: number, blow: Blow, damage: number): { damage: number; stopped?: boolean; push?: number } {
    const h = this.heroes[i]!;
    if (h.safe > this.now) return { damage: 0, stopped: true };
    if (h.shell && damage > 0) {
      h.shell = false;
      h.safe = this.now + A.safeMs;
      return { damage: 0, stopped: true };
    }
    h.safe = this.now + A.safeMs;
    const f = this.foes[by - HEROES], more = 1 + this.deep * A.deep.damage;
    if (f?.kind === 'crow') return { damage: A.foes.crow.damage * more, push: 9.5 };
    if (f && (blow === 'bolt' || blow === 'blast') && f.mind.shot) return { damage: f.mind.shot * more };
    return { damage: damage * more };
  }
  /** A zone, or a bite, reaches a player. */
  hurt(by: Foe, i: number, harm: Harm): string {
    if (this.heroes[i]!.safe > this.now) return 'safe';
    const how = this.combat.harm(by.slot, i, harm, this.now);
    if (how !== 'dodge') this.heroes[i]!.safe = Math.max(this.heroes[i]!.safe, this.now + (how === 'hit' ? A.safeMs : 300));
    return how;
  }
  /** A foe has no health left. */
  private slain(f: Foe, by: number) {
    const h = this.heroes[by];
    if (f.kind === 'red' || f.kind === 'blue') {
      if (f.mind.down) return;
      const other = this.standing().find((o) => o !== f && (o.kind === 'red' || o.kind === 'blue') && !o.mind.down);
      if (other) {
        // Not dead yet: it waits for its twin.
        f.f.hp = 1;
        this.hush(f);
        Object.assign(f.mind, { down: this.now });
        Object.assign(f, { veiled: true, stun: Infinity, wake: Infinity, pose: 'down' as const, goal: null, eyes: null, striking: 0 });
        this.say({ k: 'hp', slot: f.slot, hp: 0 });
        if (this.party === 1 || this.up().length === 1) {
          other.mind.rage = 1;
          this.say({ k: 'word', what: 'rage' });
        }
        return;
      }
      for (const o of this.standing()) if (o !== f && o.mind.down) this.remove(o, 'hit');
    }
    if (isNext(f.kind) && nextSlain(this, f)) return;
    if (h?.ofuda.includes('leech')) this.heal(by, 3);
    if (f.kind === 'wisp') return burst(this, f, by);
    // A false face: there was only fire behind it.
    if (f.kind === 'double' && !f.real) this.zone(f, { s: 'disc', x: f.f.x, z: f.f.z, r: 1.7 }, 'curse', 450, { damage: 9, push: 7, lift: 1.6, stun: 320 }, { stay: 200, tied: false });
    if (this.plan.curse === 'embers' && small(f.kind)) this.zone(f, { s: 'disc', x: f.f.x, z: f.f.z, r: 1.3 }, 'fire', 500, { damage: 6, push: 2, lift: 0, stun: 120 }, { stay: 2600, every: 700, tied: false });
    this.remove(f, 'hit');
  }
  /** A player has no health left. */
  private fallen(i: number) {
    const h = this.heroes[i]!;
    if (h.state !== 'up') return;
    h.f.hp = 0;
    if (this.saved(i)) return;
    if (this.lamp?.by === i) this.setDown(this.lamp, h.f);
    this.combat.calm(i, this.now);
    if (this.party > 1 && h.lifts > 0 && this.up().length > 1) {
      Object.assign(h, { state: 'down', downAt: this.now, lifted: 0 });
      this.say({ k: 'down', who: i });
      return this.doors.changed();
    }
    this.gone_(i, 'time');
  }
  /** Over the edge. */
  private drop(i: number) {
    const h = this.heroes[i]!;
    if (this.lamp?.by === i) this.setDown(this.lamp, this.map.start);
    this.combat.calm(i, this.now);
    if (this.saved(i, true)) return;
    h.f.hp = 0;
    this.gone_(i, 'fall');
  }
  /** Alone, once: the charm of return. */
  private saved(i: number, fell = false): boolean {
    const h = this.heroes[i]!;
    if (!h.charm) return false;
    h.charm = false;
    h.f.hp = Math.min(h.max, A.charm);
    h.safe = this.now + 2500;
    if (fell) {
      const at = this.firm(h.f);
      Object.assign(h.f, { x: at.x, z: at.z, y: 0, seen: this.now, shove: null, stunned: 0 });
      this.say({ k: 'warp', who: i, x: cent(at.x), z: cent(at.z) });
    }
    this.say({ k: 'charm', who: i });
    this.doors.changed();
    return true;
  }
  /** The nearest floor that will still be there. */
  private firm(p: { x: number; z: number }) {
    const spots = this.map.slabs.filter((s) => !s.thin && !s.ring && !this.gone.has(s.id)).map((s) => (s.r0 ? { x: Math.sin((s.a0! + s.a1!) / 2) * ((s.r0 + s.r!) / 2), z: Math.cos((s.a0! + s.a1!) / 2) * ((s.r0 + s.r!) / 2) } : { x: s.x, z: s.z }));
    return spots.sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0] ?? this.map.start;
  }
  private gone_(i: number, how: 'fall' | 'time') {
    this.heroes[i]!.state = 'out';
    this.say({ k: 'out', who: i, how });
    this.doors.changed();
    this.lost();
  }
  /** Nobody on their feet: it ends here. */
  private lost() {
    if (this.phase === 'over' || this.up().length) return;
    if (this.phase === 'pick' && this.heroes.some((h) => !h.left)) return;
    this.finish(false);
  }

  // -------------------------------------------------------------------------
  // Time

  tick(now: number) {
    const dt = Math.min(0.25, Math.max(0, (now - this.last) / 1000));
    this.now = this.last = now;
    this.heroes.forEach((h, i) => {
      if (!h.left && this.phase !== 'over' && h.f.seen < now - A.silenceMs) this.leave(i, now);
    });
    if (this.phase === 'ready' && now >= this.until) {
      this.phase = 'play';
      this.until = Infinity;
      for (const h of this.heroes) h.f.seen = Math.min(h.f.seen, now);
      this.script = this.doors.script?.(this) ?? (this.map.kind === 'boss' ? bossFloor(this) : FLOOR_SCRIPTS[this.map.kind](this));
      this.wake = now;
      this.doors.changed();
    }
    if (this.phase === 'over' && this.end?.won && this.heroes.some((h) => h.picked) && (now >= this.until || this.heroes.every((h) => h.picked || h.left))) return this.below();
    if (this.phase === 'pick' && (now >= this.until || this.heroes.every((h) => h.picked))) {
      for (const [i, h] of this.heroes.entries()) if (!h.picked) this.choose(i, 0);
      return this.enter(this.floor + 1);
    }
    if (this.phase !== 'play') return;
    this.played += dt * 1000;
    this.combat.tick(now);
    if (this.phase === 'play') this.crumble();
    for (const f of this.standing()) if (this.phase === 'play' && this.foes[f.slot - HEROES] === f) this.live(f, dt);
    if (this.phase === 'play') this.land1();
    if (this.phase === 'play') this.lift(dt);
    if (this.phase === 'play') this.around(dt);
    if (this.phase === 'play' && this.script && now >= this.wake) {
      const r = this.script.next();
      if (r.done) this.clear();
      else this.wake = now + r.value;
    }
  }
  /** Danger lands. */
  private land1() {
    for (const z of [...this.zones]) {
      if (this.phase !== 'play') return;
      if (this.now < z.at || !this.zones.includes(z)) continue;
      const age = this.now - z.at;
      if (z.by < HEROES) {
        for (const f of this.standing()) {
          if (f.high || f.veiled || (z.next.get(f.slot) ?? 0) > this.now || !inShape(z.shape, f.f.x, f.f.z, age, f.r)) continue;
          z.next.set(f.slot, this.now + z.every);
          this.wound(f, z.by, z.harm.damage);
        }
      } else {
        // What it was may be gone, its fire is still here.
        const by = this.foes[z.by - HEROES] ?? { slot: z.by } as Foe;
        for (const i of this.up()) {
          const p = this.who[i]!;
          if ((z.next.get(i) ?? 0) > this.now || p.y > z.low || p.y < -0.6 || !inShape(z.shape, p.x, p.z, age)) continue;
          const how = z.harm.damage ? this.hurt(by, i, z.shape.s === 'wave' || z.shape.s === 'disc' ? { ...z.harm, from: z.shape } : z.harm) : 'hit';
          if (how === 'safe') continue;
          z.next.set(i, this.now + z.every);
          z.then?.(i, how);
          if (this.phase !== 'play') return;
        }
      }
      if (this.now >= z.end) this.zones = this.zones.filter((o) => o !== z);
    }
  }
  /** One moment in the life of a foe. */
  private live(f: Foe, dt: number) {
    const p = f.f;
    p.guard = p.shove = null;
    // Thrown by a blow, it slides; over the edge it falls.
    const push = Math.hypot(f.knock.x, f.knock.z);
    if (push > 0.3) {
      p.x += f.knock.x * dt;
      p.z += f.knock.z * dt;
      const fade = Math.exp(-dt * 4.5);
      f.knock.x *= fade;
      f.knock.z *= fade;
      this.bump(f);
    }
    if (!f.high && !f.heavy && !f.veiled && !this.land(p.x, p.z)) return this.remove(f, 'fall');
    if (this.now < f.stun) return;
    if (this.now >= f.wake) {
      if (f.pose === 'rise') Object.assign(f, { veiled: false, pose: 'idle' });
      if (f.pose === 'stun' || f.pose === 'hurt') f.pose = 'idle';
      const r = f.brain.next();
      if (this.foes[f.slot - HEROES] !== f || this.phase !== 'play') return;
      if (r.done) {
        f.brain = this.think(f);
        f.wake = this.now + 120;
      } else if (this.now >= f.stun) f.wake = this.now + r.value;
    }
    const g = f.goal;
    const to = g && (g.who !== undefined ? this.who[g.who]! : { x: g.x!, z: g.z! });
    const look = f.eyes != null ? this.who[f.eyes] : null;
    if (g && to) {
      const by = f.high || far0(p, to) < 1 ? to : detour((x, z) => this.land(x, z), p, to, this.map.ways);
      const dx = by.x - p.x, dz = by.z - p.z, far = by === to ? Math.hypot(dx, dz) : 99;
      f.yaw += angle(Math.atan2(dx, dz) - f.yaw) * Math.min(1, dt * 7);
      if (far > g.keep) this.walk(f, Math.atan2(dx, dz), Math.min(far - g.keep, f.speed * g.pace * this.pace * dt));
      if (f.pose === 'idle' || f.pose === 'walk') f.pose = far > g.keep + 0.05 ? 'walk' : 'idle';
    } else {
      if (look) f.yaw += angle(Math.atan2(look.x - p.x, look.z - p.z) - f.yaw) * Math.min(1, dt * 5);
      if (f.pose === 'walk') f.pose = 'idle';
    }
  }
  /** Towards there, around holes and pillars. */
  private walk(f: Foe, way: number, far: number) {
    const p = f.f;
    for (const off of f.high ? [0] : [0, 0.6, -0.6, 1.2, -1.2]) {
      const x = p.x + Math.sin(way + off) * far, z = p.z + Math.cos(way + off) * far;
      const ahead = f.r * 0.8;
      if (!f.high && !this.land(x + Math.sin(way + off) * ahead, z + Math.cos(way + off) * ahead)) continue;
      p.x = x;
      p.z = z;
      return this.bump(f);
    }
  }
  /** Out of the pillars and of each other. */
  private bump(f: Foe) {
    const p = f.f;
    if (f.high) return;
    const out = (x: number, z: number, r: number, k = 1) => {
      const dx = p.x - x, dz = p.z - z, far = Math.hypot(dx, dz), gap = r + f.r;
      if (far >= gap || far < 0.001) return;
      p.x += (dx / far) * (gap - far) * k;
      p.z += (dz / far) * (gap - far) * k;
    };
    for (const s of this.map.posts) out(s.x, s.z, s.r);
    for (const o of this.standing()) if (o !== f && !o.high) out(o.f.x, o.f.z, o.r, 0.4);
  }
  private crumble() {
    for (const [id, c] of this.cracks) {
      if (this.now < c.at) continue;
      if (this.gone.has(id)) {
        this.gone.delete(id);
        this.cracks.delete(id);
        this.say({ k: 'floor', ids: [id], gone: false });
      } else {
        this.gone.add(id);
        this.say({ k: 'floor', ids: [id], gone: true });
        if (c.back) c.at = this.now + A.crumble.backMs;
        else this.cracks.delete(id);
      }
    }
  }
  /** On their feet again. */
  raise(i: number, by: number) {
    const h = this.heroes[i]!;
    Object.assign(h, { state: 'up', lifted: 0, safe: this.now + 2000 });
    Object.assign(h.f, { hp: Math.min(h.max, A.down.back), seen: this.now, stunned: 0, shove: null });
    this.say({ k: 'lift', who: i, by });
    this.doors.changed();
  }
  /** Friends lift who is down; whoever waits too long is left behind. */
  private lift(dt: number) {
    for (const [i, h] of this.heroes.entries()) {
      if (h.state !== 'down') continue;
      const near = this.up().find((o) => Math.hypot(this.who[o]!.x - h.f.x, this.who[o]!.z - h.f.z) < A.down.reach && this.who[o]!.stunned < this.now);
      h.lifted = near === undefined ? Math.max(0, h.lifted - dt * 1000) : h.lifted + dt * 1000;
      if (near !== undefined) h.downAt += dt * 1000;
      if (h.lifted >= A.down.liftMs) {
        h.lifts--;
        this.raise(i, near!);
      } else if (this.now - h.downAt > A.down.ms) this.gone_(i, 'time');
      if (this.phase !== 'play') return;
    }
    if (!this.up().length) this.lost();
  }
  /** Lantern, fires, trails, winds, threads. */
  private around(dt: number) {
    for (const i of this.up()) {
      const h = this.heroes[i]!;
      if (h.trail < this.now || Math.floor(this.now / 130) === Math.floor((this.now - dt * 1000) / 130)) continue;
      const id = ++this.serial, shape: ZoneShape = { s: 'disc', x: cent(h.f.x), z: cent(h.f.z), r: 0.75 };
      this.zones.push({ id, by: i, shape, look: 'fire', at: this.now, end: this.now + 2400, every: 450, harm: { damage: 4, push: 0, lift: 0, stun: 0 }, low: 1, next: new Map(), tied: false });
      this.say({ k: 'danger', id, by: i, shape, look: 'fire', ms: 0, stay: 2400 });
    }
    const l = this.lamp, fires = this.map.fires;
    if (l && fires) {
      if (l.by != null) [l.x, l.z] = [this.who[l.by]!.x, this.who[l.by]!.z];
      const at = fires.findIndex(([x, z], i) => !this.fires.has(i) && Math.hypot(x - l.x, z - l.z) < A.light.reach);
      if (at !== l.at) Object.assign(l, { at, fill: 0 });
      else if (at >= 0 && (l.fill += dt * 1000) >= A.light.fillMs) {
        this.fires.add(at);
        this.say({ k: 'fire', n: at });
        // The last one: the room is bright, hands are free.
        if (this.fires.size === fires.length) {
          this.lamp = null;
          this.say({ k: 'lamp', x: 0, z: 0, by: null });
        }
        this.doors.changed();
      }
    }
    if (this.plan.curse === 'gale' && this.map.kind !== 'dark' && this.now > this.nextGust) {
      this.nextGust = this.now + this.between(10_000, 15_000);
      const a = this.random() * Math.PI * 2;
      this.gust(Math.sin(a), Math.cos(a), 2.6, 1500);
    }
    if (this.plan.curse === 'thin' && this.map.kind !== 'boss' && this.map.kind !== 'bridges' && this.map.slabs.length > 4 && this.now > this.nextGust) {
      this.nextGust = this.now + this.between(6000, 9000);
      const p = this.who[this.pick(this.up())]!, id = this.under(p.x, p.z);
      if (id !== null) this.crack([id], 2200, true);
    }
    const t = this.thread;
    if (t) {
      const a = this.who[t.a]!, b = t.b == null ? { x: t.x, z: t.z } : this.who[t.b]!;
      const lost = this.heroes[t.a]!.state !== 'up' || (t.b != null && this.heroes[t.b]!.state !== 'up');
      const dx = b.x - a.x, dz = b.z - a.z, long = dx * dx + dz * dz || 1;
      const k = Math.max(0, Math.min(1, ((t.boss.f.x - a.x) * dx + (t.boss.f.z - a.z) * dz) / long));
      const cut = Math.hypot(a.x + dx * k - t.boss.f.x, a.z + dz * k - t.boss.f.z) < 0.75 && k > 0.05 && k < 0.95 && long > 4;
      if (cut || lost || this.now > t.until || !this.standing().includes(t.boss)) {
        this.say({ k: 'thread', a: t.a, b: t.b, x: t.x, z: t.z, on: false });
        this.thread = null;
        if (cut) this.expose(t.boss, 4200);
      }
    }
  }

  // -------------------------------------------------------------------------
  // For the pages

  view(now: number): AbyssView {
    return {
      id: 0, week: this.plan.week, hard: this.hard, phase: this.phase, left: Number.isFinite(this.until) ? Math.max(0, Math.round(this.until - now)) : 0, floor: this.floor + 1,
      who: this.heroes.map((h) => ({ handle: h.f.handle, name: h.f.name, aura: h.f.aura, style: h.f.style, ...(h.f.move ? { move: h.f.move } : {}), cls: h.f.own ?? undefined, hp: Math.max(0, Math.round(h.f.hp)), max: h.max, ki: Math.floor(h.f.ki), state: h.state, lifts: h.lifts, charm: h.charm, ofuda: [...h.ofuda], picked: h.picked, ...(h.pal ? { pal: { ...h.pal } } : {}) })),
      foes: this.toCome + this.standing().length, gone: [...this.gone], fires: [...this.fires], lamp: this.lamp && { x: cent(this.lamp.x), z: cent(this.lamp.z), by: this.lamp.by },
      ...(this.phase === 'pick' ? { offer: this.offer } : {}), ms: Math.round(this.played), ...(this.end ? { end: this.end } : {}),
    };
  }
  /** Where foes and players are, ten times a second. */
  places(): { f: FoeAt[]; p: [number, ...number[]][] } {
    const c = (n: number) => Math.round(n * 100);
    return {
      f: this.standing().map((f) => [f.slot, c(f.f.x), c(f.f.z), c(f.y), c(angle(f.yaw)), FOE_POSES.indexOf(f.pose)]),
      p: this.heroes.flatMap((h, i) => (h.left || h.state === 'out' ? [] : [[i, c(h.f.x), c(h.f.z), c(h.f.y), c(h.yaw), h.moveCode]])),
    };
  }
}

const far0 = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
/** Where to go first when there is a hole on the straight way: through the middle of the room, or along its axis. */
export function detour(land: (x: number, z: number) => boolean, from: { x: number; z: number }, to: { x: number; z: number }, ways: readonly { x: number; z: number }[] = []): { x: number; z: number } {
  const open = (b: { x: number; z: number }) => {
    const far = far0(from, b), n = Math.ceil(far / 0.6);
    const side = far > 0.01 ? { x: ((b.z - from.z) / far) * 0.45, z: (-(b.x - from.x) / far) * 0.45 } : { x: 0, z: 0 };
    for (let i = 1; i < n; i++) {
      const x = from.x + ((b.x - from.x) * i) / n, z = from.z + ((b.z - from.z) * i) / n;
      if (!land(x + side.x, z + side.z) || !land(x - side.x, z - side.z)) return false;
    }
    return true;
  };
  if (open(to)) return to;
  for (const c of [{ x: 0, z: to.z }, { x: 0, z: 0 }, { x: 0, z: from.z }]) if (!ways.length && far0(from, c) > 0.8 && land(c.x, c.z) && open(c)) return c;
  const way = ways.filter((c) => far0(from, c) > 0.5 && open(c)).sort((a, b) => far0(a, to) - far0(b, to))[0];
  return way ?? to;
}

const cent = (n: number) => Math.round(n * 100) / 100;

/** A wisp bursts: near it nobody is safe, its friends neither. */
export function burst(r: AbyssRun, f: Foe, by = -1, all = true) {
  const { x, z } = f.f;
  r.remove(f, 'burst');
  if (all) for (const i of r.up()) if (Math.hypot(r.who[i]!.x - x, r.who[i]!.z - z) < 1.9) r.hurt(f, i, { damage: A.foes.wisp.damage, push: 9, lift: 2.4, stun: 420, from: { x, z }, heavy: true });
  for (const o of r.standing()) if (Math.hypot(o.f.x - x, o.f.z - z) < 2.3 + o.r) r.wound(o, by, 28);
}
