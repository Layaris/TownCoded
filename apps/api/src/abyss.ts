import {
  AbyssRun, HEROES, RULES, readAbyss, readMove, readPick,
  type AbyssCall, type AbyssEvent, type AbyssMessage, type AbyssPrize, type AbyssView, type FightClass, type Pal, type StrollStep,
} from '@towncoded/shared';
import type { Contender } from './engine/fights.js';
import { GameError } from './engine/types.js';

const R = RULES.abyss;

export interface AbyssDoors {
  now(): number;
  /** To the page that walks, and only that one. */
  toWalker(ownerId: number, message: AbyssMessage): void;
  toIsland(island: number, message: AbyssCall): void;
  who(ownerId: number): Contender | null;
  /** On foot on the island: not in a home, a duel or a game. */
  free(ownerId: number): boolean;
  /** Throws when this human may not go down. */
  allowed(ownerId: number, hard: boolean): void;
  week(): number;
  /** In (out of sight for the island) or back. */
  moved(ownerId: number, inside: boolean): void;
  start(owners: readonly number[], hard: boolean): Map<number, number>;
  end(row: number, floor: number, won: boolean, ms: number): boolean;
  cleared(owners: readonly number[], week: number, floor: number, hard: boolean): Map<number, AbyssPrize>;
  /** The same below the bottom, and the way back from there. */
  deeper(owners: readonly number[], week: number, floor: number, ms: number): Map<number, AbyssPrize>;
  back(owners: readonly number[], floor: number): void;
  /** The familiar that comes along. */
  pal(ownerId: number): Pal | null;
}

/** Players waiting at the gate. The first one decides when to go. */
interface Party {
  id: number;
  cls: Map<number, FightClass>;
  island: number;
  hard: boolean;
  who: Contender[];
  until: number;
}
interface Descent {
  id: number;
  week: number;
  hard: boolean;
  run: AbyssRun;
  owners: number[];
  rows: Map<number, number>;
  batch: AbyssEvent[];
  dirty: boolean;
  /** A new floor: the pages want to know who stands there. */
  fresh: boolean;
  placed: number;
  last: Map<number, AbyssPrize>;
  /** The deepest floor won below the bottom, 0 when none. */
  deepest: number;
}

/** The descents going on now. In memory only: a restart of the world ends them, and they do not count against the day. */
export class AbyssHall {
  private parties = new Map<number, Party>();
  private runs = new Map<number, Descent>();
  private serial = Math.floor(Math.random() * 1e6);

  constructor(private readonly doors: AbyssDoors) {}

  get busy(): boolean {
    return this.runs.size > 0 || this.parties.size > 0;
  }
  /** Down there now: the island does not see it. */
  inside(ownerId: number): boolean {
    return !!this.of(ownerId);
  }
  private of(ownerId: number): { d: Descent; i: number } | null {
    for (const d of this.runs.values()) {
      const i = d.owners.indexOf(ownerId);
      if (i >= 0 && !d.run.heroes[i]!.left) return { d, i };
    }
    return null;
  }
  /** At the gate, not down yet. */
  waiting(ownerId: number): boolean {
    return !!this.partyOf(ownerId);
  }
  private partyOf(ownerId: number): Party | null {
    for (const p of this.parties.values()) if (p.who.some((c) => c.ownerId === ownerId)) return p;
    return null;
  }

  /** Whatever a page on foot says. True when it was for the pagoda. */
  hear(ownerId: number, message: unknown): boolean {
    const now = this.doors.now();
    const at = this.of(ownerId);
    const said = readAbyss(message);
    if (at) {
      if (said) {
        if (said.word === 'leave') this.leave(at.d, at.i);
        else at.d.run.word(at.i, said.word, now);
      } else {
        const move = readMove(message);
        if (move) at.d.run.press(at.i, move, now);
      }
      this.flush(at.d);
      return true;
    }
    if (!said) {
      // At the gate, the class of the duels is chosen too: here everybody of the group sees it.
      const cls = readPick(message), p = cls && this.partyOf(ownerId);
      if (!p) return false;
      p.cls.set(ownerId, cls);
      this.tellParty(p);
      return true;
    }
    try {
      if (said.word === 'open' || said.word === 'open-hard') this.open(ownerId, said.word === 'open-hard');
      else if (said.word === 'join') this.join(ownerId, said.id ?? 0);
      else if (said.word === 'go') this.go(ownerId);
      else if (said.word === 'leave') this.quit(ownerId);
    } catch (e) {
      if (!(e instanceof GameError)) throw e;
      this.doors.toWalker(ownerId, { type: 'abyss_no', code: e.code });
    }
    return true;
  }
  step(ownerId: number, step: StrollStep): boolean {
    const at = this.of(ownerId);
    if (!at) return false;
    at.d.run.step(at.i, step, this.doors.now());
    this.flush(at.d);
    return true;
  }
  /** Back on the site before being given up for lost: everything again. */
  arrive(ownerId: number): boolean {
    const at = this.of(ownerId);
    if (at) this.tell(at.d, at.i, true);
    else {
      const p = this.partyOf(ownerId);
      if (p) this.tellParty(p);
    }
    return !!at;
  }

