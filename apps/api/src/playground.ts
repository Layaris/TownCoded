import {
  IsleGame, OPEN_GAMES, RULES, isOpenGame, readPlay,
  type GameEvent, type GameMessage, type GameResult, type GameView, type GhostMessage, type IsleGameKind, type SplatMessage, type StrollStep, type TossMessage,
} from '@towncoded/shared';
import type { Contender } from './engine/fights.js';
import { GameError } from './engine/types.js';

export interface PlaygroundDoors {
  now(): number;
  toOwner(ownerId: number, message: unknown): void;
  toIsland(island: number, message: GameMessage | GhostMessage | TossMessage | SplatMessage): void;
  /** Everyone of this island with the site open. */
  here(island: number): Contender[];
  walking(ownerId: number): boolean;
  fighting(ownerId: number): boolean;
  /** Writes the results down; says the tokens each one really got. */
  done(kind: IsleGameKind, players: (GameResult & { ownerId: number })[]): Map<string, number>;
}
/** A spirit on foot, as last heard. In memory only, like everything here. */
interface Walker {
  who: Contender;
  x: number;
  y: number;
  z: number;
  tossed: number;
  safe: number;
}
interface Flight {
  id: number;
  owner: number;
  island: number;
  to: [number, number, number];
  due: number;
}
interface Live {
  game: IsleGame;
  owners: Map<string, number>;
  over: number;
}
/** What an invitation carries to the other pages. */
export type GameCall = { type: 'game_call'; g: GameView; from: string | null; me: string };

/** The games on foot going on now, one per island, and everything thrown through the air. */
export class Playground {
  private live = new Map<number, Live>();
  private walkers = new Map<number, Walker>();
  private flights: Flight[] = [];
  private quiet = new Map<string, number>();
  private began = new Map<number, number>();
  private lastFirst = new Map<number, string>();
  private last = Math.floor(Math.random() * 1e6);

  constructor(private readonly doors: PlaygroundDoors) {}

  get busy(): boolean {
    return this.live.size > 0 || this.flights.length > 0;
  }
  on(island: number): boolean {
    return this.live.has(island);
  }
  /** In a game that has started (or is gathering): no duels meanwhile. */
  playing(ownerId: number): boolean {
    const l = this.of(ownerId);
    return !!l && l.game.phase !== 'gather' && l.game.phase !== 'over';
  }
  /** More positions a second are welcome while it counts. */
  swift(ownerId: number): boolean {
    return !!this.of(ownerId);
  }
  private of(ownerId: number): Live | null {
    for (const l of this.live.values())
      for (const [handle, o] of l.owners) if (o === ownerId && !l.game.who[l.game.at(handle)]?.out) return l;
    return null;
  }
  private handleOf(l: Live, ownerId: number) {
    for (const [handle, o] of l.owners) if (o === ownerId) return handle;
    return null;
  }

  private open(kind: IsleGameKind, island: number, rings: number, night: boolean): Live {
    const l: Live = { owners: new Map(), over: 0, game: null! };
    const tell = (g: GameView, e?: GameEvent) => {
      if (e?.k === 'end' && l.game) this.close(l, g);
      this.doors.toIsland(island, { type: 'game', g, ...(e ? { e } : {}) });
    };
    l.game = new IsleGame(++this.last, kind, island, rings, night, this.doors.now(), tell, Math.random, this.lastFirst.get(island) ?? null);
    this.live.set(island, l);
    return l;
  }
  private close(l: Live, g: GameView) {
    l.over = this.doors.now() + RULES.isle.overMs;
    const first = l.game.it != null ? l.game.who[l.game.it]?.handle : null;
    if (first && l.game.kind === 'hide') this.lastFirst.set(l.game.island, first);
    const results = l.game.results().flatMap((r) => (l.owners.has(r.handle) ? [{ ...r, ownerId: l.owners.get(r.handle)! }] : []));
    const got = results.length ? this.doors.done(l.game.kind, results) : new Map<string, number>();
    // The same object the event carries: the prizes leave with the result.
    if (g.end) g.end.tokens = l.game.who.map((p) => got.get(p.handle) ?? 0);
  }
  private call(l: Live, from: Contender | null) {
    const now = this.doors.now();
    for (const c of this.doors.here(l.game.island)) {
      if (l.owners.has(c.handle) || this.doors.fighting(c.ownerId)) continue;
      if (from && now - (this.quiet.get(`${from.ownerId}:${c.ownerId}`) ?? -1e12) < RULES.isle.quietMs) continue;
      this.doors.toOwner(c.ownerId, { type: 'game_call', g: l.game.view(now), from: from?.name ?? null, me: c.handle } satisfies GameCall);
    }
  }
  private enter(l: Live, c: Contender) {
    l.owners.set(c.handle, c.ownerId);
    l.game.join(c, this.doors.walking(c.ownerId), this.doors.now());
  }

