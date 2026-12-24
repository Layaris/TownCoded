import { Combat, believable, fighter, readMove, rested, rocksOf, type BlowEvent, type Fighter, type FighterInfo } from './combat.js';
import { islandReach, landOf, seeded } from './ground.js';
import { RULES } from './rules.js';
import type { TreasureView } from './treasure.js';
import { STROLL_MOVE, type StrollStep } from './stroll.js';

/**
 * The games played on foot by everyone on an island: tag, hide and seek, king of the hill, the firework bomb and the ghost. As in a duel
 * the pages steer and send positions; this machine, on the server, decides who was touched, found, pushed or caught and
 * who won. It knows nothing of sockets, tokens or clocks. Two players are enough for all of them; the ghost needs one.
 */
export const ISLE_GAMES = ['tag', 'hide', 'hill', 'bomb', 'ghost'] as const;
export type IsleGameKind = (typeof ISLE_GAMES)[number];
/** The ones a player can start. The ghost comes when it likes. */
export const OPEN_GAMES = ['tag', 'hide', 'hill', 'bomb'] as const;
export const isOpenGame = (x: unknown): x is (typeof OPEN_GAMES)[number] => (OPEN_GAMES as readonly unknown[]).includes(x);

/** What a hiding spirit can look like: the same things stand around the island as decoys. */
export const SHAPES = ['lantern', 'bush', 'barrel', 'crate', 'rock', 'bonsai'] as const;
export type Shape = (typeof SHAPES)[number];

export interface GamePlayer extends FighterInfo {
  /** Tag: seconds with it (fewer is better). Hide: seconds hidden, or spirits found. Hill: seconds on top. Bomb: explosions escaped. Ghost: veils. */
  score: number;
  /** Found, or gone home. */
  out: boolean;
  shape: Shape | null;
}
export interface GameView {
  id: number;
  kind: IsleGameKind;
  island: number;
  /** Part of the game night: double tokens. */
  night: boolean;
  /** `gather`: waiting for players. `hide`: the seeker is blindfolded. */
  phase: 'gather' | 'ready' | 'hide' | 'go' | 'over';
  left: number;
  who: GamePlayer[];
  /** Who has it (tag, bomb) or seeks (hide): a place in `who`. */
  it: number | null;
  /** The top of the hill now, and who is alone on it. */
  hill: { x: number; z: number; on: number | null } | null;
  ki: number[];
  /** How near the bomb is to going off, 0 to 3 (never the exact time), and the lives of each player. */
  bomb: { heat: number; lives: number[] } | null;
  /** Objects already looked into. */
  open: number[];
  ghost: { x: number; z: number; yaw: number; veils: number; of: number } | null;
  end: { winners: number[]; /** Too short to count: too many left. */ off: boolean; tokens?: number[] } | null;
}
export type GameEvent =
  | { k: 'join' | 'gone'; who: number }
  | { k: 'tag'; by: number; who: number }
  | { k: 'found'; by: number; who: number }
  | { k: 'wrong'; by: number; prop: number }
  | { k: 'nothing'; by: number }
  | { k: 'shape'; who: number }
  | { k: 'move' }
  | { k: 'veil'; who: number; x: number; z: number }
  | { k: 'blow'; e: BlowEvent }
  /** The bomb went off in these hands. `push`: tiles a second (x, z, up) for whoever was thrown, by place in `who`. */
  | { k: 'boom'; who: number; x: number; z: number; out: boolean; push: [number, number, number, number][] }
  /** A new bomb is lit. */
  | { k: 'lit'; who: number }
  | { k: 'end' };
export type GameMessage = { type: 'game'; g: GameView; e?: GameEvent };
/** Where the ghost is, ten times a second: x, z, heading, in hundredths. */
export type GhostMessage = { type: 'ghost'; at: [number, number, number] };
/** Something thrown: from, to (x, y, z) and how long it flies. Then who it hit, if anyone. */
export type TossMessage = { type: 'toss'; id: number; from: string; at: [number, number, number]; to: [number, number, number]; ms: number };
export type SplatMessage = { type: 'splat'; id: number; who: string; push: [number, number, number]; stun: number };

