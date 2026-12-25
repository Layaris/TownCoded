import { ROOM_LETTERS, Fight, RULES, readGuest, readMove, readPick, readStep, readTogether, roomOf, type ArenaAsk, type ArenaBody, type ArenaNo, type ArenaPlayer, type FightClassNews, type FightMessage, type GuestsMessage, type Side } from '@towncoded/shared';
import { GameError } from './engine/types.js';
import { odd } from './odd.js';

/** Who holds a line of the arena. Kept in the attachment of the socket, so it survives the sleep of the world, and nowhere else. */
export interface Fencer {
  id: string;
  body: ArenaBody;
  /** The word for a friend. */
  room: string;
  /** Whose word this one came with: the challenge starts when both are here. */
  want: string | null;
  /** Brings back a line that broke in the middle of a duel. */
  key: string;
  /** A signed-in human; null for a guest. */
  owner: number | null;
  /** Where they walk, with everybody else. */
  island: number;
  ip: string;
}
/** A signed-in human with the site open: who a guest can challenge on the island. */
export interface Islander {
  owner: number;
  handle: string;
  name: string;
}
interface Ask {
  id: number;
  from: Fencer;
  /** In the arena, or on the island. */
  to: { id: string } | { owner: number };
  who: { handle: string; name: string };
  until: number;
  /** The player of the island said yes: the page is opening. */
  coming: boolean;
}
interface Live {
  fight: Fight;
  who: [Fencer, Fencer];
}

export interface ArenaDoors {
  now(): number;
  /** Random letters or digits taken from `letters`. */
  word(letters: string, n: number): string;
  /** Everybody with a line open, dead ones left out. */
  fencers(): Fencer[];
  tell(id: string, message: unknown): void;
  toOwner(owner: number, message: unknown): void;
  /** To every page looking at an island. */
  toIsland(island: number, message: unknown): void;
  /** Where whoever arrives finds most people on foot. */
  meeting(): number;
  /** What a duel must know of an island. From the view kept for the pages, never a question to the database. */
  place(island: number): { rings: number; homes: number[] };
  /** Remembers on its line that somebody is on another island now. */
  moved(who: Fencer): void;
  /** From memory only: a guest must never make the database read. */
  islanders(): Islander[];
  /** In a duel, a game or the pagoda. */
  busy(owner: number): boolean;
  allow(key: string, max: number, ms: number): boolean;
}

/** Who loses the line outside of a duel can come back as the same guest for this long. */
const BACK_MS = 90_000;
const SMALL = 'abcdefghijkmnpqrstuvwxyz23456789';
const quiet = (f: Fencer) => ({ handle: f.body.handle, name: f.body.name });

/**
 * Guests on the island: who has no spirit walks among the others and duels with them or with a player. It has no door towards the engine on
 * purpose: no Ki, no experience, no ranking, no bets, not a row read or written. Everything lives in memory and in the sockets.
 */
export class Arena {
  private asks = new Map<number, Ask>();
  private live = new Map<number, Live>();
  /** Pairs that must wait, and players of the island who want to be left alone, until when. */
  private hush = new Map<string, number>();
  /** Never the number of a duel of the players, told on the same lines (`FightHall`). */
  private last = 1e9 + Math.floor(Math.random() * 1e6);
  /** Guests just gone, by their key. */
  private left = new Map<string, { who: Fencer; until: number }>();
  private seen = '';

  constructor(private readonly doors: ArenaDoors) {}

  get busy(): boolean {
    return this.live.size > 0 || this.asks.size > 0;
  }
  private of(id: string): { live: Live; side: Side } | null {
    for (const live of this.live.values()) {
      const side = live.who.findIndex((w) => w.id === id);
      if (side >= 0) return { live, side: side as Side };
    }
    return null;
  }
  fighting(owner: number): boolean {
    return [...this.live.values()].some((l) => l.who.some((w) => w.owner === owner));
  }
  inDuel = (id: string) => !!this.of(id);
  /** For a page that opens: who walks on its island, and the duels there. */
  bodies = (island: number): GuestsMessage => ({ type: 'guests', all: this.doors.fencers().filter((f) => f.island === island).map((f) => f.body) });
  current = (island: number): FightMessage[] => [...this.live.values()].filter((l) => l.fight.island === island).map((l) => ({ type: 'fight', f: l.fight.view(this.doors.now()) }));