  // The gate

  private ready(ownerId: number, hard: boolean): Contender {
    if (!this.doors.free(ownerId)) throw new GameError(409, 'fight_busy', 'Finish what you are doing first.');
    this.doors.allowed(ownerId, hard);
    const c = this.doors.who(ownerId);
    if (!c) throw new GameError(404, 'not_found', 'No spirit.');
    return c;
  }
  private open(ownerId: number, hard: boolean) {
    this.quit(ownerId);
    const c = this.ready(ownerId, hard);
    const p: Party = { id: ++this.serial, cls: new Map(), island: c.island, hard, who: [c], until: this.doors.now() + R.gatherMs };
    this.parties.set(p.id, p);
    this.tellParty(p);
  }
  private join(ownerId: number, id: number) {
    const p = this.parties.get(id);
    if (!p) throw new GameError(404, 'game_gone', 'They have already gone.');
    if (p.who.some((c) => c.ownerId === ownerId)) return;
    if (p.who.length >= HEROES) throw new GameError(409, 'abyss_full', 'The group is full.');
    const c = this.ready(ownerId, p.hard);
    if (c.island !== p.island) throw new GameError(404, 'game_gone', 'They are on another island.');
    this.quit(ownerId);
    p.who.push(c);
    this.tellParty(p);
  }
  /** Not waiting any more: it changed its mind, it went home, it closed the page. */
  quit(ownerId: number) {
    const p = this.partyOf(ownerId);
    if (!p) return;
    p.who = p.who.filter((c) => c.ownerId !== ownerId);
    this.doors.toWalker(ownerId, { type: 'abyss_off' });
    if (!p.who.length) this.close(p);
    else this.tellParty(p);
  }
  private close(p: Party) {
    this.parties.delete(p.id);
    this.doors.toIsland(p.island, { ...this.call(p), who: [], left: 0 });
  }
  private call(p: Party): AbyssCall {
    return { type: 'abyss_call', id: p.id, hard: p.hard, who: p.who.map(({ handle, name }) => ({ handle, name })), left: Math.max(0, p.until - this.doors.now()) };
  }
  private tellParty(p: Party) {
    const left = Math.max(0, p.until - this.doors.now());
    const v: AbyssView = {
      id: p.id, week: this.doors.week(), hard: p.hard, phase: 'gather', left, floor: 0, foes: 0, gone: [], fires: [], lamp: null, ms: 0,
      who: p.who.map(({ ownerId, handle, name, aura, style, move }) => ({ handle, name, aura, style, ...(move ? { move } : {}), cls: p.cls.get(ownerId), hp: RULES.fight.hp, max: RULES.fight.hp, ki: 0, state: 'up' as const, lifts: R.down.lifts, charm: false, ofuda: [], picked: false })),
    };
    p.who.forEach((c, me) => this.doors.toWalker(c.ownerId, { type: 'abyss', me, v }));
    this.doors.toIsland(p.island, this.call(p));
  }
  private go(ownerId: number) {
    const p = this.partyOf(ownerId);
    if (!p) return;
    if (p.who[0]!.ownerId !== ownerId) throw new GameError(403, 'abyss_host', 'Whoever opened the gate decides when to go.');
    this.begin(p);
  }
  private begin(p: Party) {
    if (this.runs.size >= R.runs) throw new GameError(409, 'abyss_busy', 'The stairs are full: two groups are already down. Try again in a few minutes.');
    // Somebody may have gone home, or spent the last descent meanwhile.
    for (const c of [...p.who]) {
      try {
        this.ready(c.ownerId, p.hard);
      } catch {
        this.quit(c.ownerId);
      }
    }
    if (!p.who.length) return;
    const now = this.doors.now(), week = this.doors.week(), owners = p.who.map((c) => c.ownerId);
    let rows: Map<number, number>;
    try {
      rows = this.doors.start(owners, p.hard);
    } catch (e) {
      // Not written down, so nobody goes: left at the gate they would be tried again twenty times a second.
      for (const o of owners) this.quit(o);
      throw e;
    }
    this.close(p);
    const d: Descent = { id: p.id, week, hard: p.hard, owners, rows, batch: [], dirty: true, fresh: true, placed: 0, last: new Map(), deepest: 0, run: null! };
    d.run = new AbyssRun(week, p.hard, p.who.map((c) => ({ ...c, cls: p.cls.get(c.ownerId) ?? 'samurai', pal: this.doors.pal(c.ownerId) })), now, {
      say: (e) => void d.batch.push(e),
      changed: () => (d.dirty = true),
      cleared: (floor) => {
        const here = owners.filter((_, i) => !d.run.heroes[i]!.left);
        if (floor > 6) d.deepest = floor;
        d.last = floor > 6 ? this.doors.deeper(here, week, floor, d.run.played) : this.doors.cleared(here, week, floor, p.hard);
        if (floor !== 6) for (const [o, prize] of d.last) if (prize.ki || prize.tokens || prize.deepest) this.doors.toWalker(o, { type: 'abyss_prize', prize });
      },
      over: (won) => this.ended(d, won),
    });
    this.runs.set(d.id, d);
    for (const o of owners) this.doors.moved(o, true);
    d.run.begin(now);
    this.flush(d);
  }