export type GameWord = 'shape' | 'grab' | 'leave';
/** A command from a walking page: a word, or a throw with its heading. */
export function readPlay(message: unknown): { word: GameWord } | { toss: number } | null {
  if (typeof message !== 'string' || message.length > 24) return null;
  const word = /^\{"g":"(shape|grab|leave)"\}$/.exec(message)?.[1];
  if (word) return { word: word as GameWord };
  const toss = /^\{"t":(-?\d{1,4})\}$/.exec(message)?.[1];
  return toss ? { toss: Number(toss) / 100 } : null;
}

const round = (n: number) => Math.round(n * 100) / 100;
/** Benches and lamps of the square: nobody bumps into them, but a hill or a decoy would stand right through them. */
const FURNITURE = [...[-60, 31].map((deg) => ({ deg, d: 6.35, r: 0.95 })), ...[0, 60, 120, 180, 240, 300].map((deg) => ({ deg, d: 5.5, r: 0.25 }))]
  .map(({ deg, d, r }) => ({ x: Math.cos((deg * Math.PI) / 180) * d, z: Math.sin((deg * Math.PI) / 180) * d, r }));
const freeOf = (island: number, rings: number) => {
  const land = landOf(island, rings);
  const rocks = [...rocksOf(island), ...FURNITURE];
  return (x: number, z: number, room: number) => {
    const d = Math.hypot(x, z);
    const out = (d + room + 0.5) / (d || 1);
    return land(x * out, z * out) && rocks.every((s) => Math.hypot(s.x - x, s.z - z) > s.r + room);
  };
};

/** The decoys of a hide and seek: pure numbers, so every page draws the same ones the server knows. */
export function hideProps(id: number, island: number, rings: number): { x: number; z: number; yaw: number; shape: Shape }[] {
  const random = seeded(`hide-${island}-${id}`);
  const free = freeOf(island, rings);
  const out: { x: number; z: number; yaw: number; shape: Shape }[] = [];
  for (let tries = 0; tries < 900 && out.length < RULES.isle.hide.props; tries++) {
    const a = random() * Math.PI * 2, d = 3 + random() * 13.5;
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (!free(x, z, 0.75) || out.some((p) => Math.hypot(p.x - x, p.z - z) < 2.6)) continue;
    out.push({ x: round(x), z: round(z), yaw: round(random() * 6.28), shape: SHAPES[out.length % SHAPES.length]! });
  }
  return out;
}

/** Places wide enough for the hill, away from the last one. */
export function hillSpots(island: number, rings: number): { x: number; z: number }[] {
  const free = freeOf(island, rings);
  const out: { x: number; z: number }[] = [];
  for (const room of [RULES.isle.hill.r + 0.25, RULES.isle.hill.r - 0.35, 1.4]) {
    for (let d = 3; d < 17; d += 0.5)
      for (let deg = 0; deg < 360; deg += 6) {
        const x = Math.cos((deg * Math.PI) / 180) * d, z = Math.sin((deg * Math.PI) / 180) * d;
        if (free(x, z, room) && out.every((p) => Math.hypot(p.x - x, p.z - z) > 2)) out.push({ x: round(x), z: round(z) });
      }
    if (out.length >= 3) break;
  }
  return out;
}

interface Player extends Fighter {
  here: boolean;
  gone: number;
  heard: number;
  out: boolean;
  /** Milliseconds, or a count (ghost, seeker). */
  score: number;
  shape: Shape | null;
  /** Cannot be touched before this. */
  safe: number;
  slid: number;
  lives: number;
  /** Fell off or came back: the next place on land is believed wherever it is. */
  lost: boolean;
}
export interface GameResult {
  handle: string;
  won: boolean;
  tokens: number;
  points: number;
}

export class IsleGame {
  phase: GameView['phase'] = 'gather';
  until: number;
  end: GameView['end'] = null;
  readonly who: Player[] = [];
  it: number | null = null;
  private hill: GameView['hill'] = null;
  private nextHill = 0;
  private open: number[] = [];
  private props: ReturnType<typeof hideProps> = [];
  private ghost: { x: number; z: number; yaw: number; veils: number; of: number; at: number; safe: number; held: number; goal: { x: number; z: number } } | null = null;
  private combat: Combat | null = null;
  /** When it was lit and when it goes off. */
  private fuse: { from: number; at: number; max: number; heat: number } | null = null;
  private relight = 0;
  private lastBoom: number | null = null;
  private began = 0;
  private last = 0;
  private said = 0;
  private readonly land: (x: number, z: number) => boolean;

