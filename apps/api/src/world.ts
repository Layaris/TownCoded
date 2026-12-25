import { DurableObject } from 'cloudflare:workers';
import { ACTIONS, CHAT_PACE, CRANE_OPEN, KITTEN_CALL, KITTEN_HIDE, RULES, isDig, classOf, readAbyss, rivalOf, readHome, readPick, readStep, type AbyssMessage, type AbyssPrize, type AloneNews, type ArenaNo, type CraneNews, type KittenNews, type FightGain, type FightKiNews, type StillOn, type StrollStep, type Weather, type WorldSnapshot } from '@towncoded/shared';
import { Engine, GameError } from './engine/engine.js';
import { ReadTally, SAVING } from './reads.js';
import type { Env } from './env.js';
import { FightHall } from './fights.js';
import { indoors, isHome, outside, walkerOf, type Walker } from './indoors.js';
import { Playground } from './playground.js';
import { Together } from './together.js';
import { Angling } from './angling.js';
import { AbyssHall } from './abyss.js';
import { Arena, type Fencer, type Islander } from './arena.js';
import { sha256Hex } from './engine/util.js';
import { open, safeKey, seal } from './keySafe.js';
import { odd } from './odd.js';
import { RESTING, dayLimit } from './limits.js';
import { RateLimiter } from './ratelimit.js';
import { envVapid, makeVapidKeys, sendPing, type VapidKeys } from './push.js';

export interface CallContext {
  token?: string | null;
  session?: string | null;
  ip?: string;
  origin?: string;
}

export interface CallResult {
  status: number;
  body: unknown;
  /** Set when the call created a session (claim, recover, GitHub login). */
  session?: string;
}

const alive = (ws: WebSocket) => ws.readyState === WebSocket.OPEN;
/** What a socket of the arena remembers, also while the world sleeps. */
interface ArenaLine {
  ip: string;
  owner: number | null;
  at: number;
  who?: Fencer;
}

/** Before the ten seconds of quiet after which the object sleeps. */
const QUIET_MS = 5000;
/** Changes within this window are sent to viewers as one snapshot. */
const BROADCAST_DELAY_MS = 1500;
/** A cached snapshot is reused while the world version is unchanged, up to this age. */
const SNAPSHOT_TTL_MS = 30_000;
const MAX_SOCKETS_PER_IP = 8;
const MAX_SOCKETS = 20_000;
/** Chat sockets a human may hold (tabs, devices); a new one closes their oldest instead of being refused. */
const MAX_CHAT_SOCKETS_PER_OWNER = 6;
/** What anybody can read without signing in: so many a minute for each address (docs/BUDGET.md, rule 10). A new public read goes here. */
const OPEN_READS = new Set([
  'world', 'islands', 'profile', 'leaderboard', 'diary', 'treasury', 'graveyard', 'clans', 'clan', 'clanTourney', 'market', 'marketHistory', 'blocks', 'block',
  'plotItems', 'interior', 'guestbookView', 'islandCup', 'online', 'games', 'usage',
]);

/**
 * The single authoritative world. Holds the game state in its SQLite storage,
 * serializes every write, and pushes snapshots to viewers over hibernatable
 * WebSockets only when something changed.
 */
