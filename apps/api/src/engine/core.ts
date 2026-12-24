import type { ReadsDay } from '../reads.js';
import { ACHIEVEMENT_BY_ID, RULES, TOWN_TIMEZONE, type NoticePref, surpriseOf, type Surprise, type BestRow } from '@towncoded/shared';
import { type Row, type SqlValue, type Storage } from './db.js';
import { isPushEndpoint } from '../push.js';
import { dayKey, sha256Hex } from './util.js';

import { blockHash, fail, safeJson, type Account, type EngineOptions } from './types.js';

/** One thing of a home (`things()`). `away`: a pet on an expedition. */
export interface Thing {
  id: number;
  item: string;
  spot: number | null;
  inside: number | null;
  serial: number | null;
  listed: number;
  away: number;
  acquired_at: number;
  story: string | null;
}
/** The table a query writes, or null when it only reads. A spirit that earns or works does not count: only what the rankings show of it. */
export function writes(q: string): string | null {
  const m = /^\s*(?:\/\*.*?\*\/\s*)?(?:INSERT(?:\s+OR\s+\w+)?\s+INTO|REPLACE\s+INTO|UPDATE(?:\s+OR\s+\w+)?|DELETE\s+FROM)\s+(\w+)/i.exec(q);
  if (!m) return null;
  if (m[1] === 'agents' && /^\s*(?:\/\*.*?\*\/\s*)?UPDATE/i.test(q) && !/\b(?:handle|name|revoked|merged_into|owner_id)\s*=/.test(q.slice(0, q.lastIndexOf('WHERE') + 1 || undefined))) return null;
  return m[1]!;
}
type ThingRow = [number, string, number | null, number | null, number | null, number, number, number, string | null];

/**
 * The engine's infrastructure: SQLite helpers and transactions, the hash-chained ledger (`transfer`, debit, credit),
 * village news, badges, notices and Web Push queues, the audit log. Game rules live in `Engine` (engine.ts), which
 * extends this class.
 */
export abstract class EngineCore {
  readonly sql;
  protected readonly now: () => number;
  readonly tz: string;
  baseUrl: string;
  /** Islands whose snapshot changed since the last `takeDirty`. 0 = all islands. */
  protected dirty = new Set<number>();

  constructor(
    protected readonly storage: Storage,
    opts: EngineOptions = {},
  ) {
    this.sql = storage.sql;
    this.now = opts.now ?? Date.now;
    this.tz = opts.timezone ?? TOWN_TIMEZONE;
    this.baseUrl = (opts.baseUrl ?? 'https://towncoded.example').replace(/\/+$/, '');
  }

  /** The human's notice preferences (defined with the owners' settings in Engine). */
  abstract notifyPrefs(ownerId: number | null): Record<NoticePref, boolean>;

  // Only compared inside the same Durable Object lifetime. A restart also drops
  // the snapshot map. A rollback can invalidate a hit, never serve stale data.
  private revision = 0;
  get snapshotRevision() { return this.revision; }

  /** Something changed outside `tx()`. */
  protected touched(): void {
    this.revision++;
  }
  private born = 0;
  /**
   * Goes up at every change, also from one life of this object to the next (it starts from the clock). Kept in memory: written in `meta`
   * it was one more row at every action of the game, and rows written are the scarcest thing of the free plan.
   */
  version(): number {
    this.born ||= Date.now();
    return this.born + this.revision;
  }

  // ---------------------------------------------------------------------------
  // Small SQL helpers