  constructor(
    readonly id: number,
    public kind: IsleGameKind,
    readonly island: number,
    private readonly rings: number,
    readonly night: boolean,
    now: number,
    private readonly tell: (view: GameView, event?: GameEvent) => void,
    private readonly random: () => number = Math.random,
    /** Not the one to begin again, if there is a choice. */
    private readonly notFirst: string | null = null,
  ) {
    this.land = landOf(island, rings);
    this.until = now + (night ? RULES.isle.night.gatherMs : RULES.isle.gatherMs);
    if (kind === 'ghost') this.start(now);
  }

  view(now: number): GameView {
    const seconds = this.kind !== 'ghost' && this.kind !== 'bomb';
    return {
      id: this.id,
      kind: this.kind,
      island: this.island,
      night: this.night,
      phase: this.phase,
      left: Math.max(0, this.until - now),
      who: this.who.map((p, i) => ({ handle: p.handle, name: p.name, aura: p.aura, style: p.style, out: p.out, shape: p.shape, score: seconds && !(this.kind === 'hide' && i === this.it) ? Math.round(p.score / 1000) : p.score })),
      it: this.it,
      hill: this.hill,
      ki: this.kind === 'hill' ? this.who.map((p) => Math.floor(p.ki)) : [],
      bomb: this.kind === 'bomb' ? { heat: this.fuse?.heat ?? 0, lives: this.who.map((p) => p.lives) } : null,
      open: this.open,
      ghost: this.ghost && { x: round(this.ghost.x), z: round(this.ghost.z), yaw: round(this.ghost.yaw), veils: this.ghost.veils, of: this.ghost.of },
      end: this.end,
    };
  }
  private say(now: number, event?: GameEvent) {
    this.said = now;
    this.tell(this.view(now), event);
  }
  at(handle: string) {
    return this.who.findIndex((p) => p.handle === handle);
  }
  private get active() {
    return this.who.map((p, i) => ({ p, i })).filter(({ p }) => !p.out);
  }
  /** Joining is open while players gather, and always for the ghost. */
  get opened() {
    return this.phase === 'gather' || (this.kind === 'ghost' && this.phase !== 'over');
  }

  join(i: FighterInfo, here: boolean, now: number): void {
    const known = this.at(i.handle);
    if (known >= 0) {
      // Back after leaving the ghost, or while still gathering.
      const p = this.who[known]!;
      if (here) Object.assign(p, { here: true, heard: now, seen: now, lost: true });
      if (p.out && this.opened) Object.assign(p, { out: false });
      return this.say(now);
    }
    if (!this.opened) return;
    this.who.push({ ...fighter(i, now), here, gone: now, heard: now, out: false, score: 0, shape: null, safe: 0, slid: -1e9, lives: 0, lost: true });
    this.say(now, { k: 'join', who: this.who.length - 1 });
  }
  away(handle: string, now: number) {
    const p = this.who[this.at(handle)];
    if (p) Object.assign(p, { here: false, gone: now });
  }

  leave(handle: string, now: number): void {
    const i = this.at(handle);
    const p = this.who[i];
    if (!p || p.out || this.phase === 'over') return;
    if (this.phase === 'gather') {
      this.who.splice(i, 1);
      return this.say(now);
    }
    const seeker = this.kind === 'hide' && this.it === i;
    p.out = true;
    p.here = false;
    // Whoever leaves takes no prize.
    p.score = -1;
    if (this.kind === 'ghost') return this.say(now, { k: 'gone', who: i });
    const rest = this.active;
    // The seeker went home: whoever is still hidden wins. Only one left: theirs is the game.
    if (seeker || rest.length < 2) return this.finish(rest.map((r) => r.i), now);
    if (this.it === i && this.kind === 'bomb' && !this.fuse) this.it = null;
    else if (this.it === i) this.pass(rest[Math.floor(this.random() * rest.length)]!.i, now);
    this.say(now, { k: 'gone', who: i });
  }