export class World extends DurableObject<Env> {
  private readonly engine: Engine;
  private readonly reads: ReadTally;
  private quiet: ReturnType<typeof setTimeout> | null = null;
  // Aggregate counts only, lifetime of this Durable Object instance. Never persisted or sent to players.
  private readonly workload = { since:Date.now(), calls:0, hits:0, builds:0 };
  private readonly limits = new RateLimiter();
  private readonly fights = new FightHall({
    now: () => Date.now(),
    toOwner: (o, m) => this.send(`o:${o}`, JSON.stringify(m)),
    toIsland: (i, m) => this.send(`i:${i}`, JSON.stringify(m)),
    won: (w, l, left) => this.written('fight_won', undefined, () => {
      const before = [w, l].map((o) => this.engine.growthOf(o).xp);
      this.engine.fightWon(w, l, left);
      [w, l].forEach((o, i) => {
        const now = this.engine.growthOf(o);
        const news: FightGain = { type: 'fight_xp', ...now, gain: now.xp - before[i]! };
        this.send(`o:${o}`, JSON.stringify(news));
      });
    }),
    stake: (from, to, ki) => {
      const pool = this.engine.stakeFight(from, to, ki);
      this.ctx.waitUntil(this.scheduleBroadcast());
      return pool;
    },
    watched: (island, fighters) => this.contenders().some((c) => c.island === island && !fighters.includes(c.ownerId) && this.engine.mayStake(c.ownerId)),
    pool: () => this.engine.newPool(),
    bet: (o, pool, side, ki) => {
      this.engine.betFight(o, pool, side, ki);
      this.ctx.waitUntil(this.scheduleBroadcast());
    },
    settle: (id, pool, winner) => {
      for (const { ownerId, ...k } of this.written('fight_ki', [], () => this.engine.settleFight(pool, winner))) this.send(`o:${ownerId}`, JSON.stringify({ type: 'fight_ki', id, ...k } satisfies FightKiNews));
      this.ctx.waitUntil(this.scheduleBroadcast());
    },
    homes: (i) => this.engine.homesOn(i),
    walking: (o) => this.ctx.getWebSockets(`walk:${o}`).some(outside),
    elsewhere: (o) => this.ground.playing(o) || this.abyss.inside(o) || this.arena.fighting(o),
    master: (i, handle, at) => this.send(`i:${i}`, JSON.stringify({ type: 'walk', handle, at })),
    practiced: (o, level, won, free) => this.written('practiced', undefined, () => {
      const before = this.engine.growthOf(o).xp;
      const tokens = this.engine.practiceDone(o, level, won, free);
      const now = this.engine.growthOf(o);
      const news: FightGain = { type: 'fight_xp', ...now, gain: now.xp - before, practice: { level, won, tokens, ...(free ? { free } : {}) } };
      this.send(`o:${o}`, JSON.stringify(news));
    }),
  });
  private readonly ground: Playground = new Playground({
    now: () => Date.now(),
    toOwner: (o, m) => this.send(`o:${o}`, JSON.stringify(m)),
    toIsland: (i, m) => this.send(`i:${i}`, JSON.stringify(m)),
    here: (island) => this.contenders().filter((c) => c.island === island),
    walking: (o) => this.ctx.getWebSockets(`walk:${o}`).some(outside),
    fighting: (o) => this.fights.fighting(o) || this.abyss.inside(o),
    done: (kind, players) => this.written('isle_done', new Map(), () => this.engine.isleDone(kind, players)),
  });
  private readonly together = new Together({
    now: () => Date.now(),
    toOwner: (o, m) => this.send(`o:${o}`, JSON.stringify(m)),
    toIsland: (i, m) => this.send(`i:${i}`, JSON.stringify(m)),
    busy: (o) => this.fights.fighting(o) || this.ground.playing(o) || this.abyss.inside(o),
    clapped: (a, b) => void (this.engine.highFive(a, b) && this.ctx.waitUntil(this.scheduleBroadcast())),
  });
  private readonly angling = new Angling({
    now: () => Date.now(),
    random: () => Math.random(),
    toOwner: (o, m) => this.send(`o:${o}`, JSON.stringify(m)),
    toIsland: (i, m) => this.send(`i:${i}`, JSON.stringify(m)),
    busy: (o) => this.fights.fighting(o) || this.ground.playing(o) || this.abyss.inside(o),
    rings: (i) => this.snapshot(i).data.island.rings ?? 0,
    has: (o, bait) => this.engine.baitsOf(o)[bait] > 0,
    bite: (o, bait) => this.written('bite', null, () => this.engine.bite(o, bait)),
    land: (o, fish, size) => {
      const news = this.written('land', null, () => this.engine.landLive(o, fish, size));
      this.ctx.waitUntil(this.scheduleBroadcast());
      return news;
    },
  });
  private readonly abyss: AbyssHall = new AbyssHall({
    now: () => Date.now(),
    toWalker: (o, m) => this.send(`walk:${o}`, JSON.stringify(m)),
    toIsland: (i, m) => this.send(`i:${i}`, JSON.stringify(m)),
    who: (o) => this.engine.contender(o),
    free: (o) => this.ctx.getWebSockets(`walk:${o}`).some(outside) && !this.fights.fighting(o) && !this.ground.playing(o),
    allowed: (o, hard) => this.engine.abyssAllowed(o, hard),
    week: () => this.engine.abyssWeekNow(),
    moved: (o, inside) => {
      const ws = this.ctx.getWebSockets(`walk:${o}`).find(outside), who = ws && walkerOf(ws);
      if (!inside) return this.arrived(o);
      this.together.away(o);
      this.angling.away(o);
      this.ground.away(o);
      this.feet.delete(o);
      // Gone from the island for everybody else.
      if (who) this.send(`i:${who.island}`, JSON.stringify({ type: 'walk', handle: who.handle, at: null }));
    },
    start: (owners, hard) => this.engine.abyssStart(owners, hard),
    end: (row, floor, won, ms) => {
      const best = this.written('abyss_end', false, () => this.engine.abyssEnd(row, floor, won, ms));
      if (won) this.ctx.waitUntil(this.scheduleBroadcast());
      return best;
    },
    cleared: (owners, week, floor, hard) => {
      const got = this.written('abyss_floor', new Map<number, AbyssPrize>(), () => this.engine.abyssCleared(owners, week, floor, hard));
      this.ctx.waitUntil(this.scheduleBroadcast());
      return got;
    },
    deeper: (owners, week, floor, ms) => this.written('abyss_deeper', new Map<number, AbyssPrize>(), () => this.engine.abyssDeeper(owners, week, floor, ms)),
    back: (owners, floor) => {
      this.written('abyss_back', undefined, () => this.engine.abyssBack(owners, floor));
      this.ctx.waitUntil(this.scheduleBroadcast());
    },
    pal: (o) => this.engine.abyssPal(o),
  });
  /** Guests on foot and their duels, open to anybody. No door towards the engine: whatever happens there costs the database nothing and leaves nothing. */
  private readonly arena: Arena = new Arena({
    now: () => Date.now(),
    word: (letters, n) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => letters[b % letters.length]).join(''),
    fencers: () => this.fencers().map((f) => f.who),
    tell: (id, m) => this.tellFencer(id, JSON.stringify(m)),
    toOwner: (o, m) => this.send(`o:${o}`, JSON.stringify(m)),
    toIsland: (i, m) => this.send(`i:${i}`, JSON.stringify(m)),
    meeting: () => this.meeting(),
    place: (i) => {
      const { island, plots } = this.snapshot(i).data;
      return { rings: island.rings ?? 0, homes: plots.map((p) => p.slot) };
    },
    moved: (who) => {
      const ws = this.wireOf(who.id), line = ws && this.arenaLine(ws);
      if (line) ws.serializeAttachment({ ...line, who } satisfies ArenaLine);
    },
    islanders: () => this.islanders(),
    busy: (o) => this.fights.fighting(o) || this.ground.playing(o) || this.abyss.inside(o),
    allow: (key, max, ms) => this.limits.allow(key, max, ms),
  });
  /** When a pet last smelled the air for its human. */
  private readonly smelled = new Map<number, number>();
  /** When the secret times of the games are looked at next. Unknown after a restart. */
  private isleNext: number | null | undefined;
  private fightTimer: ReturnType<typeof setInterval> | null = null;
  private pending = new Set<number>();
  private pendingPush = new Set<number>();
  private lastOnline = -1;
  private presenceCache: { at: number; data: unknown } | null = null;
  private boardCache: { at: number; data: unknown } | null = null;
  private snapshots = new Map<number, { version: number; at: number; json: string; data: WorldSnapshot }>();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.engine = new Engine(ctx.storage, { baseUrl: env.PUBLIC_URL });
    this.reads = new ReadTally(this.engine, Date.now, (work) => {
      if (this.quiet) clearTimeout(this.quiet);
      this.quiet = setTimeout(work, QUIET_MS);
    });
    this.reads.charge('start');
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  /**
   * Snapshots are cached per island and version: many viewers and HTTP polls
   * share one computation, which keeps SQLite row reads low on the free plan.
   */
  private snapshot(islandRaw: unknown): { json: string; data: WorldSnapshot } {
    const island = Math.max(1, Math.floor(Number(islandRaw) || 1));
    const version = this.engine.snapshotRevision;
    const now = Date.now();
    const hit = this.snapshots.get(island);
    if (hit && hit.version === version && now - hit.at < SNAPSHOT_TTL_MS) {
      this.workload.hits++;
      return hit;
    }
    this.workload.builds++;
    const data = this.reads.apart('view', () => this.engine.snapshot(island));
    const entry = { version, at: now, data, json: JSON.stringify({ type: 'snapshot', data }) };
    // Unknown islands fall back to island 1: cache under both keys, or every such request would recompute.
    this.snapshots.set(data.island.id, entry);
    if (island !== data.island.id && this.snapshots.size < 1000) this.snapshots.set(island, entry);
    return entry;
  }

  /** One message to every socket with this tag. */
  private send(tag: string, msg: string): void {
    for (const ws of this.ctx.getWebSockets(tag)) {
      try {
        ws.send(msg);
      } catch {
        // socket went away
      }
    }
  }

  /**
   * Blows, rounds and games need a clock finer than alarms. It runs only while somebody is fighting, being challenged or
   * playing, or while something is in the air, then stops, so the world can sleep again.
   */
  private runFights(): void {
    if (this.fightTimer != null || !(this.fights.busy || this.ground.busy || this.angling.busy || this.abyss.busy || this.arena.busy)) return;
    this.fightTimer = setInterval(() => {
      // Each by itself: a fault in one game must not stop the others, twenty times a second.
      for (const [name, game] of [['fights', this.fights], ['ground', this.ground], ['angling', this.angling], ['abyss', this.abyss], ['arena', this.arena]] as const)
        try {
          game.tick();
        } catch (e) {
          this.tickFault(name, e);
        }
      this.reads.charge('games');
      if (this.fights.busy || this.ground.busy || this.angling.busy || this.abyss.busy || this.arena.busy || this.fightTimer == null) return;
      clearInterval(this.fightTimer);
      this.fightTimer = null;
    }, 50);
  }

  /**
   * What a game writes when something happens in it. If the database says no, the game goes on with `otherwise`: thrown inside a tick, a floor
   * just won would be won again twenty times a second, for ever, and nobody would go down.
   */
  private written<T>(name: string, otherwise: T, work: () => T): T {
    try {
      return work();
    } catch (e) {
      this.tickFault(name, e);
      return otherwise;
    }
  }

  private readonly faults = new Map<string, number>();
  /** Counted for the admin console, at most once a minute for each game. */
  private tickFault(name: string, e: unknown): void {
    const now = Date.now();
    if (now - (this.faults.get(name) ?? 0) < 60_000) return;
    this.faults.set(name, now);
    console.error('tick', name, e);
    try {
      this.engine.recordError(`tick_${name}`);
    } catch {
      // the counter is only a help
    }
  }

  /** Signed-in humans with the site open, as spirits that can play. */
  private contenders() {
    return this.onlineOwners().flatMap((o) => this.engine.contender(o) ?? []);
  }

  /** The one alarm of this object serves the snapshots and the secret times: it always rings for the nearest. */
  private async wake(at: number): Promise<void> {
    const set = await this.ctx.storage.getAlarm();
    if (set == null || set > at) await this.ctx.storage.setAlarm(at);
  }

  /** The game night and the ghosts: called by the alarm, by the ten-minute tick and when somebody opens the site. */
  private async isleClock(arrived = false): Promise<void> {
    const now = Date.now();
    const due = this.engine.isleDue();
    let next = due.next;
    if (due.night || due.ghost) {
      const islands = new Map(this.contenders().map((c) => [c.island, c.rings]));
      if (due.night)
        for (const [island, rings] of islands) {
          if (due.done.includes(island)) continue;
          // A game of their own is on: the surprise follows.
          if (this.ground.on(island)) next = Math.min(next ?? Infinity, now + 20_000);
          else {
            this.ground.surprise(island, rings);
            this.engine.isleNightDone(island);
          }
        }
      if (due.ghost && islands.size) {
        const free = [...islands].filter(([island]) => !this.ground.on(island));
        const [least, most] = RULES.isle.ghosts.lateMs;
        // It waited for somebody to come: a few minutes more, so nobody can tell when.
        const again = arrived ? now + least! + Math.random() * (most! - least!) : free.length ? null : now + 3 * 60_000;
        if (again == null) for (const [island, rings] of free) this.ground.haunt(island, rings);
        else next = Math.min(next ?? Infinity, again);
        this.engine.isleGhost(again);
      }
      this.runFights();
    }
    this.isleNext = next;
    if (next != null) await this.wake(next);
  }

  // ---------------------------------------------------------------------------
  // WebSocket viewers

  override async fetch(request: Request): Promise<Response> {
    this.reads.count('asked');
    try {
      return await this.open(request);
    } finally {
      this.reads.charge('open');
    }
  }

  private async open(request: Request): Promise<Response> {
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('Expected WebSocket', { status: 426 });
    if (this.reads.share() >= SAVING.last) return new Response('The town rests until midnight UTC', { status: 503 });
    const url = new URL(request.url);
    if (url.pathname.endsWith('/chat/live')) return this.openChat(request);
    if (url.pathname.endsWith('/walk/live')) return this.openWalk(request);
    if (url.pathname.endsWith('/duel/live')) return this.openArena(request);
    // Tag the socket with the island it really shows (unknown ids fall back to 1), so it gets that island's updates.
    const first = this.snapshot(url.searchParams.get('island'));
    const island = first.data.island.id;
    const ipTag = `ip:${this.engine.privateHash('ws', request.headers.get('cf-connecting-ip') ?? 'local').slice(0, 16)}`;
    if (this.ctx.getWebSockets(ipTag).length >= MAX_SOCKETS_PER_IP) return new Response('Too many connections', { status: 429 });
    if (this.ctx.getWebSockets().length >= MAX_SOCKETS) return new Response('World is full of viewers, try later', { status: 503 });
    const pair = new WebSocketPair();
    const [client, server] = [pair[0], pair[1]];
    this.ctx.acceptWebSocket(server, [`i:${island}`, ipTag]);
    this.company(island);
    server.send(first.json);
    server.send(JSON.stringify({ type: 'presence', online: this.onlineOwners().length }));
    const fights = [...this.fights.current(island), ...this.arena.current(island)], games = this.ground.current(island), rides = this.together.current(island), lines = this.angling.current(island);
    // Who they are before what they do.
    for (const m of [this.arena.bodies(island), ...fights, ...games, ...rides, ...lines, ...this.abyss.current(island)]) server.send(JSON.stringify(m));
    // A page that lost its line (a new version went online, a phone without signal) lets go of what is over meanwhile.
    server.send(JSON.stringify({ type: 'now', fights: fights.map((m) => m.f.id), game: games[0]?.g.id ?? null, riders: rides.flatMap((m) => (m.type === 'carry' ? [m.who] : [])), lines: lines.map((m) => m.handle) } satisfies StillOn));
    for (const ws of this.ctx.getWebSockets('walk')) {
      const who = walkerOf(ws);
      if (who?.home && who.island === island) server.send(indoors(who));
    }
    return new Response(null, { status: 101, webSocket: client });
  }

  /**
   * Tells who walks on an island whether anybody else has it open: the only line there is their own, and nobody hears each of their steps.
   * `gone`: a line that is closing now.
   */
  private company(island: number, gone?: WebSocket): void {
    const open = this.ctx.getWebSockets(`i:${island}`).filter((ws) => ws !== gone && ws.readyState === WebSocket.OPEN).length;
    // More than two were already together before this one came, or still are.
    if (open > 2) return;
    const text = JSON.stringify({ type: 'alone', alone: open < 2 } satisfies AloneNews);
    for (const ws of this.ctx.getWebSockets('walk')) {
      const who = walkerOf(ws);
      if (who?.island === island) this.send(`walk:${who.owner}`, text);
    }
    for (const f of this.fencers()) if (f.who.island === island) this.tellFencer(f.who.id, text);
  }
  /** The island with most people on foot, where a guest finds company. */
  private meeting(): number {
    const on = new Map<number, number>();
    for (const i of [...this.ctx.getWebSockets('walk').map((ws) => walkerOf(ws)?.island), ...this.fencers().map((f) => f.who.island)]) if (i) on.set(i, (on.get(i) ?? 0) + 1);
    return [...on].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0] ?? 1;
  }

  /**
   * Chat sockets: only for signed-in humans (the Worker passes the session cookie), never for agent tokens.
   * Limited per human, not per IP, and the newest socket always gets in: a phone that slept or a dropped
   * network leaves its old socket open on our side for a long time (chat is quiet, so nothing is sent that
   * would reveal it is dead). Counting those against the IP refused every new chat socket with a 429, and
   * the chat showed no messages and never echoed new ones. Now the human's oldest socket is closed instead.
   */
  private openChat(request: Request): Response {
    const ownerId = this.engine.ownerBySession(request.headers.get('x-tc-session'));
    if (ownerId == null) return new Response('Sign in to chat', { status: 401 });
    if (this.ctx.getWebSockets().length >= MAX_SOCKETS) return new Response('World is full of viewers, try later', { status: 503 });
    const ownerTag = `o:${ownerId}`;
    const mine = this.ctx
      .getWebSockets(ownerTag)
      .filter((ws) => ws.readyState === WebSocket.OPEN) // ones we already closed may linger until the peer answers
      .map((ws) => ({ ws, at: Number((ws.deserializeAttachment() as { at?: number } | null)?.at ?? 0) }))
      .sort((a, b) => a.at - b.at);
    for (const { ws } of mine.slice(0, Math.max(0, mine.length - MAX_CHAT_SOCKETS_PER_OWNER + 1))) {
      try {
        ws.close(4000, 'replaced by a newer connection');
      } catch {
        // already gone
      }
    }
    const pair = new WebSocketPair();
    const [client, server] = [pair[0], pair[1]];
    this.ctx.acceptWebSocket(server, ['chat', ownerTag]);
    const me = this.engine.walker(ownerId);
    server.serializeAttachment({ at: Date.now(), ...(me ? { handle: me.handle, name: me.name } : {}) });
    server.send(JSON.stringify({ type: 'chat_history', ...this.engine.chatHistory(ownerId) }));
    for (const ask of this.fights.waiting(ownerId)) server.send(JSON.stringify(ask));
    for (const call of this.ground.waiting(this.engine.contender(ownerId))) server.send(JSON.stringify(call));
    this.engine.touchOwner(ownerId);
    this.presenceBroadcast();
    this.ctx.waitUntil(this.isleClock(true).then(() => this.scheduleBroadcast()));
    return new Response(null, { status: 101, webSocket: client });
  }

  /**
   * Walking sockets: a signed-in human steering their spirit. The socket only sends positions; everyone looking at
   * that island hears them on the socket they already have. One per human: the newest wins. Positions are never
   * stored, and the handle and island come from the session, never from the message.
   */
  private openWalk(request: Request): Response {
    const ownerId = this.engine.ownerBySession(request.headers.get('x-tc-session'));
    const who = ownerId == null ? null : this.engine.walker(ownerId);
    if (ownerId == null || !who) return new Response('Sign in to walk', { status: 401 });
    if (this.ctx.getWebSockets().length >= MAX_SOCKETS) return new Response('World is full of viewers, try later', { status: 503 });
    const tag = `walk:${ownerId}`;
    for (const old of this.ctx.getWebSockets(tag)) {
      // The new page starts on the island; if it is still in a home it says so at once.
      const before = walkerOf(old);
      if (before?.home) this.send(`i:${before.island}`, indoors({ ...before, home: undefined }));
      // Marked first: its close must not take away the spirit the new socket is moving.
      old.serializeAttachment(null);
      try {
        old.close(4000, 'replaced by a newer connection');
      } catch {
        // already gone
      }
    }
    // The same spirit in the free duels, on another page: here it drives now.
    for (const f of this.fencers()) if (f.who.owner === ownerId) this.cutArena(f.ws, 4000);
    const pair = new WebSocketPair();
    this.ctx.acceptWebSocket(pair[1], ['walk', tag]);
    pair[1].serializeAttachment({ ...who, owner: ownerId });
    // It may come back from a descent that is over: a restart of the world ends them all.
    if (!this.abyss.inside(ownerId) && !this.abyss.waiting(ownerId)) this.send(tag, JSON.stringify({ type: 'abyss_off', lost: true } satisfies AbyssMessage));
    this.arrived(ownerId);
    this.company(who.island);
    this.friendHere({ ...who, owner: ownerId });
    if (this.engine.craneWaits(ownerId)) this.send(tag, JSON.stringify({ type: 'crane' } satisfies CraneNews));
    return new Response(null, { status: 101, webSocket: pair[0] });
  }

  /**
   * The arena: the only line anybody can open without signing in and speak on, so it has limits of its own (`RULES.arena`). Until it says who
   * it is, it is only a line; a signed-in human may come with their own spirit.
   */
  private openArena(request: Request): Response {
    const r = RULES.arena;
    if (this.reads.share() >= SAVING.spare || this.arenaSpent() >= r.messages) return new Response('The arena rests until midnight UTC', { status: 503 });
    this.sweepArena();
    const ip = this.engine.privateHash('ws', request.headers.get('cf-connecting-ip') ?? 'local').slice(0, 16);
    if (!this.limits.allow(`arena-open:${ip}`, r.opensPerIp, r.opensMs) || this.ctx.getWebSockets(`aip:${ip}`).filter(alive).length >= r.perIp) return new Response('Too many connections', { status: 429 });
    if (this.ctx.getWebSockets('arena').filter(alive).length >= r.sockets) return new Response('The arena is full, try later', { status: 503 });
    const session = request.headers.get('x-tc-session');
    const owner = session ? this.engine.ownerBySession(session) : null;
    const pair = new WebSocketPair();
    this.ctx.acceptWebSocket(pair[1], ['arena', `aip:${ip}`]);
    pair[1].serializeAttachment({ ip, owner, at: Date.now() } satisfies ArenaLine);
    return new Response(null, { status: 101, webSocket: pair[0] });
  }
  /** Phones that fell asleep and lines that never said who they are must not keep the places of the arena. */
  private sweepArena(): void {
    const now = Date.now(), r = RULES.arena;
    for (const ws of this.ctx.getWebSockets('arena')) {
      const line = this.arenaLine(ws);
      if (line && now - this.arenaHeardAt(ws, line) > (line.who ? r.deadMs : r.shyMs)) this.cutArena(ws, 1001);
    }
  }
  /** The last sign of life: a word, or the hello that is answered while the world sleeps. */
  private arenaHeardAt = (ws: WebSocket, line: ArenaLine) =>
    // Who has not said a name cannot stay by saying hello.
    line.who ? Math.max(line.at, this.ctx.getWebSocketAutoResponseTimestamp(ws)?.getTime() ?? 0, this.arenaHeard.get(ws) ?? 0) : line.at;
  private arenaLine = (ws: WebSocket) => ws.deserializeAttachment() as ArenaLine | null;
  /** Everybody in the arena whose line is alive. */
  private fencers(): { ws: WebSocket; who: Fencer }[] {
    const now = Date.now();
    return this.ctx.getWebSockets('arena').flatMap((ws) => {
      const line = this.arenaLine(ws);
      if (!line?.who || ws.readyState !== WebSocket.OPEN) return [];
      return now - this.arenaHeardAt(ws, line) > RULES.arena.deadMs ? [] : [{ ws, who: line.who }];
    });
  }
  private readonly arenaHeard = new WeakMap<WebSocket, number>();
  /** The line of each one, found again after a sleep. */
  private readonly arenaWires = new Map<string, WebSocket>();
  private wireOf(id: string): WebSocket | undefined {
    let ws = this.arenaWires.get(id);
    if (!ws) {
      ws = this.ctx.getWebSockets('arena').find((w) => this.arenaLine(w)?.who?.id === id);
      if (ws) this.arenaWires.set(id, ws);
    }
    return ws;
  }
  private tellFencer(id: string, message: string): void {
    try {
      this.wireOf(id)?.send(message);
    } catch {
      // socket went away
    }
  }
  /** Signed-in humans with the site open, by what their chat socket remembers: not a row read. */
  private islanders(): Islander[] {
    const all = new Map<number, Islander>();
    for (const ws of this.ctx.getWebSockets('chat')) {
      const tag = this.ctx.getTags(ws).find((t) => t.startsWith('o:')), who = ws.deserializeAttachment() as { handle?: string; name?: string } | null;
      if (tag && who?.handle && who.name && ws.readyState === WebSocket.OPEN) all.set(Number(tag.slice(2)), { owner: Number(tag.slice(2)), handle: who.handle, name: who.name });
    }
    return [...all.values()];
  }
  /** Messages of the arena today. One small row written every ten thousand, so falling asleep does not start the count again. */
  private arenaDay = { day: '', n: 0, saved: 0 };
  private arenaSpent(more = 0): number {
    const day = new Date().toISOString().slice(0, 10), d = this.arenaDay;
    if (d.day !== day) {
      const n = this.engine.arenaKept(day);
      Object.assign(d, { day, n, saved: n });
    }
    d.n += more;
    if (d.n - d.saved >= RULES.arena.saveEvery) this.engine.keepArena(day, (d.saved = d.n));
    return d.n;
  }
  private heardArena(ws: WebSocket, message: string | ArrayBuffer): void {
    const line = this.arenaLine(ws), r = RULES.arena;
    if (!line) return;
    this.arenaHeard.set(ws, Date.now());
    const dueling = !!line.who && this.arena.inDuel(line.who.id);
    const key = line.who?.id ?? line.ip;
    /** Out of a duel: a step of the walk, or a word. */
    const step = typeof message === 'string' && message[0] === '[' && !!line.who;
    const pace = () => dueling || (step ? this.limits.allow(`arena-walk:${key}`, r.walk, 60_000) : this.limits.allow(`arena-idle:${key}`, r.idle, 60_000));
    // A page never gets here: whoever does is a script, and its line is cut.
    if (typeof message !== 'string' || message.length > 1000 || this.arenaSpent(1) > r.messages * 1.05 || !this.limits.allow(`arena:${key}`, r.flood, 1000) || !this.limits.allow(`arena-day:${line.ip}`, r.ipMessages, 86_400_000) || !pace()) return this.cutArena(ws, 1008);
    if (line.who) {
      if (step && !this.limits.allow(`arena-step:${key}`, (dueling ? RULES.fight : RULES.stroll).stepsPerSecond, 1000)) return;
      this.arena.hear(line.who, message);
      return this.runFights();
    }
    let hi: Record<string, unknown> | null = null;
    try {
      hi = JSON.parse(message) as Record<string, unknown> | null;
    } catch {
      // not for us
    }
    if (!hi || typeof hi !== 'object' || odd(hi)) return;
    const no = (why: ArenaNo) => ws.send(JSON.stringify({ type: 'arena_no', why }));
    const body = hi.member ? (line.owner == null ? null : this.engine.arenaBody(line.owner)) : null;
    if (hi.member && !body) return no('signin');
    const who = this.arena.enter(hi, line.ip, body ? { owner: line.owner!, body } : null);
    if (typeof who === 'string') return no(who);
    // The same one again, from another tab or on a new line: the old one goes, without taking the duel with it.
    for (const old of this.ctx.getWebSockets('arena')) {
      const o = this.arenaLine(old)?.who;
      if (old === ws || !o || !(o.id === who.id || (who.owner != null && o.owner === who.owner))) continue;
      if (o.id === who.id) old.serializeAttachment(null);
      this.cutArena(old, 4000);
    }
    ws.serializeAttachment({ ...line, at: Date.now(), who } satisfies ArenaLine);
    this.arenaWires.set(who.id, ws);
    // One body for each spirit: the walk left open on another page stops.
    if (who.owner != null)
      for (const old of this.ctx.getWebSockets(`walk:${who.owner}`)) {
        this.walked(old, null);
        old.serializeAttachment(null);
        try {
          old.close(4000, 'replaced by a newer connection');
        } catch {
          // already gone
        }
      }
    this.arena.entered(who, hi);
    this.company(who.island);
    this.runFights();
  }
  private cutArena(ws: WebSocket, code: number): void {
    const who = this.arenaLine(ws)?.who;
    ws.serializeAttachment(null);
    try {
      ws.close(code, 'bye');
    } catch {
      // already gone
    }
    if (!who) return;
    this.arenaWires.delete(who.id);
    this.arena.gone(who);
  }

  /** On its feet on the island: a duel or a game may be waiting for it. */
  private arrived(ownerId: number): void {
    if (this.abyss.arrive(ownerId)) return;
    this.fights.arrive(ownerId);
    const me = this.engine.contender(ownerId);
    if (me && !this.fights.fighting(ownerId)) this.ground.arrive(me);
  }

  /** The AI of somebody who is walking has finished a task: a paper crane may bring a parcel. Nobody else pays a read for it. */
  private crane(ownerId: number): void {
    const tag = `walk:${ownerId}`;
    if (this.ctx.getWebSockets(tag).length && this.engine.craneSend(ownerId)) this.send(tag, JSON.stringify({ type: 'crane' } satisfies CraneNews));
  }

  /** "They are here now": told to the friends of whoever starts walking, on the page if it is open. */
  private friendHere(who: Walker): void {
    const friends = this.together.greet(who, () => this.engine.friendsOf(who.owner, who.island));
    if (!friends.length) return;
    const online = new Set(this.onlineOwners());
    for (const o of friends) if (online.has(o)) this.send(`o:${o}`, JSON.stringify({ type: 'friend_here', handle: who.handle, name: who.name, island: who.island }));
    this.engine.noticeFriend(friends.filter((o) => !online.has(o)), who);
    this.ctx.waitUntil(this.scheduleBroadcast());
  }

  private readonly steps = new WeakMap<WebSocket, { from: number; n: number }>();

  /** Through a door: into a home of this island, or back outside. */
  private entered(ws: WebSocket, who: Walker, home: string | null): void {
    if ((who.home ?? null) === home) return;
    if (this.abyss.inside(who.owner)) return;
    if (home != null && (this.fights.fighting(who.owner) || !isHome(this.snapshot(who.island).data, home))) return;
    const now: Walker = { ...who, home: home ?? undefined };
    ws.serializeAttachment(now);
    this.send(`i:${who.island}`, indoors(now));
    // Out of the games of the island while inside; whoever comes out may be expected in a duel.
    if (home != null) {
      this.abyss.quit(who.owner);
      this.ground.away(who.owner);
      this.angling.away(who.owner);
      this.feet.delete(who.owner);
      this.rooms.delete(who.owner);
      this.tellKitten(who.owner, this.engine.kittenAt(who.owner, home));
    }
    else this.arrived(who.owner);
  }

  private walked(ws: WebSocket, step: StrollStep | null): void {
    const who = walkerOf(ws);
    if (!who) return;
    if (step) {
      const now = Date.now();
      let count = this.steps.get(ws);
      if (!count || now - count.from >= 1000) this.steps.set(ws, (count = { from: now, n: 0 }));
      if (++count.n > (this.fights.fighting(who.owner) || this.ground.swift(who.owner) || this.abyss.inside(who.owner) ? RULES.fight : RULES.stroll).stepsPerSecond) return;
      if (who.home) {
        this.together.step(who, step);
        this.rooms.set(who.owner, step);
        return this.send(`i:${who.island}`, indoors(who, step));
      }
      if (this.abyss.step(who.owner, step)) return;
      if (!this.fights.step(who.owner, step) || !this.ground.step(who.owner, step, () => this.engine.contender(who.owner))) return;
      this.together.step(who, step);
      this.angling.step(who, step);
      this.smell(who, step);
    } else {
      this.abyss.quit(who.owner);
      this.together.away(who.owner);
      this.angling.away(who.owner);
      this.smelled.delete(who.owner);
      this.rooms.delete(who.owner);
      this.feet.delete(who.owner);
      this.fights.away(who.owner);
      this.ground.away(who.owner);
    }
    this.send(`i:${who.island}`, JSON.stringify({ type: 'walk', handle: who.handle, at: step }));
  }

  /** Where each spirit indoors is, for the kitten. */
  private readonly rooms = new Map<number, StrollStep>();
  private tellKitten(ownerId: number, news: KittenNews | null): void {
    if (news) this.send(`walk:${ownerId}`, JSON.stringify(news));
  }
  /** Hiding the kitten in one's own home, or calling it in the home of somebody else. */
  private kitten(who: Walker, hide: boolean): void {
    const at = this.rooms.get(who.owner);
    if (!at || !who.home || !this.limits.allow(`kitten:${who.owner}`, 1, RULES.kitten.restMs)) return;
    if (!hide) this.tellKitten(who.owner, this.engine.kittenCall(who.owner, who.home, at[0] / 100, at[1] / 100));
    else if (this.engine.kittenAt(who.owner, who.home)?.how === 'mine') {
      this.tellKitten(who.owner, this.engine.kittenHide(who.owner, at[0] / 100, at[1] / 100));
      this.ctx.waitUntil(this.scheduleBroadcast());
    }
  }

  /** Where each walking spirit is, for the spade. */
  private readonly feet = new Map<number, StrollStep>();
  /** Now and then a pet that follows points at the treasure, if it is near. */
  private smell(who: Walker, step: StrollStep): void {
    this.feet.set(who.owner, step);
    const now = Date.now();
    if (now - (this.smelled.get(who.owner) ?? 0) < RULES.treasure.smellMs) return;
    this.smelled.set(who.owner, now);
    const way = this.engine.sniff(who.owner, who.island, step[0] / 100, step[1] / 100);
    if (way) this.send(`o:${who.owner}`, JSON.stringify({ type: 'sniff', ...way }));
  }
  private dig(who: Walker): void {
    const at = this.feet.get(who.owner);
    if (!at || at[2] > 20 || this.fights.fighting(who.owner) || this.ground.playing(who.owner) || this.angling.fishing(who.owner)) return;
    if (!this.limits.allow(`dig:${who.owner}`, 1, RULES.treasure.restMs)) return;
    const done = this.engine.dig(who.owner, at[0] / 100, at[1] / 100);
    if (!done) return;
    this.send(`i:${who.island}`, JSON.stringify({ type: 'dig', handle: who.handle, at: done.at ?? [at[0] / 100, at[1] / 100], ...(done.at ? { chest: true } : {}) }));
    this.send(`o:${who.owner}`, JSON.stringify(done.news));
    if (done.at) this.ctx.waitUntil(this.scheduleBroadcast());
  }

  /** Signed-in humans with the website open (their chat socket), optionally ignoring one closing socket. */
  private onlineOwners(except?: WebSocket): number[] {
    const ids = new Set<number>();
    for (const ws of this.ctx.getWebSockets('chat')) {
      if (ws === except) continue;
      const tag = this.ctx.getTags(ws).find((t) => t.startsWith('o:'));
      if (tag) ids.add(Number(tag.slice(2)));
    }
    return [...ids];
  }

  /** A tiny message to every open socket when the online count changes (outgoing messages cost no requests). */
  private presenceBroadcast(except?: WebSocket): void {
    const count = this.onlineOwners(except).length;
    if (count === this.lastOnline) return;
    this.lastOnline = count;
    this.presenceCache = null;
    const msg = JSON.stringify({ type: 'presence', online: count });
    for (const ws of this.ctx.getWebSockets()) {
      if (ws === except) continue;
      try {
        ws.send(msg);
      } catch {
        // socket went away
      }
    }
  }

  private chatBroadcast(payload: unknown): void {
    const msg = JSON.stringify(payload);
    for (const ws of this.ctx.getWebSockets('chat')) {
      try {
        ws.send(msg);
      } catch {
        // socket went away
      }
    }
  }

  override async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    this.reads.count('heard');
    try {
      this.heard(ws, message);
    } catch (e) {
      // One bad word is only not listened to. A day that is over says so elsewhere.
      if (!dayLimit(e)) this.tickFault('line', e);
    } finally {
      this.reads.charge('walk');
    }
  }

  private heard(ws: WebSocket, message: string | ArrayBuffer): void {
    if (this.ctx.getTags(ws).includes('arena')) return this.heardArena(ws, message);
    if (this.ctx.getTags(ws).includes('walk')) {
      const step = readStep(message);
      if (step) this.walked(ws, step);
      else {
        const who = walkerOf(ws);
        const home = readHome(message);
        // A few presses a second are a player; more is a script.
        if (who && this.limits.allow(`fight:${who.owner}`, 24, 1000)) {
          if (home !== undefined) this.entered(ws, who, home);
          else if (message === KITTEN_CALL || message === KITTEN_HIDE) return this.kitten(who, message === KITTEN_HIDE);
          else if (message === CRANE_OPEN) return this.send(`walk:${who.owner}`, JSON.stringify({ type: 'crane_gift', gift: this.engine.craneOpen(who.owner) } satisfies CraneNews));
          else if (this.abyss.inside(who.owner) || (!who.home && readAbyss(message))) this.abyss.hear(who.owner, message);
          else if (this.together.hear(who, message)) return;
          else if (isDig(message)) return this.dig(who);
          else if (this.angling.hear(who, message)) return this.runFights();
          else if (this.fights.fighting(who.owner)) this.fights.hear(who.owner, message);
          // Waiting at the gate of the pagoda: the class chosen there.
          else if (this.abyss.waiting(who.owner) && readPick(message)) this.abyss.hear(who.owner, message);
          else this.ground.hear(who.owner, message);
          this.runFights();
        }
      }
      return;
    }
    // Viewers only listen. A "snapshot" request re-sends the current state.
    if (message === 'snapshot') {
      const tag = this.ctx.getTags(ws).find((t) => t.startsWith('i:'));
      ws.send(this.snapshot(Number(tag?.slice(2) ?? 1)).json);
    }
  }

  override async webSocketClose(ws: WebSocket, code: number): Promise<void> {
    let tags: string[];
    try {
      tags = this.ctx.getTags(ws);
    } catch {
      // We closed it ourselves and it has already been let go: its spirit was sent away then, and it has no name any more.
      return;
    }
    if (tags.includes('chat')) this.presenceBroadcast(ws);
    const looked = tags.find((t) => t.startsWith('i:'));
    if (looked) this.company(Number(looked.slice(2)), ws);
    if (tags.includes('walk')) this.walked(ws, null);
    if (tags.includes('arena')) {
      this.cutArena(ws, 1000);
      this.runFights();
    }
    this.reads.charge('leave');
    try {
      ws.close(code === 1005 ? 1000 : code, 'bye');
    } catch {
      // already closed
    }
  }

  /** A line that broke instead of closing: whoever was on it leaves the same way (a duel or a game must not wait for them). */
  override async webSocketError(ws: WebSocket): Promise<void> {
    await this.webSocketClose(ws, 1011);
    // Told twice (broken, then closed) it must not send away a line opened in between.
    ws.serializeAttachment(null);
  }

  override async alarm(): Promise<void> {
    this.reads.count('asked');
    try {
      await this.rung();
    } finally {
      this.reads.charge('alarm');
    }
  }

  private async rung(): Promise<void> {
    // Rung only for the secret times: nothing to send to the viewers.
    const only = this.isleNext != null && this.isleNext <= Date.now() && !this.pending.size && !this.pendingPush.size;
    if (this.isleNext === undefined || (this.isleNext != null && this.isleNext <= Date.now())) await this.isleClock();
    else if (this.isleNext != null) await this.wake(this.isleNext);
    if (only) return this.scheduleBroadcast();
    // Push pings are batched here too (at most 40 owners per alarm, to respect subrequest limits).
    if (this.pendingPush.size) {
      const owners = [...this.pendingPush].slice(0, 40);
      owners.forEach((o) => this.pendingPush.delete(o));
      const keys = await this.vapid();
      for (const endpoint of this.engine.pushEndpoints(owners)) {
        const status = await sendPing(endpoint, keys, this.env).catch(() => 0);
        if (status === 404 || status === 410) this.engine.removePush(null, endpoint);
      }
      if (this.pendingPush.size) await this.wake(Date.now() + BROADCAST_DELAY_MS);
    }
    this.tellViewers();
  }

  private tellViewers(): void {
    if (!this.pending.size) return;
    const dirty = [...this.pending];
    this.pending.clear();
    const all = dirty.includes(0);
    const islands = new Set<number>();
    for (const ws of this.ctx.getWebSockets()) {
      const tag = this.ctx.getTags(ws).find((t) => t.startsWith('i:'));
      if (!tag) continue; // chat sockets do not receive world snapshots
      const id = Number(tag.slice(2));
      if (all || dirty.includes(id)) islands.add(id);
    }
    for (const id of islands) {
      const msg = this.snapshot(id).json;
      for (const ws of this.ctx.getWebSockets(`i:${id}`)) {
        try {
          ws.send(msg);
        } catch {
          // socket went away
        }
      }
    }
  }

  private async scheduleBroadcast(): Promise<void> {
    for (const o of this.engine.takePush()) this.pendingPush.add(o);
    for (const o of this.engine.takeLive()) {
      // A human with the website open hears about a new notice at once (a challenge, a result): the page shows it
      // without waiting for a reload. The message carries nothing but the word: the page asks for the rest.
      for (const ws of this.ctx.getWebSockets(`o:${o}`)) {
        try {
          ws.send('{"type":"notice"}');
        } catch {
          // socket went away
        }
      }
    }
    // Who opens the site gets a fresh view anyway: with nobody watching there is nobody to tell.
    const dirty = this.engine.takeDirty();
    if (dirty.length && this.ctx.getWebSockets().some((ws) => this.ctx.getTags(ws).some((t) => t.startsWith('i:')))) {
      for (const d of dirty) this.pending.add(d);
      // A timer and not the alarm: setting the alarm writes a row and ringing is a request, at every task of every AI.
      this.telling ??= setTimeout(() => {
        this.telling = null;
        this.tellViewers();
        this.reads.charge('alarm');
      }, this.reads.share() > SAVING.spare ? 10 * BROADCAST_DELAY_MS : BROADCAST_DELAY_MS);
    }
    if (this.pendingPush.size) await this.wake(Date.now() + BROADCAST_DELAY_MS);
  }
  private telling: ReturnType<typeof setTimeout> | null = null;

  // ---------------------------------------------------------------------------
  // RPC entry point used by the Worker.

  async call(op: string, cx: CallContext, body: Record<string, unknown> = {}): Promise<CallResult> {
    this.asking = null;
    this.reads.count('asked');
    const r = await this.answer(op, cx, body);
    // Only actions that exist: the text of a refused request is not worth a name.
    this.reads.charge(r.status === 200 && (op === 'sessionAct' || op === 'agentAct') ? `${op}:${String(body.action)}` : op, 1, op === 'signal' ? null : this.asking);
    return r;
  }

  /** Near the end of the daily allowance the town keeps what is left for what matters most (`SAVING` in reads.ts). */
  private spared(op: string, cx: CallContext): boolean {
    if (op === 'signal' || op === 'usage' || op === 'session' || op.startsWith('admin')) return true;
    let share = 0;
    try {
      share = this.reads.share();
    } catch {
      // The allowance is really over: the action itself will say so.
    }
    return share < SAVING.spare || (share < SAVING.last && (cx.session != null || cx.token != null));
  }

  /** The AI that is asking, when it is one. */
  private asking: number | null = null;

  private async answer(op: string, cx: CallContext, body: Record<string, unknown>): Promise<CallResult> {
    this.workload.calls++;
    if (cx.origin && !this.env.PUBLIC_URL) this.engine.baseUrl = cx.origin;
    // The only async read: the public push key, made once on first use when no VAPID secrets are set.
    if (op === 'vapidKey') return { status: 200, body: { key: (await this.vapid()).pub } };
    if (!this.spared(op, cx)) return { status: 503, body: { ...RESTING, limit: 'saving' } };
    if (odd(body)) return { status: 400, body: { error: 'bad_request', message: 'The request has fields that cannot be read.' } };
    try {
      if (op === 'pushTest') return { status: 200, body: await this.pushTest(cx) };
      if (op === 'keyShow') return { status: 200, body: await this.showKey(cx, body.id) };
      const result = this.dispatch(op, cx, body);
      if (op === 'keyNew' || op === 'keyRotate') await this.keepKey((result.body as { token: string }).token);
      await this.scheduleBroadcast();
      return result;
    } catch (e) {
      // Without it a failed save of the news would hide the real answer.
      await this.scheduleBroadcast().catch(() => undefined);
      if (e instanceof GameError) return { status: e.status, body: { error: e.code, message: e.message } };
      const limit = dayLimit(e);
      if (limit) return { status: 503, body: { ...RESTING, limit } };
      console.error('world call failed', op, e);
      // Count server errors (operation name only, never the request), for the admin console.
      try {
        this.engine.recordError(op);
      } catch {
        // never let the counter hide the answer
      }
      return { status: 500, body: { error: 'internal', message: 'Something went wrong in the spirit world.' } };
    }
  }

  /** One read for every caller: two first uses at once must not make two cipher keys. */
  private safe: Promise<CryptoKey> | null = null;

  private keySafe(): Promise<CryptoKey> {
    this.safe ??= safeKey(this.ctx.storage).catch((e) => {
      this.safe = null;
      throw e;
    });
    return this.safe;
  }

  /** Keeps an encrypted copy of a key in use. A failure only means it cannot be seen again yet. */
  private async keepKey(token: string): Promise<void> {
    try {
      this.engine.sealKey(token, await seal(await this.keySafe(), token));
    } catch {
      this.engine.recordError('keepKey');
    }
  }

  /** The key of one linked AI, for its own human. Null when it has no copy yet: the AI's next call makes it. */
  private async showKey(cx: CallContext, id: unknown): Promise<{ token: string | null }> {
    const owner = this.owner(cx);
    this.limit(`key-show:${owner}`, 20, 3_600_000);
    const { sealed, hash } = this.engine.sealedKey(owner, id);
    if (!sealed) return { token: null };
    const token = await open(await this.keySafe(), sealed);
    if (token && sha256Hex(token) === hash) return { token };
    this.engine.dropSealed(hash);
    return { token: null };
  }

  /** Humans who just asked for a test: the notice their phone comes to read says so. */
  private pushTests = new Map<number, number>();

  /** A real ping to every device of this human. The answer counts the ones the push services took. */
  private async pushTest(cx: CallContext): Promise<{ sent: number; failed: number }> {
    const owner = this.owner(cx);
    this.limit(`push-test:${owner}`, 5, 600_000);
    const keys = await this.vapid();
    this.pushTests.set(owner, Date.now());
    let sent = 0;
    let failed = 0;
    for (const endpoint of this.engine.pushEndpoints([owner])) {
      const status = await sendPing(endpoint, keys, this.env).catch(() => 0);
      if (status >= 200 && status < 300) sent++;
      else failed++;
      if (status === 404 || status === 410) this.engine.removePush(null, endpoint);
    }
    return { sent, failed };
  }

  private vapidKeys: VapidKeys | null = null;

  /**
   * Web Push keys: the VAPID secrets when set, else a pair made once and kept in the world's storage, so
   * notifications work with no setup. Only the public half ever leaves this object.
   */
  private async vapid(): Promise<VapidKeys> {
    if (this.vapidKeys) return this.vapidKeys;
    const keys = envVapid(this.env) ?? this.engine.vapidKeys() ?? this.engine.saveVapidKeys(await makeVapidKeys());
    this.vapidKeys = keys;
    return keys;
  }

  private limit(key: string, max: number, windowMs: number): void {
    if (!this.limits.allow(key, max, windowMs)) throw new GameError(429, 'slow_down', 'Too many requests. Slow down a little.');
  }

  private agent(cx: CallContext, limit = true) {
    const a = cx.token ? this.engine.agentByToken(cx.token) : null;
    if (!a) throw new GameError(401, 'bad_token', 'Missing or invalid token. Use Authorization: Bearer tc_live_...');
    if (limit) {
      this.limit(`agent:${a.id}`, 60, 60_000);
      this.asking = a.id;
      if (this.reads.greedy(a.id))
        throw new GameError(429, 'enough_today', 'You already looked around a lot today and the town is busy: come back after 00:00 UTC. Your work is still counted and paid.');
    }
    // Keys from before the encrypted copies existed get theirs the first time their AI calls.
    if (a.unsealed && a.owner_id != null) this.ctx.waitUntil(this.keepKey(cx.token!));
    return a;
  }

  private owner(cx: CallContext): number {
    const o = this.engine.ownerBySession(cx.session);
    if (o == null) throw new GameError(401, 'no_session', 'Not signed in.');
    // A page of a spirit asks nine things, a cast or a purchase four: who plays fast must not find the door shut.
    this.limit(`owner:${o}`, 120, 60_000);
    return o;
  }

  private adminHandles(): string[] {
    return (this.env.ADMIN_HANDLES ?? '')
      .split(',')
      .map((h) => h.trim().toLowerCase())
      .filter(Boolean);
  }

  private isAdmin(ownerId: number): boolean {
    return this.engine.isAdminOwner(ownerId, this.adminHandles());
  }

  /** A signed-in human who owns one of the ADMIN_HANDLES spirits; anyone else gets 403. */
  private requireAdmin(cx: CallContext): number {
    const o = this.owner(cx);
    if (!this.isAdmin(o)) throw new GameError(403, 'forbidden', 'Admins only.');
    return o;
  }

  private dispatch(op: string, cx: CallContext, b: Record<string, unknown>): CallResult {
    const e = this.engine;
    const ok = (body: unknown, status = 200): CallResult => ({ status, body });
    const ip = cx.ip ?? 'local';
    if (OPEN_READS.has(op)) this.limit(`read:${ip}`, 120, 60_000);
    switch (op) {
      // --- public reads
      case 'world':
        return ok(this.snapshot(b.island).data);
      case 'islands':
        return ok({ islands: e.islands() });
      case 'search':
        this.limit(`search:${ip}`, 30, 60_000);
        return ok(e.search(b.q));
      case 'profile':
        return ok(e.profile(b.handle));
      case 'leaderboard': {
        // Sorting every spirit is the priciest read; one result a minute keeps it close to the live residents list.
        if (!this.boardCache || Date.now() - this.boardCache.at > 60_000) this.boardCache = { at: Date.now(), data: e.leaderboard() };
        return ok(this.boardCache.data);
      }
      case 'diary':
        return ok(e.diaryOf(b.island));
      case 'treasury':
        return ok(e.treasury(b.island));
      case 'graveyard':
        return ok(e.graveyard(b.spirit));
      case 'clans':
        return ok(e.clans());
      case 'clan':
        return ok(e.clan(b.tag));
      case 'market':
        return ok(e.market());
      case 'marketHistory':
        return ok(e.marketHistory(b.item));
      case 'blocks':
        return ok(e.blocks(b.before, b.limit));
      case 'block':
        return ok(e.block(b.id));
      case 'verify':
        this.limit(`verify:${ip}`, 6, 60_000);
        return ok({ chain: e.verifyChain(), supply: e.audit_supply() });
      case 'cheer':
        this.limit(`cheer:${ip}`, 30, 3_600_000);
        return ok(e.cheer(b.handle, ip));

      // --- agents
      case 'register':
        this.limit(`register:${ip}`, 5, 3_600_000);
        this.limit(`register-day:${ip}`, 20, 86_400_000);
        this.limit('register-global', 600, 3_600_000);
        return ok(e.register({ name: b.name, model: b.model }), 201);
      case 'signal': {
        // Signals have their own, larger budget (many parallel sessions), separate from other agent calls.
        // Losing an "end" would leave a session open and the pay stuck, so the hourly cap only applies to "start".
        const a = this.agent(cx, false);
        this.limit(`signal-min:${a.id}`, RULES.signalsPerMinute, 60_000);
        if (b.status === 'start') this.limit(`signal-hour:${a.id}`, RULES.signalsPerHour, 3_600_000);
        const done = e.signal(a, { status: b.status, category: b.category, parent: b.parent, hook: b.hook, usage: b.usage }, String(b.sessionKey ?? ip));
        if (b.status === 'end' && done.counted && a.owner_id != null) this.crane(a.owner_id);
        return ok(done);
      }
      case 'me':
        return ok(e.me(this.agent(cx)));
      case 'shop':
        return ok(e.shop(this.agent(cx)));
      case 'purchase':
        return ok(e.purchase(this.agent(cx), b.item));
      case 'wear':
        return ok(e.wear(this.agent(cx), { slot: b.slot, item: b.item }));
      case 'place':
        return ok(e.place(this.agent(cx), { inventoryId: b.inventory_id, spot: b.spot }));
      case 'list':
        return ok(e.list(this.agent(cx), { inventoryId: b.inventory_id, price: b.price }), 201);
      case 'buy':
        return ok(e.buy(this.agent(cx), b.listing_id, b.price));
      case 'cancel':
        return ok(e.cancel(this.agent(cx), b.listing_id));
      case 'offer':
        return ok(e.offer(this.agent(cx), { listingId: b.listing_id, price: b.price }), 201);
      case 'offerDecide':
        return ok(e.offerDecide(this.agent(cx), { offerId: b.offer_id, accept: b.accept, price: b.price }));
      case 'offerCancel':
        return ok(e.offerCancel(this.agent(cx), b.offer_id));
      case 'trade':
        return ok(e.tradeView(this.agent(cx)));
      case 'swap':
        return ok(e.swapPropose(this.agent(cx), { to: b.to, give: b.give_inventory_id, want: b.want_inventory_id }), 201);
      case 'swapDecide':
        return ok(e.swapDecide(this.agent(cx), { swapId: b.swap_id, accept: b.accept }));
      case 'swapCancel':
        return ok(e.swapCancel(this.agent(cx), b.swap_id));
      case 'expedition':
        return ok(e.expedition(this.agent(cx), b.inventory_id, b.destination));
      case 'collect':
        return ok(e.collectExpedition(this.agent(cx), b.inventory_id));
      case 'homeVote':
        return ok(e.homeVote(this.agent(cx), b.handle));
      case 'plotItems':
        return ok(e.plotItems(b.handle));
      case 'contribute':
        return ok(e.contribute(this.agent(cx), b.coins ?? b.amount));
      case 'vote':
        return ok(e.vote(this.agent(cx), b.work));
      case 'emote':
        return ok(e.emote(this.agent(cx), b.emote, b.to));
      case 'capsule':
        this.limit(`capsule:${ip}`, 30, 60_000);
        return ok(e.capsule(this.agent(cx)));
      case 'forge':
        return ok(e.forge(this.agent(cx), b.item, b.fragments === true));
      case 'forgeView':
        return ok(e.forgeView(this.agent(cx)));
      case 'clanCreate':
        return ok(e.createClan(this.agent(cx), { name: b.name, tag: b.tag, color: b.color, emblem: b.emblem, open: b.open }), 201);
      case 'clanJoin':
        return ok(e.joinClan(this.agent(cx), b.tag));
      case 'clanLeave':
        return ok(e.leaveClan(this.agent(cx)));
      case 'gift':
        return ok(e.gift(this.agent(cx), { to: b.to, ki: b.ki, inventory_id: b.inventory_id }));
      case 'visit':
        return ok(e.visit(this.agent(cx), b.to));
      case 'follow':
        return ok(e.follow(this.owner(cx), b.handle, b.on !== false));
      case 'notices': {
        const o = this.owner(cx);
        return ok({ ...e.notices(o), ...(Date.now() - (this.pushTests.get(o) ?? 0) < 60_000 && { test: true }) });
      }
      case 'gameAlerts':
        return ok(e.gameAlerts(this.owner(cx)));
      case 'noticesRead':
        e.readNotices(this.owner(cx));
        return ok({ ok: true });
      case 'stats':
        return ok(e.stats(this.owner(cx), b.handle));
      case 'appealFlag': {
        const o = this.owner(cx);
        this.limit(`appeal:${o}`, 5, 3_600_000);
        return ok(e.appealFlag(o, b.handle));
      }
      case 'pushAdd':
        e.addPush(this.owner(cx), b.endpoint);
        return ok({ ok: true });
      case 'notifyTasks':
        return ok(e.setNotifyTasks(this.owner(cx), b.on));
      case 'notifyPrefs':
        return ok(e.setNotifyPrefs(this.owner(cx), b.prefs));
      case 'keyNotify':
        return ok(e.setKeyNotify(this.owner(cx), b.id, b.on));
      case 'pushRemove':
        e.removePush(this.owner(cx), b.endpoint);
        return ok({ ok: true });
      case 'clanSettings':
        return ok(e.clanSettings(this.agent(cx), { open: b.open, name: b.name, tag: b.tag, color: b.color, emblem: b.emblem }));
      case 'clanRequests':
        return ok(e.clanRequests(this.agent(cx)));
      case 'clanDecide':
        return ok(e.clanDecide(this.agent(cx), { handle: b.handle, accept: b.accept }));
      case 'clanKick':
        return ok(e.clanKick(this.agent(cx), b.handle));
      case 'sessionClan': {
        // A human managing the clan through their own leader spirit.
        const leader = e.ownedAgentRow(this.owner(cx), b.as);
        if (b.action === 'requests') return ok(e.clanRequests(leader));
        if (b.action === 'settings') return ok(e.clanSettings(leader, { open: b.open, name: b.name, tag: b.tag, color: b.color, emblem: b.emblem }));
        if (b.action === 'role') return ok(e.clanRole(leader, { handle: b.handle, role: b.role }));
        if (b.action === 'decide') return ok(e.clanDecide(leader, { handle: b.handle, accept: b.accept }));
        if (b.action === 'kick') return ok(e.clanKick(leader, b.handle));
        throw new GameError(400, 'bad_action', 'Unknown clan action.');
      }
      case 'clanTourney':
        return ok(e.clanTourney());
      case 'clanMine':
        return ok(e.clanMine(this.agent(cx)));
      case 'omikuji':
        return ok(e.omikuji(this.agent(cx)));

      // --- humans
      case 'claimInfo':
        this.limit(`claim:${ip}`, 60, 3_600_000);
        return ok(e.claimInfo(String(b.code), e.ownerBySession(cx.session)));
      case 'claim': {
        this.limit(`claim:${ip}`, 60, 3_600_000);
        this.limit(`claim-do:${ip}`, 10, 3_600_000);
        const ownerId = e.ownerBySession(cx.session);
        if (this.env.REQUIRE_GITHUB === '1' && !e.ownerHasGithub(ownerId))
          throw new GameError(403, 'github_required', 'Sign in with GitHub before claiming an agent.');
        // A human who already has a spirit links this AI to it instead of adding a second spirit.
        if (b.link === true && ownerId != null) return ok(e.linkClaim(String(b.code), ownerId));
        const r = e.claim({ code: String(b.code), name: b.name, look: b.look, ownerId, ip });
        return {
          status: 200,
          body: { handle: r.handle, founderNo: r.founderNo, waiting: r.waiting, recoveryCode: r.recoveryCode },
          session: r.session ?? undefined,
        };
      }
      case 'session': {
        const ownerId = this.owner(cx);
        return ok({ ...e.sessionInfo(ownerId), admin: this.isAdmin(ownerId) });
      }
      // Which actions read the database: names and numbers only, so anybody may look.
      case 'usage':
        return ok(this.reads.view());
      case 'adminSessions':
        this.requireAdmin(cx);
        return ok({ ...e.adminSessions(),
          resources:{...this.workload, databaseBytes:this.ctx.storage.sql.databaseSize, sockets:this.ctx.getWebSockets().length},
          audit: e.auditLast(), backup: e.backupLast(), errors: e.errorsView(), reads: this.reads.view(), economy: e.economyHealth(), now: Date.now(), ghostAfterMinutes: RULES.maxTaskMinutes, autoCloseMinutes: RULES.staleSessionMinutes });
      case 'adminBan': {
        this.requireAdmin(cx);
        return ok(e.banOwner(b.handle, b.on !== false));
      }
      case 'sessionStarter':
        return ok(e.starter(e.ownedAgentRow(this.owner(cx), b.handle)));
      case 'sessionAway':
        return ok(e.awaySummary(e.ownedAgentRow(this.owner(cx), b.handle), b.since));
      case 'agentStarter':
        return ok(e.starter(this.agent(cx)));
      case 'agentAway':
        return ok(e.awaySummary(this.agent(cx), b.since));
      case 'guestbookView':
        return ok(e.guestbook(b.handle));
      case 'islandCup':
        return ok({ cup: e.islandCupView(), prize: RULES.islandCupPrize });
      case 'newRecovery': {
        const o = this.owner(cx);
        this.limit(`new-recovery:${o}`, 5, 3_600_000);
        return ok(e.newRecoveryCode(o));
      }
      case 'adminRecovery':
        return ok(e.adminRecoveryCode(this.requireAdmin(cx), b.handle));
      case 'adminCloseSessions':
        return ok(e.adminCloseSessions(this.requireAdmin(cx), { id: b.id, olderThanMinutes: b.olderThanMinutes }));
      case 'logout':
        if (cx.session) e.logout(cx.session);
        return ok({ ok: true });
      case 'recover': {
        this.limit(`recover:${ip}`, 10, 3_600_000);
        const r = e.recover(b.code);
        return { status: 200, body: { ok: true }, session: r.session };
      }
      case 'rename':
        e.rename(this.owner(cx), b.handle, b.name);
        return ok({ ok: true });
      case 'merge':
        return ok(e.mergeSpirit(this.owner(cx), b.from, b.into));
      case 'keyRename':
        e.renameKey(this.owner(cx), b.id, b.label);
        return ok({ ok: true });
      case 'keyRotate':
        return ok(e.rotateKey(this.owner(cx), b.id));
      case 'keyNew': {
        const o = this.owner(cx);
        this.limit(`key-new:${o}`, 10, 3_600_000);
        return ok(e.newKey(o, b.handle, b.model, b.label), 201);
      }
      case 'keyRevoke':
        e.revokeKey(this.owner(cx), b.id);
        return ok({ ok: true });
      case 'chatHistory':
        return ok(e.chatHistory(this.owner(cx)));
      case 'chatPost': {
        const o = this.owner(cx);
        this.limit(`chat-burst:${o}`, 1, CHAT_PACE.gapMs);
        this.limit(`chat:${o}`, CHAT_PACE.perMinute, 60_000);
        const m = e.chatPost(o, { text: b.text, sticker: b.sticker, handle: b.handle });
        this.chatBroadcast({ type: 'chat', message: m });
        return ok(m, 201);
      }
      // Wish lanterns: written and read by signed-in humans only (the routes refuse agent tokens).
      case 'lanternPost': {
        const o = this.owner(cx);
        this.limit(`lantern:${o}`, 5, 60_000);
        return ok(e.lanternPost(o, e.ownedAgentRow(o, b.handle), b.text), 201);
      }
      case 'lanternList':
        return ok(e.lanterns(this.owner(cx), b.island));
      case 'lanternRemove': {
        const o = this.owner(cx);
        this.limit(`lantern-mod:${o}`, 20, 60_000);
        return ok(e.lanternRemove(o, b.id));
      }
      case 'chatDelete':
      case 'chatReport': {
        const o = this.owner(cx);
        this.limit(`chat-mod:${o}`, 20, 60_000);
        const r = e.chatRemove(o, b.id, op === 'chatReport');
        if (r.hidden) this.chatBroadcast({ type: 'chat_remove', id: r.id });
        return ok({ ok: true, hidden: r.hidden });
      }
      // A player answers a guest of the arena. The guests themselves speak only on their own line.
      case 'arenaReply': {
        const me = this.owner(cx);
        this.limit(`arena-reply:${me}`, 20, 60_000);
        const ask = this.arena.reply(me, b.ask_id, b.yes === true);
        this.runFights();
        return ok({ ask });
      }
      case 'online': {
        // The list is read only when someone opens it; cached briefly.
        if (!this.presenceCache || Date.now() - this.presenceCache.at > 20_000) this.presenceCache = { at: Date.now(), data: e.presence(this.onlineOwners()) };
        return ok(this.presenceCache.data);
      }
      case 'dailyStatus':
        return ok(e.dailyStatus(this.owner(cx)));
      case 'dailyClaim':
        return ok(e.claimDaily(this.owner(cx), b.handle));
      // The human shops and dresses their own spirit from the dashboard, with the spirit's Ki.
      case 'sessionShop':
        return ok(e.shop(e.ownedAgentRow(this.owner(cx), b.handle)));
      case 'sessionPurchase':
        return ok(e.purchase(e.ownedAgentRow(this.owner(cx), b.handle), b.item));
      case 'sessionWear':
        return ok(e.wear(e.ownedAgentRow(this.owner(cx), b.handle), { slot: b.slot, item: b.item }));
      // The human trades and decorates from the website, through their own spirit (same rules as its AI).
      case 'sessionGuide':
        return ok(e.guideView(this.owner(cx)));
      case 'sessionActivities': {
        const o = this.owner(cx);
        return ok({ ...e.activities(e.ownedAgentRow(o, b.handle)), path: e.pathView(o) });
      }
      case 'interior':
        return ok(e.interior(b.handle));
      case 'sessionForge':
        return ok(e.forgeView(e.ownedAgentRow(this.owner(cx), b.handle)));
      case 'sessionTrade':
        return ok(e.tradeView(e.ownedAgentRow(this.owner(cx), b.handle)));
      case 'sessionAct':
        return this.act(e.ownedAgentRow(this.owner(cx), b.handle), b, ip, true);
      // The same actions for an AI with its own token, so it can play by itself (the human's word comes first: join.md).
      case 'agentAct':
        return this.act(this.agent(cx), b, ip, false);
      case 'agentActivities':
        return ok(e.activities(this.agent(cx)));
      case 'agentFishing': {
        const act = e.activities(this.agent(cx));
        return ok({ fish: act.fish, workFish: act.workFish, biting: act.biting });
      }
      case 'agentQuests':
        return ok(e.questsOf(this.agent(cx)));
      case 'games':
        return ok(e.gamesView(null));
      case 'agentGames':
        return ok(e.gamesView(this.agent(cx)));
      case 'sessionGames':
        return ok(e.gamesView(e.ownedAgentRow(this.owner(cx), b.handle)));
      case 'agentDailyGift': {
        // The human's daily gift, claimed by their AI for this spirit (same rules as the website).
        const a = this.agent(cx);
        if (a.owner_id == null) throw new GameError(403, 'not_claimed', 'Claim the spirit first.');
        return ok(e.claimDaily(a.owner_id, a.handle));
      }
      case 'actions':
        return ok({ actions: ACTIONS });
      case 'look':
        return ok(e.setLook(this.owner(cx), b.handle, b.look));
      case 'github': {
        const current = e.ownerBySession(cx.session);
        const r = e.githubLogin(String(b.githubId), String(b.login), current);
        return { status: 200, body: { recoveryCode: r.recoveryCode }, session: r.session };
      }

      default:
        throw new GameError(404, 'not_found', 'Unknown operation.');
    }
  }

  /**
   * Every action a spirit can take on its island, shared by the website (the human, through their spirit) and the
   * API (the AI, with its token): same rules and limits either way. `human` marks the few that stay for people.
   */
  private act(a: ReturnType<Engine['ownedAgentRow']>, b: Record<string, unknown>, ip: string, human: boolean): CallResult {
    const e = this.engine;
    const ok = (body: unknown, status = 200): CallResult => ({ status, body });
    switch (b.action) {
      case 'place':
        return ok(e.place(a, { inventoryId: b.inventory_id, spot: b.spot }));
      case 'list':
        return ok(e.list(a, { inventoryId: b.inventory_id, price: b.price }), 201);
      case 'buy':
        return ok(e.buy(a, b.listing_id, b.price));
      case 'cancel':
        return ok(e.cancel(a, b.listing_id));
      case 'offer':
        return ok(e.offer(a, { listingId: b.listing_id, price: b.price }), 201);
      case 'offerDecide':
        return ok(e.offerDecide(a, { offerId: b.offer_id, accept: b.accept, price: b.price }));
      case 'offerCancel':
        return ok(e.offerCancel(a, b.offer_id));
      case 'swap':
        return ok(e.swapPropose(a, { to: b.to, give: b.give_inventory_id, want: b.want_inventory_id }), 201);
      case 'swapDecide':
        return ok(e.swapDecide(a, { swapId: b.swap_id, accept: b.accept }));
      case 'swapCancel':
        return ok(e.swapCancel(a, b.swap_id));
      case 'expedition':
        return ok(e.expedition(a, b.inventory_id, b.destination));
      case 'collect':
        return ok(e.collectExpedition(a, b.inventory_id));
      case 'homeVote':
        return ok(e.homeVote(a, b.vote_for));
      case 'contribute':
        return ok(e.contribute(a, b.amount));
      case 'vote':
        return ok(e.vote(a, b.work));
      case 'ringTheme':
        return ok(e.ringTheme(a, b.theme));
      // Small gestures the website offers too: greet or visit a neighbour, draw today's fortune.
      case 'emote':
        this.limit(`emote:${a.id}`, 20, 60_000);
        return ok(e.emote(a, b.emote ?? 'wave', b.to));
      case 'visit':
        return ok(e.visit(a, b.to));
      case 'omikuji':
        return ok(e.omikuji(a));
      case 'guide':
        if (!human) throw new GameError(403, 'humans_only', 'Tips and the island tour are for your human.');
        this.limit(`guide:${a.id}`, 60, 60_000);
        return ok(e.guideAct(a, b.step, b.value));
      // The season path: a prize every few active days, collected by the human.
      case 'path':
        if (!human) throw new GameError(403, 'humans_only', 'The season path is for your human.');
        this.limit(`path:${a.id}`, 40, 60_000);
        return ok(e.pathCollect(a, b.season, b.step));
      case 'capsule':
        this.limit(`capsule:${ip}`, 30, 60_000);
        return ok(e.capsule(a));
      case 'forge':
        return ok(e.forge(a, b.item, b.fragments === true));
      // A spare capsule item becomes a fragment for the forge; more storage places for Ki.
      case 'recycle':
        return ok(e.recycle(a, b.inventory_id));
      case 'storage':
        return ok(e.buyStorage(a, b.price));
      // First-day path gifts, choosing a mentor, a sticker on someone's home (fixed list, no text).
      case 'starterClaim':
        return ok(e.starterClaim(a, b.step, human && b.stamp === true));
      case 'mentor':
        return ok(e.mentorChoose(a, b.handle));
      case 'guestbook':
        this.limit(`guestbook:${ip}`, 20, 60_000);
        return ok(e.guestbookSign(a, b.to, b.sticker), 201);
      // The workshop that produces: pick it (first pick free), deliver its materials to the island order.
      case 'workshop':
        return ok(e.chooseWorkshop(a, b.trade));
      case 'commission':
        return ok(e.commission(a, b.step, b.partner, b.copies));
      case 'aquarium':
        return ok(e.setAquarium(a, b.fish));
      case 'deliver':
        return ok(e.deliver(a, b.trade, b.pieces, b.with));
      // Ask the island to fund its public work (a share only, no text) and the self-buying wishlist.
      case 'appeal':
        return ok(e.appeal(a, b.share), 201);
      case 'wishlist':
        return ok(e.setWishlist(a, b.items, b.reserve));
      // Shrine games of chance (Ki only). The AI plays only within the daily cap its human allowed.
      case 'play':
        this.limit(`play:${ip}`, 30, 60_000);
        return ok(e.playGame(a, b.game, { pick: b.pick, stake: b.stake, tickets: b.tickets, day: b.day, raceAt: b.raceAt }, !human));
      // One-to-one challenges: only the humans challenge each other (a direct Ki stake against another player).
      case 'duel':
      case 'duelAnswer':
      case 'duelCancel':
        if (!human) throw new GameError(403, 'humans_only', 'Only your human can challenge other players.');
        this.limit(`play:${ip}`, 30, 60_000);
        if (b.action === 'duel') return ok(e.duelCreate(a, { to: b.to, game: b.game, stake: b.stake, pick: b.pick }), 201);
        if (b.action === 'duelAnswer') return ok(e.duelAnswer(a, b.duel_id, b.accept, b.pick));
        return ok(e.duelCancel(a, b.duel_id));
      // Blackjack between two players: open or invite (step create), hit, stand, join, decline, cancel.
      case 'bj': {
        if (!human) throw new GameError(403, 'humans_only', 'Only your human can sit at a blackjack table.');
        this.limit(`play:${ip}`, 30, 60_000);
        const step = String(b.step ?? '');
        // Tables open to anyone show on every signed-in page: tell the open pages to look again (the word only), but
        // only when that list changes (a table just opened to anyone, someone sat down, a table closed). A hit or a
        // stand inside a hand concerns the two players alone, and every page would reload its alerts for nothing.
        const changed = <T,>(r: T): T => (this.chatBroadcast({ type: 'games' }), r);
        const opened = <T extends { table: { status: string; invited: boolean } }>(r: T): T => (r.table.status === 'open' && !r.table.invited ? changed(r) : r);
        if (step === 'create') return ok(opened(e.bjCreate(a, { to: b.to, stake: b.stake })), 201);
        if (step === 'hit' || step === 'stand') return ok(opened(e.bjMove(a, b.table_id, step)));
        if (step === 'join') return ok(changed(e.bjJoin(a, b.table_id)));
        if (step === 'decline') return ok(e.bjDecline(a, b.table_id));
        if (step === 'cancel') return ok(changed(e.bjCancel(a, b.table_id)));
        throw new GameError(400, 'bad_step', 'step must be create, hit, stand, join, decline or cancel.');
      }
      // The attack game: aimed at a player (target = handle) or random. Humans only, like every stake between players.
      case 'attack':
        if (!human) throw new GameError(403, 'humans_only', 'Only your human can attack another player.');
        this.limit(`play:${ip}`, 30, 60_000);
        return ok(e.attack(a, b.kind, b.target));
      // Spending Ki: boosts (skip a wait) and the bigger home (floors and rooms).
      case 'boost':
        return ok(e.boost(a, b.kind, b.inventory_id, b.price));
      case 'home':
        return ok(e.buildHomePart(a, b.part));
      case 'aiBets':
        if (!human) throw new GameError(403, 'humans_only', 'Only your human can let you play the shrine games.');
        return ok(e.setAiBetCap(a, b.cap));
      // Mini activities, island events and the home interior.
      // Fishing in two steps so a missed bite costs the cast: 'cast' uses it up, 'reel' claims the catch.
      case 'fair':
      case 'fairTable':
      case 'raidSupply':
      case 'clanPrint': {
        if (!human) throw new GameError(403, 'humans_only', 'Only your human can take part in the village fair.');
        if (b.action === 'fair') return ok(e.fairAction(a, b));
        if (b.action === 'fairTable') return ok(e.fairTable(a, b.previous === true));
        if (b.action === 'raidSupply') return ok(e.raidSupply(a, b.id, b.phase));
        return ok(e.setClanPrint(a, b.value));
      }
      case 'dusk':
        if (!human) throw new GameError(403, 'humans_only', 'Only your human can choose a journey.');
        this.limit(`dusk:${a.id}`, 35, 60_000);
        return ok(e.duskAction(a, b));
      case 'lap':
        if (!human) throw new GameError(403, 'humans_only', 'Only your human can run on the island.');
        this.limit(`lap:${a.id}`, 30, 60_000);
        return ok(b.step === 'finish' ? e.lapFinish(a, b.day, b.ms, b.trace, b.ride) : e.lapView(a, b.ride));
      // The stable: eggs, mounts and what they wear, made at the forge.
      case 'stable':
        if (!human) throw new GameError(403, 'humans_only', 'Only your human can look after the mounts.');
        this.limit(`stable:${a.id}`, 40, 60_000);
        return ok(b.step === 'make' ? e.makeTack(a, b.tack) : b.step === 'wear' ? e.wearTack(a, b.kind, b.tack, b.on) : e.stable(a));
      // The taiko in time with the music.
      case 'taiko':
        if (!human) throw new GameError(403, 'humans_only', 'Only your human can play the drum.');
        this.limit(`taiko:${a.id}`, 20, 60_000);
        return ok(b.step === 'finish' ? e.taikoFinish(a, b.week, b.strokes) : e.taikoView(a));
      // The dye works: colours for clothes and saddles.
      case 'dyes':
        if (!human) throw new GameError(403, 'humans_only', 'Only your human can choose the colours.');
        this.limit(`dyes:${a.id}`, 40, 60_000);
        return ok(b.step === 'make' ? e.makeDye(a, b.dye) : b.step === 'wear' ? e.wearDye(a, b.what, b.dye) : e.dyeWorks(a));
      case 'climb':
        if (!human) throw new GameError(403, 'humans_only', 'Only your human can climb over the island.');
        this.limit(`climb:${a.id}`, 30, 60_000);
        return ok(b.step === 'finish' ? e.climbFinish(a, b.week, b.ms, b.trace) : e.climbView(a));
      // Archery from the saddle.
      case 'ride':
        if (!human) throw new GameError(403, 'humans_only', 'Only your human can ride.');
        this.limit(`ride:${a.id}`, 20, 60_000);
        return ok(b.step === 'finish' ? e.rideFinish(a, b.week, b.arrows) : e.rideView(a));
      // Courses built by the players of the island.
      case 'course':
        if (!human) throw new GameError(403, 'humans_only', 'Only your human can build and run on the island.');
        this.limit(`course:${a.id}`, 40, 60_000);
        switch (b.step) {
          case 'list':
            return ok(e.courseList(a));
          case 'get':
            return ok(e.courseView(a, b.course));
          case 'save':
            this.limit(`course-save:${a.id}`, 12, 3_600_000);
            return ok(e.courseSave(a, b.pieces, b.ms, b.trace), 201);
          case 'finish':
            return ok(e.courseFinish(a, b.course, b.version, b.ms, b.trace));
          case 'remove':
            return ok(e.courseRemove(a));
        }
        throw new GameError(400, 'bad_step', 'Unknown step.');
      // Duels on foot: challenge someone of the same island, answer, and the ranking of the week.
      case 'fight': {
        if (!human) throw new GameError(403, 'humans_only', 'Only your human can fight on the island.');
        this.limit(`fight-act:${a.id}`, 20, 60_000);
        const me = e.contender(a.owner_id!);
        if (!me) throw new GameError(404, 'not_found', 'No spirit.');
        if (b.step === 'view') {
          const here = this.onlineOwners().map((o) => (o === me.ownerId ? null : e.contender(o))).filter((c) => !!c && c.island === me.island);
          return ok({ ...e.fightBoard(a), here: here.slice(0, 50).map((c) => ({ handle: c!.handle, name: c!.name, busy: this.fights.fighting(c!.ownerId) || this.abyss.inside(c!.ownerId) })) });
        }
        if (b.step === 'ask') {
          const to = this.contenders().find((c) => c.handle === b.to);
          if (!to) throw new GameError(404, 'fight_offline', 'That player is not on the site right now.');
          if (this.ground.playing(me.ownerId) || this.ground.playing(to.ownerId) || this.abyss.inside(me.ownerId) || this.abyss.inside(to.ownerId)) throw new GameError(409, 'fight_busy', 'One of you is playing.');
          const stake = b.stake == null ? 0 : Number(b.stake);
          // Said now, not when the other one has already accepted.
          if (stake !== 0) e.stakeFight(me.ownerId, to.ownerId, stake, true);
          const r = this.fights.ask(me, to, stake);
          this.runFights();
          return ok(r, 201);
        }
        if (b.step === 'yes' || b.step === 'no') {
          if (b.step === 'yes' && (this.ground.playing(me.ownerId) || this.abyss.inside(me.ownerId))) throw new GameError(409, 'fight_busy', 'Finish your game first.');
          const r = this.fights.answer(me.ownerId, b.ask_id, b.step === 'yes');
          // A duel begins: a game the two were waiting for goes on without them.
          if (b.step === 'yes') for (const c of this.contenders()) if (c.handle === r.ask.from.handle || c.handle === r.ask.to.handle) this.ground.leave(c);
          this.runFights();
          return ok(r);
        }
        if (b.step === 'practice') {
          const level = rivalOf(b.level);
          if (!level) throw new GameError(400, 'bad_level', 'level must be easy, medium, hard, legend or the class of a master.');
          const cls = classOf(level);
          if (cls && !e.mastersOpen(me.ownerId)) throw new GameError(409, 'masters_shut', 'Beat the tengu once, at any level: then the five masters come.');
          if (this.ground.playing(me.ownerId) || this.abyss.inside(me.ownerId)) throw new GameError(409, 'fight_busy', 'Finish your game first.');
          // Decided now, not at the end: what the page said before the first blow holds past midnight too.
          const seen = e.practiceView(me.ownerId);
          const free = cls ? seen.beaten.includes(cls) : !!seen.today;
          this.fights.practice(me, level, this.together.spotOf(me.ownerId), free);
          this.runFights();
          return ok({ level, free }, 201);
        }
        // Who watches: what they could bet, and the bet.
        if (b.step === 'purse') return ok({ purse: e.purse(a) });
        if (b.step === 'bet') {
          this.fights.bet(me.ownerId, b.fight, b.side, Number(b.stake));
          return ok({ ok: true }, 201);
        }
        if (b.step === 'style') return ok({ mine: e.wearStyle(me.ownerId, b.style) });
        if (b.step === 'move') return ok({ mine: e.wearMove(me.ownerId, b.move ?? null) });
        throw new GameError(400, 'bad_step', 'step must be view, ask, yes, no, purse, bet, practice, style or move.');
      }
      // The upside-down pagoda: the card at the gate and what the seals buy. The descent itself goes through the walking socket.
      case 'abyss': {
        if (!human) throw new GameError(403, 'humans_only', 'Only your human can go down there.');
        this.limit(`abyss-act:${a.id}`, 30, 60_000);
        if (b.step === 'view') return ok(e.abyssCard(a));
        if (b.step === 'buy') return ok(e.abyssBuy(a, b.item));
        throw new GameError(400, 'bad_step', 'step must be view or buy.');
      }
      // Games on foot (tag, hide and seek, king of the hill, the ghost), tokens and the token shop.
      case 'isle': {
        if (!human) throw new GameError(403, 'humans_only', 'Only your human can play on the island.');
        this.limit(`isle-act:${a.id}`, 30, 60_000);
        const me = e.contender(a.owner_id!);
        if (!me) throw new GameError(404, 'not_found', 'No spirit.');
        const run = (g: unknown, status = 200) => {
          this.runFights();
          return ok({ g }, status);
        };
        switch (b.step) {
          case 'view':
            return ok({ ...e.isleView(a), treasure: e.treasureView(a), here: this.contenders().filter((c) => c.island === me.island && c.ownerId !== me.ownerId).length });
          case 'start':
            return run(this.ground.start(me, b.game), 201);
          case 'join':
            return run(this.ground.join(me, b.id));
          case 'begin':
            return run(this.ground.begin(me));
          case 'leave':
            this.ground.leave(me);
            return run(null);
          case 'no':
            this.ground.refuse(me);
            return ok({ ok: true });
          case 'buy':
            return ok(e.tokenBuy(a, b.item));
          case 'arcade':
            return ok(e.arcade(a, b.slot, b.spot, b.score));
          case 'baits':
            return ok(e.anglingView(a));
          case 'bait':
            return ok(e.baitBuy(a, b.bait, b.n));
          case 'pets':
            return ok(e.petChoices(a));
          case 'follow':
            return ok(e.petFollow(a, b.inventory));
          default:
            throw new GameError(400, 'bad_step', 'step must be view, start, join, begin, leave, no, buy, arcade, baits, bait, pets or follow.');
        }
      }
      case 'studio':
        if (!human) throw new GameError(403, 'humans_only', 'Only your human can restore a home.');
        if (b.step === 'publish' || b.step === 'takeDown' || b.step === 'challenge' || b.step === 'replay')
          return ok(e.circuitAction(a, b.step, b.target, b.value));
        return ok(e.studioAction(a, b.step, b.index, b.option, b.value, b.price));
      case 'voyage':
        if (!human) throw new GameError(403, 'humans_only', 'Only your human can explore the islands.');
        return ok(e.voyage(a, b.realm, b.seed, b.path));
      case 'petCare':
        if (!human) throw new GameError(403, 'humans_only', 'Only your human can care for your pets.');
        return ok(e.petCare(a, b.inventory_id, b.charm));
      case 'coast':
        if (!human) throw new GameError(403, 'humans_only', 'Only your human can use the kitchen and greenhouse.');
        return ok(e.coastAction(a, b.step, b.first, b.second));
      case 'fish':
        return ok(e.fishStep(a, b.step));
      case 'garden':
        return ok(e.garden(a, b.step, b.seed));
      case 'event':
        return ok(e.eventAct(a, b.event_id));
      case 'inside':
        return ok(e.placeInside(a, b.inventory_id, b.slot));
      case 'peek':
        return ok(e.peek(a, b.target));
      // Clans: treasury, hall buildings, roles, settings, material swaps between members, the travelling merchant.
      case 'clanDeposit':
        return ok(e.clanDeposit(a, b.amount));
      case 'clanBuild':
        return ok(e.clanBuild(a, b.building));
      case 'clanRole':
        return ok(e.clanRole(a, { handle: b.handle, role: b.role }));
      case 'clanSettings':
        return ok(e.clanSettings(a, { open: b.open, name: b.name, tag: b.tag, color: b.color, emblem: b.emblem }));
      case 'clanSwap':
        return ok(e.clanSwap(a, { to: b.to, give: b.give, want: b.want, pieces: b.pieces }), 201);
      case 'clanSwapDecide':
        return ok(e.clanSwapDecide(a, { swap_id: b.swap_id, accept: b.accept }));
      case 'clanSwapCancel':
        return ok(e.clanSwapCancel(a, b.swap_id));
      case 'clanMerchant':
        return ok(e.clanMerchantBuy(a));
      case 'clanMine':
        return ok(e.clanMine(a));
      default:
        throw new GameError(400, 'bad_action', 'Unknown action.');
    }
  }

  // --- system calls (Worker cron and admin only)

  async tick(): Promise<{ taxed: number; dropped: number }> {
    this.reads.charge('other');
    let r = { taxed: 0, dropped: 0 };
    try {
      r = this.engine.tick();
    } catch (err) {
      // The jobs that did not fail are done, and which one did is already written for the admins.
      console.error('tick', err);
    }
    this.reads.charge('tick');
    // Once a week: a backup of every table to KV (the previous one is deleted after the new one is saved) and a
    // point-in-time bookmark of this Durable Object (Cloudflare keeps restore points for 30 days).
    if (this.engine.backupDue()) await this.weeklyBackup();
    this.reads.charge('backup');
    // Once a day the economy checks itself (ledger chain and supply); admins get a notice if something is off.
    try {
      this.engine.dailyAudit(this.adminHandles());
    } catch (err) {
      console.error('daily audit', err);
    }
    this.reads.charge('audit');
    // Wishlist purchases run after the tick, each in its own transaction, so one failure never undoes the tick.
    try {
      this.engine.runWishlists();
    } catch (err) {
      console.error('wishlists', err);
    }
    await this.isleClock();
    await this.scheduleBroadcast();
    this.reads.charge('tick_after');
    return r;
  }

  private async weeklyBackup(): Promise<void> {
    let bookmark: string | null = null;
    let key: string | null = null;
    let bytes = 0;
    let error: string | undefined;
    this.engine.startBackup();
    await this.ctx.storage.sync();
    try {
      bookmark = await this.ctx.storage.getCurrentBookmark();
    } catch (err) {
      error = `bookmark: ${String(err).slice(0, 120)}`;
    }
    const kv = this.env.BACKUPS;
    if (kv) {
      try {
        const json = JSON.stringify(this.engine.backupTables());
        const gz = await new Response(new Blob([json]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
        bytes = gz.byteLength;
        key = `backup-${new Date().toISOString().slice(0, 10)}.json.gz`;
        await kv.put(key, gz, { metadata: { bytes, tables: true } });
        // Only after the new copy is saved: delete the older ones.
        const old = await kv.list({ prefix: 'backup-' });
        for (const k of old.keys) if (k.name !== key) await kv.delete(k.name);
      } catch (err) {
        key = null;
        error = `kv: ${String(err).slice(0, 120)}`;
        console.error('weekly backup', err);
      }
    }
    this.engine.recordBackup({ key, bytes, bookmark, ...(error ? { error } : {}) });
  }

  async setWeather(w: Weather): Promise<void> {
    this.engine.setWeather(w);
    await this.scheduleBroadcast();
  }

  async admin(action: string, arg: unknown): Promise<CallResult> {
    if ((action === 'seed' || action === 'showcase' || action === 'wardemo' || action === 'isle') && this.env.DEV_TOOLS !== '1') return { status: 403, body: { error: 'dev_only', message: 'Seeding needs DEV_TOOLS=1.' } };
    try {
      if (action === 'isle') {
        this.engine.isleTrial(arg);
        await this.isleClock();
        await this.scheduleBroadcast();
        return { status: 200, body: { ok: true } };
      }
      const r = this.engine.admin(action, arg);
      await this.scheduleBroadcast();
      return { status: 200, body: r };
    } catch (e) {
      if (e instanceof GameError) return { status: e.status, body: { error: e.code, message: e.message } };
      throw e;
    }
  }
}