  private rowsRead = 0;
  private rowsWritten = 0;
  /** Every query of the engine passes here, so that the rows it reads and writes are counted (`reads.ts`). */
  /** Called with every query before it runs: what waits to be written in a table is written before that table is read. */
  protected beforeQuery(_q: string): void {}
  private rows<T extends Row>(q: string, b: SqlValue[]): T[] {
    this.beforeQuery(q);
    const cursor = this.sql.exec<T>(q, ...b), rows = cursor.toArray();
    this.rowsRead += cursor.rowsRead ?? 0;
    this.rowsWritten += cursor.rowsWritten ?? 0;
    const table = this.boards.size ? writes(q) : null;
    if (table) for (const [key, b] of this.boards) if (b.on.includes(table)) this.boards.delete(key);
    return rows;
  }
  /**
   * Answers kept until one of their tables is written: `kept('fights:12', ['fights', 'agents'], ...)`. For boards and rankings, that many ask
   * for and few change. `agents` counts as written only when a spirit is born, changes name or goes away (`writes()`), not at every Ki it earns.
   * Never for what depends on the hour, unless the hour is in the key. Who asks must not change the answer.
   */
  private readonly boards = new Map<string, { on: readonly string[]; answer: unknown }>();
  protected kept<T>(key: string, on: readonly string[], ask: () => T): T {
    const known = this.boards.get(key);
    if (known) return known.answer as T;
    const answer = ask();
    if (this.boards.size >= 1000) this.boards.clear();
    this.boards.set(key, { on, answer });
    return answer;
  }
  /**
   * The first `limit` rows whose spirit is still in the town, with its names. The spirits are read by their number and only as far as needed: with
   * a JOIN the one of every row is read before the ranking is cut.
   */
  protected standing<T extends { agent_id: number }>(rows: readonly T[], limit = Infinity): (T & { handle: string; name: string })[] {
    const out: (T & { handle: string; name: string })[] = [];
    for (let i = 0; i < rows.length && out.length < limit; ) {
      const some = rows.slice(i, i + Math.min(90, limit - out.length));
      i += some.length;
      const found = this.all<{ id: number; handle: string; name: string }>(
        `SELECT id, handle, name FROM agents WHERE id IN (${some.map(() => '?').join(', ')}) AND revoked = 0 AND merged_into IS NULL`,
        ...some.map((r) => r.agent_id),
      );
      const who = new Map(found.map((a) => [Number(a.id), a]));
      for (const r of some) {
        const a = who.get(Number(r.agent_id));
        if (a) out.push({ ...r, handle: a.handle, name: a.name });
      }
    }
    return out;
  }
  /** Rows read and written since the last call. */
  takeRows(): [read: number, written: number] {
    const n: [number, number] = [this.rowsRead, this.rowsWritten];
    this.rowsRead = this.rowsWritten = 0;
    return n;
  }
  giveRows(read: number, written: number): void {
    this.rowsRead += read;
    this.rowsWritten += written;
  }
  readsKept(): Record<string, ReadsDay> {
    return safeJson<Record<string, ReadsDay>>(this.meta('reads') ?? '{}', {});
  }
  keepReads(days: Record<string, ReadsDay>): void {
    this.setMeta('reads', JSON.stringify(days));
  }