  /** Enough waiting: whoever is on foot plays. */
  start(now: number): void {
    const r = RULES.isle;
    if (this.phase !== 'gather') return;
    for (const p of [...this.who]) if (!p.here) this.who.splice(this.who.indexOf(p), 1);
    if (this.kind !== 'ghost' && this.who.length < 2) {
      // On the game night nobody is left without a game.
      if (this.night && this.who.length) this.kind = 'ghost';
      else return this.finish([], now);
    }
    this.phase = 'ready';
    this.until = now + r.readyMs;
    for (const p of this.who) Object.assign(p, rested(), { ki: 0, heard: now });
    if (this.kind === 'bomb') {
      const { lives } = r.bomb;
      for (const p of this.who) p.lives = lives[Math.min(lives.length, this.who.length - 1) - 1]!;
    }
    if (this.kind === 'tag' || this.kind === 'hide' || this.kind === 'bomb') {
      const pool = this.who.map((_, i) => i).filter((i) => this.who[i]!.handle !== this.notFirst);
      this.it = (pool.length ? pool : [0])[Math.floor(this.random() * Math.max(1, pool.length))]!;
    }
    if (this.kind === 'hide') {
      this.props = hideProps(this.id, this.island, this.rings);
      this.phase = 'hide';
      this.until = now + r.hide.hideMs;
      this.who.forEach((p, i) => i !== this.it && (p.shape = SHAPES[Math.floor(this.random() * SHAPES.length)]!));
    }
    if (this.kind === 'hill') {
      this.moveHill();
      this.combat = new Combat(this.who, this.island, this.rings, {
        on: () => this.phase === 'go',
        say: (at, e) => this.say(at, { k: 'blow', e }),
        plays: (i) => !this.who[i]!.out,
        fell: (i) => void (this.who[i]!.lost = true),
      });
    }
    if (this.kind === 'ghost') {
      const at = this.farPlace();
      this.ghost = { ...at, yaw: 0, veils: this.veils, of: this.veils, at: now, safe: 0, held: 0, goal: at };
    }
    this.say(now);
  }

  /** More hunters, more veils. */
  private get veils() {
    const { veils, maxVeils } = RULES.isle.ghost;
    return Math.min(maxVeils, veils + Math.max(0, this.active.length - 1));
  }

  private moveHill() {
    const spots = hillSpots(this.island, this.rings);
    const old = this.hill;
    const mid = this.active.length ? { x: this.active.reduce((n, { p }) => n + p.x, 0) / this.active.length, z: this.active.reduce((n, { p }) => n + p.z, 0) / this.active.length } : { x: 0, z: 0 };
    // Fair for everyone: near the middle of the players at first, then somewhere else.
    const pool = spots.filter((s) => !old || Math.hypot(s.x - old.x, s.z - old.z) > 6).sort((a, b) => Math.hypot(a.x - mid.x, a.z - mid.z) - Math.hypot(b.x - mid.x, b.z - mid.z));
    const pick = pool[Math.floor(this.random() * Math.min(pool.length, old ? pool.length : 4))] ?? spots[0] ?? { x: 0, z: 8 };
    this.hill = { ...pick, on: null };
  }

  /** A place for the ghost, as far as possible from everybody. */
  private farPlace(): { x: number; z: number } {
    let best = { x: 0, z: 8 }, far = -1;
    for (let i = 0; i < 24; i++) {
      const a = this.random() * Math.PI * 2, d = 4 + this.random() * 12;
      const at = { x: Math.cos(a) * d, z: Math.sin(a) * d };
      const near = Math.min(20, ...this.active.map(({ p }) => Math.hypot(p.x - at.x, p.z - at.z)));
      if (near > far && this.land(at.x * 1.1, at.z * 1.1)) [best, far] = [at, near];
    }
    return best;
  }