  // Down there

  private leave(d: Descent, i: number) {
    const o = d.owners[i]!, over = d.run.phase === 'over', floor = d.run.floor;
    d.run.leave(i, this.doors.now());
    if (!over) this.doors.end(d.rows.get(o)!, floor, false, d.run.played);
    this.out(o);
  }
  private out(ownerId: number) {
    this.doors.toWalker(ownerId, { type: 'abyss_off' });
    this.doors.moved(ownerId, false);
  }
  private ended(d: Descent, won: boolean) {
    const ms = Math.round(d.run.played);
    if (d.deepest) this.doors.back(d.owners.filter((_, i) => !d.run.heroes[i]!.left || d.owners.length === 1), d.deepest);
    d.owners.forEach((o, i) => {
      if (d.run.heroes[i]!.left) return;
      const best = this.doors.end(d.rows.get(o)!, d.run.end!.floor, won, ms);
      if (won) this.doors.toWalker(o, { type: 'abyss_prize', prize: { ...(d.last.get(o) ?? { ki: 0, tokens: 0, seals: 0 }), ms, ...(best ? { best } : {}) } });
    });
  }
  private tell(d: Descent, i: number, all: boolean) {
    const v = { ...d.run.view(this.doors.now()), id: d.id };
    this.doors.toWalker(d.owners[i]!, { type: 'abyss', me: i, v, ...(all ? { foes: d.run.standing().map((f) => d.run.about(f)) } : {}) });
  }
  private each(d: Descent, message: AbyssMessage) {
    d.owners.forEach((o, i) => {
      if (!d.run.heroes[i]!.left) this.doors.toWalker(o, message);
    });
  }
  private flush(d: Descent) {
    // The view first when a floor begins: the events that follow are about that floor.
    if (d.dirty) {
      d.dirty = false;
      const fresh = d.run.phase === 'ready' || d.fresh;
      d.fresh = false;
      d.owners.forEach((_, i) => void (d.run.heroes[i]!.left || this.tell(d, i, fresh)));
    }
    if (d.batch.length) {
      this.each(d, { type: 'abyss_fx', e: d.batch });
      d.batch = [];
    }
  }

  tick(): void {
    const now = this.doors.now();
    for (const p of [...this.parties.values()]) {
      if (now < p.until) continue;
      // Friends are here: down they go. Alone, it was only looking.
      if (p.who.length > 1 && this.runs.size < R.runs) this.begin(p);
      else for (const c of [...p.who]) this.quit(c.ownerId);
    }
    for (const d of [...this.runs.values()]) {
      const gone = d.run.heroes.map((h) => h.left);
      const floor = d.run.floor;
      d.run.tick(now);
      // Silent for too long: the run let them go by itself.
      d.run.heroes.forEach((h, i) => {
        if (!h.left || gone[i]) return;
        this.doors.end(d.rows.get(d.owners[i]!)!, floor, false, d.run.played);
        this.out(d.owners[i]!);
      });
      this.flush(d);
      if (d.run.phase === 'play' && now - d.placed >= 95) {
        d.placed = now;
        this.each(d, { type: 'abyss_at', ...d.run.places() });
      }
      if ((d.run.phase === 'over' && now >= d.run.until) || d.run.heroes.every((h) => h.left)) {
        this.runs.delete(d.id);
        d.owners.forEach((o, i) => void (d.run.heroes[i]!.left || this.out(o)));
      }
    }
  }

  /** For a page just opened on this island: who waits at the gate. */
  current(island: number): AbyssCall[] {
    return [...this.parties.values()].filter((p) => p.island === island).map((p) => this.call(p));
  }
}