  /** A player opens a game and calls everybody else. */
  start(c: Contender, kind: unknown): GameView {
    const now = this.doors.now();
    if (!isOpenGame(kind)) throw new GameError(400, 'bad_game', 'game must be tag, hide, hill or bomb.');
    if (this.doors.fighting(c.ownerId)) throw new GameError(409, 'fight_busy', 'Finish your duel first.');
    const on = this.live.get(c.island);
    if (on && on.game.phase !== 'over') throw new GameError(409, 'game_on', 'A game is already on.');
    if (now - (this.began.get(c.ownerId) ?? -1e12) < 15_000) throw new GameError(429, 'slow_down', 'Wait a few seconds.');
    this.began.set(c.ownerId, now);
    const l = this.open(kind, c.island, c.rings, false);
    this.enter(l, c);
    this.call(l, c);
    return l.game.view(now);
  }
  /** The surprise game of the night. The kind is drawn here; nobody knows it before. */
  surprise(island: number, rings: number): void {
    const l = this.open(OPEN_GAMES[Math.floor(Math.random() * OPEN_GAMES.length)]!, island, rings, true);
    for (const w of this.walkers.values()) if (w.who.island === island && !this.doors.fighting(w.who.ownerId)) this.enter(l, w.who);
    this.call(l, null);
  }
  haunt(island: number, rings: number, night = false): void {
    const l = this.open('ghost', island, rings, night);
    for (const w of this.walkers.values()) if (w.who.island === island && !this.doors.fighting(w.who.ownerId)) this.enter(l, w.who);
    this.call(l, null);
  }

  join(c: Contender, id: unknown): GameView {
    const l = this.live.get(c.island);
    if (!l || l.game.id !== Number(id) || !l.game.opened) throw new GameError(404, 'game_gone', 'That game has started or is over.');
    if (this.doors.fighting(c.ownerId)) throw new GameError(409, 'fight_busy', 'Finish your duel first.');
    this.enter(l, c);
    return l.game.view(this.doors.now());
  }
  /** No, thanks: this friend's games do not call for a while. */
  refuse(c: Contender): void {
    const l = this.live.get(c.island);
    const host = l && [...l.owners.values()][0];
    if (this.quiet.size > 500) this.quiet.clear();
    if (host) this.quiet.set(`${host}:${c.ownerId}`, this.doors.now());
  }
  leave(c: Pick<Contender, 'handle' | 'island'>): void {
    const l = this.live.get(c.island);
    if (!l?.owners.has(c.handle)) return;
    l.game.leave(c.handle, this.doors.now());
    if (l.game.phase !== 'gather') return;
    l.owners.delete(c.handle);
    // Nobody left to wait for.
    if (!l.owners.size && !l.game.night) l.game.start(this.doors.now());
  }
  /** Enough players: no need to wait for the rest. */
  begin(c: Contender): GameView {
    const l = this.live.get(c.island);
    if (!l || l.game.phase !== 'gather' || !l.owners.has(c.handle)) throw new GameError(404, 'game_gone', 'That game has started or is over.');
    if (l.game.who.filter((p) => p.here).length < 2) throw new GameError(409, 'game_few', 'Two players at least.');
    l.game.start(this.doors.now());
    return l.game.view(this.doors.now());
  }

  arrive(c: Contender): void {
    const l = this.live.get(c.island);
    if (!l) return;
    if (l.owners.has(c.handle)) l.game.join(c, true, this.doors.now());
    // Whoever walks while the ghost is about hunts it too.
    else if (l.game.kind === 'ghost' && l.game.opened && !this.doors.fighting(c.ownerId)) this.enter(l, c);
  }
  away(ownerId: number): void {
    this.walkers.delete(ownerId);
    const l = this.of(ownerId);
    if (l) l.game.away(this.handleOf(l, ownerId)!, this.doors.now());
  }
  /** False: a position to keep quiet about. `who` is asked only the first time. */
  step(ownerId: number, step: StrollStep, who: () => Contender | null): boolean {
    let w = this.walkers.get(ownerId);
    if (!w) {
      const c = who();
      if (!c) return true;
      this.walkers.set(ownerId, (w = { who: c, x: 0, y: 0, z: 0, tossed: 0, safe: 0 }));
      this.arrive(c);
    }
    const l = this.of(ownerId);
    const now = this.doors.now();
    if (l && !l.game.step(w.who.handle, step, now)) return false;
    Object.assign(w, { x: step[0] / 100, z: step[1] / 100, y: step[2] / 100 });
    return true;
  }

  hear(ownerId: number, message: unknown): void {
    const now = this.doors.now();
    const play = readPlay(message);
    if (play && 'toss' in play) return this.toss(ownerId, play.toss, now);
    const l = this.of(ownerId);
    if (!l) return;
    const handle = this.handleOf(l, ownerId)!;
    // Before the start, whoever opened it may be the only one: without them nobody is called to an empty game.
    if (play && 'word' in play && play.word === 'leave' && l.game.phase === 'gather') return this.leave({ handle, island: l.game.island });
    l.game.hear(handle, message, now);
  }