  /** A position from a page. False when the spirit cannot be there: nobody is told. */
  step(handle: string, at: StrollStep, now: number): boolean {
    const i = this.at(handle);
    const p = this.who[i];
    if (!p) return true;
    p.heard = now;
    const x = at[0] / 100, z = at[1] / 100, y = at[2] / 100;
    const playing = this.phase === 'go' || this.phase === 'hide' || this.phase === 'ready';
    const ground = this.land(x, z);
    // Whoever has fallen comes back anywhere on land. After a while without a believable step the page is right.
    if (playing && !p.out && !p.lost && now - p.seen < 2500 && !believable(p, at, now, i === this.it && (this.kind === 'tag' || this.kind === 'bomb') ? RULES.isle[this.kind].pace : 1)) return false;
    if (at[4] === STROLL_MOVE.slide && now - p.slid > RULES.stroll.slide.cooldown * 1000 - 200) {
      p.slid = now;
      p.swift = Math.max(p.swift, now + 800);
    }
    if (p.lost && ground && y > -0.4) p.lost = false;
    Object.assign(p, { x, z, y, seen: now });
    this.combat?.moved(p, now);
    if (y < RULES.fight.fallen) p.lost = true;
    if (this.phase === 'go') this.touch(now);
    return true;
  }

  /** Thrown at or pushed: faster steps are believed for a while. */
  thrown(handle: string, now: number) {
    const p = this.who[this.at(handle)];
    if (p) Object.assign(p, { swift: now + 1200, stunned: now + RULES.isle.toss.stunMs });
  }
  /** Something thrown landed here: a ghost struck stops for a moment. */
  struck(x: number, z: number, now: number): boolean {
    const g = this.ghost;
    if (!g || this.phase !== 'go' || Math.hypot(g.x - x, g.z - z) > RULES.isle.toss.hit + 0.5) return false;
    g.held = now + RULES.isle.ghost.hitMs;
    return true;
  }
  /** For whoever throws: the ghost is a target too. */
  get ghostAt() {
    return this.phase === 'go' && this.ghost ? { x: this.ghost.x, y: 0.4, z: this.ghost.z } : null;
  }

  hear(handle: string, message: unknown, now: number): void {
    const i = this.at(handle);
    const p = this.who[i];
    if (!p || p.out) return;
    const play = readPlay(message);
    if (play && 'word' in play) {
      if (play.word === 'leave') return this.leave(handle, now);
      if (play.word === 'shape' && this.kind === 'hide' && i !== this.it && (this.phase === 'hide' || this.phase === 'go')) {
        p.shape = SHAPES[(SHAPES.indexOf(p.shape!) + 1) % SHAPES.length]!;
        return this.say(now, { k: 'shape', who: i });
      }
      if (play.word === 'grab') this.grab(i, now);
      return;
    }
    const move = readMove(message);
    if (move && move !== 'leave' && this.phase === 'go') this.combat?.press(i, move, now);
  }

  /** The seeker looks inside the nearest thing: a spirit, or only a lantern. */
  private grab(i: number, now: number) {
    const h = RULES.isle.hide;
    const p = this.who[i]!;
    if (this.kind !== 'hide' || i !== this.it || this.phase !== 'go' || now < p.stunned || now < p.busy) return;
    p.busy = now + h.restMs;
    let best: { far: number; prop?: number; who?: number } = { far: h.reach };
    const near = (x: number, z: number, what: { prop?: number; who?: number }) => {
      const far = Math.hypot(x - p.x, z - p.z);
      if (far < best.far) best = { far, ...what };
    };
    this.props.forEach((o, prop) => !this.open.includes(prop) && near(o.x, o.z, { prop }));
    this.active.forEach(({ p: q, i: who }) => who !== i && near(q.x, q.z, { who }));
    if (best.who != null) {
      const q = this.who[best.who]!;
      q.out = true;
      p.score++;
      if (this.active.length < 2) {
        this.say(now, { k: 'found', by: i, who: best.who });
        return this.finish([i], now);
      }
      return this.say(now, { k: 'found', by: i, who: best.who });
    }
    if (best.prop == null) return this.say(now, { k: 'nothing', by: i });
    this.open.push(best.prop);
    p.stunned = now + h.wrongMs;
    this.say(now, { k: 'wrong', by: i, prop: best.prop });
  }