  /**
   * Somebody says who they are. `member` is the spirit of a signed-in human, looked up by the world. Returns the one to write on the socket, or
   * why not. The caller writes it and then calls `entered`.
   */
  enter(raw: Record<string, unknown>, ip: string, member: { owner: number; body: ArenaBody } | null): Fencer | ArenaNo {
    // The line broke and came back: the same one, if its duel is still going on.
    for (const l of this.live.values()) {
      const back = l.who.find((w) => (member ? w.owner === member.owner : w.owner == null && w.key === raw.key));
      if (back) return back;
    }
    if (member && this.doors.busy(member.owner)) return 'busy';
    const guest = member ? null : readGuest(raw.guest);
    if (!member && !guest) return 'name';
    const fencers = this.doors.fencers(), now = this.doors.now();
    const want = roomOf(raw.room), ask = raw.ask == null ? undefined : this.asks.get(Number(raw.ask));
    // Whoever comes for somebody arrives where they are.
    const island = (want && fencers.find((f) => f.room === want)?.island) || (raw.with != null && fencers.find((f) => f.body.handle === raw.with)?.island) || ask?.from.island || this.doors.meeting();
    // The network blinked: the same guest again, under the same name on the head.
    const old = member || typeof raw.key !== 'string' ? undefined : fencers.find((f) => f.owner == null && f.key === raw.key) ?? this.left.get(raw.key)?.who;
    if (old && old.body.name === guest!.name) {
      this.left.delete(old.key);
      return old;
    }
    for (const [k, l] of this.left) if (l.until < now) this.left.delete(k);
    const id = this.doors.word(SMALL, 10);
    const body: ArenaBody = member?.body ?? { handle: `guest~${id}`, aura: guest!.worn.aura, style: 'fists', guest: true, name: guest!.name, look: guest!.look, worn: guest!.worn };
    const taken = new Set(fencers.map((f) => f.room));
    let room = roomOf(raw.mine);
    // Kept from before, so an invitation already sent still works.
    while (!room || taken.has(room)) room = this.doors.word(ROOM_LETTERS, 6);
    return { id, body, room, want, key: this.doors.word(SMALL, 24), owner: member?.owner ?? null, island, ip };
  }
  /** The line of `me` is ready to be spoken to. `ask`: the challenge it comes to answer; `with`: the guest it comes to challenge. */
  entered(me: Fencer, { ask, with: rival }: { ask?: unknown; with?: unknown }): void {
    this.doors.tell(me.id, { type: 'arena_in', me: me.body, room: me.room, key: me.key, island: me.island });
    this.doors.toIsland(me.island, { type: 'guest', body: me.body } satisfies GuestsMessage);
    const at = this.of(me.id);
    if (at) {
      const now = this.doors.now();
      at.live.fight.arrive(at.side, now);
      return;
    }
    this.tellHere(true);
    const a = me.owner != null && ask != null ? this.asks.get(Number(ask)) : undefined;
    if (a && 'owner' in a.to && a.to.owner === me.owner) {
      this.asks.delete(a.id);
      const from = this.doors.fencers().find((f) => f.id === a.from.id);
      if (from) return this.start(a.id, from, me);
    }
    if (ask != null) return this.no(me.id, 'gone');
    if (rival != null) {
      const to = this.doors.fencers().find((f) => f.body.handle === rival && f.id !== me.id);
      return to ? this.challenge(me, to) : this.no(me.id, 'gone');
    }
    // A friend's word, on either side: whoever arrives second makes the challenge start.
    const all = this.doors.fencers().filter((f) => f.id !== me.id);
    const host = me.want ? all.find((f) => f.room === me.want) : undefined;
    const friend = host ? undefined : all.find((f) => f.want === me.room);
    if (host) this.challenge(me, host);
    else if (friend) this.challenge(friend, me);
  }

  private no(id: string, why: ArenaNo) {
    this.doors.tell(id, { type: 'arena_no', why });
  }
  private view = (a: Ask): ArenaAsk => ({ id: a.id, from: { ...quiet(a.from), guest: a.from.body.guest }, to: a.who, left: Math.max(0, a.until - this.doors.now()) });

  /** Who can be challenged, to everybody waiting. Only when it changed, or to who has just come in (`all`). */
  tellHere(all = false): void {
    const fencers = this.doors.fencers(), inside = new Set(fencers.map((f) => f.owner));
    const here = fencers.map((f): ArenaPlayer & { id: string } => ({ id: f.id, ...quiet(f), guest: f.body.guest, busy: this.inDuel(f.id) }));
    const now = this.doors.now();
    const isle = this.doors.islanders().filter((p) => !inside.has(p.owner)).slice(0, 40)
      .map(({ owner, handle, name }): ArenaPlayer => ({ handle, name, guest: false, busy: this.doors.busy(owner) || (this.hush.get(`o:${owner}`) ?? 0) > now }));
    const key = JSON.stringify([here, isle]);
    if (!all && key === this.seen) return;
    this.seen = key;
    for (const f of fencers) if (!this.inDuel(f.id)) this.doors.tell(f.id, { type: 'arena_here', here: here.filter((h) => h.id !== f.id).slice(0, 40).map(({ id: _, ...h }) => h), isle });
  }