  protected all<T extends Row>(q: string, ...b: SqlValue[]): T[] {
    return this.rows<T>(q, b);
  }
  /**
   * Everything a human owns for the home (decorations, pets, furniture: rows of `inventory` with their `owner_id`), oldest first.
   * Rows read are counted every day and these are asked at every turn, so they are read one by one only after a change and kept
   * together in one row of `home_things`: memory is not enough, this object forgets it as soon as the town is quiet. The triggers of
   * migration 78 delete that row at every change of `inventory` or `expeditions`.
   */
  protected things(ownerId: number | null | undefined): Thing[] {
    if (ownerId == null) return [];
    const kept = this.get<{ data: string }>(`SELECT data FROM home_things WHERE owner_id = ?`, ownerId);
    if (kept)
      return (JSON.parse(kept.data) as ThingRow[]).map(([id, item, spot, inside, serial, listed, away, acquired_at, story]) => ({ id, item, spot, inside, serial, listed, away, acquired_at, story }));
    const rows = this.all<Thing & Row>(
      `SELECT i.id, i.item, i.spot, i.inside, i.serial, i.listed, (e.inventory_id IS NOT NULL) AS away, i.acquired_at, i.story
         FROM inventory i LEFT JOIN expeditions e ON e.inventory_id = i.id WHERE i.owner_id = ? ORDER BY i.id`,
      ownerId,
    );
    const data = rows.map((r): ThingRow => [r.id, r.item, r.spot, r.inside, r.serial, r.listed, r.away, r.acquired_at, r.story]);
    // Not with `run`: nothing changed for who watches.
    this.rows(`INSERT OR REPLACE INTO home_things (owner_id, data) VALUES (?, ?)`, [ownerId, JSON.stringify(data)]);
    return rows;
  }
  /** What a spirit has to wear, oldest first: kept in the same table as the things of the homes, with the number of the spirit below zero (migration 79). */
  protected worn(agentId: number): string[] {
    const kept = this.get<{ data: string }>(`SELECT data FROM home_things WHERE owner_id = ?`, -agentId);
    if (kept) return JSON.parse(kept.data) as string[];
    const items = this.all<{ item: string }>(`SELECT item FROM inventory WHERE agent_id = ? ORDER BY id`, agentId).map((r) => r.item);
    this.rows(`INSERT OR REPLACE INTO home_things (owner_id, data) VALUES (?, ?)`, [-agentId, JSON.stringify(items)]);
    return items;
  }
  /** Every kind of thing a spirit has: what it wears and what is in its home. */
  protected itemsOf(a: { id: number; owner_id: number | null }): Set<string> {
    return new Set([...this.worn(a.id), ...this.things(a.owner_id).map((r) => r.item)]);
  }
  protected get<T extends Row>(q: string, ...b: SqlValue[]): T | undefined {
    return this.rows<T>(q, b)[0];
  }
  /** Rows changed so far. */
  private changes = 0;
  private told = new Map<string, unknown>();
  private toldAt = 0;
  /**
   * An answer that holds until a row changes. The same small questions come several times in one view, and again from each of the views that an
   * AI or a page opens one after the other. Only for what comes from the database alone: never something that depends on the hour.
   */
  protected still<T>(key: string, ask: () => T): T {
    if (this.toldAt !== this.changes) {
      this.told.clear();
      this.toldAt = this.changes;
    }
    if (this.told.has(key)) return this.told.get(key) as T;
    const answer = ask();
    if (this.toldAt === this.changes) this.told.set(key, answer);
    return answer;
  }
  /** Handle and name of some spirits, asked once each: with a JOIN the same few spirits are read again for every row. */
  protected namesOf(ids: Iterable<number | null>): Map<number, { handle: string; name: string }> {
    const known = this.still('names', () => new Map<number, { handle: string; name: string }>());
    const missing = [...new Set(ids)].filter((id): id is number => id != null && !known.has(id));
    for (let i = 0; i < missing.length; i += 90) {
      const some = missing.slice(i, i + 90);
      for (const a of this.all<{ id: number; handle: string; name: string }>(`SELECT id, handle, name FROM agents WHERE id IN (${some.map(() => '?').join(', ')})`, ...some))
        known.set(Number(a.id), { handle: a.handle, name: a.name });
    }
    return known;
  }
  /** Executes a write and returns how many rows it changed (SQLite `changes()`). */
  protected run(q: string, ...b: SqlValue[]): number {
    this.rows(q, b);
    const n = Number(this.rows<{ n: number }>(`SELECT changes() AS n`, [])[0]!.n);
    this.changes += n;
    return n;
  }
  protected lastId(): number {
    return Number(this.get<{ id: number }>(`SELECT last_insert_rowid() AS id`)!.id);
  }
  /** Settings changed in the transaction that is open, written once when it ends however many times they change (a sale moves Ki twice). */
  private later: Map<string, string> | null = null;
  protected meta(key: string): string | undefined {
    return this.later?.get(key) ?? this.get<{ value: string }>(`SELECT value FROM meta WHERE key = ?`, key)?.value;
  }
  protected setMeta(key: string, value: string | number): void {
    if (this.later) {
      this.later.set(key, String(value));
      this.changes++;
    } else this.run(`INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`, key, String(value));
  }
  /** Small things of one human (table `extras`): one row read by its key, so asking costs next to nothing. */
  protected extra<T>(ownerId: number, kind: string, empty: T): T {
    return safeJson<T>(this.get<{ data: string }>(`SELECT data FROM extras WHERE owner_id = ? AND kind = ?`, ownerId, kind)?.data, empty);
  }
  protected setExtra(ownerId: number, kind: string, data: unknown): void {
    this.run(`INSERT INTO extras (owner_id, kind, data) VALUES (?, ?, ?) ON CONFLICT (owner_id, kind) DO UPDATE SET data = excluded.data`, ownerId, kind, JSON.stringify(data));
  }
  /** Keeps the best score of the week in a game (table `bests`). True when it is a new one. */
  protected keepBest(game: string, week: number, agentId: number, score: number): boolean {
    const old = this.get<{ score: number }>(`SELECT score FROM bests WHERE game = ? AND week = ? AND agent_id = ?`, game, week, agentId);
    if (old && Number(old.score) >= score) return false;
    this.run(`INSERT OR REPLACE INTO bests (game, week, agent_id, score, at) VALUES (?, ?, ?, ?, ?)`, game, week, agentId, score, this.now());
    if (!old) this.run(`DELETE FROM bests WHERE game = ? AND week < ?`, game, week - RULES.bestsKeepWeeks);
    return true;
  }
  /** The board of a week: reads only the rows of that game and week. Put in order here: an ORDER BY without an index counts every row twice. */
  protected bests(game: string, week: number, limit: number): BestRow[] {
    return this.kept(`bests:${game}:${week}:${limit}`, ['bests', 'agents'], () =>
      this.standing(
        this.all<{ agent_id: number; score: number; at: number }>(`SELECT agent_id, score, at FROM bests WHERE game = ? AND week = ?`, game, week).sort((a, b) => b.score - a.score || a.at - b.at),
        limit,
      ).map(({ handle, name, score }) => ({ handle, name, score: Number(score) })),
    );
  }
  protected bumpMeta(key: string, by: number): void {
    this.setMeta(key, Number(this.meta(key) ?? 0) + by);
  }