  private pass(to: number, now: number) {
    const by = this.it;
    if (by != null) this.who[by]!.safe = now + RULES.isle[this.kind === 'bomb' ? 'bomb' : 'tag'].restMs;
    // It never goes off in hands that have just taken it, but nobody can keep it alive for ever.
    if (this.fuse) this.fuse.at = Math.min(this.fuse.max, Math.max(this.fuse.at, now + RULES.isle.bomb.graceMs));
    this.it = to;
    // A moment to get away before the new one can touch.
    this.who[to]!.busy = now + 600;
  }

  private touch(now: number) {
    const r = RULES.isle;
    if ((this.kind === 'tag' || this.kind === 'bomb') && this.it != null) {
      const a = this.who[this.it]!;
      if (now < a.busy || now < a.stunned) return;
      const hit = this.active.find(({ p, i }) => i !== this.it && now >= p.safe && now - p.slid > r.tag.slideMs && Math.hypot(p.x - a.x, p.z - a.z) <= r.tag.reach && Math.abs(p.y - a.y) < 1.4);
      if (!hit) return;
      const by = this.it;
      this.pass(hit.i, now);
      this.say(now, { k: 'tag', by, who: hit.i });
    } else if (this.kind === 'ghost' && this.ghost) {
      const g = this.ghost;
      if (now < g.safe) return;
      const hit = this.active.filter(({ p }) => Math.abs(p.y) < 1.9).map(({ p, i }) => ({ i, far: Math.hypot(p.x - g.x, p.z - g.z) })).sort((a, b) => a.far - b.far)[0];
      if (!hit || hit.far > r.ghost.reach) return;
      this.who[hit.i]!.score++;
      g.veils--;
      const at = { x: round(g.x), z: round(g.z) };
      if (g.veils > 0) {
        Object.assign(g, this.farPlace(), { safe: now + r.ghost.restMs, held: 0 });
        g.goal = { x: g.x, z: g.z };
      }
      this.say(now, { k: 'veil', who: hit.i, ...at });
      if (g.veils <= 0) this.finish([hit.i], now);
    }
  }

  private light(who: number, now: number) {
    const [least, most] = RULES.isle.bomb.fuseMs;
    const at = now + least! + this.random() * (most! - least!);
    this.it = who;
    this.fuse = { from: now, at, max: at + RULES.isle.bomb.overMs, heat: 0 };
  }
  /** Burns, goes off, and a new one is lit in other hands. */
  private burn(now: number) {
    const r = RULES.isle.bomb;
    if (!this.fuse) {
      if (now < this.relight) return;
      const rest = this.active.map(({ i }) => i);
      const pool = rest.filter((i) => i !== this.lastBoom);
      const who = pool[Math.floor(this.random() * pool.length)] ?? rest[0]!;
      this.light(who, now);
      this.who[who]!.busy = now + 900;
      return this.say(now, { k: 'lit', who });
    }
    const heat = Math.min(3, Math.floor(((now - this.fuse.from) / (this.fuse.at - this.fuse.from)) * 4));
    if (now < this.fuse.at) {
      if (heat <= this.fuse.heat) return;
      this.fuse.heat = heat;
      return this.say(now);
    }
    const it = this.it!;
    const p = this.who[it]!;
    p.lives--;
    p.out = p.lives <= 0;
    const push: [number, number, number, number][] = [];
    for (const { p: q, i } of this.who.map((p, i) => ({ p, i }))) {
      if (i !== it && q.out) continue;
      const far = Math.hypot(q.x - p.x, q.z - p.z);
      if (i !== it) q.score++;
      if (i !== it && (far > r.blast || Math.abs(q.y - p.y) > 2)) continue;
      // The one who had it goes up and towards the middle, where there is land; the others away from the bang.
      const [dx, dz] = i === it ? [-p.x, -p.z] : [q.x - p.x, q.z - p.z];
      const long = Math.hypot(dx, dz) || 1;
      const [side, up] = i === it ? [Math.min(r.throw[0]!, long), r.throw[1]!] : [r.push, 2.5];
      push.push([i, round((dx / long) * side), round((dz / long) * side), up]);
      Object.assign(q, { swift: now + 2600, stunned: now + r.stunMs });
    }
    this.lastBoom = it;
    this.it = null;
    this.fuse = null;
    this.relight = now + r.restartMs;
    this.say(now, { k: 'boom', who: it, x: round(p.x), z: round(p.z), out: p.out, push });
    const rest = this.active;
    if (rest.length < 2) this.finish(rest.map(({ i }) => i), now);
  }