  private challenge(from: Fencer, to: Fencer): void {
    if (from.owner != null && from.owner === to.owner) return this.no(from.id, 'self');
    if (this.inDuel(from.id) || this.inDuel(to.id)) return this.no(from.id, 'busy');
    if ((this.hush.get(`${from.id}:${to.id}`) ?? 0) > this.doors.now()) return this.no(from.id, 'wait');
    // Each wants the other: that is a yes.
    for (const a of this.asks.values()) if (a.from.id === to.id && 'id' in a.to && a.to.id === from.id) return void this.answer(from, a.id, true);
    this.put(from, { id: to.id }, quiet(to), RULES.arena.askMs);
  }
  private put(from: Fencer, to: Ask['to'], who: Ask['who'], ms: number): void {
    for (const a of [...this.asks.values()]) if (a.from.id === from.id) this.close(a, 'gone');
    const a: Ask = { id: ++this.last, from, to, who, until: this.doors.now() + ms, coming: false };
    this.asks.set(a.id, a);
    this.doors.tell(from.id, { type: 'arena_ask', ask: this.view(a), mine: true });
    if ('id' in to) this.doors.tell(to.id, { type: 'arena_ask', ask: this.view(a), mine: false });
    else this.doors.toOwner(to.owner, { type: 'arena_call', ask: this.view(a) });
  }
  private close(a: Ask, how: 'yes' | 'no' | 'gone'): void {
    if (!this.asks.delete(a.id)) return;
    const word = { type: 'arena_answer', id: a.id, how, name: a.who.name };
    this.doors.tell(a.from.id, word);
    if ('id' in a.to) this.doors.tell(a.to.id, word);
    else this.doors.toOwner(a.to.owner, { type: 'arena_call', ask: null });
  }

  private answer(me: Fencer, id: number, yes: boolean): void {
    const a = this.asks.get(id);
    if (!a || (!('id' in a.to && a.to.id === me.id) && !(a.from.id === me.id && !yes))) return this.no(me.id, 'gone');
    if (!yes) {
      if (a.from.id !== me.id) this.quieten(`${a.from.id}:${me.id}`, RULES.arena.refusedMs);
      return this.close(a, a.from.id === me.id ? 'gone' : 'no');
    }
    const from = this.doors.fencers().find((f) => f.id === a.from.id);
    if (!from) return this.close(a, 'gone');
    this.close(a, 'yes');
    this.start(a.id, from, me);
  }
  /** A player of the island answers, from any page of the site. */
  reply(owner: number, id: unknown, yes: boolean): ArenaAsk {
    const a = this.asks.get(Number(id));
    if (!a || !('owner' in a.to) || a.to.owner !== owner) throw new GameError(404, 'fight_gone', 'That challenge is over.');
    if (!yes) {
      this.quieten(`o:${owner}`, RULES.arena.quietMs);
      this.close(a, 'no');
    } else {
      if (this.doors.busy(owner) || this.fighting(owner)) throw new GameError(409, 'fight_busy', 'Finish your game first.');
      a.coming = true;
      a.until = this.doors.now() + RULES.arena.comeMs;
      this.doors.tell(a.from.id, { type: 'arena_answer', id: a.id, how: 'coming', name: a.who.name });
      // The card goes away on the other pages of the same human.
      this.doors.toOwner(owner, { type: 'arena_call', ask: null });
    }
    return this.view(a);
  }
  private quieten(key: string, ms: number): void {
    const now = this.doors.now();
    if (this.hush.size > 500) for (const [k, until] of this.hush) if (until <= now) this.hush.delete(k);
    this.hush.set(key, now + ms);
  }

  private start(id: number, a: Fencer, b: Fencer): void {
    if (this.inDuel(a.id) || this.inDuel(b.id)) return this.no(b.id, 'busy');
    if (this.live.size >= RULES.arena.duels) {
      for (const f of [a, b]) this.no(f.id, 'full');
      return;
    }
    const now = this.doors.now();
    const who: [Fencer, Fencer] = [a, b];
    const island = a.island, { rings, homes } = this.doors.place(island);
    const info = ({ body: { handle, name, aura, style, move } }: Fencer) => ({ handle, name, aura, style, ...(move ? { move } : {}) });
    const fight = new Fight(id, island, rings, info(a), info(b), now, (f, e) => this.doors.toIsland(island, { type: 'fight', f, ...(e ? { e } : {}) } satisfies FightMessage), homes, (side, cls) => this.doors.tell(who[side].id, { type: 'fight_class', id, cls } satisfies FightClassNews));
    this.live.set(id, { fight, who });
    for (const x of [...this.asks.values()]) if (who.some((f) => f.id === x.from.id || ('id' in x.to && x.to.id === f.id))) this.close(x, 'gone');
    if (b.island !== island) {
      this.leave(b);
      this.doors.moved(Object.assign(b, { island }));
      this.doors.tell(b.id, { type: 'arena_isle', island });
      this.doors.toIsland(island, { type: 'guest', body: b.body } satisfies GuestsMessage);
    }
    fight.arrive(0, now);
    fight.arrive(1, now);
    this.tellHere();
  }