  /** A snowball, a handful of petals: it flies to whoever stands about there. Moving away in time is enough. */
  private toss(ownerId: number, yaw: number, now: number) {
    const t = RULES.isle.toss;
    const w = this.walkers.get(ownerId);
    if (!w || now - w.tossed < t.restMs - 80 || this.doors.fighting(ownerId)) return;
    const l = this.live.get(w.who.island);
    const mine = this.of(ownerId);
    // Hidden spirits are not given away, and on the hill the hands are busy with blows.
    if (mine && (mine.game.kind === 'hide' || mine.game.kind === 'hill') && mine.game.phase !== 'gather' && mine.game.phase !== 'over') return;
    w.tossed = now;
    let to: [number, number, number] = [w.x + Math.sin(yaw) * 7, 0, w.z + Math.cos(yaw) * 7];
    let best: number = t.aim;
    const aim = (x: number, y: number, z: number) => {
      const far = Math.hypot(x - w.x, z - w.z);
      const off = Math.atan2(x - w.x, z - w.z) - yaw;
      const turn = Math.abs(Math.atan2(Math.sin(off), Math.cos(off)));
      // Someone right in front is easier to hit than someone far in the same line.
      if (far > t.far || turn + far * 0.012 > best) return;
      best = turn + far * 0.012;
      to = [x, y + 0.9, z];
    };
    for (const [o, v] of this.walkers) {
      if (o === ownerId || v.who.island !== w.who.island) continue;
      const seen = l?.game.who[l.game.at(v.who.handle)];
      if (!(seen?.shape && !seen.out)) aim(v.x, v.y, v.z);
    }
    const g = l?.game.ghostAt;
    if (g) aim(g.x, g.y, g.z);
    const ms = Math.round(Math.max(160, (Math.hypot(to[0] - w.x, to[2] - w.z) / t.speed) * 1000));
    const id = ++this.last;
    const cut = (n: number) => Math.round(n * 100) / 100;
    this.flights.push({ id, owner: ownerId, island: w.who.island, to, due: now + ms });
    this.doors.toIsland(w.who.island, { type: 'toss', id, from: w.who.handle, at: [cut(w.x), cut(w.y + 1.2), cut(w.z)], to: to.map(cut) as [number, number, number], ms });
  }
  private splash(f: Flight, now: number) {
    const t = RULES.isle.toss;
    this.live.get(f.island)?.game.struck(f.to[0], f.to[2], now);
    const from = this.walkers.get(f.owner);
    for (const [o, v] of this.walkers) {
      if (o === f.owner || v.who.island !== f.island || now < v.safe || this.doors.fighting(o)) continue;
      if (Math.hypot(v.x - f.to[0], v.z - f.to[2]) > t.hit || Math.abs(v.y + 0.9 - f.to[1]) > 1.3) continue;
      v.safe = now + t.safeMs;
      const dx = v.x - (from?.x ?? v.x), dz = v.z - (from?.z ?? v.z - 1);
      const d = Math.hypot(dx, dz) || 1;
      this.of(o)?.game.thrown(v.who.handle, now);
      return this.doors.toIsland(f.island, { type: 'splat', id: f.id, who: v.who.handle, push: [Math.round((dx / d) * t.push * 100) / 100, Math.round((dz / d) * t.push * 100) / 100, 0], stun: t.stunMs });
    }
  }

  tick(): void {
    const now = this.doors.now();
    if (this.flights.length) {
      const landed = this.flights.filter((f) => f.due <= now);
      this.flights = this.flights.filter((f) => f.due > now);
      for (const f of landed) this.splash(f, now);
    }
    for (const [island, l] of [...this.live]) {
      const before = l.game.ghostStep();
      l.game.tick(now);
      const at = l.game.ghostStep();
      if (at && (!before || at.some((n, i) => n !== before[i]))) this.doors.toIsland(island, { type: 'ghost', at });
      if (l.game.phase === 'over' && now >= l.over) this.live.delete(island);
    }
  }

  current(island: number): GameMessage[] {
    const l = this.live.get(island);
    return l && l.game.phase !== 'over' ? [{ type: 'game', g: l.game.view(this.doors.now()) }] : [];
  }
  /** For a page just opened: the game that is waiting for players. */
  waiting(c: Contender | null): unknown[] {
    const l = c && this.live.get(c.island);
    if (!l || !l.game.opened || l.owners.has(c.handle)) return [];
    const host = [...l.owners.keys()][0];
    const name = l.game.kind === 'ghost' || l.game.night ? null : l.game.who.find((p) => p.handle === host)?.name ?? null;
    return [{ type: 'game_call', g: l.game.view(this.doors.now()), from: name, me: c.handle } satisfies GameCall];
  }
}