  /** The ghost runs from whoever is near, along the island; it goes through houses, as ghosts do. */
  private roam(now: number) {
    const g = this.ghost!, r = RULES.isle.ghost;
    const dt = Math.min(0.25, (now - g.at) / 1000);
    if (dt < 0.09) return;
    g.at = now;
    if (now < g.held) return;
    const chasers = this.active.map(({ p }) => p).filter((p) => Math.hypot(p.x - g.x, p.z - g.z) < r.sees);
    if (!chasers.length && Math.hypot(g.goal.x - g.x, g.goal.z - g.z) < 1) g.goal = this.farPlace();
    const reach = Math.min(17, islandReach(this.rings) - 2);
    let best = g.yaw, top = -Infinity;
    for (let n = 0; n < 20; n++) {
      const a = (n / 20) * Math.PI * 2;
      const dx = Math.sin(a), dz = Math.cos(a);
      const x = g.x + dx * 1.6, z = g.z + dz * 1.6;
      if (Math.hypot(x, z) > reach || !this.land(x * 1.05, z * 1.05)) continue;
      const near = Math.min(r.sees, ...chasers.map((p) => Math.hypot(p.x - x, p.z - z)));
      const goal = chasers.length ? 0 : (dx * (g.goal.x - g.x) + dz * (g.goal.z - g.z)) / (Math.hypot(g.goal.x - g.x, g.goal.z - g.z) || 1);
      // Room to run counts too: along the shore it would be cornered.
      const score = near * 1.5 + goal * 2 + (dx * Math.sin(g.yaw) + dz * Math.cos(g.yaw)) * 0.55 - Math.max(0, Math.hypot(x, z) - 11) * 0.12 + this.random() * 0.25;
      if (score > top) [best, top] = [a, score];
    }
    const turn = Math.atan2(Math.sin(best - g.yaw), Math.cos(best - g.yaw));
    g.yaw += turn * Math.min(1, dt * 7);
    const worn = Math.min(1, (now - this.began) / r.ms);
    const pace = (chasers.length ? r.speed + (r.tired - r.speed) * worn : 2.2) * dt;
    const x = g.x + Math.sin(g.yaw) * pace, z = g.z + Math.cos(g.yaw) * pace;
    if (this.land(x * 1.05, z * 1.05)) Object.assign(g, { x, z });
    else g.yaw += Math.PI;
  }
  /** The place of the ghost, for the pages: null when it did not move. */
  ghostStep(): [number, number, number] | null {
    const g = this.ghost;
    return g && this.phase === 'go' ? [Math.round(g.x * 100), Math.round(g.z * 100), Math.round(Math.atan2(Math.sin(g.yaw), Math.cos(g.yaw)) * 100)] : null;
  }

  tick(now: number): void {
    const r = RULES.isle;
    if (this.phase === 'over') return;
    const dt = this.last ? Math.min(1000, now - this.last) : 0;
    this.last = now;
    if (this.phase !== 'gather')
      for (const { p } of this.active) if ((!p.here && now - p.gone > r.graceMs) || (p.here && now - p.heard > 2.5 * r.graceMs)) {
        this.leave(p.handle, now);
        if ((this.phase as string) === 'over') return;
      }
    // Whoever opened it closed the page, and nobody else came on foot: the island is free for another game at once.
    if (this.phase === 'gather' && this.kind !== 'ghost' && !this.night && this.who.every((p) => !p.here && now - p.gone > r.graceMs)) return this.finish([], now);
    if (this.phase === 'go') {
      if (this.kind === 'tag' && this.it != null) this.who[this.it]!.score += dt;
      if (this.kind === 'hide') for (const { p, i } of this.active) if (i !== this.it) p.score += dt;
      if (this.kind === 'hill') {
        this.combat!.tick(now);
        const h = this.hill!;
        const top = this.active.filter(({ p }) => Math.hypot(p.x - h.x, p.z - h.z) <= r.hill.r && p.y > -0.3 && p.y < 2);
        const on = top.length === 1 ? top[0]!.i : null;
        if (on !== h.on) {
          h.on = on;
          this.say(now);
        }
        if (on != null && (this.who[on]!.score += dt) >= r.hill.goal * 1000) return this.finish([on], now);
        if (now >= this.nextHill) {
          this.nextHill = now + r.hill.moveMs;
          this.moveHill();
          this.say(now, { k: 'move' });
        }
      }
      if (this.kind === 'ghost') this.roam(now);
      if (this.kind === 'bomb') this.burn(now);
      if ((this.phase as string) === 'over') return;
      this.touch(now);
      if ((this.phase as string) === 'over') return;
    }
    if (now >= this.until) {
      if (this.phase === 'gather') return this.start(now);
      if (this.phase === 'ready' || this.phase === 'hide') {
        this.phase = 'go';
        this.began = now;
        this.until = now + r[this.kind].ms;
        this.nextHill = now + r.hill.moveMs;
        if (this.ghost) this.ghost.veils = this.ghost.of = this.veils;
        if (this.kind === 'bomb') this.it == null ? (this.relight = now) : this.light(this.it, now);
        return this.say(now);
      }
      return this.finish(this.winners(), now);
    }
    // The numbers of the game, once a second.
    if (this.phase === 'go' && now - this.said >= 1000) this.say(now);
  }