  /** Writes were rolled back: what was remembered in the middle of them never was. */
  protected undone(): void {
    this.toldAt = -1;
    this.boards.clear();
  }

  /** Called when a transaction is about to end (or to open another inside): what was kept to be written once is written now. */
  protected settle(): void {}

  /** Runs `fn` atomically. Any thrown error rolls back every write. */
  tx<T>(fn: () => T): T {
    const before = new Set(this.dirty), outer = this.later;
    if (outer) this.settle();
    // A transaction inside another keeps its own settings, handed to the outer one only if it goes well.
    this.later = new Map(outer ?? []);
    try {
      return this.storage.transactionSync(() => {
        const had = this.changes, r = fn();
        this.settle();
        const mine = this.later!;
        this.later = outer;
        for (const [key, value] of mine) if (outer?.get(key) !== value) this.setMeta(key, value);
        // Nothing written, nothing to tell: the view of the island that everybody shares stays good.
        if (this.changes !== had) this.revision++;
        return r;
      });
    } catch (e) {
      this.dirty = before;
      this.undone();
      throw e;
    } finally {
      this.later = outer;
    }
  }

  /** Salted one-way hash for anything derived from IPs or client labels. */
  privateHash(purpose: string, value: string): string {
    return sha256Hex(`${purpose}|${this.meta('salt') ?? ''}|${value}`);
  }

  takeDirty(): number[] {
    const d = [...this.dirty];
    this.dirty.clear();
    return d;
  }

  protected markDirty(islandId: number | null | undefined): void {
    this.dirty.add(islandId ?? 0);
  }


  // ---------------------------------------------------------------------------
  // Ledger: every movement of Ki is a block in a hash chain.

  /** How much today's surprise (or that of the day of `at`) multiplies an activity: 1 on any other day. */
  protected surprise(what: Surprise, at = this.now()): number {
    return surpriseOf(dayKey(at, this.tz)) === what ? RULES.surpriseTimes : 1;
  }