  /** Anything said by who is already in. */
  hear(me: Fencer, message: string): void {
    const now = this.doors.now();
    const at = this.of(me.id);
    const step = readStep(message);
    if (step) {
      const ok = !at || at.live.fight.step(at.side, step, now);
      if (at) this.pass(at.live, now);
      if (ok) this.doors.toIsland(me.island, { type: 'walk', handle: me.body.handle, at: step });
      return;
    }
    const move = readMove(message), cls = move ? null : readPick(message);
    if (move || cls) {
      if (!at) return;
      if (cls) at.live.fight.pick(at.side, cls, now);
      else at.live.fight.act(at.side, move!, now);
      return this.pass(at.live, now);
    }
    if (at || message.length > 120) return;
    // A wave, a dance, a seat: seen by everybody. What needs two (a high five, a ride) is for the players.
    const word = readTogether(message);
    if (word) {
      if ('pose' in word) this.doors.toIsland(me.island, { type: 'pose', handle: me.body.handle, pose: word.pose });
      return;
    }
    let m: { ask?: unknown; isle?: unknown; yes?: unknown; no?: unknown; here?: unknown };
    try {
      m = JSON.parse(message) as typeof m;
    } catch {
      return;
    }
    if (!m || typeof m !== 'object' || odd(m)) return;
    if (m.yes != null || m.no != null) return this.answer(me, Number(m.yes ?? m.no), m.yes != null);
    if (m.here) return this.tellHere(true);
    if (m.ask == null && m.isle == null) return;
    if (!this.doors.allow(`arena-ask:${me.ip}`, RULES.arena.asksPerMinute, 60_000)) return this.no(me.id, 'slow');
    if (m.ask != null) {
      const to = this.doors.fencers().find((f) => f.body.handle === m.ask && f.id !== me.id);
      return to ? this.challenge(me, to) : this.no(me.id, 'gone');
    }
    const to = this.doors.islanders().find((p) => p.handle === m.isle);
    if (!to) return this.no(me.id, 'gone');
    if (to.owner === me.owner) return this.no(me.id, 'self');
    if (this.doors.busy(to.owner) || this.fighting(to.owner)) return this.no(me.id, 'busy');
    // Left alone after a no, and one guest at a time.
    if ((this.hush.get(`o:${to.owner}`) ?? 0) > now || [...this.asks.values()].some((a) => 'owner' in a.to && a.to.owner === to.owner)) return this.no(me.id, 'wait');
    this.put(me, { owner: to.owner }, { handle: to.handle, name: to.name }, RULES.arena.askMs);
  }

  /** The line closed. In a duel it has a few seconds to come back. */
  gone(me: Fencer): void {
    const at = this.of(me.id);
    at?.live.fight.away(at.side, this.doors.now());
    if (!at) {
      for (const a of [...this.asks.values()]) if (a.from.id === me.id || ('id' in a.to && a.to.id === me.id)) this.close(a, 'gone');
      if (me.owner == null && this.left.size < 200) this.left.set(me.key, { who: me, until: this.doors.now() + BACK_MS });
      this.leave(me);
    }
    this.tellHere();
  }
  /** Not on that island any more. */
  private leave(who: Fencer): void {
    this.doors.toIsland(who.island, { type: 'walk', handle: who.body.handle, at: null });
    this.doors.toIsland(who.island, { type: 'guest_gone', handle: who.body.handle } satisfies GuestsMessage);
  }

  tick(): void {
    const now = this.doors.now();
    for (const a of [...this.asks.values()])
      if (now > a.until) {
        if ('owner' in a.to) this.quieten(`o:${a.to.owner}`, RULES.arena.missedMs);
        this.close(a, 'gone');
      }
    for (const l of [...this.live.values()]) this.pass(l, now);
  }
  private pass(l: Live, now: number): void {
    l.fight.tick(now);
    // Over: nothing to write anywhere.
    if (l.fight.phase !== 'over' || !this.live.delete(l.fight.id)) return;
    // Who left in the middle and never came back goes away now.
    const here = new Set(this.doors.fencers().map((f) => f.id));
    for (const w of l.who) if (!here.has(w.id)) this.leave(w);
    this.tellHere(true);
  }
}