  private winners(): number[] {
    const on = this.active;
    if (this.kind === 'hide') return on.filter(({ i }) => i !== this.it).map(({ i }) => i);
    if (this.kind === 'ghost') return [];
    if (this.kind === 'bomb') {
      const most = Math.max(...on.map(({ p }) => p.lives));
      return on.filter(({ p }) => p.lives === most).map(({ i }) => i);
    }
    const sign = this.kind === 'tag' ? 1 : -1;
    const best = Math.min(...on.map(({ p }) => sign * Math.round(p.score / 1000)));
    // Nobody ever stood on top alone.
    if (this.kind === 'hill' && !best) return [];
    return on.filter(({ p }) => sign * Math.round(p.score / 1000) === best).map(({ i }) => i);
  }

  private finish(winners: number[], now: number) {
    const played = this.phase === 'go' && (this.kind === 'ghost' || this.who.some((p) => p.out && p.score >= 0) || now - this.began > 20_000);
    this.phase = 'over';
    this.until = now + RULES.isle.overMs;
    this.end = { winners: played ? winners : [], off: !played };
    this.say(now, { k: 'end' });
  }

  /** What each player earned, before the daily cap. Whoever left early gets nothing. */
  results(): GameResult[] {
    const { pay, points } = RULES.isle;
    if (!this.end || this.end.off) return [];
    const sign = this.kind === 'tag' ? 1 : -1;
    const order = this.who.filter((p) => p.score >= 0).sort((a, b) => sign * (a.score - b.score));
    const second = this.kind !== 'ghost' && this.kind !== 'hide' && order.length >= 4 && this.end.winners.length === 1 ? order[1] : null;
    return this.who.flatMap((p, i) => {
      if (p.score < 0 || (this.kind === 'ghost' && !p.here)) return [];
      const won = this.end!.winners.includes(i);
      const tokens = this.kind === 'ghost' ? pay.play + p.score * pay.veil + (won ? pay.catch : 0) : pay.play + (won ? pay.win : p === second ? pay.second : 0);
      return [{ handle: p.handle, won, tokens: tokens * (this.night ? RULES.isle.times : 1), points: points.play + (won ? points.win : 0) }];
    });
  }
}

// ---------------------------------------------------------------------------
// What the site reads

export interface IsleRow {
  handle: string;
  name: string;
  points: number;
  wins: number;
  played: number;
}
export interface IsleBoardView {
  tokens: { have: number; today: number; cap: number };
  /** This week, all games together and each on its own. */
  board: IsleRow[];
  games: Record<IsleGameKind, IsleRow[]>;
  me: IsleRow | null;
  endsAt: number;
  /** Who wears the crown now. */
  champion: { handle: string; name: string } | null;
  shop: { id: string; tokens: number; owned: boolean }[];
  /** Double tokens until then, while the game night is on. */
  nightUntil: number | null;
  here: number;
  treasure: TreasureView;
}