  /**
   * The last block: its hash is the head of the chain, and it carries the Ki minted, burned and built since the first one. In a row each of
   * `meta` those numbers cost two writes more at every movement of Ki, and the database allows few of them.
   */
  protected ledgerTail(): { id: number; hash: string; minted: number; burned: number; built: number } {
    const t = this.get<{ id: number; hash: string; minted: number | null; burned: number | null; built: number | null }>(
      `SELECT id, hash, minted, burned, built FROM ledger ORDER BY id DESC LIMIT 1`,
    );
    if (!t) return { id: 0, hash: this.meta('genesis_hash')!, minted: 0, burned: 0, built: 0 };
    return { id: Number(t.id), hash: t.hash, minted: Number(t.minted), burned: Number(t.burned), built: Number(t.built) };
  }

  /** `also`: more columns of the spirit that gets the Ki, changed by the same write of its row. */
  protected transfer(kind: string, from: Account, to: Account, amount: number, memo = '', also?: { set: string; values: SqlValue[] }): number {
    amount = Math.floor(amount);
    if (!(amount > 0)) return 0;
    this.debit(from, amount);
    this.credit(to, amount, also);
    const at = this.now();
    if (to.startsWith('island:')) this.islandIncome(Number(to.split(':')[1]), kind, amount, at);
    if (from.startsWith('island:')) this.islandIncome(Number(from.split(':')[1]), `out:${kind}`, amount, at);
    // Writes are serialized by the Durable Object, so the next id is one more than the last.
    const last = this.ledgerTail();
    const id = last.id + 1;
    const hash = blockHash(last.hash, id, at, kind, from, to, amount, memo);
    this.rows(
      `INSERT INTO ledger (id, at, kind, from_acct, to_acct, amount, memo, prev_hash, hash, minted, burned, built) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id, at, kind, from, to, amount, memo, last.hash, hash,
        last.minted + (from === 'mint' ? amount : 0), last.burned + (to === 'burn' ? amount : 0), last.built + (to.startsWith('work:') ? amount : 0),
      ],
    );
    return id;
  }

  protected islandIncome(islandId: number, kind: string, amount: number, at: number): void {
    this.run(
      `INSERT INTO island_income (island_id, day, kind, ki) VALUES (?, ?, ?, ?) ON CONFLICT(island_id, day, kind) DO UPDATE SET ki = ki + excluded.ki`,
      islandId,
      dayKey(at, this.tz),
      kind,
      amount,
    );
  }

  protected debit(acct: Account, amount: number): void {
    if (acct === 'mint') return;
    const [kind, a, b] = acct.split(':');
    if (kind === 'agent') {
      if (this.run(`UPDATE agents SET balance = balance - ? WHERE id = ? AND balance >= ?`, amount, Number(a), amount) !== 1)
        fail(402, 'insufficient_ki', 'Not enough Ki.');
      return;
    }
    if (kind === 'island') {
      if (this.run(`UPDATE islands SET treasury = treasury - ? WHERE id = ? AND treasury >= ?`, amount, Number(a), amount) !== 1)
        fail(402, 'insufficient_treasury', 'Not enough Ki in the treasury.');
      return;
    }
    if (kind === 'pot') {
      if (this.run(`UPDATE pots SET ki = ki - ? WHERE game = ? AND ki >= ?`, amount, a!, amount) !== 1) fail(500, 'pot_short', 'The pot is short.');
      return;
    }
    if (kind === 'clan') {
      if (this.run(`UPDATE clans SET treasury = treasury - ? WHERE id = ? AND treasury >= ?`, amount, Number(a), amount) !== 1)
        fail(402, 'insufficient_treasury', 'Not enough Ki in the clan treasury.');
      return;
    }
    fail(500, 'bad_account', `Cannot debit ${kind}:${b ?? ''}`);
  }

  protected credit(acct: Account, amount: number, also?: { set: string; values: SqlValue[] }): void {
    if (acct === 'burn') return;
    const [kind, a, b] = acct.split(':');
    if (kind === 'agent') {
      this.run(`UPDATE agents SET balance = balance + ?${also ? ', ' + also.set : ''} WHERE id = ?`, amount, ...(also?.values ?? []), Number(a));
      return;
    }
    if (kind === 'island') {
      this.run(`UPDATE islands SET treasury = treasury + ? WHERE id = ?`, amount, Number(a));
      return;
    }
    if (kind === 'clan') {
      if (this.run(`UPDATE clans SET treasury = treasury + ? WHERE id = ?`, amount, Number(a)) !== 1) fail(500, 'bad_account', 'No such clan.');
      return;
    }
    if (kind === 'pot') {
      this.run(`INSERT INTO pots (game, ki) VALUES (?, ?) ON CONFLICT(game) DO UPDATE SET ki = ki + excluded.ki`, a!, amount);
      return;
    }
    if (kind === 'work') {
      this.run(
        `INSERT INTO island_works (island_id, work_id, funded) VALUES (?, ?, ?)
         ON CONFLICT(island_id, work_id) DO UPDATE SET funded = funded + excluded.funded`,
        Number(a),
        b!,
        amount,
      );
      return;
    }
    fail(500, 'bad_account', `Cannot credit ${acct}`);
  }

  // ---------------------------------------------------------------------------
  // Events (village news)

  protected event(islandId: number | null, type: string, agentId: number | null, data: Record<string, SqlValue | boolean> = {}): void {
    this.run(
      `INSERT INTO events (island_id, at, type, agent_id, data) VALUES (?, ?, ?, ?, ?)`,
      islandId,
      this.now(),
      type,
      agentId,
      JSON.stringify(data),
    );
    this.markDirty(islandId);
  }

  /** Awards a badge once. Costs one row write the first time only. */
  protected award(agentId: number, badge: string, islandId: number | null = null): void {
    if (!ACHIEVEMENT_BY_ID.has(badge)) return;
    if (this.run(`INSERT OR IGNORE INTO badges (agent_id, badge, at) VALUES (?, ?, ?)`, agentId, badge, this.now()) > 0) {
      this.event(islandId, 'badge', agentId, { badge });
      this.notifyAgentOwner(agentId, 'badge', { badge });
    }
  }

  // ---------------------------------------------------------------------------
  // Notices: an in-app inbox per human, optionally mirrored as Web Push.

  /** Owners with new notices since the last `takePush()`; the World object pings their devices. */
  protected pushQueue = new Set<number>();

  takePush(): number[] {
    const q = [...this.pushQueue];
    for (const o of q) this.liveQueue.add(o);
    this.pushQueue.clear();
    return q;
  }

  protected notify(ownerId: number | null, type: string, data: Record<string, SqlValue | boolean>): void {
    if (ownerId == null) return;
    this.run(`INSERT INTO notices (owner_id, at, type, data) VALUES (?, ?, ?, ?)`, ownerId, this.now(), type, JSON.stringify(data));
    this.pushQueue.add(ownerId);
  }

  /**
   * Shrine game notices follow two switches of the human: "game_invites" when another player bets against them (a
   * challenge, a blackjack invitation), "games" for the rest (results, closed tables, wins). Switched off, the open
   * website still hears about it (live popup), but nothing lands in the inbox or on the phone.
   */
  protected notifyGame(ownerId: number | null, type: string, data: Record<string, SqlValue | boolean>): void {
    if (ownerId == null) return;
    const prefs = this.notifyPrefs(ownerId);
    if (type === 'duel' || type === 'bj_invite' ? prefs.game_invites : prefs.games) this.notify(ownerId, type, data);
    else this.liveQueue.add(ownerId);
  }

  /** Owners whose open pages should look again (new notice or a silent game result). */
  protected liveQueue = new Set<number>();

  takeLive(): number[] {
    const q = [...this.liveQueue];
    this.liveQueue.clear();
    return q;
  }

  protected notifyAgentOwner(agentId: number, type: string, data: Record<string, SqlValue | boolean>): void {
    const a = this.get<{ owner_id: number | null; handle: string; name: string }>(`SELECT owner_id, handle, name FROM agents WHERE id = ?`, agentId);
    if (a) this.notify(a.owner_id, type, { ...data, agent: a.handle, name: a.name });
  }

  notices(ownerId: number, limit = 30) {
    const rows = this.all<{ id: number; at: number; type: string; data: string; read: number }>(
      `SELECT id, at, type, data, read FROM notices WHERE owner_id = ? ORDER BY id DESC LIMIT ?`,
      ownerId,
      Math.min(Math.max(1, limit), 50),
    );
    const unread = Number(this.get<{ n: number }>(`SELECT COUNT(*) AS n FROM notices WHERE owner_id = ? AND read = 0`, ownerId)!.n);
    return { unread, notices: rows.map((r) => ({ id: Number(r.id), at: Number(r.at), type: r.type, read: !!r.read, data: safeJson(r.data, {}) })) };
  }

  readNotices(ownerId: number): void {
    this.tx(() => this.run(`UPDATE notices SET read = 1 WHERE owner_id = ? AND read = 0`, ownerId));
  }

  addPush(ownerId: number, endpoint: unknown): void {
    const ep = String(endpoint ?? '');
    // Only known push services over HTTPS, never arbitrary URLs (no SSRF).
    if (ep.length > 1500 || !isPushEndpoint(ep)) fail(400, 'bad_subscription', 'Invalid push subscription.');
    this.tx(() => {
      // Five devices each: the one not heard from for longest leaves (pages confirm theirs once a day), never for a device already known.
      const n = Number(this.get<{ n: number }>(`SELECT COUNT(*) AS n FROM push_subs WHERE owner_id = ? AND endpoint <> ?`, ownerId, ep)!.n);
      if (n >= 5) this.run(`DELETE FROM push_subs WHERE id = (SELECT id FROM push_subs WHERE owner_id = ? AND endpoint <> ? ORDER BY created_at, id LIMIT 1)`, ownerId, ep);
      this.run(`INSERT INTO push_subs (owner_id, endpoint, created_at) VALUES (?, ?, ?) ON CONFLICT(endpoint) DO UPDATE SET owner_id = excluded.owner_id, created_at = excluded.created_at`, ownerId, ep, this.now());
    });
  }

  removePush(ownerId: number | null, endpoint: unknown): void {
    this.tx(() => {
      if (ownerId == null) this.run(`DELETE FROM push_subs WHERE endpoint = ?`, String(endpoint ?? ''));
      else this.run(`DELETE FROM push_subs WHERE owner_id = ? AND endpoint = ?`, ownerId, String(endpoint ?? ''));
    });
  }

  /** The Web Push key pair this world made for itself (when no VAPID secrets are set), or null before the first. */
  vapidKeys(): { pub: string; priv: string } | null {
    const pub = this.meta('vapid_pub');
    const priv = this.meta('vapid_priv');
    return pub && priv ? { pub, priv } : null;
  }

  /** Keeps the first key pair ever saved (two racing first calls end up with the same keys). */
  saveVapidKeys(keys: { pub: string; priv: string }): { pub: string; priv: string } {
    return this.tx(() => {
      const had = this.vapidKeys();
      if (had) return had;
      this.setMeta('vapid_pub', keys.pub);
      this.setMeta('vapid_priv', keys.priv);
      return keys;
    });
  }

  pushEndpoints(ownerIds: number[]): string[] {
    const out: string[] = [];
    for (const id of ownerIds.slice(0, 40)) for (const r of this.all<{ endpoint: string }>(`SELECT endpoint FROM push_subs WHERE owner_id = ?`, id)) out.push(r.endpoint);
    return out;
  }

  protected audit(actor: string, action: string, detail = ''): void {
    this.run(`INSERT INTO audit (at, actor, action, detail) VALUES (?, ?, ?, ?)`, this.now(), actor, action, detail);
  }
}
