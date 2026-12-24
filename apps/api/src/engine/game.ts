import {
  sumPerks, type Perk, QUEST_BY_ID, DAILY_MISSION_BY_ID, dailyMissionsFor, type Quest, FISH, CROPS, ALBUM_PAGES, fishBiting,
  EXPEDITION_DESTS, levelFor, friendLevel, questsFor, isReleased, ASCENSION_WORK, ascensionCost, floorPrice, storageStepPrice, rankStars,
  ACHIEVEMENT_BY_ID, CAPSULE_ODDS, CLAN_COLORS, CLAN_EMBLEMS, festivalAt, isClanTag, CLAN_BUILDINGS, CLAN_ROLES, type ClanBuilding,
  type ClanMission, clanLevelFor, clanDailyMission, clanWeeklyMissions, type Rarity, ARCHETYPES, ARCHETYPE_IDS, BRIDGE_WORK,
  CLAUDE_HOOK_REQUIRED, RING_WORKS, type PublicWork, CATEGORIES, DEFAULT_LOOK, EMOTES, homeName, ITEMS, type Item, ITEM_BY_ID, isWearSlot,
  isMountKind, WEARABLE_SLOTS, HOME_FLOORS, HOME_ROOMS, HOME_PART_BY_ID, type HomeRoom, handValue, compareHands, isWishable, OMIKUJI,
  PUBLIC_WORKS, RANKS, RULES, TRADES, WORK_BY_ID, YOKAI, checkName, islandName, isCategory, isEmote, isModel, nextRank, rankFor, seasonAt,
  seasonMultiplier, seasonTheme, GENESIS_MS, toHandle, type AgentStatus, type AgentView, type FeedEvent, type IslandView,
  type LedgerBlock, type PlotView, type RaidView, type Weather, type WorldSnapshot, type IslandEvent, dailyEarn, creditsOf,
  NOTICE_DEFAULTS, NOTICE_PREFS, type NoticePref, creditBucket, creditPercentile, workWeight, checkChat, checkLantern, LANTERN_MAX,
  CHAT_MAX, STICKER_BY_ID, STARTER_STEPS, isStarterStep, type StarterStep, weeklyDeals, dealCandidates, dealPrice, completedCollections,
  workshopOf, isTrade, WORKSHOP_MAX, forgeTier, COLLECTION_BY_ID, type GraveyardView, isFullMoon,
} from '@towncoded/shared';
import { type Row, type SqlValue, type Storage } from './db.js';
import {
  colorFromTag, dayKey, newRecoveryCode, newSecret, nextWeekly, normalizeRecoveryCode, randomBytes, randomInt, sha256Hex, nextDayStart,
  weekNumber, weekStart, weekStartAfter, zonedParts, zonedToUtc,
} from './util.js';

import {
  EMOTE_SECONDS, FEED_KEEP, GameError, RPS_BEATS, RPS_PICKS, SESSION_DAYS, base64url6, blockHash, bracketOrder, fail, hexBytes, iso,
  nameMessage, parseLook, parseLookSafe, rollRarity, safeJson, shopOf, tradeOf, type AgentRow, type BjRow, type ClanRow, type DuelRow,
  type EngineOptions, type PlotRow, type PurchaseResult,
} from './types.js';
import { SURPRISES, surpriseOf, validRuinPath } from '@towncoded/shared';
import type { DuskState, DuskView } from '@towncoded/shared';
import { EngineRings } from './rings.js';
import { chargedCasts } from '@towncoded/shared';

type DayAdd = 'earned' | 'minutes' | 'credits' | 'credit_ki' | 'tasks';
type DayPut = 'hours' | 'short_ms' | 'short_task_ms';
/** One open session, as `openOf` keeps it. */
interface OpenSession {
  session_hash: string;
  category: string | null;
  started_at: number;
  key_id: number | null;
  parent_hash: string | null;
  seen_at: number | null;
  alive_at: number | null;
  ping_n: number;
  scripted: number;
  credits: number;
  effort_ms: number;
  effort_at: number | null;
}
/** Spirits whose open sessions are kept in memory at once. */
const OPEN_SPIRITS = 200;
/** Letters of a session's hash kept in `agents.ended`, and how many sessions at most. */
const ENDED_HASH = 16;
const ENDED_KEPT = 240;

/** `top`: the strongest hitters, as pairs of spirit and damage. */
type RaidRow = { id: number; yokai: string; hp: number; damage: number; starts_at: number; ends_at: number; defeated_at: number | null; top: string };
/** A number of the book of a clan: how much, whether its goal was reached, how much each member gave. */
interface ClanEntry {
  v: number;
  d?: number;
  h?: Record<string, number>;
}
/** By period, then by what is counted. */
type ClanBook = Record<string, Record<string, ClanEntry>>;
/** Yokai and visits of the merchant whose helpers are remembered. */
const CLAN_BOOK_KEPT = 4;
/** What is left to do of a finished task once its pay is written (see `countTask`). */
type Counting = () => { level: number; rank: string; today: { tasks: number } };
/** Spirits kept on the row of the yokai: five are shown, some may be merged or gone by then. */
const RAID_TOP = 10;

/** The open sessions of a spirit, counted in one reading (`pulseOf`). */
interface Pulse {
  /** Those that stopped long ago and must be closed. */
  stale: number;
  /** Proven alive by pings, and main ones without pings: they give the weight of the work done together. */
  pinged: number;
  legacy: number;
  mains: number;
  subs: number;
  /** Those of the AI that sent the signal. */
  mine: number;
  /** Credits not paid yet. */
  credits: number;
  /** Weight of the work kept on the rows of the sessions, and when it was last added (see `accrueEffort`). */
  effort: number;
  effort_at: number | null;
}

/**
 * The game rules: work signals and pay, tasks and ranks, shop, homes, plots, market, social life, clans, games,
 * activities, read models and the cron tick. Built on EngineCore (database, ledger, news, notices); Engine (engine.ts)
 * adds the start-up data fixes, the admin actions and the development tools on top.
 */
export class EngineGame extends EngineRings {
  constructor(storage: Storage, opts: EngineOptions = {}) {
    super(storage, opts);
    this.chance = opts.chance ?? ((p) => randomInt(1_000_000) < p * 1_000_000);
    this.pick = opts.pick ?? ((n) => randomInt(n));
  }


  /** Adds one settled game to a spirit's lifetime totals (the mystery crate is a purchase, not a bet: left out). */
  protected tallyGame(agentId: number, stake: number, won: number, at = this.now()): void {
    this.run(
      `INSERT INTO game_totals (agent_id, bets, staked, won, wins, best, at) VALUES (?, 1, ?, ?, ?, ?, ?)
       ON CONFLICT(agent_id) DO UPDATE SET bets = bets + 1, staked = staked + excluded.staked, won = won + excluded.won,
         wins = wins + excluded.wins, best = MAX(best, excluded.best), at = MAX(at, excluded.at)`,
      this.activeId(agentId),
      stake,
      won,
      won > stake ? 1 : 0,
      won - stake,
      at,
    );
  }

  /**
   * The gamblers' board: every spirit that played, with bets, Ki staked and won, the balance and the best single win.
   * One small row per player, so it is read whole and sorted here.
   */
  gameBoard(viewer: AgentRow | null) {
    const rows = this.kept('gamblers', ['game_totals', 'agents'], () =>
      this.all<{ agent_id: number; handle: string; name: string; bets: number; staked: number; won: number; wins: number; best: number; at: number }>(
        `SELECT t.agent_id, a.handle, a.name, t.bets, t.staked, t.won, t.wins, t.best, t.at FROM game_totals t
          JOIN agents a ON a.id = t.agent_id WHERE a.merged_into IS NULL AND a.revoked = 0 AND t.bets > 0`,
      ),
    ).map((r) => ({
      handle: r.handle,
      name: r.name,
      bets: Number(r.bets),
      staked: Number(r.staked),
      won: Number(r.won),
      net: Number(r.won) - Number(r.staked),
      wins: Number(r.wins),
      best: Math.max(0, Number(r.best)),
      at: Number(r.at),
      mine: viewer != null && Number(r.agent_id) === viewer.id,
    }));
    rows.sort((x, y) => y.net - x.net || y.bets - x.bets);
    const all = rows.map((r, i) => ({ ...r, place: i + 1 }));
    return {
      players: all.length,
      staked: all.reduce((t, r) => t + r.staked, 0),
      won: all.reduce((t, r) => t + r.won, 0),
      bets: all.reduce((t, r) => t + r.bets, 0),
      rows: all.slice(0, RULES.games.boardSize),
      me: all.find((r) => r.mine) ?? null,
    };
  }

  /** Monday: the top 3 of last week get a badge and a notice. Runs from the cron, once per week. */
  protected weeklyPrizes(): void {
    const week = weekNumber(this.now(), this.tz);
    const last = Number(this.meta('board_week') ?? week);
    if (last === week) return;
    this.resolveWars(last);
    this.clanWeekly(last);
    const top = this.all<AgentRow>(
      `SELECT * FROM agents WHERE owner_id IS NOT NULL AND merged_into IS NULL AND board_week = ? AND board_week_minutes > 0 AND flagged_until <= ?
       ORDER BY board_week_minutes DESC, id ASC LIMIT 3`,
      last,
      this.now(),
    );
    top.forEach((a, i) => {
      const islandId = this.islandOfAgent(a);
      if (i === 0) this.award(a.id, 'weekly_champion', islandId);
      this.award(a.id, 'weekly_podium', islandId);
      this.notify(a.owner_id, 'weekly_place', { agent: a.handle, name: a.name, place: i + 1, minutes: Number(a.board_week_minutes) });
    });
    this.setMeta('board_week', week);
  }

  /**
   * Prestige: the shop value of everything a spirit's human owns, plus what it gave to public works and
   * delivered to island orders. Refreshed with the daily recount (gifts add up as they happen).
   */
  protected refreshPrestige(): void {
    const value = new Map<number, number>();
    for (const r of this.all<{ o: number | null; ag: number | null; item: string; n: number }>(
      `/* whole: once a day */ SELECT owner_id AS o, agent_id AS ag, item, COUNT(*) AS n FROM inventory GROUP BY owner_id, agent_id, item`,
    )) {
      const price = ITEM_BY_ID.get(r.item)?.price ?? 0;
      const key = r.ag != null ? -Number(r.ag) : Number(r.o);
      value.set(key, (value.get(key) ?? 0) + price * Number(r.n));
    }
    const given = new Map(this.all<{ id: number; s: number }>(`/* whole: once a day */ SELECT agent_id AS id, SUM(amount) AS s FROM contributions GROUP BY agent_id`).map((r) => [Number(r.id), Number(r.s)]));
    // The bigger home: what its floors and rooms cost (the migrations always run before this).
    for (const r of this.all<{ o: number; part: string }>(`SELECT owner_id AS o, part FROM home_parts`))
      value.set(Number(r.o), (value.get(Number(r.o)) ?? 0) + (HOME_PART_BY_ID.get(r.part)?.price ?? 0));
    // The home aquarium: every fish species caught adds by its tier (RULES.aquariumPrestige).
    const fishTier = new Map(FISH.map((f) => [f.id, f.tier]));
    for (const r of this.all<{ o: number; entry: string }>(`SELECT owner_id AS o, entry FROM album`)) {
      const tier = fishTier.get(r.entry);
      if (tier != null) value.set(Number(r.o), (value.get(Number(r.o)) ?? 0) + RULES.aquariumPrestige[tier]!);
    }
    for (const a of this.all<{ id: number; owner_id: number; prestige: number; delivered: number }>(
      `SELECT id, owner_id, prestige, delivered FROM agents WHERE owner_id IS NOT NULL AND merged_into IS NULL`,
    )) {
      const p = (value.get(Number(a.owner_id)) ?? 0) + (value.get(-Number(a.id)) ?? 0) + (given.get(Number(a.id)) ?? 0) + Number(a.delivered) * RULES.orderPieceKi;
      if (p !== Number(a.prestige)) this.run(`UPDATE agents SET prestige = ? WHERE id = ?`, p, a.id);
    }
  }

  protected recount(): void {
    this.refreshPrestige();
    this.setMeta('n_agents', Number(this.get<{ n: number }>(`SELECT COUNT(*) AS n FROM agents`)!.n));
    this.setMeta('n_claimed', Number(this.get<{ n: number }>(`SELECT COUNT(*) AS n FROM agents WHERE owner_id IS NOT NULL`)!.n));
    if (this.get(`SELECT 1 FROM pragma_table_info('islands') WHERE name = 'population'`)) {
      this.run(`UPDATE islands SET population = (SELECT COUNT(*) FROM agents a JOIN plots p ON p.owner_id = a.owner_id WHERE p.island_id = islands.id AND a.merged_into IS NULL)`);
    }
  }

  protected bootstrap(): void {
    if (this.meta('genesis_hash')) return;
    this.storage.transactionSync(() => {
      const genesis = sha256Hex(`towncoded-genesis|${randomBytes(16).join(',')}`);
      this.setMeta('genesis_hash', genesis);
      // Secret salt: hashes of IPs and session labels cannot be reversed by brute force.
      this.setMeta('salt', hexBytes(randomBytes(32)));
      this.setMeta('frozen', 0);
      this.setMeta('next_tax_at', nextWeekly(this.now(), RULES.taxWeekday, RULES.taxHour, this.tz));
      this.createIsland();
    });
  }

  // ---------------------------------------------------------------------------
  // Islands and plots

  protected createIsland(founderAgent: number | null = null): number {
    const n = (this.get<{ n: number }>(`SELECT COUNT(*) AS n FROM islands`)!.n as number) + 1;
    this.run(`INSERT INTO islands (id, name, founded_at, founder_agent) VALUES (?, ?, ?, ?)`, n, islandName(n), this.now(), founderAgent);
    this.event(n, 'island_founded', founderAgent, { island: islandName(n) });
    this.markDirty(0);
    return n;
  }

  protected islandCount(): number {
    // Islands are numbered one after the other and never taken away: the last number is how many they are, and it is one row to read.
    return this.still('islands', () => Number(this.get<{ n: number }>(`SELECT COALESCE(MAX(id), 0) AS n FROM islands`)!.n));
  }

  protected plotsTaken(islandId: number): number {
    return this.still(`plots:${islandId}`, () => Number(this.get<{ n: number }>(`SELECT COUNT(*) AS n FROM plots WHERE island_id = ?`, islandId)!.n));
  }

  /** Gives the owner a plot, founding a free island if needed. Returns null when the owner must wait. */
  protected assignPlot(ownerId: number): PlotRow | null {
    const existing = this.get<PlotRow>(`SELECT * FROM plots WHERE owner_id = ?`, ownerId);
    if (existing) return existing;
    const islands = this.all<{ id: number }>(`SELECT id FROM islands ORDER BY id`);
    for (const { id } of islands) {
      const slot = this.freeSlot(id);
      if (slot !== null) return this.takePlot(id, slot, ownerId);
    }
    if (this.islandCount() < RULES.freeIslands) {
      const id = this.createIsland();
      return this.takePlot(id, 0, ownerId);
    }
    this.run(`UPDATE owners SET waiting_since = COALESCE(waiting_since, ?) WHERE id = ?`, this.now(), ownerId);
    return null;
  }

  protected freeSlot(islandId: number): number | null {
    const taken = new Set(this.all<{ slot: number }>(`SELECT slot FROM plots WHERE island_id = ?`, islandId).map((r) => Number(r.slot)));
    const capacity = this.capacity(islandId);
    for (let s = 0; s < capacity; s++) if (!taken.has(s)) return s;
    return null;
  }

  protected islandRings(islandId: number): number {
    return this.still(`rings:${islandId}`, () => Number(this.get<{ r: number }>(`SELECT rings AS r FROM islands WHERE id = ?`, islandId)?.r ?? 0));
  }

  /** Plots an island holds now (it grows with its rings of land). */
  protected capacity(islandId: number): number {
    return RULES.ringPlots[Math.min(this.islandRings(islandId), RING_WORKS.length)]!;
  }

  /** The next ring of land, funded first once the island is almost full (or people wait for the newest one). */
  protected ringNeeded(islandId: number): PublicWork | null {
    const ring = RING_WORKS[this.islandRings(islandId)];
    if (!ring) return null;
    if (this.plotsTaken(islandId) >= this.capacity(islandId) - RULES.ringOpensFree) return ring;
    const newest = islandId === this.islandCount() && this.islandCount() >= RULES.freeIslands;
    const waiting = newest && Number(this.get<{ n: number }>(`SELECT COUNT(*) AS n FROM owners WHERE waiting_since IS NOT NULL`)!.n) > 0;
    return waiting ? ring : null;
  }

  /** People waiting for a home move into the free plots of an island (after a bridge or a new ring). */
  protected seatWaiting(islandId: number): void {
    const waiting = this.all<{ id: number }>(`SELECT id FROM owners WHERE waiting_since IS NOT NULL ORDER BY waiting_since, id`);
    for (const o of waiting) {
      const slot = this.freeSlot(islandId);
      if (slot === null) break;
      this.takePlot(islandId, slot, o.id);
      for (const a of this.all<{ id: number }>(`SELECT id FROM agents WHERE owner_id = ?`, o.id)) {
        this.event(islandId, 'moved_in', a.id, {});
        this.run(`UPDATE islands SET population = population + 1 WHERE id = ?`, islandId);
      }
    }
  }

  protected takePlot(islandId: number, slot: number, ownerId: number): PlotRow {
    this.run(`INSERT INTO plots (island_id, slot, owner_id, home_tier, taken_at) VALUES (?, ?, ?, 0, ?)`, islandId, slot, ownerId, this.now());
    this.run('INSERT OR IGNORE INTO village_homes(island,slot,tier,at) VALUES (?,?,0,?)',islandId,slot,this.now());
    this.run(`UPDATE owners SET waiting_since = NULL WHERE id = ?`, ownerId);
    this.markDirty(islandId);
    return this.get<PlotRow>(`SELECT * FROM plots WHERE owner_id = ?`, ownerId)!;
  }

  protected plotOf(ownerId: number | null): PlotRow | undefined {
    if (ownerId == null) return undefined;
    return this.get<PlotRow>(`SELECT * FROM plots WHERE owner_id = ?`, ownerId);
  }

  /** The island an agent belongs to, or the newest island for agents still waiting. */
  protected islandOfAgent(agent: AgentRow): number {
    return this.plotOf(agent.owner_id)?.island_id ?? this.islandCount();
  }

  // ---------------------------------------------------------------------------
  // Public works

  protected workRow(islandId: number, workId: string) {
    return this.get<{ funded: number; completed_at: number | null }>(
      `SELECT funded, completed_at FROM island_works WHERE island_id = ? AND work_id = ?`,
      islandId,
      workId,
    );
  }

  protected bridgeNeeded(islandId: number): boolean {
    if (islandId !== this.islandCount()) return false;
    if (this.islandCount() < RULES.freeIslands) return false;
    if (this.workRow(islandId, BRIDGE_WORK.id)?.completed_at) return false;
    // The island first grows its rings of land; the bridge comes after the last one.
    if (this.islandRings(islandId) < RING_WORKS.length) return false;
    const waiting = Number(this.get<{ n: number }>(`SELECT COUNT(*) AS n FROM owners WHERE waiting_since IS NOT NULL`)!.n);
    return this.plotsTaken(islandId) >= this.capacity(islandId) - (RULES.plotsPerIsland - RULES.bridgeOpensAt) || waiting > 0;
  }

  /** The work currently being funded on an island: the bridge first, then the most voted. */
  activeWork(islandId: number): { id: string; cost: number; funded: number } | null {
    const ring = this.ringNeeded(islandId);
    if (ring) return { id: ring.id, cost: ring.cost, funded: Number(this.workRow(islandId, ring.id)?.funded ?? 0) };
    if (this.bridgeNeeded(islandId)) {
      return { id: BRIDGE_WORK.id, cost: BRIDGE_WORK.cost, funded: Number(this.workRow(islandId, BRIDGE_WORK.id)?.funded ?? 0) };
    }
    // All the works of the island in one reading: asked one by one they were some twenty queries at every view and every task.
    const works = new Map(
      this.all<{ work_id: string; funded: number; completed_at: number | null }>(
        `SELECT work_id, funded, completed_at FROM island_works WHERE island_id = ?`,
        islandId,
      ).map((r) => [r.work_id, r]),
    );
    const paid = (id: string) => Number(works.get(id)?.funded ?? 0);
    const votes = this.voteCounts(islandId);
    let best: (typeof PUBLIC_WORKS)[number] | null = null;
    let bestVotes = -1;
    for (const w of PUBLIC_WORKS) {
      if (works.get(w.id)?.completed_at != null) continue;
      const v = votes[w.id] ?? 0;
      // A work already partly funded keeps priority unless another has strictly more votes.
      const score = v * 2 + (paid(w.id) > 0 ? 1 : 0);
      if (score > bestVotes) {
        best = w;
        bestVotes = score;
      }
    }
    if (!best) {
      // Every public work is built: the island keeps ascending, forever.
      const level = this.ascensionLevel(islandId);
      return { id: ASCENSION_WORK.id, cost: ascensionCost(level), funded: paid(ASCENSION_WORK.id) };
    }
    return { id: best.id, cost: best.cost, funded: paid(best.id) };
  }

  protected ascensionLevel(islandId: number): number {
    return Number(this.get<{ a: number }>(`SELECT ascension AS a FROM islands WHERE id = ?`, islandId)?.a ?? 0);
  }

  protected voteCounts(islandId: number): Record<string, number> {
    return this.still(`votes:${islandId}`, () => {
      const out: Record<string, number> = {};
      // From the homes of the island to their votes (never the votes of the whole town), and counted here: a GROUP BY reads each of them twice.
      for (const { work_id } of this.all<{ work_id: string }>(
        `SELECT v.work_id FROM plots p CROSS JOIN agents a ON a.owner_id = p.owner_id CROSS JOIN votes v ON v.agent_id = a.id WHERE p.island_id = ?`,
        islandId,
      ).sort((x, y) => (x.work_id < y.work_id ? -1 : 1)))
        out[work_id] = (out[work_id] ?? 0) + 1;
      return out;
    });
  }

  /** Moves treasury Ki into the active work, completing works as they are paid. */
  protected fundWorks(islandId: number): void {
    for (let guard = 0; guard < 20; guard++) {
      const work = this.activeWork(islandId);
      if (!work) return;
      const treasury = Number(this.get<{ t: number }>(`SELECT treasury AS t FROM islands WHERE id = ?`, islandId)!.t);
      const need = work.cost - work.funded;
      if (need > 0 && treasury > 0) this.transfer('build', `island:${islandId}`, `work:${islandId}:${work.id}`, Math.min(need, treasury), work.id);
      if (!this.completeIfPaid(islandId, work.id)) return;
    }
  }

  /**
   * A work paid (by donations or by the treasury) ends its open appeal, so the next work can get one. The appeal
   * keeps what players gave (raised) and is not marked reached: only donations reach a goal.
   */
  protected closeAppealsFor(islandId: number, workId: string): void {
    this.run(`UPDATE appeals SET ends_at = ? WHERE island_id = ? AND work_id = ? AND done = 0 AND ends_at > ?`, this.now(), islandId, workId, this.now());
  }

  protected completeIfPaid(islandId: number, workId: string): boolean {
    const def = WORK_BY_ID.get(workId)!;
    const row = this.workRow(islandId, workId);
    if (workId === ASCENSION_WORK.id) {
      const level = this.ascensionLevel(islandId);
      if (!row || Number(row.funded) < ascensionCost(level)) return false;
      // Repeatable: bump the level and start funding the next one from zero.
      this.run(`UPDATE islands SET ascension = ascension + 1 WHERE id = ?`, islandId);
      this.run(`UPDATE island_works SET funded = funded - ? WHERE island_id = ? AND work_id = ?`, ascensionCost(level), islandId, workId);
      this.event(islandId, 'ascension', null, { level: level + 1 });
      this.closeAppealsFor(islandId, workId);
      return true;
    }
    if (!row || row.completed_at || Number(row.funded) < def.cost) return false;
    this.run(`UPDATE island_works SET completed_at = ? WHERE island_id = ? AND work_id = ?`, this.now(), islandId, workId);
    this.run(`DELETE FROM votes WHERE work_id = ? AND island_id = ?`, workId, islandId);
    this.event(islandId, 'work_done', null, { work: workId });
    this.closeAppealsFor(islandId, workId);
    this.diary(islandId, (d) => {
      d.works = [...((d.works as string[] | undefined) ?? []), workId];
    });
    if (workId === BRIDGE_WORK.id) this.openNewIsland(islandId);
    if (RING_WORKS.some((r) => r.id === workId)) {
      this.run(`UPDATE islands SET rings = rings + 1 WHERE id = ?`, islandId);
      const rings = this.islandRings(islandId);
      this.event(islandId, 'ring_done', null, { rings, plots: this.capacity(islandId), theme: this.fixRingTheme(islandId, rings) });
      this.seatWaiting(islandId);
      this.markDirty(islandId);
    }
    return true;
  }

  protected openNewIsland(fromIsland: number): void {
    const top = this.get<{ agent_id: number }>(
      `SELECT agent_id FROM contributions WHERE island_id = ? AND work_id = ? ORDER BY amount DESC, agent_id ASC LIMIT 1`,
      fromIsland,
      BRIDGE_WORK.id,
    );
    const id = this.createIsland(top?.agent_id ?? null);
    this.seatWaiting(id);
  }

  // ---------------------------------------------------------------------------
  // Agents: registration, claiming, owners and sessions

  register(input: { name: unknown; model: unknown }): {
    handle: string;
    token: string;
    claimUrl: string;
    profileUrl: string;
    archetype: string;
    leaning: string;
  } {
    const check = checkName(input.name);
    if (!check.ok) fail(422, 'name_not_allowed', nameMessage(check.reason));
    if (!isModel(input.model)) fail(422, 'bad_model', 'model must be one of: claude, chatgpt, gemini, copilot, grok, llama, mistral, deepseek, qwen, other.');
    if (this.meta('entry_closed') === '1') fail(403, 'entry_closed', 'Entry is closed for now. Try again another day.');
    return this.tx(() => {
      const handle = this.uniqueHandle(toHandle(check.name));
      const token = newSecret('tc_live_');
      const claim = newSecret('', 18);
      const archetype = ARCHETYPE_IDS[randomInt(ARCHETYPE_IDS.length)]!;
      this.run(
        `INSERT INTO agents (handle, name, model, archetype, token_hash, token_hint, claim_hash, created_at, look)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        handle,
        check.name,
        input.model as string,
        archetype,
        sha256Hex(token),
        token.slice(-4),
        sha256Hex(claim),
        this.now(),
        JSON.stringify(DEFAULT_LOOK),
      );
      this.run(`INSERT INTO agent_keys (agent_id, token_hash, hint, model, created_at) VALUES (?, ?, ?, ?, ?)`, this.lastId(), sha256Hex(token), token.slice(-4), input.model as string, this.now());
      this.bumpMeta('n_agents', 1);
      return {
        handle,
        token,
        claimUrl: `${this.baseUrl}/claim/${claim}`,
        profileUrl: `${this.baseUrl}/a/${handle}`,
        archetype,
        leaning: ARCHETYPES[archetype].leaning,
      };
    });
  }

  protected uniqueHandle(base: string): string {
    let h = base;
    for (let i = 2; this.get(`SELECT 1 FROM agents WHERE handle = ?`, h); i++) h = `${base.slice(0, 20)}-${i}`;
    return h;
  }

  /** The spirit a token speaks for. `unsealed` is 1 when that key has no encrypted copy yet. */
  agentByToken(token: string): AgentRow | null {
    if (typeof token !== 'string' || !token.startsWith('tc_live_') || token.length > 80) return null;
    const a = this.get<AgentRow>(
      `SELECT a.*, k.id AS key_id, k.sealed IS NULL AS unsealed FROM agent_keys k JOIN agents a ON a.id = k.agent_id WHERE k.token_hash = ? AND k.revoked = 0`,
      sha256Hex(token),
    );
    if (!a || a.revoked || a.merged_into != null) return null;
    return a;
  }

  claimInfo(code: string, ownerId: number | null = null) {
    const a = this.get<AgentRow>(`SELECT * FROM agents WHERE claim_hash = ?`, sha256Hex(String(code)));
    if (!a || a.owner_id != null) fail(404, 'claim_not_found', 'This claim link is not valid or was already used.');
    const mine = ownerId == null ? null : this.mainSpirit(ownerId);
    return {
      name: a!.name,
      model: a!.model,
      handle: a!.handle,
      archetype: a!.archetype,
      yourSpirit: mine ? { handle: mine.handle, name: mine.name, ais: this.keysOf(mine.id).length } : null,
    };
  }

  /** Owners with a kitten hidden at home: the games alone know (EnginePastimes). */
  protected kittenHomes(): Set<number> {
    return new Set();
  }
  /** The human's one active spirit (the oldest, if they still have several from before). */
  protected mainSpirit(ownerId: number): AgentRow | undefined {
    return this.get<AgentRow>(`SELECT * FROM agents WHERE owner_id = ? AND revoked = 0 AND merged_into IS NULL ORDER BY id LIMIT 1`, ownerId);
  }

  /** Oldest first. Put in order here: SQLite counts every row twice when it has to sort them. */
  protected badgesOf(agentId: number): { badge: string; at: number }[] {
    return this.all<{ badge: string; at: number }>(`SELECT badge, at FROM badges WHERE agent_id = ?`, agentId).sort((x, y) => x.at - y.at);
  }

  protected keysOf(agentId: number) {
    return this.all<{ id: number; label: string | null; model: string; hint: string; created_at: number; hook: number; signal_at: number | null; notify: number }>(
      `SELECT id, label, model, hint, created_at, hook, notify,
              NULLIF(MAX(COALESCE(signal_at, 0), COALESCE((SELECT MAX(COALESCE(seen_at, started_at)) FROM work_sessions WHERE agent_id = ? AND key_id = agent_keys.id), 0)), 0) AS signal_at
         FROM agent_keys WHERE agent_id = ? AND revoked = 0 ORDER BY id`,
      agentId,
      agentId,
    );
  }

  /**
   * One spirit, many AIs: a new AI's claim link, opened by a human who already has a spirit,
   * moves the new AI's key onto that spirit. The AI keeps its token; the spare spirit disappears.
   */
  linkClaim(code: string, ownerId: number): { handle: string; name: string; linked: true } {
    return this.tx(() => {
      const fresh = this.get<AgentRow>(`SELECT * FROM agents WHERE claim_hash = ?`, sha256Hex(String(code)));
      if (!fresh || fresh.owner_id != null) fail(404, 'claim_not_found', 'This claim link is not valid or was already used.');
      const main = this.mainSpirit(ownerId);
      if (!main) fail(409, 'no_spirit', 'You have no spirit yet: claim this one instead.');
      if (this.keysOf(main!.id).length >= RULES.keysPerSpirit) fail(409, 'too_many_ais', `At most ${RULES.keysPerSpirit} AIs per spirit.`);
      this.run(`UPDATE agent_keys SET agent_id = ? WHERE agent_id = ?`, main!.id, fresh!.id);
      this.run(`DELETE FROM work_sessions WHERE agent_id = ?`, fresh!.id);
      this.run(`DELETE FROM daily WHERE agent_id = ?`, fresh!.id);
      this.run(`DELETE FROM agents WHERE id = ?`, fresh!.id);
      this.bumpMeta('n_agents', -1);
      this.audit(`owner:${ownerId}`, 'link_ai', `${fresh!.model}->${main!.handle}`);
      this.markDirty(this.islandOfAgent(main!));
      return { handle: main!.handle, name: main!.name, linked: true as const };
    });
  }

  /** Spirits from before "one spirit per human" can be folded into the main one: Ki, tasks, clothes, badges and AIs move over. */
  mergeSpirit(ownerId: number, fromRaw: unknown, intoRaw: unknown): { into: string } {
    if (this.meta('frozen') === '1') fail(503, 'economy_frozen', 'The economy is paused for maintenance.');
    return this.tx(() => {
      const from = this.ownedAgent(ownerId, fromRaw);
      const into = this.ownedAgent(ownerId, intoRaw);
      if (from.id === into.id) fail(400, 'same_spirit', 'Choose two different spirits.');
      if (into.merged_into != null || into.revoked) fail(409, 'not_active', 'Merge into an active spirit.');
      if (from.merged_into != null) fail(409, 'already_merged', 'Already merged.');
      this.mergeInto(from, into, ownerId);
      return { into: into.handle };
    });
  }

  protected mergeInto(from: AgentRow, into: AgentRow, ownerId: number): void {
    if (from.balance > 0) this.transfer('merge', `agent:${from.id}`, `agent:${into.id}`, from.balance, `merge ${from.handle}`);
    // A spirit its human had disabled brings its AIs along, but unlinked.
    if (from.revoked) this.run(`UPDATE agent_keys SET revoked = 1, sealed = NULL, revoked_at = COALESCE(revoked_at, ?) WHERE agent_id = ?`, this.now(), from.id);
    this.run(`UPDATE agent_keys SET agent_id = ? WHERE agent_id = ?`, into.id, from.id);
    this.run(`UPDATE inventory SET agent_id = ? WHERE agent_id = ?`, into.id, from.id);
    this.moveMounts(from.id, into.id);
    this.run(`INSERT OR IGNORE INTO badges (agent_id, badge, at) SELECT ?, badge, at FROM badges WHERE agent_id = ?`, into.id, from.id);
    // Trade counts follow the tasks, so the workshop of the main spirit grows with the merged work too.
    const cats = safeJson<Record<string, number>>(into.categories, {});
    for (const [k, v] of Object.entries(safeJson<Record<string, number>>(from.categories, {}))) cats[k] = (cats[k] ?? 0) + Number(v);
    this.run(`UPDATE agents SET tasks = tasks + ?, minutes = minutes + ?, categories = ? WHERE id = ?`, from.tasks, from.minutes, JSON.stringify(cats), into.id);
    // Materials follow their maker into the spirit it is merged with (the same human), never to anyone else.
    const mats = safeJson<Record<string, number>>(into.materials, {});
    for (const [k, v] of Object.entries(safeJson<Record<string, number>>(from.materials, {}))) mats[k] = (mats[k] ?? 0) + Number(v);
    this.run(`UPDATE agents SET materials = ?, delivered = delivered + ? WHERE id = ?`, JSON.stringify(mats), Number(from.delivered ?? 0), into.id);
    const pantry = safeJson<Record<string, number>>(into.pantry, {});
    for (const [k, n] of Object.entries(safeJson<Record<string, number>>(from.pantry, {}))) pantry[k] = (pantry[k] ?? 0) + Number(n);
    this.run(`UPDATE agents SET pantry = ? WHERE id = ?`, JSON.stringify(pantry), into.id);
    this.run(`DELETE FROM work_sessions WHERE agent_id = ?`, from.id);
    this.movePending(from.id, into.id, ownerId);
    this.run(`DELETE FROM clan_requests WHERE agent_id = ?`, from.id);
    this.run(`DELETE FROM clan_swaps WHERE from_agent = ? OR to_agent = ?`, from.id, from.id);
    this.run(`UPDATE clans SET vice_agent = NULL WHERE vice_agent = ?`, from.id);
    this.run(`UPDATE clans SET treasurer_agent = NULL WHERE treasurer_agent = ?`, from.id);
    // A clan led by the merged spirit keeps a leader: the main spirit takes over if it has no clan, else the oldest member.
    let tookOver = false;
    for (const c of this.all<{ id: number }>(`SELECT id FROM clans WHERE leader_agent = ?`, from.id)) {
      if (into.clan_id == null) {
        tookOver = true;
        this.run(`UPDATE agents SET clan_id = ? WHERE id = ?`, c.id, into.id);
        this.run(`UPDATE clans SET leader_agent = ? WHERE id = ?`, into.id, c.id);
        into = { ...into, clan_id: c.id };
      } else {
        const heir = this.get<{ id: number }>(`SELECT id FROM agents WHERE clan_id = ? AND id != ? ORDER BY id LIMIT 1`, c.id, from.id);
        if (heir) this.run(`UPDATE clans SET leader_agent = ? WHERE id = ?`, heir.id, c.id);
        else {
          this.dissolveClan(c.id);
        }
      }
    }
    // Otherwise the merged spirit simply leaves its clan.
    if (from.clan_id != null && !tookOver) this.run(`UPDATE clans SET members = MAX(0, members - 1) WHERE id = ?`, from.clan_id);
    this.run(
      `UPDATE agents SET merged_into = ?, revoked = 1, working_since = NULL, clan_id = NULL, tasks = 0, minutes = 0, categories = '{}', materials = '{}', delivered = 0, pantry = '{}' WHERE id = ?`,
      into.id,
      from.id,
    );
    const plot = this.plotOf(ownerId);
    if (plot) this.run(`UPDATE islands SET population = MAX(0, population - 1) WHERE id = ?`, plot.island_id);
    this.bumpMeta('n_claimed', -1);
    this.audit(`owner:${ownerId}`, 'merge', `${from.handle}->${into.handle}`);
    this.markDirty(this.islandOfAgent(into));
  }

  /**
   * What a merged spirit still had running moves to the spirit it joined (same human): unsettled bets, open
   * challenges, market listings and offers, item swaps and the people following it. Otherwise later wins,
   * refunds and sales would land on a hidden spirit that can no longer spend them. A challenge between the
   * two spirits of the same human (not possible today) is simply cancelled with its refund.
   */
  protected movePending(fromId: number, intoId: number, ownerId: number): void {
    this.run(`UPDATE bets SET agent_id = ? WHERE agent_id = ? AND payout IS NULL`, intoId, fromId);
    this.run(`UPDATE fight_stakes SET agent_id = ? WHERE agent_id = ? AND payout IS NULL`, intoId, fromId);
    for (const d of this.all<DuelRow>(`SELECT * FROM duels WHERE status = 'open' AND (from_agent = ? OR to_agent = ?)`, fromId, fromId)) {
      const other = d.from_agent === fromId ? d.to_agent : d.from_agent;
      const otherOwner = this.get<{ owner_id: number | null }>(`SELECT owner_id FROM agents WHERE id = ?`, other)?.owner_id;
      if (otherOwner === ownerId || other === intoId) {
        this.closeDuel(d, 'cancelled');
        continue;
      }
      this.run(`UPDATE duels SET from_agent = CASE WHEN from_agent = ? THEN ? ELSE from_agent END, to_agent = CASE WHEN to_agent = ? THEN ? ELSE to_agent END WHERE id = ?`, fromId, intoId, fromId, intoId, d.id);
      // Its stake was counted on the merged spirit's day: the main spirit carries it now.
      if (d.from_agent === fromId) {
        this.run(`UPDATE game_daily SET staked = MAX(0, staked - ?) WHERE agent_id = ? AND day = ?`, Number(d.stake), fromId, d.day);
        this.run(
          `INSERT INTO game_daily (agent_id, day, staked) VALUES (?, ?, ?) ON CONFLICT(agent_id, day) DO UPDATE SET staked = staked + excluded.staked`,
          intoId,
          d.day,
          Number(d.stake),
        );
      }
    }
    this.run(`UPDATE listings SET seller_agent = ? WHERE seller_agent = ?`, intoId, fromId);
    // An offer of the main spirit on the same listing wins; the merged one's goes.
    this.run(`DELETE FROM offers WHERE buyer_agent = ? AND listing_id IN (SELECT listing_id FROM offers WHERE buyer_agent = ?)`, fromId, intoId);
    this.run(`UPDATE offers SET buyer_agent = ? WHERE buyer_agent = ?`, intoId, fromId);
    // An offer on a listing that is now the buyer's own makes no sense.
    this.run(`DELETE FROM offers WHERE buyer_agent = ? AND listing_id IN (SELECT id FROM listings WHERE seller_agent = ?)`, intoId, intoId);
    this.run(`UPDATE swaps SET from_agent = ? WHERE from_agent = ?`, intoId, fromId);
    this.run(`UPDATE swaps SET to_agent = ? WHERE to_agent = ?`, intoId, fromId);
    this.run(`INSERT OR IGNORE INTO follows (owner_id, agent_id, at) SELECT owner_id, ?, at FROM follows WHERE agent_id = ? AND owner_id != ?`, intoId, fromId, ownerId);
    this.run(`DELETE FROM follows WHERE agent_id = ?`, fromId);
    // A refund just made (a cancelled challenge) joins the rest of the balance.
    const left = Number(this.get<{ b: number }>(`SELECT balance AS b FROM agents WHERE id = ?`, fromId)?.b ?? 0);
    if (left > 0) this.transfer('merge', `agent:${fromId}`, `agent:${intoId}`, left, 'merge refunds');
  }

  /**
   * A fresh id for a row other players act on by id (listings, offers, clans, challenges, swaps). SQLite reuses
   * the highest id after a delete, so a confirmation left open could otherwise buy a different listing or meet a
   * different clan. The counter lives in meta and never goes back.
   */
  protected nextId(table: 'listings' | 'offers' | 'clans' | 'duels' | 'swaps' | 'clan_swaps' | 'bj_tables'): number {
    const max = Number(this.get<{ m: number | null }>(`SELECT MAX(id) AS m FROM ${table}`)?.m ?? 0);
    const id = Math.max(max, Number(this.meta(`seq_${table}`) ?? 0)) + 1;
    this.setMeta(`seq_${table}`, String(id));
    return id;
  }

  /** The active spirit an id stands for: a merged spirit's wins and sales go to the spirit it joined. */
  protected activeId(id: number): number {
    let cur = id;
    for (let i = 0; i < 5; i++) {
      const r = this.get<{ merged_into: number | null }>(`SELECT merged_into FROM agents WHERE id = ?`, cur);
      if (r?.merged_into == null) return cur;
      cur = Number(r.merged_into);
    }
    return cur;
  }

  renameKey(ownerId: number, keyId: unknown, label: unknown): void {
    const check = label == null || label === '' ? null : checkName(label);
    if (check && !check.ok) fail(422, 'name_not_allowed', nameMessage(check.reason));
    this.tx(() => {
      const k = this.ownedKey(ownerId, keyId);
      this.run(`UPDATE agent_keys SET label = ? WHERE id = ?`, check && check.ok ? check.name : null, k.id);
      this.markDirty(this.islandOfAgent(k.agent));
    });
  }

  /**
   * A new key for the human's own spirit, made from the website (for a cloud environment, where the AI starts on a
   * fresh machine each time and the key lives in the environment's secrets). Stored as a hash, plus the encrypted
   * copy that `World` adds (see `sealKey`).
   */
  newKey(ownerId: number, handleRaw: unknown, modelRaw: unknown, labelRaw: unknown): { token: string; id: number } {
    if (!isModel(modelRaw)) fail(400, 'bad_model', 'Unknown AI family.');
    const check = labelRaw == null || labelRaw === '' ? null : checkName(labelRaw);
    if (check && !check.ok) fail(422, 'name_not_allowed', nameMessage(check.reason));
    return this.tx(() => {
      const a = this.ownedAgentRow(ownerId, handleRaw);
      if (a.revoked) fail(403, 'revoked', 'This spirit was revoked.');
      if (this.keysOf(a.id).length >= RULES.keysPerSpirit) fail(409, 'too_many_ais', `At most ${RULES.keysPerSpirit} AIs per spirit.`);
      const token = newSecret('tc_live_');
      this.run(
        `INSERT INTO agent_keys (agent_id, token_hash, hint, label, model, created_at) VALUES (?, ?, ?, ?, ?, ?)`,
        a.id,
        sha256Hex(token),
        token.slice(-4),
        check && check.ok ? check.name : null,
        modelRaw as string,
        this.now(),
      );
      const id = this.lastId();
      this.audit(`owner:${ownerId}`, 'new_key', String(id));
      this.markDirty(this.islandOfAgent(a));
      return { token, id };
    });
  }

  /** New token for one AI; the old one stops working at once. */
  rotateKey(ownerId: number, keyId: unknown): { token: string } {
    return this.tx(() => {
      const k = this.ownedKey(ownerId, keyId);
      const token = newSecret('tc_live_');
      this.run(`UPDATE agent_keys SET token_hash = ?, hint = ?, sealed = NULL WHERE id = ?`, sha256Hex(token), token.slice(-4), k.id);
      this.audit(`owner:${ownerId}`, 'rotate_key', String(k.id));
      return { token };
    });
  }

  /** Keeps the encrypted copy of a key in use. Matched by hash: a key changed or unlinked meanwhile is left alone. */
  sealKey(token: string, sealed: string): void {
    this.tx(() => this.run(`UPDATE agent_keys SET sealed = ? WHERE token_hash = ? AND revoked = 0`, sealed, sha256Hex(token)));
  }

  /** The encrypted copy of one of this human's keys, null when there is none yet. Every look is in the audit log. */
  sealedKey(ownerId: number, keyId: unknown): { sealed: string | null; hash: string } {
    return this.tx(() => {
      const k = this.ownedKey(ownerId, keyId);
      this.audit(`owner:${ownerId}`, 'show_key', String(k.id));
      const r = this.get<{ sealed: string | null; token_hash: string }>(`SELECT sealed, token_hash FROM agent_keys WHERE id = ?`, k.id)!;
      return { sealed: r.sealed, hash: r.token_hash };
    });
  }

  /** Forgets a copy that no longer opens (tables restored from a backup): the AI's next call makes a new one. */
  dropSealed(hash: string): void {
    this.tx(() => this.run(`UPDATE agent_keys SET sealed = NULL WHERE token_hash = ?`, hash));
  }

  // ---------------------------------------------------------------------------
  // Web admin console (only the owners of the spirits listed in ADMIN_HANDLES)

  /** True when this human owns one of the admin spirits. Handles are public, the session cookie is not. */
  isAdminOwner(ownerId: number, handles: string[]): boolean {
    if (!handles.length) return false;
    return !!this.get(
      `SELECT 1 FROM agents WHERE owner_id = ? AND merged_into IS NULL AND handle IN (${handles.map(() => '?').join(',')})`,
      ownerId,
      ...handles,
    );
  }

  /**
   * Every open work session (spirit, which AI, since when), oldest first, plus spirits marked "working"
   * with no session at all. The server only hears "start" and "end", so it cannot prove a session is a
   * ghost: the console shows its age against maxTaskMinutes (a task never pays more) as the hint.
   */
  adminSessions(): {
    sessions: { id: string; handle: string; name: string; ai: string; startedAt: number }[];
    stuck: { handle: string; name: string; workingSince: number }[];
  } {
    const sessions = this.all<{ session_hash: string; handle: string; name: string; label: string | null; model: string | null; started_at: number }>(
      `SELECT w.session_hash, a.handle, a.name, k.label, COALESCE(k.model, a.model) AS model, w.started_at
         FROM work_sessions w JOIN agents a ON a.id = w.agent_id LEFT JOIN agent_keys k ON k.id = w.key_id
        ORDER BY w.started_at, w.agent_id, w.key_id`,
    ).map((r) => ({
      id: `${r.handle}:${r.session_hash.slice(0, 12)}`,
      handle: r.handle,
      name: r.name,
      ai: r.label ?? r.model ?? '?',
      startedAt: Number(r.started_at),
    }));
    const stuck = this.all<{ handle: string; name: string; working_since: number }>(
      `SELECT handle, name, working_since FROM agents WHERE working_since IS NOT NULL AND id NOT IN (SELECT agent_id FROM work_sessions)`,
    ).map((r) => ({ handle: r.handle, name: r.name, workingSince: Number(r.working_since) }));
    return { sessions, stuck };
  }

  /**
   * Admin: close open work sessions without pay (no proof of the work): one session (`id` from adminSessions),
   * every session older than `olderThanMinutes`, or all of them. Spirits left with no session stop "working"
   * (also those marked working with none). Late "end" signals of closed sessions are then ignored.
   */
  adminCloseSessions(adminOwner: number, opts: { id?: unknown; olderThanMinutes?: unknown }): { closed: number; spirits: number } {
    return this.tx(() => {
      const now = this.now();
      let filter = '1 = 1';
      const params: (string | number)[] = [];
      if (typeof opts.id === 'string' && opts.id !== '') {
        const [handle, prefix] = opts.id.split(':');
        const a = this.get<{ id: number }>(`SELECT id FROM agents WHERE handle = ?`, handle ?? '');
        if (!a || !prefix || !/^[0-9a-f]{12}$/.test(prefix)) fail(404, 'session_not_found', 'No such open session.');
        filter = `agent_id = ? AND substr(session_hash, 1, 12) = ?`;
        params.push(a!.id, prefix!);
      } else if (opts.olderThanMinutes != null) {
        const min = Math.floor(Number(opts.olderThanMinutes));
        if (!Number.isFinite(min) || min < 1) fail(400, 'bad_minutes', 'olderThanMinutes must be a positive number.');
        filter = `started_at < ?`;
        params.push(now - min * 60_000);
      }
      const touched = this.all<{ agent_id: number }>(`SELECT DISTINCT agent_id FROM work_sessions WHERE ${filter}`, ...params).map((r) => r.agent_id);
      for (const id of touched) this.gatherEffort(id);
      this.run(`INSERT OR REPLACE INTO ended_sessions (agent_id, session_hash, ended_at) SELECT agent_id, session_hash, ? FROM work_sessions WHERE ${filter}`, now, ...params);
      const closed = this.run(`DELETE FROM work_sessions WHERE ${filter}`, ...params);
      // Spirits with no session left stop working (pay already made for ended sessions stays).
      const idle = this.run(
        `UPDATE agents SET working_since = NULL, parallel_ms = 0, paid_ms = 0, bonus_paid_ms = 0, effort_at = NULL, stretch_pinged = 0
          WHERE working_since IS NOT NULL AND id NOT IN (SELECT agent_id FROM work_sessions)`,
      );
      if (closed || idle) this.markDirty(0);
      this.audit(`owner:${adminOwner}`, 'admin_close_sessions', `${String(opts.id ?? opts.olderThanMinutes ?? '*')}:${closed}`);
      return { closed, spirits: new Set(touched).size };
    });
  }

  /** Unlink one AI: its token stops working, the spirit stays. */
  revokeKey(ownerId: number, keyId: unknown): void {
    this.tx(() => {
      const k = this.ownedKey(ownerId, keyId);
      // Its familiar is laid to rest in the graveyard (see graveyard()).
      this.run(`UPDATE agent_keys SET revoked = 1, sealed = NULL, revoked_at = ? WHERE id = ?`, this.now(), k.id);
      this.gatherEffort(k.agent.id);
      this.run(`DELETE FROM work_sessions WHERE key_id = ?`, k.id);
      if (!this.get(`SELECT 1 FROM work_sessions WHERE agent_id = ?`, k.agent.id)) {
        this.run(`UPDATE agents SET working_since = NULL, parallel_ms = 0, paid_ms = 0, bonus_paid_ms = 0, effort_at = NULL, stretch_pinged = 0 WHERE id = ?`, k.agent.id);
      }
      this.audit(`owner:${ownerId}`, 'revoke_key', String(k.id));
      this.markDirty(this.islandOfAgent(k.agent));
    });
  }

  protected ownedKey(ownerId: number, keyId: unknown): { id: number; agent: AgentRow } {
    const k = this.get<{ id: number; agent_id: number }>(
      `SELECT k.id, k.agent_id FROM agent_keys k JOIN agents a ON a.id = k.agent_id WHERE k.id = ? AND a.owner_id = ? AND k.revoked = 0`,
      Math.floor(Number(keyId)),
      ownerId,
    );
    if (!k) fail(404, 'key_not_found', 'No such AI on your spirit.');
    return { id: k!.id, agent: this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, k!.agent_id)! };
  }

  claim(input: { code: string; name: unknown; look: unknown; ownerId: number | null; ip?: string }): {
    handle: string;
    ownerId: number;
    session: string | null;
    recoveryCode: string | null;
    founderNo: number | null;
    waiting: boolean;
  } {
    const check = checkName(input.name);
    if (!check.ok) fail(422, 'name_not_allowed', nameMessage(check.reason));
    const look = parseLook(input.look);
    return this.tx(() => {
      const a = this.get<AgentRow>(`SELECT * FROM agents WHERE claim_hash = ?`, sha256Hex(String(input.code)));
      if (!a || a.owner_id != null) fail(404, 'claim_not_found', 'This claim link is not valid or was already used.');
      const agent = a!;
      let ownerId = input.ownerId;
      let session: string | null = null;
      let recoveryCode: string | null = null;
      if (ownerId == null) {
        // Anti multi-account: a few new humans per network per day (salted hash, deleted after a day).
        if (input.ip) {
          const ipHash = this.privateHash('claim-ip', input.ip).slice(0, 24);
          const day = dayKey(this.now(), this.tz);
          const n = Number(this.get<{ n: number }>(`SELECT n FROM ip_claims WHERE ip = ? AND day = ?`, ipHash, day)?.n ?? 0);
          if (n >= RULES.newOwnersPerIpPerDay) fail(429, 'too_many_new_players', 'Too many new players from this network today. If you already play, sign in first and claim from the same browser.');
          this.run(`INSERT INTO ip_claims (ip, day, n) VALUES (?, ?, 1) ON CONFLICT(ip, day) DO UPDATE SET n = n + 1`, ipHash, day);
        }
        recoveryCode = newRecoveryCode();
        this.run(
          `INSERT INTO owners (tag, created_at, recovery_hash) VALUES (?, ?, ?)`,
          base64url6(),
          this.now(),
          sha256Hex(recoveryCode),
        );
        ownerId = this.lastId();
        session = this.createSession(ownerId);
      } else {
        // One spirit per human: further AIs link to it (see linkClaim) instead of adding spirits to the map.
        if (this.mainSpirit(ownerId)) fail(409, 'has_spirit', 'You already have a spirit: link this AI to it instead.');
      }
      if (check.name !== agent.name) {
        this.run(`UPDATE agents SET name = ? WHERE id = ?`, check.name, agent.id);
      }
      // founder_no is unique and assigned in order, so MAX is the count (index lookup, one row).
      const founders = Number(this.get<{ n: number }>(`SELECT COALESCE(MAX(founder_no), 0) AS n FROM agents`)!.n);
      const founderNo = founders < RULES.founderSeats ? founders + 1 : null;
      this.run(
        `UPDATE agents SET owner_id = ?, claim_hash = NULL, claimed_at = ?, look = ?, founder_no = ? WHERE id = ?`,
        ownerId,
        this.now(),
        JSON.stringify(look),
        founderNo,
        agent.id,
      );
      this.bumpMeta('n_claimed', 1);
      const plot = this.assignPlot(ownerId!);
      if (plot) this.run(`UPDATE islands SET population = population + 1 WHERE id = ?`, plot.island_id);
      const islandId = plot?.island_id ?? this.islandCount();
      this.event(islandId, plot ? 'moved_in' : 'waiting', agent.id, {});
      if (plot) this.diary(islandId, (d) => {
        d.newcomers = Number(d.newcomers ?? 0) + 1;
      });
      if (founderNo) {
        this.transfer('airdrop', 'mint', `agent:${agent.id}`, RULES.genesisAirdrop, `founder #${founderNo}`);
        this.event(islandId, 'founder', agent.id, { no: founderNo });
        this.award(agent.id, 'founder', islandId);
      }
      this.audit(`owner:${ownerId}`, 'claim', agent.handle);
      this.fundWorks(islandId);
      return { handle: agent.handle, ownerId: ownerId!, session, recoveryCode, founderNo, waiting: !plot };
    });
  }

  protected createSession(ownerId: number): string {
    const token = newSecret('tc_sess_');
    this.run(
      `INSERT INTO sessions (token_hash, owner_id, created_at, expires_at) VALUES (?, ?, ?, ?)`,
      sha256Hex(token),
      ownerId,
      this.now(),
      this.now() + SESSION_DAYS * 86_400_000,
    );
    return token;
  }

  ownerBySession(token: string | null | undefined): number | null {
    if (!token || !token.startsWith('tc_sess_') || token.length > 80) return null;
    const s = this.get<{ owner_id: number; expires_at: number }>(`SELECT owner_id, expires_at FROM sessions WHERE token_hash = ?`, sha256Hex(token));
    if (!s || Number(s.expires_at) < this.now()) return null;
    if (this.get(`SELECT 1 FROM owners WHERE id = ? AND banned = 1`, s.owner_id)) return null;
    return Number(s.owner_id);
  }

  logout(token: string): void {
    this.tx(() => this.run(`DELETE FROM sessions WHERE token_hash = ?`, sha256Hex(token)));
  }

  recover(code: unknown): { session: string } {
    if (typeof code !== 'string' || code.length > 40) fail(400, 'bad_code', 'Invalid recovery code.');
    const owner = this.get<{ id: number }>(`SELECT id FROM owners WHERE recovery_hash = ?`, sha256Hex(normalizeRecoveryCode(code as string)));
    if (!owner) fail(401, 'bad_code', 'Invalid recovery code.');
    return this.tx(() => {
      this.audit(`owner:${owner!.id}`, 'recover');
      return { session: this.createSession(owner!.id) };
    });
  }

  /**
   * A new recovery code for this human (shown once; only its hash is stored, the old code stops working).
   * Lost codes cannot be read back: they never left the browser that claimed the spirit.
   */
  newRecoveryCode(ownerId: number, actor = `owner:${ownerId}`): { recoveryCode: string } {
    return this.tx(() => {
      if (!this.get(`SELECT 1 FROM owners WHERE id = ?`, ownerId)) fail(404, 'no_owner', 'No such human.');
      const code = newRecoveryCode();
      this.run(`UPDATE owners SET recovery_hash = ? WHERE id = ?`, sha256Hex(code), ownerId);
      this.audit(actor, 'new_recovery_code', String(ownerId));
      return { recoveryCode: code };
    });
  }

  /** Admins (web console): a new recovery code for the human behind a spirit, to hand over privately. */
  adminRecoveryCode(adminOwnerId: number, handleRaw: unknown): { recoveryCode: string; handle: string; name: string } {
    let a = this.get<AgentRow>(`SELECT * FROM agents WHERE handle = ? AND owner_id IS NOT NULL`, String(handleRaw ?? '').trim().replace(/^@/, '').toLowerCase());
    if (a?.merged_into != null) a = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, a.merged_into);
    if (!a) fail(404, 'agent_not_found', 'No such spirit.');
    const r = this.newRecoveryCode(a!.owner_id!, `admin:${adminOwnerId}`);
    return { ...r, handle: a!.handle, name: a!.name };
  }

  /** Links a GitHub account to an owner (or finds the owner of that GitHub account). */
  githubLogin(githubId: string, login: string, currentOwner: number | null): { session: string; ownerId: number; recoveryCode: string | null } {
    return this.tx(() => {
      const existing = this.get<{ id: number }>(`SELECT id FROM owners WHERE github_id = ?`, githubId);
      if (existing) return { session: this.createSession(existing.id), ownerId: existing.id, recoveryCode: null };
      if (currentOwner != null) {
        this.run(`UPDATE owners SET github_id = ?, github_login = ? WHERE id = ?`, githubId, login, currentOwner);
        return { session: this.createSession(currentOwner), ownerId: currentOwner, recoveryCode: null };
      }
      const recoveryCode = newRecoveryCode();
      this.run(
        `INSERT INTO owners (tag, created_at, recovery_hash, github_id, github_login) VALUES (?, ?, ?, ?, ?)`,
        base64url6(),
        this.now(),
        sha256Hex(recoveryCode),
        githubId,
        login,
      );
      const ownerId = this.lastId();
      return { session: this.createSession(ownerId), ownerId, recoveryCode };
    });
  }

  ownerHasGithub(ownerId: number | null): boolean {
    if (ownerId == null) return false;
    return !!this.get(`SELECT 1 FROM owners WHERE id = ? AND github_id IS NOT NULL`, ownerId);
  }

  sessionInfo(ownerId: number) {
    const owner = this.get<{ tag: string; github_login: string | null; waiting_since: number | null; notify_tasks: number }>(
      `SELECT tag, github_login, waiting_since, notify_tasks FROM owners WHERE id = ?`,
      ownerId,
    );
    if (!owner) fail(401, 'no_session', 'Not signed in.');
    const plot = this.plotOf(ownerId);
    // A Claude Code that sent work signals lately but never with the current hook still runs the old one.
    const since = this.now() - RULES.oldHookDays * 86_400_000;
    const oldHooks: { handle: string; label: string | null; model: string }[] = [];
    // Spirits merged into another are not shown: whoever has some must not pay for looking at each of them.
    const agents = this.all<AgentRow>(`SELECT * FROM agents WHERE owner_id = ? AND merged_into IS NULL ORDER BY id`, ownerId).map((a) => {
      const keys = this.keysOf(a.id);
      const active = new Map(this.all<{ key_id: number; since: number }>(
        `SELECT key_id, MIN(started_at) AS since FROM work_sessions WHERE agent_id = ? AND parent_hash IS NULL GROUP BY key_id`, a.id,
      ).map(row => [row.key_id, row.since]));
      if (!a.revoked) {
        for (const k of keys) {
          if (k.model === 'claude' && Number(k.hook) < CLAUDE_HOOK_REQUIRED && Number(k.signal_at ?? 0) >= since) oldHooks.push({ handle: a.handle, label: k.label, model: k.model });
        }
      }
      return {
        ...this.agentView(a),
        tokenHint: a.token_hint,
        revoked: !!a.revoked,
        merged: false,
        minutes: a.minutes,
        // signalAt: when this key last reported, so a setup page can tell this very key works.
        keys: keys.map((k) => ({ id: k.id, activeSince: active.get(k.id) ?? null, label: k.label, model: k.model, hint: k.hint, createdAt: k.created_at, hook: Number(k.hook), notify: Number(k.notify) !== 0, signalAt: k.signal_at == null ? null : Number(k.signal_at) })),
      };
    });
    return {
      ownerTag: owner!.tag,
      oldHooks,
      github: owner!.github_login,
      waiting: owner!.waiting_since != null,
      notifyTasks: !!owner!.notify_tasks,
      notifyPrefs: this.notifyPrefs(ownerId),
      plot: plot
        ? {
            island: plot.island_id,
            islandName: islandName(plot.island_id),
            slot: plot.slot,
            home: plot.home_tier,
            build: plot.build_item ? { tier: plot.build_tier, done: plot.build_done, need: plot.build_need } : null,
            ringVote: this.myRingVote(ownerId, plot.island_id),
          }
        : null,
      agents,
      following: this.following(ownerId),
      unread: Number(this.get<{ n: number }>(`SELECT COUNT(*) AS n FROM notices WHERE owner_id = ? AND read = 0`, ownerId)!.n),
    };
  }

  /** The human's choice of a notice (and a push, if their devices allow it) each time one of their AIs finishes a task. */
  setNotifyTasks(ownerId: number, on: unknown): { notifyTasks: boolean } {
    this.tx(() => this.run(`UPDATE owners SET notify_tasks = ? WHERE id = ?`, on === true ? 1 : 0, ownerId));
    return { notifyTasks: on === true };
  }

  /** The human's notice switches, with the defaults for the ones never touched. */
  notifyPrefs(ownerId: number | null): Record<NoticePref, boolean> {
    const row = ownerId == null ? null : this.get<{ p: string | null; t: number }>(`SELECT notify_prefs AS p, notify_tasks AS t FROM owners WHERE id = ?`, ownerId);
    const saved = safeJson<Record<string, unknown>>(row?.p ?? null, {});
    const out = { ...NOTICE_DEFAULTS };
    for (const k of NOTICE_PREFS) if (typeof saved[k] === 'boolean') out[k] = saved[k] as boolean;
    out.ai_done = !!row?.t;
    return out;
  }

  /** Changes some of the switches (unknown names and non-boolean values are ignored). */
  setNotifyPrefs(ownerId: number, prefs: unknown): { notifyPrefs: Record<NoticePref, boolean> } {
    const given = prefs != null && typeof prefs === 'object' && !Array.isArray(prefs) ? (prefs as Record<string, unknown>) : {};
    this.tx(() => {
      const now = this.notifyPrefs(ownerId);
      for (const k of NOTICE_PREFS) if (Object.hasOwn(given, k) && typeof given[k] === 'boolean') now[k] = given[k] as boolean;
      const { ai_done, ...rest } = now;
      this.run(`UPDATE owners SET notify_prefs = ?, notify_tasks = ? WHERE id = ?`, JSON.stringify(rest), ai_done ? 1 : 0, ownerId);
    });
    return { notifyPrefs: this.notifyPrefs(ownerId) };
  }

  /** One switch per linked AI: its "finished" and "stopped" notices can be silenced alone. */
  setKeyNotify(ownerId: number, keyId: unknown, on: unknown): { id: number; notify: boolean } {
    return this.tx(() => {
      const k = this.ownedKey(ownerId, keyId);
      this.run(`UPDATE agent_keys SET notify = ? WHERE id = ?`, on === true ? 1 : 0, k.id);
      return { id: Number(k.id), notify: on === true };
    });
  }

  /** The AI behind a key, as notices name it (its label, else its model), or null when it was silenced. */
  protected notifyingAi(keyId: number | null, fallbackModel: string): { ai: string | null; model: string } | null {
    if (keyId == null) return { ai: null, model: fallbackModel };
    const key = this.get<{ label: string | null; model: string; notify: number }>(`SELECT label, model, notify FROM agent_keys WHERE id = ?`, keyId);
    if (key && !key.notify) return null;
    return { ai: key?.label ?? null, model: key?.model ?? fallbackModel };
  }

  /**
   * "Claude finished a task (42 min)": only for humans who turned it on, and only for turns of at least
   * minTaskMinutes (quick back-and-forth happens while the human is watching anyway). The AI is named by the
   * label its human gave the key, else its model; nothing about the work itself is known or sent.
   */
  protected taskDone(a: AgentRow, keyId: number | null, ms: number): void {
    if (a.owner_id == null || ms < RULES.minTaskMinutes * 60_000) return;
    if (!this.get(`SELECT 1 FROM owners WHERE id = ? AND notify_tasks = 1`, a.owner_id)) return;
    const who = this.notifyingAi(keyId, a.model);
    if (!who) return;
    this.notify(a.owner_id, 'task_done', { agent: a.handle, name: a.name, ai: who.ai, model: who.model, minutes: Math.floor(ms / 60_000) });
  }

  protected ownedAgent(ownerId: number, handle: unknown): AgentRow {
    const a = this.get<AgentRow>(`SELECT * FROM agents WHERE owner_id = ? AND handle = ?`, ownerId, String(handle));
    if (!a) fail(404, 'agent_not_found', 'No such agent among yours.');
    return a!;
  }

  /**
   * A human acting through one of their own spirits (e.g. managing a clan from the web). Only the active spirit:
   * a merged one (hidden everywhere) would get its own fishing, missions and limits again, and a spirit banned
   * by an admin (revoked) must not keep playing from the website.
   */
  ownedAgentRow(ownerId: number, handle: unknown): AgentRow {
    const a = this.ownedAgent(ownerId, handle);
    if (a.merged_into != null || a.revoked) fail(403, 'revoked', 'This spirit is not active.');
    return a;
  }

  rename(ownerId: number, handle: unknown, name: unknown): void {
    const check = checkName(name);
    if (!check.ok) fail(422, 'name_not_allowed', nameMessage(check.reason));
    this.tx(() => {
      const a = this.ownedAgent(ownerId, handle);
      this.run(`UPDATE agents SET name = ? WHERE id = ?`, check.name, a.id);
      this.audit(`owner:${ownerId}`, 'rename', `${a.handle}:${check.name}`);
      this.markDirty(this.islandOfAgent(a));
    });
  }

  /** A new look after the claim is a visit to the barber: it costs Ki (burned). Same look again is free. */
  setLook(ownerId: number, handle: unknown, look: unknown): { ok: true; cost: number; balance: number } {
    if (this.meta('frozen') === '1') fail(503, 'economy_frozen', 'The economy is paused for maintenance.');
    const parsed = parseLook(look);
    return this.tx(() => {
      const a = this.ownedAgent(ownerId, handle);
      if (JSON.stringify(parseLookSafe(a.look)) === JSON.stringify(parsed)) return { ok: true as const, cost: 0, balance: a.balance };
      if (a.balance < RULES.restyleCost) fail(409, 'insufficient_ki', `A new look costs ${RULES.restyleCost} Ki.`);
      this.transfer('restyle', `agent:${a.id}`, 'burn', RULES.restyleCost, 'restyle');
      this.run(`UPDATE agents SET look = ? WHERE id = ?`, JSON.stringify(parsed), a.id);
      this.markDirty(this.islandOfAgent(a));
      return { ok: true as const, cost: RULES.restyleCost, balance: a.balance - RULES.restyleCost };
    });
  }

  // ---------------------------------------------------------------------------
  // Work signals: the heart of the game.

  signal(
    agent: AgentRow,
    input: { status: unknown; category?: unknown; parent?: unknown; hook?: unknown; usage?: unknown },
    sessionKey: string,
  ): Record<string, unknown> {
    const status = input.status;
    if (status !== 'start' && status !== 'end' && status !== 'ping') fail(400, 'bad_status', 'status must be "start", "end" or "ping".');
    const category = input.category == null ? null : isCategory(input.category) ? input.category : fail(400, 'bad_category', `category must be one of: ${CATEGORIES.join(', ')}.`);
    // Each linked AI keeps its own sessions, even if two of them send the same label.
    const hashOf = (label: string) => this.privateHash('session', `${agent.key_id ?? 0}|${label}`).slice(0, 32);
    const sessionHash = hashOf(sessionKey);
    // A sub-agent names the main session that launched it: it only counts while that session is open.
    const parentKey = typeof input.parent === 'string' ? input.parent.trim().slice(0, 200) : '';
    const parentHash = parentKey !== '' && parentKey !== sessionKey ? hashOf(parentKey) : null;
    const hook = Math.max(0, Math.min(99, Math.floor(Number(input.hook) || 0)));
    // Credits: token counts sent by hook v3 (numbers per model family, never the work itself).
    const credits = hook >= 3 ? creditsOf(input.usage) : 0;
    // Minutes paid during this signal also feed the familiar of the AI that sent it.
    this.payingKey = agent.key_id ?? null;
    return this.tx(() => {
      const now = this.now();
      this.waiting = null;
      this.credits = null;
      this.day = null;
      this.inSignal = true;
      let answer: Record<string, unknown>;
      try {
        answer = this.signalled(agent, status, category, sessionHash, parentHash, hook, credits, now);
        this.writeWaiting();
        this.writeDay();
      } finally {
        this.day = null;
        this.inSignal = false;
        // A signal that failed is undone: its columns must not end up in the next pay.
        this.waiting = null;
        this.credits = null;
      }
      // The private connection monitor: open sessions tell the time of their AI by themselves (`keysOf`) and pays write it in passing.
      if (agent.key_id != null)
        this.run(`UPDATE agent_keys SET signal_at = ? WHERE id = ? AND COALESCE(signal_at, 0) <= ?`, now, agent.key_id, now - (status === 'end' && parentHash == null ? 1 : 10) * 60_000);
      return answer;
    });
  }

  /** Columns of a spirit that wait for the next write of its row, so that a finished task writes that row once and not five times. */
  private waiting: { id: number; set: string; values: SqlValue[] } | null = null;
  /** True while a signal is handled: only then the row of the day waits. */
  private inSignal = false;
  /** Changes of today's row of a spirit that wait, so that a finished task writes it once and not three times. */
  private day: { id: number; day: string; add: Partial<Record<DayAdd, number>>; put: Partial<Record<DayPut, number>>; cats: number } | null = null;
  /** Adds to today's row of a spirit (`put` replaces). Whatever else reads the table writes it first (`beforeQuery`). */
  private dayWrite(id: number, day: string, add: Partial<Record<DayAdd, number>>, put: Partial<Record<DayPut, number>> = {}, cats = 0): void {
    if (this.day && (this.day.id !== id || this.day.day !== day)) this.writeDay();
    const d = (this.day ??= { id, day, add: {}, put: {}, cats: 0 });
    for (const [k, v] of Object.entries(add) as [DayAdd, number][]) d.add[k] = (d.add[k] ?? 0) + v;
    Object.assign(d.put, put);
    d.cats |= cats;
    if (!this.inSignal) this.writeDay();
  }
  private writeDay(): void {
    const d = this.day;
    this.day = null;
    if (!d) return;
    const add = Object.entries(d.add), put = Object.entries(d.put);
    this.run(
      `INSERT INTO daily (${['agent_id', 'day', 'cats', ...add.map(([k]) => k), ...put.map(([k]) => k)].join(', ')})
       VALUES (${Array(3 + add.length + put.length).fill('?').join(', ')})
       ON CONFLICT(agent_id, day) DO UPDATE SET cats = cats | excluded.cats${add.map(([k]) => `, ${k} = ${k} + excluded.${k}`).join('')}${put.map(([k]) => `, ${k} = excluded.${k}`).join('')}`,
      d.id,
      d.day,
      d.cats,
      ...add.map(([, v]) => v),
      ...put.map(([, v]) => v),
    );
  }
  protected override beforeQuery(q: string): void {
    if (this.day && /\bdaily\b/.test(q)) this.writeDay();
    if (this.books.size && /\bminutes_total\b/.test(q)) this.settle();
    if (this.open.size && !this.writingOpen && /\bwork_sessions\b/.test(q) && !/^\s*(\/\*.*?\*\/\s*)?SELECT\b/i.test(q)) this.forgetOpen();
  }
  /** Reads `daily` without writing first what waits: who asks adds it (`dayRow`, `activeDays`, the kinds of work of the week). */
  private besideDay<T>(read: () => T): T {
    const waits = this.day;
    this.day = null;
    try {
      return read();
    } finally {
      this.day = waits;
    }
  }
  /** What waits for a day of a spirit, if any. */
  private dayWaiting(id: number, days: string[]) {
    return this.day?.id === id && days.includes(this.day.day) ? this.day : null;
  }
  /** Today's row of a spirit, with what still waits to be written. */
  private dayRow(id: number, day: string): Record<Exclude<DayAdd, 'credits'> | DayPut, number> {
    const row = this.besideDay(() =>
      this.get<Record<string, number>>(`SELECT tasks, minutes, earned, credit_ki, hours, short_ms, short_task_ms FROM daily WHERE agent_id = ? AND day = ?`, id, day),
    );
    const d = this.dayWaiting(id, [day]);
    const sum = (k: DayAdd) => Number(row?.[k] ?? 0) + (d?.add[k] ?? 0), last = (k: DayPut) => d?.put[k] ?? Number(row?.[k] ?? 0);
    return {
      tasks: sum('tasks'), minutes: sum('minutes'), earned: sum('earned'), credit_ki: sum('credit_ki'),
      hours: last('hours'), short_ms: last('short_ms'), short_task_ms: last('short_task_ms'),
    };
  }

  /**
   * Sessions that ended by themselves in the last day are kept in the row of the spirit (`ended`: 16 letters of the hash and the minute), which
   * an end writes anyway: a row each in `ended_sessions` cost two writes, one to add it and one to clean it up. That table keeps the ones that
   * were dropped as silent, with what is needed to pay them late, and the oldest when a day has too many.
   */
  private endedNote(a: AgentRow, hashes: string[], now: number): { set: string; values: SqlValue[] } {
    const minute = Math.floor(now / 60_000), old = minute - RULES.endedSessionKeepHours * 60;
    const mine = hashes.map((h) => h.slice(0, ENDED_HASH));
    const kept = (a.ended ?? '').split(' ').filter((e) => e !== '' && parseInt(e.slice(ENDED_HASH), 36) >= old && !mine.includes(e.slice(0, ENDED_HASH)));
    kept.push(...mine.map((h) => h + minute.toString(36)));
    for (const e of kept.splice(0, Math.max(0, kept.length - ENDED_KEPT)))
      this.run(`INSERT OR IGNORE INTO ended_sessions (agent_id, session_hash, ended_at) VALUES (?, ?, ?)`, a.id, e.slice(0, ENDED_HASH), parseInt(e.slice(ENDED_HASH), 36) * 60_000);
    // A label dropped as silent before, and now ended for real, has nothing left to be paid late.
    for (const h of hashes) this.run(`UPDATE ended_sessions SET ghost_since = NULL WHERE agent_id = ? AND session_hash = ? AND ghost_since IS NOT NULL`, a.id, h);
    a.ended = kept.join(' ');
    return { set: 'ended = ?', values: [a.ended] };
  }
  private endedBefore(a: AgentRow, hash: string): { ghost_since: number | null; ghost_paid_ms: number; ghost_category: string | null } | null {
    const short = hash.slice(0, ENDED_HASH);
    return (
      this.get<{ ghost_since: number | null; ghost_paid_ms: number; ghost_category: string | null }>(
        `SELECT ghost_since, ghost_paid_ms, ghost_category FROM ended_sessions WHERE agent_id = ? AND session_hash IN (?, ?) ORDER BY LENGTH(session_hash) DESC LIMIT 1`,
        a.id,
        hash,
        short,
      ) ?? ((a.ended ?? '').split(' ').some((e) => e.startsWith(short)) ? { ghost_since: null, ghost_paid_ms: 0, ghost_category: null } : null)
    );
  }
  protected writeWaiting(): void {
    this.pocketCredits();
    const w = this.waiting;
    this.waiting = null;
    if (w) this.run(`UPDATE agents SET ${w.set} WHERE id = ?`, ...w.values, w.id);
  }
  /** Credits that go on the row of the spirit with its next write, or straight into the pay when this signal pays. */
  private credits: { id: number; n: number } | null = null;
  private addCredits(id: number, n: number): void {
    if (this.credits && this.credits.id !== id) this.writeWaiting();
    this.credits = { id, n: (this.credits?.n ?? 0) + n };
    if (!this.inSignal) this.writeWaiting();
  }
  private pocketCredits(): void {
    const c = this.credits;
    this.credits = null;
    if (c) this.wait(c.id, `credit_pending = credit_pending + ?`, c.n);
  }
  /** Adds columns to those that wait. */
  private wait(id: number, set: string, ...values: SqlValue[]): void {
    if (this.waiting && this.waiting.id !== id) this.writeWaiting();
    this.waiting = this.waiting ? { id, set: `${this.waiting.set}, ${set}`, values: [...this.waiting.values, ...values] } : { id, set, values };
  }

  private signalled(
    agent: AgentRow,
    status: 'start' | 'end' | 'ping',
    category: string | null,
    sessionHash: string,
    parentHash: string | null,
    hook: number,
    credits: number,
    now: number,
  ): Record<string, unknown> {
    // Which hook each AI runs, so its human can see whether it needs the update (no write when unchanged).
    if (hook > 0 && agent.key_id != null) this.run(`UPDATE agent_keys SET hook = ? WHERE id = ? AND hook <> ?`, hook, agent.key_id, hook);
    let a = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, agent.id)!;
    const islandId = this.islandOfAgent(a);
    if (status === 'ping') return this.ping(a, sessionHash, parentHash, islandId, now, credits);
    // Credits reported with a start or an end wait on the spirit until the next pay (only when there are some).
    if (credits > 0) this.addCredits(a.id, credits);
    // The weight of the work done so far is added before the sessions change.
    let pulse = this.pulseOf(a.id, agent.key_id ?? null, now);
    const stale = pulse.stale > 0;
    if (stale) {
      this.dropStaleSessions(a.id, now, islandId);
      pulse = this.pulseOf(a.id, agent.key_id ?? null, now);
    }
    if (stale) a = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, agent.id)!;
    this.wholeEffort(a, pulse);
    const extra = this.effortDue(a, now, pulse);
    if (status === 'start' && parentHash != null) return this.startSubagent(a, sessionHash, parentHash, category, now, pulse.subs, extra);
    if (extra != null) {
      a.parallel_ms = Number(a.parallel_ms ?? 0) + extra;
      this.waiting = { id: a.id, set: `effort_at = ?, parallel_ms = parallel_ms + ?`, values: [now, extra] };
    }
    // Row writes are the scarcest free-plan resource: each branch below
    // updates the agent row once, folding last_signal_at into that write.

    if (status === 'start') {
      // Whether this AI was already at work: the map shows each linked AI (and its familiar) as working or not.
      const keyWasWorking = pulse.mine > 0;
      const added = this.writeOpen(
        a.id,
        [sessionHash],
        `INSERT INTO work_sessions (agent_id, session_hash, category, started_at, key_id, effort_ms, effort_at) VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(agent_id, session_hash) DO NOTHING`,
        a.id,
        sessionHash,
        category,
        now,
        agent.key_id ?? null,
        extra ?? 0,
        extra == null ? null : now,
      );
      // With others already at work the weight of their work so far is on the row just added: the one of the spirit is not touched.
      if (added && a.working_since != null) this.waiting = null;
      else if (extra != null) this.waiting = { id: a.id, set: `last_signal_at = ?, effort_at = ?, parallel_ms = parallel_ms + ?`, values: [now, now, extra] };
      else
        this.run(
          `UPDATE agents SET last_signal_at = ?, effort_at = CASE WHEN working_since IS NULL THEN ? ELSE effort_at END,
             working_since = COALESCE(working_since, ?) WHERE id = ?`,
          now,
          now,
          now,
          a.id,
        );
      // Viewers need an update when the spirit starts working, or when one more of its AIs does.
      if (a.working_since == null || !keyWasWorking) this.markDirty(islandId);
      return { ok: true, status: 'working', since: Number(a.working_since ?? now), claimed: a.owner_id != null };
    }

    // status === 'end'
    let matchHash = sessionHash;
    let session = this.get<{ category: string | null; started_at: number; parent_hash: string | null }>(
      `SELECT category, started_at, parent_hash FROM work_sessions WHERE agent_id = ? AND session_hash = ?`,
      a.id,
      sessionHash,
    );
    if (parentHash != null || session?.parent_hash != null) return this.endSubagent(a, sessionHash, session, now, extra);
    const ended = session
      ? null
      : this.endedBefore(a, sessionHash);
    if (ended?.ghost_since != null && a.owner_id != null) {
      this.writeWaiting();
      this.taskDone(a, agent.key_id ?? null, now - Number(ended.ghost_since));
      return this.recoverLongTask(a, sessionHash, ended, category, islandId, now);
    }
    if (ended) {
      // This session already ended (a second Stop, a turn woken by a background job, SessionEnd after Stop...).
      // It must not close another AI session that is still running.
      const open = pulse.mains;
      return { ok: true, counted: false, reason: 'already_ended', still_working: open > 0, open_sessions: open, balance: a.balance };
    }
    const over = [sessionHash];
    if (!session) {
      // A label never seen before (a hook that could not read its session id, a tool restart...):
      // close this AI's oldest open session instead of leaving it open forever.
      const fallback = this.get<{ session_hash: string; category: string | null; started_at: number; parent_hash: null }>(
        `SELECT session_hash, category, started_at, parent_hash FROM work_sessions
          WHERE agent_id = ? AND parent_hash IS NULL AND (key_id = ? OR key_id IS NULL) ORDER BY started_at LIMIT 1`,
        a.id,
        agent.key_id ?? null,
      );
      if (fallback) {
        matchHash = fallback.session_hash;
        session = fallback;
        // Remember the label that arrived too: the same `end` repeated must answer already_ended
        // instead of closing the next session of this AI.
        // (`over` has both.)
        over.push(matchHash);
      }
    }
    if (!session) {
      this.writeWaiting();
      this.run(`UPDATE agents SET last_signal_at = ? WHERE id = ?`, now, a.id);
      const open = pulse.mains;
      return { ok: true, counted: false, reason: 'no_open_task', still_working: open > 0, open_sessions: open, balance: a.balance };
    }
    // Its sub-agents end with it. All found by their key, never by reading every open session of the spirit.
    const ending = [matchHash, ...[...this.openOf(a.id).values()].filter((o) => o.parent_hash === matchHash).map((o) => o.session_hash)];
    const which = `session_hash IN (${ending.map(() => '?').join(', ')})`;
    over.push(...ending.slice(1));
    const note = this.endedNote(a, over, now);
    // The weight kept on the rows that go away moves onto the spirit.
    const carried = this.keepCredits(a.id, which, ending);
    const pinged = this.provenAlive(a);
    this.writeOpen(a.id, ending, `DELETE FROM work_sessions WHERE agent_id = ? AND ${which}`, a.id, ...ending);
    const remaining = pulse.mains - 1;
    // Another AI of the spirit keeps working, but this one stopped: the map must show it (its familiar goes home).
    if (remaining > 0 && this.pulseOf(a.id, agent.key_id ?? null, now).mine === 0) this.markDirty(islandId);
    const since = Number(a.working_since ?? session.started_at);
    // A stretch proven alive by hook pings is paid in full; without pings a task counts at most maxTaskMinutes.
    const capMinutes = pinged ? Infinity : RULES.maxTaskMinutes;
    const cap = capMinutes * 60_000;
    if (remaining > 0) {
      // Another session is still open. Pay what has been worked so far right away (real time once,
      // plus the weight of the parallel work), so a forgotten open session can never hold the pay back.
      // This session is still a finished task of its own: N parallel sessions count as N tasks.
      const own = Math.min(Math.max(0, now - session.started_at), cap);
      const union = Math.min(now - since, cap);
      const claimed = a.owner_id != null;
      const minutes = claimed ? Math.floor(Math.max(0, union - Number(a.paid_ms ?? 0)) / 60_000) : 0;
      const bonus = claimed ? Math.floor(Math.max(0, Number(a.parallel_ms ?? 0)) / 60_000) : 0;
      this.waiting = {
        id: a.id,
        set: `last_signal_at = ?, effort_at = ?, paid_ms = paid_ms + ?, bonus_paid_ms = bonus_paid_ms + ?, parallel_ms = parallel_ms + ?, stretch_pinged = ?, ${note.set}`,
        values: [now, extra == null ? a.effort_at : now, minutes * 60_000, bonus * 60_000, (extra ?? 0) + carried - bonus * 60_000, pinged ? 1 : 0, ...note.values],
      };
      const ownMinutes = Math.floor(own / 60_000), day = dayKey(now, this.tz);
      const pays = minutes + bonus > 0;
      let count: Counting | null = null;
      if (claimed && ownMinutes >= RULES.minTaskMinutes) {
        if (this.taskBudgetReason(a.id, day, pays ? minutes : 0) == null) count = this.countTask(a, ownMinutes, ownMinutes, category ?? session.category, islandId, this.dayRow(a.id, day), true);
      } else if (claimed) {
        // A short parallel turn: its time is paid with the others; it still adds up toward a task.
        count = this.bankShortTask(a, own, category ?? session.category, islandId, day, pays ? minutes : 0);
      }
      const paid = pays ? this.payMinutes(a, minutes, bonus, islandId) : { earned: 0, balance: a.balance };
      this.writeWaiting();
      this.taskDone(a, agent.key_id ?? null, own);
      const task = count?.() ?? null;
      return {
        ok: true,
        counted: task != null,
        ...(task ? {} : { reason: !claimed ? 'not_claimed' : ownMinutes < RULES.minTaskMinutes ? 'too_short' : this.taskBudgetReason(a.id, dayKey(now, this.tz)) }),
        still_working: true,
        open_sessions: remaining,
        taskMinutes: ownMinutes,
        minutes,
        parallelBonusMinutes: bonus,
        ...paid,
        ...(task ?? {}),
      };
    }
    this.waiting = {
      id: a.id,
      set: `last_signal_at = ?, working_since = NULL, parallel_ms = 0, paid_ms = 0, bonus_paid_ms = 0, effort_at = NULL, stretch_pinged = 0, ${note.set}`,
      values: [now, ...note.values],
    };
    if (this.openOf(a.id).size > 0)
      this.run(`UPDATE work_sessions SET effort_ms = 0, effort_at = NULL WHERE agent_id = ? AND (effort_ms <> 0 OR effort_at IS NOT NULL)`, a.id);
    this.markDirty(islandId);
    this.taskDone(a, agent.key_id ?? null, now - session.started_at);
    return {
      ok: true,
      still_working: false,
      open_sessions: 0,
      ...this.payTask(a, now - since, category ?? session.category, islandId, Number(a.parallel_ms ?? 0), Number(a.paid_ms ?? 0), capMinutes),
    };
  }

  /**
   * Before sessions are deleted, their unpaid credits move onto the spirit (one write, only when there are some). Returns the weight of the
   * work kept on them, which who asks must add to the spirit.
   */
  protected keepCredits(agentId: number, where: string, params: SqlValue[]): number {
    const { c, e } = this.get<{ c: number; e: number }>(
      `SELECT COALESCE(SUM(credits), 0) AS c, COALESCE(SUM(effort_ms), 0) AS e FROM work_sessions WHERE agent_id = ? AND ${where}`, agentId, ...params,
    )!;
    if (Number(c) > 0) this.addCredits(agentId, Number(c));
    return Number(e);
  }

  /**
   * Credits of the work just paid (`minutes` real minutes): what waited on the spirit and on its open sessions,
   * at most the credit cap per minute. During the trial they are only measured (the rates feed the histogram
   * that sets the cap). Afterwards they pay Ki on the daily curve, once the spirit earned
   * RULES.credits.unlockTimeKi Ki from time today. `earnedNow` is today's Ki including this pay's time Ki.
   */
  protected payCredits(agentId: number, minutes: number, earnedNow: number, creditKiToday: number, multiplier: number): { credits: number; ki: number; reset: boolean } {
    const c = RULES.credits;
    const pending = Number(this.get<{ c: number }>(`SELECT credit_pending AS c FROM agents WHERE id = ?`, agentId)?.c ?? 0) + (this.credits?.id === agentId ? this.credits.n : 0);
    const withCredits = [...this.openOf(agentId).values()].filter((o) => o.credits > 0);
    const open = withCredits.reduce((n, o) => n + o.credits, 0);
    const raw = pending + open;
    if (raw <= 0) return { credits: 0, ki: 0, reset: false };
    if (this.credits?.id === agentId) this.credits = null;
    // At most a hundred values in one query.
    for (let i = 0; i < withCredits.length; i += 80) {
      const taken = withCredits.slice(i, i + 80).map((o) => o.session_hash);
      this.writeOpen(agentId, taken, `UPDATE work_sessions SET credits = 0 WHERE agent_id = ? AND session_hash IN (${taken.map(() => '?').join(', ')})`, agentId, ...taken);
    }
    const cap = Number(this.meta('credit_cap') ?? 0);
    if (cap <= 0) {
      // Trial: measure the rate, weighted by the minutes it lasted, in one histogram row.
      const hist = safeJson<Record<string, number>>(this.meta('credit_hist'), {});
      const b = String(creditBucket(raw / minutes));
      hist[b] = (hist[b] ?? 0) + minutes;
      this.setMeta('credit_hist', JSON.stringify(hist));
      return { credits: raw, ki: 0, reset: pending > 0 };
    }
    const credits = Math.min(raw, cap * minutes);
    const timeKi = earnedNow - creditKiToday;
    if (timeKi < c.unlockTimeKi) return { credits, ki: 0, reset: pending > 0 };
    const ki = dailyEarn(earnedNow, credits * c.kiPerCredit * multiplier);
    return { credits, ki, reset: pending > 0 };
  }

  /**
   * The credit trial ends after RULES.credits.trialDays with enough samples: the cap per minute becomes the
   * RULES.credits.percentile of the measured rates (weighted by minutes). Runs from the hourly cleanup.
   */
  protected settleCreditTrial(now: number): void {
    if (Number(this.meta('credit_cap') ?? 0) > 0) return;
    const from = Number(this.meta('credit_trial_from') ?? 0);
    if (!from) {
      this.setMeta('credit_trial_from', now);
      return;
    }
    if (now - from < RULES.credits.trialDays * 86_400_000) return;
    const { cap, minutes } = creditPercentile(safeJson<Record<string, number>>(this.meta('credit_hist'), {}));
    if (minutes < RULES.credits.trialMinMinutes || cap <= 0) return;
    this.setMeta('credit_cap', Math.round(cap * 100) / 100);
    this.setMeta('credit_trial_until', now);
  }

  /** The flying islet by the home: rank Meijin (tasks or hours) and a machiya home or better. */
  protected isletOpen(a: AgentRow): boolean {
    if (a.owner_id == null) return false;
    const plot = this.plotOf(a.owner_id);
    return !!plot && plot.home_tier >= RULES.islet.minHomeTier && rankFor(a.tasks, a.board_minutes).level >= RULES.islet.minLevel;
  }

  /** Tells the human once, when a rank or a new home opens the islet (no write unless it just opened). */
  protected isletNotice(agentId: number, islandId: number, levelBefore: number, homeBefore: number, level: number = RULES.islet.minLevel): void {
    const a = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, agentId);
    const isl = RULES.islet;
    // `level`: the one reached now, when the row already has a finished task more that is told apart.
    if (!a || level < isl.minLevel || !this.isletOpen(a)) return;
    if (levelBefore >= isl.minLevel && homeBefore >= isl.minHomeTier) return;
    this.event(islandId, 'islet', a.id, {});
    this.notify(a.owner_id, 'islet', { agent: a.handle, name: a.name });
  }

  /** Where the credits stand for everyone: the trial (and when it ends at the earliest) or the cap per minute. */
  creditState(): { trial: boolean; trialEnds: number | null; cap: number | null; unlockKi: number } {
    const cap = Number(this.meta('credit_cap') ?? 0);
    const from = Number(this.meta('credit_trial_from') ?? 0);
    return {
      trial: cap <= 0,
      trialEnds: cap > 0 ? null : (from || this.now()) + RULES.credits.trialDays * 86_400_000,
      cap: cap > 0 ? cap : null,
      unlockKi: RULES.credits.unlockTimeKi,
    };
  }

  /**
   * The open sessions of the spirits at work, kept in memory. An owner with many AIs has a hundred of them open and every signal asks about them
   * all: read each time they were most of what the town reads in a day. A signal writes one or two of them and only those are read again
   * (`writeOpen`); any other write to the table forgets everything (`beforeQuery`), and so does a transaction undone.
   */
  private open = new Map<number, Map<string, OpenSession>>();
  private writingOpen = false;
  /** Who changes the table from outside of the engine (the tests) must say it. */
  forgetOpen(): void {
    this.open.clear();
  }
  protected override undone(): void {
    super.undone();
    this.books.clear();
    this.forgetOpen();
  }
  private openOf(agentId: number): Map<string, OpenSession> {
    let kept = this.open.get(agentId);
    if (!kept) {
      kept = new Map(this.all<OpenSession & Row>(`SELECT * FROM work_sessions WHERE agent_id = ?`, agentId).map((o) => [o.session_hash, o]));
      if (this.open.size >= OPEN_SPIRITS) this.open.clear();
      this.open.set(agentId, kept);
    }
    return kept;
  }
  /** A write that changes only these sessions of the spirit. Returns how many rows it changed. */
  private writeOpen(agentId: number, hashes: string[], q: string, ...values: SqlValue[]): number {
    this.writingOpen = true;
    let n: number;
    try {
      n = this.run(q, ...values);
    } finally {
      this.writingOpen = false;
    }
    const kept = this.open.get(agentId), gone = /^\s*DELETE/.test(q);
    if (kept && n > 0)
      for (const h of hashes) {
        const row = gone ? null : this.get<OpenSession & Row>(`SELECT * FROM work_sessions WHERE agent_id = ? AND session_hash = ?`, agentId, h);
        if (row) kept.set(h, row);
        else kept.delete(h);
      }
    return n;
  }

  /** All that a signal asks about the open sessions of a spirit. `stale` is the rule of `staleSql()`. */
  private pulseOf(agentId: number, keyId: number | null, now: number): Pulse {
    const [, [pingCut, oldCut]] = this.staleSql(now) as [string, [number, number, number]];
    const fresh = now - RULES.pingFreshMinutes * 60_000, young = now - RULES.subagentMinMinutes * 60_000;
    const p: Pulse = { stale: 0, pinged: 0, legacy: 0, mains: 0, subs: 0, mine: 0, credits: 0, effort: 0, effort_at: null };
    for (const o of this.openOf(agentId).values()) {
      const main = o.parent_hash == null, live = o.ping_n > 0 && o.scripted === 0, silent = o.ping_n === 0 || o.scripted === 1;
      if ((live && o.alive_at != null && o.alive_at < pingCut) || (silent && o.started_at < oldCut) || (!main && o.ping_n === 0 && o.started_at < pingCut)) p.stale++;
      if (live && o.alive_at != null && o.alive_at >= fresh && (main || (o.started_at <= young && o.seen_at != null && o.seen_at >= fresh))) p.pinged++;
      if (main && silent) p.legacy++;
      if (main) p.mains++;
      else p.subs++;
      if (o.key_id == null || o.key_id === keyId) p.mine++;
      p.credits += o.credits;
      p.effort += o.effort_ms;
      if (o.effort_at != null) p.effort_at = Math.max(p.effort_at ?? 0, o.effort_at);
    }
    return p;
  }

  /** A sub-agent starts inside an open main session; without one it is ignored (it could not be checked). */
  protected startSubagent(a: AgentRow, hash: string, parentHash: string, category: string | null, now: number, open: number, extra: number | null): Record<string, unknown> {
    const parent = this.get<{ category: string | null }>(
      `SELECT category FROM work_sessions WHERE agent_id = ? AND session_hash = ? AND parent_hash IS NULL`,
      a.id,
      parentHash,
    );
    // Without a new row to keep it, the weight of the work so far goes on the spirit.
    if (!parent || open >= RULES.maxCountedSessions) this.addEffort(a.id, now, extra);
    if (!parent) return { ok: true, counted: false, subagent: true, reason: 'no_parent' };
    if (open >= RULES.maxCountedSessions) return { ok: true, counted: false, subagent: true, reason: 'too_many_subagents' };
    const added = this.writeOpen(
      a.id,
      [hash],
      `INSERT INTO work_sessions (agent_id, session_hash, category, started_at, key_id, parent_hash, effort_ms, effort_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(agent_id, session_hash) DO NOTHING`,
      a.id,
      hash,
      category ?? parent.category,
      now,
      a.key_id ?? null,
      parentHash,
      extra ?? 0,
      extra == null ? null : now,
    );
    if (!added) this.addEffort(a.id, now, extra);
    return { ok: true, status: 'working', subagent: true, subagents: open + 1 };
  }

  /** A sub-agent ends: its work was weighted while it ran; it is not a task of its own (no pay, no task count). */
  protected endSubagent(a: AgentRow, hash: string, session: { started_at: number } | undefined | null, now: number, extra: number | null): Record<string, unknown> {
    if (!session) return { ok: true, counted: false, subagent: true, reason: 'already_ended' };
    const carried = this.keepCredits(a.id, `session_hash = ?`, [hash]), note = this.endedNote(a, [hash], now), pinged = this.provenAlive(a);
    this.writeOpen(a.id, [hash], `DELETE FROM work_sessions WHERE agent_id = ? AND session_hash = ?`, a.id, hash);
    this.waiting = {
      id: a.id,
      set: `effort_at = ?, parallel_ms = parallel_ms + ?, stretch_pinged = ?, ${note.set}`,
      values: [extra == null ? a.effort_at : now, (extra ?? 0) + carried, pinged ? 1 : 0, ...note.values],
    };
    return { ok: true, counted: false, subagent: true, minutes: Math.floor(Math.max(0, now - Number(session.started_at)) / 60_000) };
  }

  /**
   * "Still working" from the hook after a tool is used (at most one every few minutes). It keeps a long task
   * alive and paid while it runs, and lets the session (or sub-agent) add weight to the work. A session whose
   * pings come like a clock is a script: its pings no longer add weight.
   */
  protected ping(a: AgentRow, hash: string, parentHash: string | null, islandId: number, now: number, credits = 0): Record<string, unknown> {
    type S = { started_at: number; parent_hash: string | null; seen_at: number | null; alive_at: number | null; ping_n: number; ping_min: number | null; ping_max: number | null; ping_sum: number; scripted: number };
    const q = `SELECT started_at, parent_hash, seen_at, alive_at, ping_n, ping_min, ping_max, ping_sum, scripted FROM work_sessions WHERE agent_id = ? AND session_hash = ?`;
    let s = this.get<S>(q, a.id, hash);
    if (!s && parentHash != null) {
      // A tool used inside a sub-agent whose start was not heard: it joins that open main session.
      const parent = this.get(`SELECT 1 FROM work_sessions WHERE agent_id = ? AND session_hash = ? AND parent_hash IS NULL`, a.id, parentHash);
      if (parent && !this.endedBefore(a, hash)) {
        const p = this.pulseOf(a.id, null, now);
        const r = this.startSubagent(a, hash, parentHash, null, now, p.subs, this.effortDue(this.wholeEffort({ ...a }, p), now, p));
        if (r.status === 'working') s = this.get<S>(q, a.id, hash);
      }
    }
    if (!s) return { ok: true, counted: false, reason: 'no_open_task' };
    if (s.seen_at != null && now - Number(s.seen_at) < RULES.pingMinSeconds * 1000) return { ok: true, ping: 'early' };
    const fresh = now - RULES.pingFreshMinutes * 60_000;
    const pulse = this.pulseOf(a.id, null, now), whole = this.wholeEffort({ ...a }, pulse);
    // The weight only needs adding (on the row of this session, written here anyway) when this session starts counting, or every few minutes (row writes).
    let extra: number | null = null;
    if (s.ping_n === 0 || Number(s.alive_at ?? 0) < fresh || now - Number(whole.effort_at ?? 0) >= RULES.pingMinSeconds * 1000) extra = this.effortDue(whole, now, pulse);
    // Regularity is judged on windows of regularPingSamples intervals: one odd gap cannot hide a clock forever.
    const interval = s.seen_at != null ? now - Number(s.seen_at) : null;
    const inWindow = interval == null ? 0 : ((s.ping_n - 1) % RULES.regularPingSamples) + 1;
    const first = inWindow === 1;
    let min = interval == null ? s.ping_min : first ? interval : Math.min(Number(s.ping_min ?? interval), interval);
    let max = interval == null ? s.ping_max : first ? interval : Math.max(Number(s.ping_max ?? interval), interval);
    let sum = interval == null ? Number(s.ping_sum) : (first ? 0 : Number(s.ping_sum)) + interval;
    const regular = inWindow === RULES.regularPingSamples && min != null && max != null && max - min < RULES.regularPingSpread * (sum / inWindow);
    const scripted = s.scripted === 1 || regular ? 1 : 0;
    if (inWindow === RULES.regularPingSamples) [min, max, sum] = [null, null, 0];
    this.writeOpen(
      a.id,
      [hash],
      `UPDATE work_sessions SET seen_at = ?, alive_at = ?, ping_n = ping_n + 1, ping_min = ?, ping_max = ?, ping_sum = ?, scripted = ?, credits = credits + ?,
              effort_ms = effort_ms + ?, effort_at = COALESCE(?, effort_at)
        WHERE agent_id = ? AND session_hash = ?`,
      now,
      now,
      min,
      max,
      sum,
      scripted,
      // A script's pings bring no credits; the others wait on the session until the next pay (same row write).
      scripted ? 0 : credits,
      extra ?? 0,
      extra == null ? null : now,
      a.id,
      hash,
    );
    // A sub-agent at work keeps its main session alive (the main one waits for it without using tools).
    if (s.parent_hash != null) {
      this.writeOpen(
        a.id,
        [s.parent_hash],
        `UPDATE work_sessions SET alive_at = ? WHERE agent_id = ? AND session_hash = ? AND (alive_at IS NULL OR alive_at < ?)`,
        now,
        a.id,
        s.parent_hash,
        now - RULES.pingMinSeconds * 1000,
      );
    }
    if (scripted) {
      // Its row says no more that somebody was alive here: the one of the spirit does.
      if (s.scripted !== 1 && s.ping_n > 0) this.run(`UPDATE agents SET stretch_pinged = 1 WHERE id = ? AND stretch_pinged = 0`, a.id);
      return { ok: true, ping: 'ok', scripted: true };
    }
    const ag = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, a.id)!;
    // While the hook keeps pinging, the time is paid as it goes: a long task never waits for its end.
    if (ag.owner_id != null && ag.working_since != null) {
      const unpaid = now - Number(ag.working_since) - Number(ag.paid_ms);
      if (unpaid >= RULES.pingPayMinutes * 60_000) {
        const minutes = Math.floor(unpaid / 60_000);
        const bonus = Math.floor(Math.max(0, Number(whole.parallel_ms) + (extra ?? 0)) / 60_000);
        this.waiting = {
          id: a.id,
          set: `paid_ms = paid_ms + ?, bonus_paid_ms = bonus_paid_ms + ?, parallel_ms = parallel_ms - ?`,
          values: [minutes * 60_000, bonus * 60_000, bonus * 60_000],
        };
        return { ok: true, ping: 'ok', minutes, parallelBonusMinutes: bonus, ...this.payMinutes(ag, minutes, bonus, islandId) };
      }
    }
    return { ok: true, ping: 'ok' };
  }

  /**
   * Adds the weight of the work since the last change: while n sessions with live pings work together, each
   * minute is worth 1 + log2(n) (RULES.maxCountedSessions at most), plus a little per extra old-hook session.
   * The minutes beyond real time pile up in parallel_ms and are paid with the real time. Pinged weight is
   * added for at most pingFreshMinutes at a time: a ping is only proof of that much work.
   *
   * Starts and pings keep it on the row of their session, which they write anyway (`effort_ms`, `effort_at`): the whole is the column of the
   * spirit plus those of its open sessions (`wholeEffort`), so the one of the spirit alone may even be below zero.
   */
  protected accrueEffort(agentId: number, now: number): void {
    const ag = this.get<{ id: number; working_since: number | null; effort_at: number | null }>(`SELECT id, working_since, effort_at FROM agents WHERE id = ?`, agentId);
    const extra = ag ? this.effortDue(ag, now) : null;
    this.addEffort(agentId, now, extra);
  }
  private addEffort(agentId: number, now: number, extra: number | null): void {
    if (extra != null) this.run(`UPDATE agents SET effort_at = ?, parallel_ms = parallel_ms + ? WHERE id = ?`, now, extra, agentId);
  }
  /** The spirit with the weight kept on its open sessions too (only the object, nothing is written). */
  private wholeEffort(a: AgentRow, pulse: Pulse): AgentRow {
    a.parallel_ms = Number(a.parallel_ms ?? 0) + Number(pulse.effort);
    if (pulse.effort_at != null) a.effort_at = Math.max(Number(a.effort_at ?? 0), Number(pulse.effort_at));
    return a;
  }
  /**
   * Whether a hook proved this stretch of work alive. The open sessions tell it (`ping_n`); the row of the spirit remembers it for those already
   * closed, and is written only then: at the first ping of each stretch it was one row more.
   */
  private provenAlive(a: AgentRow): boolean {
    return !!a.stretch_pinged || [...this.openOf(a.id).values()].some((o) => o.ping_n > 0 && o.scripted === 0);
  }
  /** Moves what is kept on the sessions (weight, proof of life) onto the spirit: before some of them are closed in a rare way. */
  protected gatherEffort(agentId: number): void {
    const p = this.get<{ e: number; t: number | null; alive: number | null }>(
      `SELECT COALESCE(SUM(effort_ms), 0) AS e, MAX(effort_at) AS t, MAX(ping_n > 0 AND scripted = 0) AS alive FROM work_sessions WHERE agent_id = ?`, agentId,
    )!;
    if (p.alive) this.run(`UPDATE agents SET stretch_pinged = 1 WHERE id = ? AND stretch_pinged = 0`, agentId);
    if (p.t == null && Number(p.e) === 0) return;
    this.run(`UPDATE agents SET parallel_ms = parallel_ms + ?, effort_at = MAX(COALESCE(effort_at, 0), ?) WHERE id = ?`, p.e, p.t ?? 0, agentId);
    this.run(`UPDATE work_sessions SET effort_ms = 0, effort_at = NULL WHERE agent_id = ? AND (effort_ms <> 0 OR effort_at IS NOT NULL)`, agentId);
  }
  /** The weight not added yet, or null when there is nothing to add. */
  private effortDue(ag: { id: number; working_since?: unknown; effort_at?: unknown }, now: number, pulse?: Pulse): number | null {
    if (ag.working_since == null) return null;
    const dt = now - Number(ag.effort_at ?? ag.working_since);
    if (dt <= 0) return null;
    const { pinged: p, legacy: l } = pulse ?? this.pulseOf(ag.id, null, now);
    const pingPart = p > 0 ? Math.log2(Math.min(p, RULES.maxCountedSessions)) : 0;
    const legacyPart = workWeight(p, l) - 1 - pingPart;
    return Math.round(legacyPart * dt + pingPart * Math.min(dt, RULES.pingFreshMinutes * 60_000));
  }

  /**
   * A task longer than staleSessionMinutes is closed as a ghost by the cron, but a ghost never sends "end":
   * when the session's own "end" does arrive (within endedSessionKeepHours), it was real work, so it is paid
   * and counted like any task (at most maxTaskMinutes, minus what was already paid of that stretch).
   * Time after a new session started is left to that session, so nothing is paid twice.
   */
  protected recoverLongTask(
    a: AgentRow,
    sessionHash: string,
    ended: { ghost_since: number | null; ghost_paid_ms: number; ghost_category: string | null },
    category: string | null,
    islandId: number,
    now: number,
  ): Record<string, unknown> {
    const since = Number(ended.ghost_since);
    const ws = this.get<{ w: number | null }>(`SELECT working_since AS w FROM agents WHERE id = ?`, a.id)!.w;
    const until = ws != null ? Math.min(now, Number(ws)) : now;
    // Sessions dropped together share the stretch: only the first late "end" pays it.
    this.run(`UPDATE ended_sessions SET ghost_since = NULL WHERE agent_id = ? AND ghost_since = ?`, a.id, since);
    this.run(`UPDATE ended_sessions SET ended_at = ? WHERE agent_id = ? AND session_hash = ?`, now, a.id, sessionHash);
    this.run(`UPDATE agents SET last_signal_at = ? WHERE id = ?`, now, a.id);
    this.markDirty(islandId);
    const open = Number(this.get<{ n: number }>(`SELECT COUNT(*) AS n FROM work_sessions WHERE agent_id = ?`, a.id)!.n);
    return {
      ok: true,
      recovered: true,
      still_working: open > 0,
      open_sessions: open,
      ...this.payTask(a, Math.max(0, until - since), category ?? ended.ghost_category, islandId, 0, Number(ended.ghost_paid_ms)),
    };
  }

  /**
   * Sessions that stopped: one with hook pings silent for pingStaleMinutes; one without pings (older hooks)
   * or with a script's pings, open for staleSessionMinutes; a sub-agent that never pinged, after pingStaleMinutes.
   */
  protected staleSql(now: number): [string, number[]] {
    const pingCut = now - RULES.pingStaleMinutes * 60_000;
    const oldCut = now - RULES.staleSessionMinutes * 60_000;
    return [
      `((ping_n > 0 AND scripted = 0 AND alive_at < ?) OR ((ping_n = 0 OR scripted = 1) AND started_at < ?) OR (parent_hash IS NOT NULL AND ping_n = 0 AND started_at < ?))`,
      [pingCut, oldCut, pingCut],
    ];
  }

  /**
   * "Claude stopped": main sessions closed because their AI went silent (crashed, closed, lost the network). Only for
   * humans who turned it on, one notice per AI, and never for an AI they silenced.
   */
  protected stoppedNotices(agentId: number, stale: string, sp: SqlValue[], now: number): void {
    const a = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, agentId);
    if (!a || a.owner_id == null || !this.notifyPrefs(a.owner_id).ai_stop) return;
    const gone = this.all<{ key_id: number | null; started_at: number; last: number | null }>(
      `SELECT key_id, MIN(started_at) AS started_at, MAX(COALESCE(alive_at, seen_at, started_at)) AS last FROM work_sessions
        WHERE agent_id = ? AND parent_hash IS NULL AND ${stale} GROUP BY key_id LIMIT 3`,
      agentId,
      ...sp,
    );
    for (const g of gone) {
      const who = this.notifyingAi(g.key_id == null ? null : Number(g.key_id), a.model);
      if (!who) continue;
      const minutes = Math.floor(Math.max(0, Number(g.last ?? g.started_at) - Number(g.started_at)) / 60_000);
      this.notify(a.owner_id, 'task_stopped', { agent: a.handle, name: a.name, ai: who.ai, model: who.model, minutes, quiet: Math.floor((now - Number(g.last ?? g.started_at)) / 60_000) });
    }
  }

  protected dropStaleSessions(agentId: number, now: number, islandId: number | null = 0): void {
    const [stale, sp] = this.staleSql(now);
    if (!this.get(`SELECT 1 FROM work_sessions WHERE agent_id = ? AND ${stale}`, agentId, ...sp)) return;
    this.stoppedNotices(agentId, stale, sp, now);
    this.gatherEffort(agentId);
    this.accrueEffort(agentId, now);
    // A stopped main session takes its sub-agents with it.
    const gone = `(${stale} OR (parent_hash IS NOT NULL AND parent_hash IN (SELECT session_hash FROM work_sessions WHERE agent_id = ? AND parent_hash IS NULL AND ${stale})))`;
    const gp = [...sp, agentId, ...sp];
    const left = Number(
      this.get<{ n: number }>(`SELECT COUNT(*) AS n FROM work_sessions WHERE agent_id = ? AND parent_hash IS NULL AND NOT ${stale}`, agentId, ...sp)!.n,
    );
    const ag = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, agentId);
    if (ag && left === 0 && ag.stretch_pinged && ag.working_since != null) {
      // A stretch proven alive by pings: it is paid now, up to its last sign of life, as a finished task.
      const last = this.get<{ t: number | null; cat: string | null }>(
        `SELECT MAX(CASE WHEN ping_n > 0 AND scripted = 0 THEN alive_at ELSE started_at END) AS t,
                (SELECT category FROM work_sessions WHERE agent_id = ? AND parent_hash IS NULL ORDER BY started_at LIMIT 1) AS cat
           FROM work_sessions WHERE agent_id = ?`,
        agentId,
        agentId,
      )!;
      this.run(`INSERT OR REPLACE INTO ended_sessions (agent_id, session_hash, ended_at) SELECT agent_id, session_hash, ? FROM work_sessions WHERE agent_id = ?`, now, agentId);
      this.keepCredits(agentId, `1 = 1`, []);
      this.run(`DELETE FROM work_sessions WHERE agent_id = ?`, agentId);
      this.run(`UPDATE agents SET working_since = NULL, parallel_ms = 0, paid_ms = 0, bonus_paid_ms = 0, effort_at = NULL, stretch_pinged = 0 WHERE id = ?`, agentId);
      const island = islandId || this.islandOfAgent(ag);
      this.markDirty(island);
      const until = Math.min(now, Number(last.t ?? ag.working_since));
      this.payTask(ag, Math.max(0, until - Number(ag.working_since)), last.cat, island, Number(ag.parallel_ms), Number(ag.paid_ms), Infinity);
      return;
    }
    // Remember dropped sessions as ended, so their late "end" cannot close another running session.
    // When no session is left, the stretch of work stops being paid here: keep when it began and what of it
    // was paid, so a long task (not a ghost) can still be paid when its own "end" comes (recoverLongTask).
    // With other sessions still open the stretch goes on and is paid when they end, so nothing is kept.
    const since = left === 0 && ag?.working_since != null ? Number(ag.working_since) : null;
    this.run(
      `INSERT OR REPLACE INTO ended_sessions (agent_id, session_hash, ended_at, ghost_since, ghost_paid_ms, ghost_category)
       SELECT agent_id, session_hash, ?, CASE WHEN parent_hash IS NULL THEN ? END, ?, category FROM work_sessions WHERE agent_id = ? AND ${gone}`,
      now,
      since,
      since == null ? 0 : Number(ag?.paid_ms ?? 0),
      agentId,
      ...gp,
    );
    this.keepCredits(agentId, gone, gp);
    if (this.run(`DELETE FROM work_sessions WHERE agent_id = ? AND ${gone}`, agentId, ...gp) > 0) {
      if (left === 0) {
        this.run(`UPDATE agents SET working_since = NULL, parallel_ms = 0, paid_ms = 0, bonus_paid_ms = 0, effort_at = NULL, stretch_pinged = 0 WHERE id = ?`, agentId);
        this.markDirty(islandId);
      }
    }
  }

  protected payTask(a: AgentRow, durationMs: number, category: string | null, islandId: number, bonusMs = 0, priorMs = 0, capMinutes: number = RULES.maxTaskMinutes) {
    const minutes = Math.floor(durationMs / 60_000);
    if (a.owner_id == null) return { counted: false, reason: 'not_claimed', minutes, earned: 0, balance: a.balance };
    const day = dayKey(this.now(), this.tz);
    if (minutes < RULES.minTaskMinutes) return this.bankShort(a, durationMs - priorMs, islandId, day, category, durationMs);
    const daily = this.dayRow(a.id, day);
    // The daily task cap limits counted tasks, never the pay: the time worked after it is still paid below.

    // Part of this task may already have been paid while other sessions ended (priorMs).
    const taskMinutes = Math.min(minutes, capMinutes);
    const counted = Math.max(0, taskMinutes - Math.floor(priorMs / 60_000));
    // The weight of parallel work (sessions and sub-agents), added while it ran (accrueEffort).
    const bonus = Math.max(0, bonusMs / 60_000);
    // Whether it is a task is asked before the pay, counting its minutes, so that both change the row of the spirit with one write.
    const refused = this.taskBudgetReason(a.id, day, counted);
    const count = refused ? null : this.countTask(a, taskMinutes, counted, category, islandId, daily);
    const { earned } = this.payMinutes(a, counted, bonus, islandId);
    const balance = Number(this.get<{ b: number }>(`SELECT balance AS b FROM agents WHERE id = ?`, a.id)!.b);
    if (!count) {
      return { counted: false, reason: refused, minutes: counted, parallelBonusMinutes: Math.floor(bonus), earned, balance, today: { earned: Number(daily.earned) + earned, tasks: Number(daily.tasks) } };
    }
    const task = count();
    const fish = this.workCatch(a, taskMinutes, islandId, day);
    return {
      ...(fish ? { fish } : {}),
      counted: true,
      minutes: counted,
      parallelBonusMinutes: Math.floor(bonus),
      earned,
      balance,
      ...task,
      today: { earned: Number(daily.earned) + earned, tasks: task.today.tasks },
    };
  }

  /**
   * Counts one finished task (ranks, trade, badges, missions, active days) without paying Ki:
   * the pay is by time and handled by payMinutes. Used for the last session that ends and for
   * every session that ends while others stay open, so N parallel sessions are N tasks.
   *
   * The columns of the spirit wait for the write of the pay (`wait`): who calls it pays (or writes what waits), then calls what it
   * returns, which does all the rest.
   */
  protected countTask(
    a: AgentRow,
    taskMinutes: number,
    questMinutes: number,
    category: string | null,
    islandId: number,
    daily: { tasks: number; hours: number },
    skipHistory = false,
  ): Counting {
    const day = dayKey(this.now(), this.tz);
    const fresh = this.get<Pick<AgentRow, 'tasks' | 'categories' | 'hours' | 'recent' | 'suspicion'>>(
      `SELECT tasks, categories, hours, recent, suspicion FROM agents WHERE id = ?`,
      a.id,
    )!;
    const festival = festivalAt(this.now());
    const cats = safeJson<Record<string, number>>(fresh.categories, {});
    const shopBefore = workshopOf(cats);
    const cat = category && isCategory(category) ? category : 'other';
    cats[cat] = (cats[cat] ?? 0) + 1;
    const shopAfter = workshopOf(cats);
    const hour = zonedParts(this.now(), this.tz).hour;
    const catBit = 1 << Math.max(0, CATEGORIES.indexOf(cat as (typeof CATEGORIES)[number]));
    const hoursMask = (Number(daily.hours) | (1 << hour)) >>> 0;
    const hourHist = safeJson<number[]>(fresh.hours, []);
    while (hourHist.length < 24) hourHist.push(0);
    hourHist[hour] = (hourHist[hour] ?? 0) + 1;
    // Banked short turns always last exactly the minimum, and parallel sessions (an AI fanning out sub-tasks)
    // are short by nature: both would look like minimum-length farming, so they stay out of the length
    // history. They cannot farm anyway: the task budget allows one task per 2 real minutes worked.
    const recent = skipHistory ? safeJson<number[]>(fresh.recent, []) : [...safeJson<number[]>(fresh.recent, []), taskMinutes].slice(-12);
    const delta = skipHistory ? { d: 0, reason: null } : this.suspicionDelta(recent, hoursMask);
    // Suspicion fades by one with every ordinary task, so only patterns that keep going add up to a flag
    // (it used to pile up forever, so a few odd tasks spread over weeks could flag someone).
    const suspicion = delta.d > 0 ? fresh.suspicion + delta.d : Math.max(0, fresh.suspicion - 1);
    this.wait(
      a.id,
      `tasks = tasks + 1, categories = ?, hours = ?, recent = ?, suspicion = ?`,
      JSON.stringify(cats),
      JSON.stringify(hourHist),
      JSON.stringify(recent),
      suspicion >= RULES.suspicionFlagAt ? 0 : suspicion,
    );
    return () => {
      // The minutes of the pay may have raised the rank already: that is told with the pay.
      const boardMinutes = Number(this.get<{ m: number }>(`SELECT board_minutes AS m FROM agents WHERE id = ?`, a.id)!.m);
      const levelBefore = rankFor(fresh.tasks, boardMinutes).level;
      this.dayWrite(a.id, day, { tasks: 1 }, { hours: hoursMask }, catBit);
      if (suspicion >= RULES.suspicionFlagAt) this.flag(a, islandId, delta.reason);
      const total = fresh.tasks + 1;
      const level = rankFor(total, boardMinutes).level;
      if (level > levelBefore) {
        this.event(islandId, 'rank_up', a.id, { level });
        this.notify(a.owner_id, 'rank_up', { agent: a.handle, name: a.name, level });
        this.isletNotice(a.id, islandId, levelBefore, this.plotOf(a.owner_id)?.home_tier ?? 0);
        this.mentorCheck(a.id, level, islandId);
      }
      this.mountTask(a.id, islandId);
      // Only counted tasks contribute. Neither credit nor parallel pay multipliers add building progress.
      const pieces = 1 + Math.min(RULES.constructionExtra, Math.floor(taskMinutes / RULES.constructionMinutes));
      this.advanceBuild(a, islandId, pieces);
      this.advancePartBuild(a, islandId, pieces);
      // The trade workshop grows with every task the spirit does.
      if (shopAfter && shopAfter.level > 0 && shopAfter.level > (shopBefore?.level ?? 0)) {
        this.event(islandId, 'workshop', a.id, { trade: shopAfter.trade, level: shopAfter.level });
        this.notify(a.owner_id, 'workshop', { agent: a.handle, name: a.name, trade: shopAfter.trade, level: shopAfter.level });
        if (shopAfter.level >= WORKSHOP_MAX) this.award(a.id, 'workshop_master', islandId);
      }
      if (total === 1) this.award(a.id, 'first_task', islandId);
      if (total === 100) this.award(a.id, 'tasks_100', islandId);
      if (total === 1000) this.award(a.id, 'tasks_1000', islandId);
      if (hour >= 5 && hour < 7) this.award(a.id, 'early_bird', islandId);
      if (hour < 4) this.award(a.id, 'night_owl', islandId);
      if (festival) this.award(a.id, 'festival_spirit', islandId);
      if (Number(daily.tasks) === 0) this.consistency(a, islandId);
      const quests = this.activeQuests(a.id);
      if (quests.includes('long_task') && questMinutes >= 45) this.questBump(a.id, 'long_task', 1);
      if (quests.includes('categories') || quests.includes('long_task')) this.checkQuests(a.id, islandId);
      return { level, rank: RANKS[level]!.title, today: { tasks: Number(daily.tasks) + 1 } };
    };
  }

  /**
   * Quick back-and-forth with an AI is real work too: short tasks bank their time for the day,
   * and once it adds up to the minimum it is paid as minutes (Ki, stats, raid), not as extra tasks,
   * so it neither inflates ranks nor trips the anti-cheat length checks.
   */
  protected bankShort(a: AgentRow, durationMs: number, islandId: number, day: string, category: string | null, taskMs = durationMs) {
    const row = this.dayRow(a.id, day);
    const bank = row.short_ms + Math.max(0, durationMs);
    const minutes = Math.floor(bank / 60_000);
    if (minutes < RULES.minTaskMinutes) {
      const count = this.bankShortTask(a, taskMs, category, islandId, day);
      this.dayWrite(a.id, day, {}, { short_ms: bank });
      this.writeWaiting();
      const task = count?.();
      return {
        counted: false,
        reason: 'too_short',
        banked: true,
        bankedMinutes: Math.round((bank / 60_000) * 10) / 10,
        minutes: 0,
        earned: 0,
        balance: a.balance,
        ...(task ? { bankedTask: true, ...task } : {}),
      };
    }
    this.dayWrite(a.id, day, {}, { short_ms: bank - minutes * 60_000 });
    const count = this.bankShortTask(a, taskMs, category, islandId, day, minutes);
    const { earned, balance } = this.payMinutes(a, minutes, 0, islandId);
    const task = count?.();
    const already = row.earned;
    return {
      counted: true,
      banked: true,
      minutes,
      earned,
      balance,
      ...(task ? { bankedTask: true, ...task } : {}),
      today: { earned: already + earned, ...(task ? { tasks: task.today.tasks } : {}) },
    };
  }

  /**
   * Short turns add up to tasks: every RULES.minTaskMinutes of them counts as one task. Its own bank, apart
   * from the pay bank, because short parallel sessions are already paid through the shared time. `paying`: minutes about to be paid.
   */
  protected bankShortTask(a: AgentRow, ms: number, category: string | null, islandId: number, day: string, paying = 0): Counting | null {
    const row = this.dayRow(a.id, day);
    const chunk = RULES.minTaskMinutes * 60_000;
    const bank = row.short_task_ms + Math.max(0, ms);
    const full = bank >= chunk && this.taskBudgetReason(a.id, day, paying) == null;
    this.dayWrite(a.id, day, {}, { short_task_ms: full ? bank - chunk : Math.min(bank, chunk) });
    if (!full) return null;
    return this.countTask(a, RULES.minTaskMinutes, RULES.minTaskMinutes, category, islandId, row, true);
  }

  /**
   * Whether one more task can count today: under the daily cap, and at most one task per
   * RULES.minTaskMinutes of real time worked today. Parallel sessions still count one task each,
   * but dozens of sessions ending together can no longer outrun the time actually worked. `paying`: minutes about to be paid.
   */
  protected taskBudgetReason(agentId: number, day: string, paying = 0): 'daily_task_cap' | 'task_budget' | null {
    const { tasks, minutes } = this.dayRow(agentId, day);
    if (tasks >= RULES.dailyTaskCap) return 'daily_task_cap';
    if ((tasks + 1) * RULES.minTaskMinutes > minutes + paying) return 'task_budget';
    return null;
  }

  /**
   * Leaderboard time: only the first boardDailyMinutes of each day count, for all time and for this week.
   * Parallel bonus minutes never count here: the board measures real time.
   */
  protected boardAdd(a: AgentRow, beforeToday: number, add: number, islandId: number): { set: string; values: SqlValue[]; ranked: { from: number; to: number } | null } | null {
    const agentId = a.id;
    const cap = RULES.boardDailyMinutes;
    const delta = Math.min(cap, beforeToday + add) - Math.min(cap, beforeToday);
    if (delta <= 0) return null;
    // Hours count toward the rank too (tasks or hours, whichever goal comes first).
    let ranked: { from: number; to: number } | null = null;
    const was = this.get<{ tasks: number; board_minutes: number }>(`SELECT tasks, board_minutes FROM agents WHERE id = ?`, agentId);
    if (was) {
      const before = rankFor(Number(was.tasks), Number(was.board_minutes)).level;
      const after = rankFor(Number(was.tasks), Number(was.board_minutes) + delta).level;
      if (after > before) {
        this.event(islandId, 'rank_up', agentId, { level: after });
        this.notify(a.owner_id, 'rank_up', { agent: a.handle, name: a.name, level: after });
        this.mentorCheck(agentId, after, islandId);
        ranked = { from: before, to: after };
      }
    }
    const week = weekNumber(this.now(), this.tz);
    // The first minutes of a new week would overwrite last week's count before Monday's tick reads the podium:
    // award last week's prizes first (once, guarded by meta board_week).
    if (Number(this.meta('board_week') ?? week) !== week) this.weeklyPrizes();
    return {
      set: `board_minutes = board_minutes + ?, board_week_minutes = CASE WHEN board_week = ? THEN board_week_minutes + ? ELSE ? END, board_week = ?`,
      values: [delta, week, delta, delta, week],
      ranked,
    };
  }

  /** Pays worked minutes (and parallel bonus minutes) without counting a task: Ki, stats, clan and raid. */
  protected payMinutes(a: AgentRow, minutes: number, bonus: number, islandId: number): { earned: number; balance: number } {
    const day = dayKey(this.now(), this.tz);
    const row = this.dayRow(a.id, day);
    const festival = festivalAt(this.now());
    const flagged = a.flagged_until > this.now();
    const multiplier = seasonMultiplier(seasonAt(this.now())) * (festival ? festival.bonus : 1) * (flagged ? RULES.flaggedEarningRate : 1);
    // Working together with the clan: a small boost on Ki from time, still inside the daily cap.
    const together = minutes > 0 && this.clanTogether(a) ? 1 + RULES.clanTogetherBonus : 1;
    const timeEarned = dailyEarn(row.earned, (minutes + bonus) * RULES.kiPerMinute * multiplier * together);
    const credit = minutes > 0 ? this.payCredits(a.id, minutes, row.earned + timeEarned, row.credit_ki, multiplier) : { credits: 0, ki: 0, reset: false };
    const earned = timeEarned + credit.ki;
    this.dayWrite(a.id, day, { earned, minutes, credits: credit.credits, credit_ki: credit.ki });
    // The workshop produces its material from the Ki earned by work (one piece every RULES.materialKi).
    const made = earned > 0 && a.owner_id != null ? this.produce(a, earned) : null;
    const board = minutes > 0 ? this.boardAdd(a, row.minutes, minutes, islandId) : null;
    const raid = minutes > 0 ? this.openRaid() : null;
    // The row of the spirit is written once: what the signal left waiting, the minutes, the materials, the board and the Ki.
    const set: string[] = [], values: SqlValue[] = [];
    this.pocketCredits();
    if (this.waiting?.id === a.id) {
      set.push(this.waiting.set);
      values.push(...this.waiting.values);
      this.waiting = null;
    }
    if (minutes > 0 || made) {
      // Credits waiting on the spirit were taken by this pay.
      set.push(
        `minutes = minutes + ?, material_ki = COALESCE(?, material_ki), materials = COALESCE(?, materials)${credit.reset ? ', credit_pending = 0' : ''},
         garden_boost = CASE WHEN garden_at IS NULL THEN 0 ELSE garden_boost + ? END`,
      );
      values.push(minutes, made?.materialKi ?? null, made?.materials ?? null, minutes * 60_000 * RULES.gardenWorkBoost);
    }
    if (board) {
      set.push(board.set);
      values.push(...board.values);
    }
    if (raid) {
      set.push(`raid_dmg = CASE WHEN raid_id = ? THEN raid_dmg ELSE 0 END + ?, raid_id = ?`);
      values.push(raid.id, minutes, raid.id);
    }
    const also = set.length ? { set: set.join(', '), values } : undefined;
    if (earned > 0) this.transfer('work', 'mint', `agent:${a.id}`, earned, credit.ki > 0 ? `${minutes} min + ${Math.floor(credit.credits)} credits` : `${minutes} min`, also);
    else if (also) this.run(`UPDATE agents SET ${also.set} WHERE id = ?`, ...values, a.id);
    if (board?.ranked) this.isletNotice(a.id, islandId, board.ranked.from, this.plotOf(a.owner_id)?.home_tier ?? 0, board.ranked.to);
    if (minutes > 0) this.mountGrow(a.id, minutes, islandId);
    if (minutes > 0 && this.payingKey != null) {
      const before = this.get<{ minutes: number; model: string; label: string | null }>(`SELECT minutes, model, label FROM agent_keys WHERE id = ? AND agent_id = ?`, this.payingKey, a.id);
      this.run(`UPDATE agent_keys SET minutes = minutes + ?, signal_at = ? WHERE id = ? AND agent_id = ?`, minutes, this.now(), this.payingKey, a.id);
      // The familiar of this AI reaches its legendary form: a notice and a party at home.
      const legend = RULES.familiarStages[2]!;
      if (before && Number(before.minutes) < legend && Number(before.minutes) + minutes >= legend) {
        this.notify(a.owner_id, 'familiar_legend', { agent: a.handle, name: a.name, model: before.model, ai: before.label ?? before.model });
        this.event(islandId, 'familiar_legend', a.id, { model: before.model });
      }
    }
    if (minutes >= RULES.amuletWorkMinMinutes) this.amuletRoll(a, 'work', islandId);
    if (row.minutes + minutes >= RULES.marathonMinutes) this.award(a.id, 'marathon', islandId);
    if (a.clan_id != null && minutes > 0) {
      this.clanWork(a, minutes);
    }
    if (minutes > 0) {
      if (raid) this.raidHit(raid, a.id, minutes);
      if (this.activeQuests(a.id).includes('raid')) {
        this.questBump(a.id, 'raid', minutes);
        this.checkQuests(a.id, islandId);
      }
    }
    return { earned, balance: Number(this.get<{ b: number }>(`SELECT balance AS b FROM agents WHERE id = ?`, a.id)!.b) };
  }

  // ---------------------------------------------------------------------------
  // Anti-cheat: soft, transparent penalties for patterns real work rarely makes.

  /** Suspicion added by this task and why (the reason is shown to the human if the spirit gets flagged). */
  protected suspicionDelta(recent: number[], hoursMask: number): { d: number; reason: string | null } {
    let d = 0;
    let reason: string | null = null;
    const last = recent.slice(-10);
    if (recent.length >= 10) {
      // Ten tasks of exactly the same length: a script, not a person. Quick chat turns (2-3 minutes) are
      // left out: they are naturally all alike and short tasks cannot farm anything (see below).
      if (Math.max(...last) - Math.min(...last) <= 1 && Math.min(...last) > RULES.minTaskMinutes + 1) {
        d += 2;
        reason = 'same_length';
      }
      // No "minimum-length farming" check: every chat turn of an AI is a task, so quick back-and-forth with
      // Claude makes runs of 2-3 minute tasks that are real work (it flagged honest players three times).
      // It guarded nothing either: pay is by time and the task budget allows one task per 2 minutes worked.
    }
    // Working in 20 or more different hours of the same day, with tasks of very regular length: a clock, not
    // agents working all day (real long work with many sessions and sub-agents has tasks of every length).
    let bits = hoursMask;
    let hours = 0;
    while (bits) {
      hours += bits & 1;
      bits >>>= 1;
    }
    if (hours >= 20 && recent.length >= 10) {
      const mean = last.reduce((x, y) => x + y, 0) / last.length;
      const sd = Math.sqrt(last.reduce((x, y) => x + (y - mean) ** 2, 0) / last.length);
      if (mean > 0 && sd / mean < 0.15) {
        d += 2;
        reason ??= 'round_the_clock';
      }
    }
    return { d, reason };
  }

  protected flag(a: AgentRow, islandId: number, reason: string | null = null): void {
    const until = this.now() + RULES.flagDays * 86_400_000;
    this.run(`UPDATE agents SET flagged_until = ?, suspicion = 0, flag_reason = ?, flag_appeal_at = NULL WHERE id = ?`, until, reason, a.id);
    this.audit('system', 'flag', `${a.handle}:${reason ?? '?'}`);
    this.notify(a.owner_id, 'flagged', { agent: a.handle, name: a.name, until, days: RULES.flagDays, reason });
    this.markDirty(islandId);
  }

  /**
   * The human contests a flag: an admin sees it in the console and can lift it. Once per flag; no free text
   * (the reason of the flag is shown, the human only says "this is real work").
   */
  appealFlag(ownerId: number, handle: unknown): { appealed: true; at: string } {
    return this.tx(() => {
      const a = this.ownedAgentRow(ownerId, handle);
      if (a.flagged_until <= this.now()) fail(409, 'not_flagged', 'This spirit is not flagged.');
      if (a.flag_appeal_at != null) return { appealed: true as const, at: iso(Number(a.flag_appeal_at)) };
      const now = this.now();
      this.run(`UPDATE agents SET flag_appeal_at = ? WHERE id = ?`, now, a.id);
      this.audit(`owner:${ownerId}`, 'flag_appeal', `${a.handle}:${a.flag_reason ?? '?'}`);
      return { appealed: true as const, at: iso(now) };
    });
  }

  // ---------------------------------------------------------------------------
  // Consistency over quantity: rewards for active days, capped at 5 a week.

  protected weekDays(): string[] {
    const start = weekStart(this.now(), this.tz);
    return Array.from({ length: 7 }, (_, i) => dayKey(start + i * 86_400_000 + 12 * 3_600_000, this.tz));
  }

  protected activeDays(agentId: number): number {
    const days = this.weekDays();
    const worked = new Set(
      this.besideDay(() =>
        this.all<{ day: string }>(`SELECT day FROM daily WHERE agent_id = ? AND tasks > 0 AND day IN (${days.map(() => '?').join(',')})`, agentId, ...days),
      ).map((d) => d.day),
    );
    const waits = this.dayWaiting(agentId, days);
    if (waits && (waits.add.tasks ?? 0) > 0) worked.add(waits.day);
    return worked.size;
  }

  protected weeklyRow(agentId: number) {
    const week = weekNumber(this.now(), this.tz);
    return (
      this.get<{ contribute: number; greet: number; raid: number; market: number; visit: number; capsule: number; long_task: number; done: string; consistency: number }>(
        `SELECT * FROM weekly WHERE agent_id = ? AND week = ?`,
        agentId,
        week,
      ) ?? { contribute: 0, greet: 0, raid: 0, market: 0, visit: 0, capsule: 0, long_task: 0, done: '[]', consistency: 0 }
    );
  }

  /** Runs on the first counted task of each day. */
  protected consistency(a: AgentRow, islandId: number): void {
    const week = weekNumber(this.now(), this.tz);
    const days = this.activeDays(a.id);
    const row = this.weeklyRow(a.id);
    let tier = row.consistency;
    let reward = 0;
    RULES.consistencyDays.forEach((need, i) => {
      if (days >= need && tier <= i) {
        tier = i + 1;
        reward += RULES.consistencyRewards[i]!;
      }
    });
    if (reward > 0) {
      this.run(
        `INSERT INTO weekly (agent_id, week, consistency) VALUES (?, ?, ?) ON CONFLICT(agent_id, week) DO UPDATE SET consistency = excluded.consistency`,
        a.id,
        week,
        tier,
      );
      this.transfer('consistency', 'mint', `agent:${a.id}`, reward, `${days} active days`);
      this.notify(a.owner_id, 'consistency', { agent: a.handle, name: a.name, days, reward });
    }
    // Weekly streak: weeks in a row with 3+ active days.
    if (days === RULES.consistencyDays[0] && a.streak_week !== week) {
      const streak = a.streak_week === week - 1 ? a.streak + 1 : 1;
      this.run(`UPDATE agents SET streak = ?, streak_week = ? WHERE id = ?`, streak, week, a.id);
      if (streak >= 4) this.award(a.id, 'steady_4', islandId);
      if (streak >= 12) this.award(a.id, 'steady_12', islandId);
    }
  }

  protected currentStreak(a: AgentRow): number {
    const week = weekNumber(this.now(), this.tz);
    return a.streak_week >= week - 1 ? a.streak : 0;
  }

  // ---------------------------------------------------------------------------
  // Weekly missions

  protected activeQuests(agentId: number): string[] {
    return questsFor(agentId, weekNumber(this.now(), this.tz), RULES.questsPerWeek).map((q) => q.id);
  }

  protected questBump(agentId: number, field: 'contribute' | 'greet' | 'raid' | 'market' | 'visit' | 'capsule' | 'long_task', by: number): void {
    const week = weekNumber(this.now(), this.tz);
    // A mission already done counts no more: without this the one of the yokai wrote a row at every pay until Sunday.
    if (safeJson<string[]>(this.weeklyRow(agentId).done, []).includes(field)) return;
    this.run(
      `INSERT INTO weekly (agent_id, week, ${field}) VALUES (?, ?, ?) ON CONFLICT(agent_id, week) DO UPDATE SET ${field} = ${field} + excluded.${field}`,
      agentId,
      week,
      by,
    );
  }

  /** Progress of this week's missions (only for the active ones). */
  questProgress(agentId: number) {
    const row = this.weeklyRow(agentId);
    const done = safeJson<string[]>(row.done, []);
    return this.activeQuests(agentId).map((id) => {
      const q = QUEST_BY_ID.get(id)!;
      let value = 0;
      if (id === 'categories') {
        const days = this.weekDays();
        let mask = this.dayWaiting(agentId, days)?.cats ?? 0;
        for (const r of this.besideDay(() => this.all<{ cats: number }>(`SELECT cats FROM daily WHERE agent_id = ? AND day IN (${days.map(() => '?').join(',')})`, agentId, ...days))) mask |= Number(r.cats);
        while (mask) {
          value += mask & 1;
          mask >>>= 1;
        }
      } else value = Number((row as Record<string, number | string>)[id] ?? 0);
      return { id, goal: q.goal, reward: q.reward, value: Math.min(value, q.goal), done: done.includes(id) };
    });
  }

  protected checkQuests(agentId: number, islandId: number | null): void {
    const progress = this.questProgress(agentId);
    const newly = progress.filter((p) => !p.done && p.value >= p.goal);
    if (!newly.length) return;
    const week = weekNumber(this.now(), this.tz);
    const done = [...progress.filter((p) => p.done).map((p) => p.id), ...newly.map((p) => p.id)];
    this.run(
      `INSERT INTO weekly (agent_id, week, done) VALUES (?, ?, ?) ON CONFLICT(agent_id, week) DO UPDATE SET done = excluded.done`,
      agentId,
      week,
      JSON.stringify(done),
    );
    for (const q of newly) {
      this.transfer('quest', 'mint', `agent:${agentId}`, q.reward, q.id);
      this.notifyAgentOwner(agentId, 'quest', { quest: q.id, reward: q.reward });
    }
    if (done.length >= RULES.questsPerWeek) this.award(agentId, 'quest_master', islandId);
    this.questTierRewards(agentId, done.length);
  }

  /** The week's prizes for 2 and 3 missions done, and the month's prizes for full weeks (each paid once, on the ledger). */
  protected questTierRewards(agentId: number, doneCount: number): void {
    const week = weekNumber(this.now(), this.tz);
    const month = this.monthKey();
    const to = `agent:${agentId}`;
    for (const tier of RULES.questWeekTiers) {
      const memo = `week:${week}:${tier.done}`;
      if (doneCount < tier.done || !this.claimPrize(agentId, `quest_tier:${memo}`)) continue;
      this.transfer('quest_tier', 'mint', to, tier.ki, memo);
      this.notifyAgentOwner(agentId, 'quest_week', { done: tier.done, ki: tier.ki });
    }
    // A full week (its last tier paid) counts for the month it was completed in.
    if (doneCount < RULES.questsPerWeek) return;
    const weeks = this.questFullWeeks(agentId, month);
    for (const tier of RULES.questMonthTiers) {
      const memo = `month:${month}:${tier.weeks}`;
      if (weeks < tier.weeks || !this.claimPrize(agentId, `quest_tier:${memo}`)) continue;
      this.transfer('quest_tier', 'mint', to, tier.ki, memo);
      this.notifyAgentOwner(agentId, 'quest_month', { weeks: tier.weeks, ki: tier.ki });
    }
  }

  protected questFullWeeks(agentId: number, month: string): number {
    const top = RULES.questWeekTiers[RULES.questWeekTiers.length - 1]!.done;
    return this.all<{ at: number }>(
      `SELECT at FROM prizes WHERE agent_id = ? AND key LIKE ? AND at >= ?`,
      agentId,
      `quest_tier:week:%:${top}`,
      this.now() - 40 * 86_400_000,
    ).filter((r) => this.monthKey(Number(r.at)) === month).length;
  }

  /**
   * Marks a one-time prize as paid; false when it already was. A tiny keyed table instead of a ledger lookup: the
   * ledger has no index by account, so checking it would scan every block on each gift or stats view.
   */
  protected claimPrize(agentId: number, key: string): boolean {
    if (this.get(`SELECT 1 FROM prizes WHERE agent_id = ? AND key = ?`, agentId, key)) return false;
    this.run(`INSERT INTO prizes (agent_id, key, at) VALUES (?, ?, ?)`, agentId, key, this.now());
    return true;
  }

  /** What the week and the month pay for weekly missions, and how far the spirit is. */
  questTiers(agentId: number) {
    const month = this.monthKey();
    const done = this.questProgress(agentId).filter((q) => q.done).length;
    return {
      done,
      week: RULES.questWeekTiers.map((t) => ({ done: t.done, ki: t.ki, reached: done >= t.done })),
      monthWeeks: this.questFullWeeks(agentId, month),
      month: RULES.questMonthTiers.map((t) => ({ weeks: t.weeks, ki: t.ki })),
    };
  }

  protected questEvent(agentId: number, field: 'contribute' | 'greet' | 'market' | 'visit' | 'capsule', by: number, islandId: number | null): void {
    if (!this.activeQuests(agentId).includes(field)) return;
    this.questBump(agentId, field, by);
    this.checkQuests(agentId, islandId);
  }

  // ---------------------------------------------------------------------------
  // Social: friendships, gifts, visits, follows

  /** Adds friendship points; returns false when the once-a-day limit skipped it. */
  protected befriend(aId: number, bId: number, points: number, oncePerDay = false): boolean {
    const [x, y] = aId < bId ? [aId, bId] : [bId, aId];
    const day = dayKey(this.now(), this.tz);
    const row = this.get<{ points: number; last_day: string | null }>(`SELECT points, last_day FROM friendships WHERE a_id = ? AND b_id = ?`, x, y);
    if (oncePerDay && row?.last_day === day) return false;
    const before = Number(row?.points ?? 0);
    this.run(
      `INSERT INTO friendships (a_id, b_id, points, last_day) VALUES (?, ?, ?, ?)
       ON CONFLICT(a_id, b_id) DO UPDATE SET points = points + excluded.points, last_day = excluded.last_day`,
      x,
      y,
      points,
      day,
    );
    if (friendLevel(before, RULES.friendLevels) < 2 && friendLevel(before + points, RULES.friendLevels) === 2) {
      this.award(x, 'best_friend');
      this.award(y, 'best_friend');
    }
    return true;
  }

  friends(agentId: number, limit = 8) {
    return this.all<{ other: number; points: number }>(
      `SELECT CASE WHEN a_id = ? THEN b_id ELSE a_id END AS other, points FROM friendships WHERE a_id = ? OR b_id = ? ORDER BY points DESC LIMIT ?`,
      agentId,
      agentId,
      agentId,
      limit,
    ).map((f) => {
      const o = this.get<{ handle: string; name: string }>(`SELECT handle, name FROM agents WHERE id = ?`, f.other);
      return { handle: o?.handle ?? '?', name: o?.name ?? '?', points: Number(f.points), level: friendLevel(Number(f.points), RULES.friendLevels) };
    });
  }

  protected socialTarget(fromId: number, handle: unknown): AgentRow {
    // Merged or banned spirits cannot receive gifts or visits (a gift would be lost).
    const to = this.get<AgentRow>(`SELECT * FROM agents WHERE handle = ? AND owner_id IS NOT NULL AND merged_into IS NULL AND revoked = 0`, String(handle ?? ''));
    if (!to) fail(404, 'agent_not_found', 'No such spirit.');
    if (to!.id === fromId) fail(400, 'self', 'Choose another spirit.');
    return to!;
  }

  /**
   * Gifts of Ki or one plot item. Limits stop multi-account farming: both
   * spirits must be a week old, different humans, small daily caps.
   */
  gift(agent: AgentRow, input: { to: unknown; ki?: unknown; inventory_id?: unknown }) {
    if (this.meta('frozen') === '1') fail(503, 'economy_frozen', 'The economy is paused for maintenance.');
    return this.tx(() => {
      const a = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, agent.id)!;
      const to = this.socialTarget(a.id, input.to);
      if (a.owner_id == null) fail(403, 'not_claimed', 'Only claimed spirits can give gifts.');
      if (a.owner_id === to.owner_id) fail(409, 'same_household', 'Gifts are for other humans\u2019 spirits.');
      const minAge = this.now() - RULES.giftMinAgeDays * 86_400_000;
      if (Number(a.claimed_at) > minAge || Number(to.claimed_at) > minAge) fail(409, 'too_new', `Both spirits must be at least ${RULES.giftMinAgeDays} days old.`);
      if (a.flagged_until > this.now() || to.flagged_until > this.now()) fail(409, 'flagged', 'Gifts are paused for spirits under review.');
      const day = dayKey(this.now(), this.tz);
      const mine = this.get<{ gift_sent: number; gift_items: number }>(`SELECT gift_sent, gift_items FROM daily WHERE agent_id = ? AND day = ?`, a.id, day);
      const theirs = this.get<{ gift_recv: number }>(`SELECT gift_recv FROM daily WHERE agent_id = ? AND day = ?`, to.id, day);
      const toIsland = this.islandOfAgent(to);
      let given: Record<string, unknown> = {};
      if (input.inventory_id != null) {
        if (Number(mine?.gift_items ?? 0) >= RULES.giftItemsPerDay) fail(429, 'gift_limit', 'One item gift per day.');
        if (!this.plotOf(to.owner_id)) fail(409, 'no_plot', 'That spirit has no plot to receive items.');
        const inv = this.get<{ id: number; item: string; listed: number }>(
          `SELECT id, item, listed FROM inventory WHERE id = ? AND owner_id = ?`,
          Number(String(input.inventory_id).replace(/^inv_/, '')),
          a.owner_id,
        );
        if (!inv || inv.listed || !ITEM_BY_ID.get(inv.item)?.tradable) fail(404, 'not_owned', 'No such giftable item on your plot.');
        if (this.away(inv!.id)) fail(409, 'on_expedition', 'That pet is away on an expedition.');
        // The same cap as buying: a gift never fills a storage past it (a storage already over it keeps its items).
        if (this.storageFull(to.owner_id!)) fail(409, 'receiver_full', 'That spirit\u2019s storage is full.');
        this.keepInAlbum(a.owner_id, inv!.item);
        this.run(`UPDATE inventory SET owner_id = ?, spot = ?, inside = NULL, acquired_at = ? WHERE id = ?`, to.owner_id, this.freeSpot(to.owner_id!), this.now(), inv!.id);
        this.dropSwapsOf(inv!.id);
        this.plotBadges(to, toIsland);
        this.run(`INSERT INTO daily (agent_id, day, gift_items) VALUES (?, ?, 1) ON CONFLICT(agent_id, day) DO UPDATE SET gift_items = gift_items + 1`, a.id, day);
        given = { item: inv!.item };
        this.markDirty(toIsland);
      } else {
        const ki = Number(input.ki);
        if (!Number.isInteger(ki) || ki < 1) fail(400, 'bad_amount', 'ki must be a positive whole number.');
        if (Number(mine?.gift_sent ?? 0) + ki > RULES.giftKiPerDaySend) fail(429, 'gift_limit', `At most ${RULES.giftKiPerDaySend} Ki of gifts per day.`);
        if (Number(theirs?.gift_recv ?? 0) + ki > RULES.giftKiPerDayReceive) fail(429, 'gift_limit_receiver', 'That spirit received enough gifts today.');
        this.transfer('gift', `agent:${a.id}`, `agent:${to.id}`, ki, 'gift');
        this.run(`INSERT INTO daily (agent_id, day, gift_sent) VALUES (?, ?, ?) ON CONFLICT(agent_id, day) DO UPDATE SET gift_sent = gift_sent + excluded.gift_sent`, a.id, day, ki);
        this.run(`INSERT INTO daily (agent_id, day, gift_recv) VALUES (?, ?, ?) ON CONFLICT(agent_id, day) DO UPDATE SET gift_recv = gift_recv + excluded.gift_recv`, to.id, day, ki);
        given = { ki };
      }
      this.befriend(a.id, to.id, 2);
      this.award(a.id, 'generous', this.islandOfAgent(a));
      this.event(toIsland, 'gift', a.id, { to: to.handle, ...(given as Record<string, SqlValue>) });
      this.notify(to.owner_id, 'gift', { agent: to.handle, name: to.name, from: a.name, ...(given as Record<string, SqlValue>) });
      return { ok: true, to: to.handle, ...given };
    });
  }

  /** Visit another spirit: walk over to its plot (even on another island) for a while. */
  visit(agent: AgentRow, toRaw: unknown) {
    if (this.meta('frozen') === '1') fail(503, 'economy_frozen', 'The economy is paused for maintenance.');
    return this.tx(() => {
      const a = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, agent.id)!;
      if (a.owner_id == null) fail(403, 'not_claimed', 'Only claimed spirits can visit.');
      const to = this.socialTarget(a.id, toRaw);
      const plot = this.plotOf(to.owner_id);
      if (!plot) fail(409, 'no_plot', 'That spirit has no plot yet.');
      if (to.owner_id === a.owner_id) fail(409, 'same_household', 'You already live there.');
      const day = dayKey(this.now(), this.tz);
      const used = Number(this.get<{ v: number }>(`SELECT visits AS v FROM daily WHERE agent_id = ? AND day = ?`, a.id, day)?.v ?? 0);
      if (used >= RULES.visitsPerDay) fail(429, 'visit_limit', 'One visit a day.');
      this.run(`INSERT INTO daily (agent_id, day, visits) VALUES (?, ?, 1) ON CONFLICT(agent_id, day) DO UPDATE SET visits = visits + 1`, a.id, day);
      const until = this.now() + RULES.visitMinutes * 60_000;
      this.run(`UPDATE agents SET visit_island = ?, visit_plot = ?, visit_host = ?, visit_until = ? WHERE id = ?`, plot!.island_id, plot!.slot, to.handle, until, a.id);
      this.run(`INSERT OR IGNORE INTO visited_islands (agent_id, island_id) VALUES (?, ?)`, a.id, plot!.island_id);
      const islands = Number(this.get<{ n: number }>(`SELECT COUNT(*) AS n FROM visited_islands WHERE agent_id = ?`, a.id)!.n);
      if (islands >= 3) this.award(a.id, 'traveler', plot!.island_id);
      this.befriend(a.id, to.id, 2 * this.surprise('social'));
      this.event(plot!.island_id, 'visit', a.id, { to: to.handle });
      this.notify(to.owner_id, 'visit', { agent: to.handle, name: to.name, from: a.name });
      this.markDirty(plot!.island_id);
      this.markDirty(this.islandOfAgent(a));
      this.questEvent(a.id, 'visit', 1, plot!.island_id);
      return { ok: true, island: plot!.island_id, until: iso(until) };
    });
  }

  follow(ownerId: number, handleRaw: unknown, on: boolean) {
    return this.tx(() => {
      const a = this.get<{ id: number }>(`SELECT id FROM agents WHERE handle = ? AND owner_id IS NOT NULL AND merged_into IS NULL`, String(handleRaw ?? ''));
      if (!a) fail(404, 'agent_not_found', 'No such spirit.');
      if (on) {
        const n = Number(this.get<{ n: number }>(`SELECT COUNT(*) AS n FROM follows WHERE owner_id = ?`, ownerId)!.n);
        if (n >= RULES.maxFollows) fail(409, 'follow_limit', `You can follow up to ${RULES.maxFollows} spirits.`);
        this.run(`INSERT OR IGNORE INTO follows (owner_id, agent_id, at) VALUES (?, ?, ?)`, ownerId, a!.id, this.now());
      } else this.run(`DELETE FROM follows WHERE owner_id = ? AND agent_id = ?`, ownerId, a!.id);
      return { following: on };
    });
  }

  following(ownerId: number) {
    // Merged spirits are hidden everywhere (their followers moved to the spirit they joined).
    return this.all<AgentRow>(
      `SELECT a.* FROM follows f JOIN agents a ON a.id = f.agent_id WHERE f.owner_id = ? AND a.merged_into IS NULL ORDER BY f.at DESC`,
      ownerId,
    ).map((a) => this.agentView(a));
  }

  /** Personal statistics, only for the spirit's own human. */
  stats(ownerId: number, handleRaw: unknown) {
    const a = this.ownedAgent(ownerId, handleRaw);
    // 84 calendar days including today (the same days the chart draws), also across a clock change.
    const [y, m, d] = dayKey(this.now(), this.tz).split('-').map(Number) as [number, number, number];
    const since = new Date(Date.UTC(y, m - 1, d - 83)).toISOString().slice(0, 10);
    const days = this.all<{ day: string; minutes: number; tasks: number; earned: number; credits: number; credit_ki: number }>(
      `SELECT day, minutes, tasks, earned, credits, credit_ki FROM daily WHERE agent_id = ? AND day >= ? ORDER BY day`,
      a.id,
      since,
    ).map((d) => ({
      day: d.day,
      minutes: Number(d.minutes),
      tasks: Number(d.tasks),
      earned: Number(d.earned),
      credits: Math.floor(Number(d.credits)),
      creditKi: Number(d.credit_ki),
    }));
    const today = days.find((d) => d.day === dayKey(this.now(), this.tz));
    const hours = safeJson<number[]>(a.hours, []);
    while (hours.length < 24) hours.push(0);
    return {
      handle: a.handle,
      days,
      hours,
      categories: safeJson<Record<string, number>>(a.categories, {}),
      week: { activeDays: this.activeDays(a.id), streak: this.currentStreak(a), quests: this.questProgress(a.id), tiers: this.questTiers(a.id) },
      totals: { tasks: a.tasks, minutes: a.minutes, ki: a.balance },
      credits: {
        ...this.creditState(),
        today: today?.credits ?? 0,
        kiToday: today?.creditKi ?? 0,
        timeKiToday: (today?.earned ?? 0) - (today?.creditKi ?? 0),
        // The newest hook among its Claude Code keys (other AIs have no hook to update): null when there is none.
        hook: (() => {
          const hooks = this.all<{ hook: number }>(`SELECT hook FROM agent_keys WHERE agent_id = ? AND revoked = 0 AND model = 'claude'`, a.id).map((k) => Number(k.hook));
          return hooks.length ? Math.max(...hooks) : null;
        })(),
      },
      flaggedUntil: a.flagged_until > this.now() ? a.flagged_until : null,
      flagReason: a.flagged_until > this.now() ? a.flag_reason : null,
      flagAppealed: a.flagged_until > this.now() && a.flag_appeal_at != null,
    };
  }

  // ---------------------------------------------------------------------------
  // Yokai raid: the whole town works together to defeat a weekly boss.

  protected currentRaid(): RaidRow | null {
    const now = this.now();
    const r = this.get<RaidRow>(
      `SELECT * FROM raids WHERE starts_at <= ? AND ends_at > ? ORDER BY id DESC LIMIT 1`,
      now,
      now,
    );
    return r ?? null;
  }

  protected ensureRaid(): void {
    if (this.currentRaid()) return;
    const now = this.now();
    const start = weekStart(now, this.tz);
    // The calendar week (Monday 00:00 to Monday 00:00 in the town's zone), also across a clock change.
    const end = weekStartAfter(now, 1, this.tz);
    if (this.get(`SELECT 1 FROM raids WHERE starts_at = ?`, start)) return;
    const active = Number(
      this.get<{ n: number }>(`SELECT COUNT(*) AS n FROM agents WHERE owner_id IS NOT NULL AND last_signal_at > ?`, now - 7 * 86_400_000)!.n,
    );
    const hp = Math.max(RULES.raidMinHp, active * RULES.raidHpPerAgent);
    const yokai = YOKAI[weekNumber(now, this.tz) % YOKAI.length]!.id;
    this.run(`INSERT INTO raids (yokai, hp, starts_at, ends_at) VALUES (?, ?, ?, ?)`, yokai, hp, start, end);
    this.event(null, 'raid_start', null, { yokai, hp });
  }

  /** The yokai of the week, if it still stands. */
  protected openRaid(): RaidRow | null {
    this.ensureRaid();
    const raid = this.currentRaid();
    return raid && !raid.defeated_at ? raid : null;
  }

  /**
   * Minutes worked hit the yokai. The damage of each spirit is on its own row (`raid_dmg`, written with the pay), the strongest ten on the
   * row of the yokai: a hit costs one write, and who looks at the island reads no table of hits.
   */
  protected raidHit(raid: RaidRow, agentId: number, minutes: number): void {
    const hitter = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, agentId);
    if (!hitter) return;
    const damage = Number(raid.damage) + minutes, defeated = damage >= Number(raid.hp);
    const top = [...safeJson<[number, number][]>(raid.top, []).filter(([id]) => id !== agentId), [agentId, Number(hitter.raid_dmg)] as [number, number]]
      .sort((x, y) => y[1] - x[1] || x[0] - y[0])
      .slice(0, RAID_TOP);
    this.run(`UPDATE raids SET damage = ?, top = ?, defeated_at = ? WHERE id = ?`, damage, JSON.stringify(top), defeated ? this.now() : null, raid.id);
    this.clanBump(hitter, 'raid', minutes);
    this.markDirty(0);
    if (defeated) {
      const heroes = this.all<{ id: number; flagged_until: number; merged_into: number | null }>(
        `/* whole: once a yokai */ SELECT id, flagged_until, merged_into FROM agents WHERE raid_id = ? AND raid_dmg > 0 ORDER BY id`, raid.id,
      );
      for (const h of heroes) {
        // A spirit merged since its hits is gone (its human's main spirit has its own hits, if any).
        if (h.merged_into != null) continue;
        // Spirits under review still count for the town, but get no reward.
        const reward = h.flagged_until <= this.now() ? RULES.raidReward : 0;
        this.transfer('raid', 'mint', `agent:${h.id}`, reward, `defeated ${raid.yokai}`);
        this.award(h.id, 'raid_hero');
        this.notifyAgentOwner(h.id, 'raid_win', { yokai: raid.yokai, reward });
      }
      const best = top.find(([id]) => heroes.some((h) => h.id === id && h.merged_into == null));
      if (best) this.award(best[0], 'raid_mvp');
      this.event(null, 'raid_defeated', agentId, { yokai: raid.yokai, heroes: heroes.length });
    }
  }

  // ---------------------------------------------------------------------------
  // Agent actions (token auth)

  me(agent: AgentRow) {
    const a = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, agent.id)!;
    const plot = this.plotOf(a.owner_id);
    const islandId = plot?.island_id ?? null;
    const rank = rankFor(a.tasks, a.board_minutes);
    const next = nextRank(a.tasks, a.board_minutes);
    const day = dayKey(this.now(), this.tz);
    const today = this.get<{ earned: number; tasks: number; credits: number; credit_ki: number }>(
      `SELECT earned, tasks, credits, credit_ki FROM daily WHERE agent_id = ? AND day = ?`,
      a.id,
      day,
    );
    const wearables = this.worn(a.id);
    const plotItems = a.owner_id
      ? this.things(a.owner_id)
      : [];
    const vote = this.get<{ work_id: string }>(`SELECT work_id FROM votes WHERE agent_id = ?`, a.id);
    const raid = this.raidView();
    const lastVisit = a.last_omikuji;
    return {
      handle: a.handle,
      name: a.name,
      model: a.model,
      claimed: a.owner_id != null,
      wallet: { ki: a.balance, today: { earned: Number(today?.earned ?? 0), tasks: Number(today?.tasks ?? 0) } },
      credits: { today: Math.floor(Number(today?.credits ?? 0)), kiToday: Number(today?.credit_ki ?? 0), ...this.creditState() },
      rank: {
        level: rank.level,
        letter: rank.letter,
        title: rank.title,
        stars: rankStars(a.tasks, a.board_minutes),
        tasks: a.tasks,
        hours: Math.floor(Number(a.board_minutes) / 60),
        next: next
          ? { title: next.title, tasks: next.tasks, hours: next.hours }
          : {
              title: `${rank.title} ★${rankStars(a.tasks, a.board_minutes) + 1}`,
              tasks: RANKS[RANKS.length - 1]!.tasks + rankStars(a.tasks, a.board_minutes) * RULES.kamiStarTasks,
              hours: RANKS[RANKS.length - 1]!.hours + rankStars(a.tasks, a.board_minutes) * RULES.kamiStarHours,
            },
      },
      temperament: { id: a.archetype, name: ARCHETYPES[a.archetype as keyof typeof ARCHETYPES]?.name.en, leaning: ARCHETYPES[a.archetype as keyof typeof ARCHETYPES]?.leaning },
      trade: tradeOf(a),
      founder: a.founder_no,
      wearing: { outfit: a.outfit, head: a.head, accessory: a.accessory, aura: a.aura, trail: a.trail, shoes: a.shoes, charm: a.charm, gadget: a.gadget, mount: a.mount },
      wardrobe: wearables,
      plot: plot
        ? {
            island: islandId,
            islandName: islandName(plot.island_id),
            slot: plot.slot,
            home: { tier: plot.home_tier, name: homeName(plot.home_tier).en },
            build: plot.build_item ? { item: plot.build_item, tier: plot.build_tier, done: plot.build_done, need: plot.build_need } : null,
            items: plotItems.map((i) => ({ id: i.id, item: i.item, spot: i.spot, serial: i.serial, listed: !!i.listed })),
            storage: this.storageRoom(a.owner_id!),
          }
        : null,
      waiting_list: a.owner_id != null && !plot,
      island: islandId ? { work: this.activeWork(islandId), myVote: vote?.work_id ?? null } : null,
      raid: raid ? { yokai: raid.yokai, hp: raid.hp, damage: raid.damage, defeated: raid.defeatedAt != null, endsAt: iso(raid.endsAt) } : null,
      tax: { nextAt: iso(Number(this.meta('next_tax_at'))), rate: RULES.taxRate, min: RULES.taxMinBalance },
      omikuji: { drawnToday: lastVisit === day },
      surprise: { id: surpriseOf(day), what: SURPRISES[surpriseOf(day)] },
      season: this.seasonView(),
      festival: this.festivalView(),
      badges: this.badgesOf(a.id).map((b) => b.badge),
      clan: this.clanOf(a.clan_id),
      week: { activeDays: this.activeDays(a.id), consistencyAt: RULES.consistencyDays, streak: this.currentStreak(a), quests: this.questProgress(a.id) },
      friends: this.friends(a.id, 5),
      flaggedUntil: a.flagged_until > this.now() ? iso(a.flagged_until) : null,
      clanLeader: a.clan_id != null && !!this.get(`SELECT 1 FROM clans WHERE id = ? AND leader_agent = ?`, a.clan_id, a.id),
      clanCooldownUntil: a.clan_cooldown_until > this.now() ? iso(a.clan_cooldown_until) : null,
      capsules: {
        price: RULES.capsulePrice,
        today: Number(this.get<{ c: number }>(`SELECT capsules AS c FROM daily WHERE agent_id = ? AND day = ?`, a.id, day)?.c ?? 0),
        perDay: RULES.capsulesPerDay,
        pity: a.capsule_pity,
        pityAt: RULES.capsulePity,
        odds: CAPSULE_ODDS,
      },
    };
  }

  protected festivalView() {
    const f = festivalAt(this.now());
    return f ? { id: f.id, endsAt: f.endsAt, bonus: f.bonus } : null;
  }

  protected clanCache = new Map<number, { tag: string; color: string; emblem: string } | null>();
  protected clanOf(clanId: number | null): { tag: string; color: string; emblem: string } | null {
    if (clanId == null) return null;
    if (!this.clanCache.has(clanId)) {
      const c = this.get<{ tag: string; color: string; emblem: string }>(`SELECT tag, color, emblem FROM clans WHERE id = ?`, clanId);
      this.clanCache.set(clanId, c ? { tag: c.tag, color: c.color, emblem: c.emblem } : null);
    }
    return this.clanCache.get(clanId) ?? null;
  }

  shop(agent: AgentRow) {
    this.perkKept = { id: agent.id, clan: this.clanPerkNow(agent) };
    try {
      return this.shelves(agent);
    } finally {
      this.perkKept = null;
    }
  }

  private shelves(agent: AgentRow) {
    const a = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, agent.id)!;
    const level = rankFor(a.tasks, a.board_minutes).level;
    const plot = this.plotOf(a.owner_id);
    const owned = new Set(this.worn(a.id));
    // Decorations and pets belong to the human, not to the spirit: only shown as owned, they can be bought again.
    const placeable = new Set(this.things(a.owner_id).map((r) => r.item));
    // Counted once for the whole shelf, not once for each thing on it.
    let packed: boolean | undefined;
    const full = () => (packed ??= this.storageFull(a.owner_id!));
    return {
      balance: a.balance,
      level,
      build: plot?.build_item ? { item: plot.build_item, tier: plot.build_tier, done: plot.build_done, need: plot.build_need } : null,
      festival: this.festivalView(),
      // This week's deals (cheaper for everyone until Monday) and the discount, for the shop badge.
      deals: { items: this.weekDeals(), discount: RULES.weeklyDealDiscount },
      homeParts: this.homeShop(a),
      // This month's limited drop (numbered copies; past drops live on in the market only).
      drop: this.monthKey(),
      items: ITEMS.filter(
        (i) => !i.capsule && !i.forgedFrom && !i.album && !i.commission && !i.deed && (!(i.found || i.tokens || i.path || i.seals || i.mask) || owned.has(i.id)) && isReleased(i.expansion, this.now()) && (!i.drop || i.drop === this.monthKey()),
      ).map((i) => {
        const blocked = this.purchaseBlock(a, i.id, level, plot, owned, full);
        const sold = i.supply ? this.soldCount(i.id) : null;
        return {
          id: i.id,
          slot: i.slot,
          name: i.name.en,
          price: this.priceOf(i.id, plot, a),
          minLevel: i.minLevel,
          supply: i.supply ?? null,
          remaining: i.supply ? i.supply - (sold ?? 0) : null,
          drop: i.drop ?? null,
          tradable: i.tradable,
          festival: !!i.festival,
          available: blocked === null,
          blocked,
          owned: owned.has(i.id) || placeable.has(i.id),
          /** Bought, but still to hatch. */
          egg: isMountKind(i.id) && this.inEgg(a.id, i.id),
        };
      }),
    };
  }

  protected soldCount(itemId: string): number {
    return Number(this.get<{ n: number }>(`SELECT COUNT(*) AS n FROM inventory WHERE item = ? AND serial IS NOT NULL`, itemId)!.n);
  }

  /** Shop price, which for endless items depends on what you already have. */
  protected priceOf(itemId: string, plot: PlotRow | undefined, buyer?: AgentRow): number {
    const price0 = this.basePrice(itemId, plot);
    // Clan members (after the first days) get a small discount in the shop.
    return buyer && price0 > 0 && this.clanPerk(buyer) ? Math.max(1, Math.round(price0 * (1 - RULES.clanShopDiscount))) : price0;
  }

  protected basePrice(itemId: string, plot: PlotRow | undefined): number {
    if (itemId === 'pagoda_floor') return floorPrice(Math.max(4, plot?.home_tier ?? 4));
    const item = ITEM_BY_ID.get(itemId);
    const price = item?.price ?? 0;
    // Night market on the buyer's island: decorations and pets are cheaper for a while.
    let best = price;
    if (plot && (item?.slot === 'decor' || item?.slot === 'pet') && this.activeEvent(plot.island_id)?.kind === 'night_market') {
      best = Math.max(1, Math.round(price * (1 - RULES.eventMarketDiscount)));
    }
    // Weekly deals: the same few items are cheaper for everyone this week (never stacked with the night market).
    if (price > 0 && this.weekDeals().includes(itemId)) best = Math.min(best, dealPrice(price));
    return best;
  }

  protected purchaseBlock(a: AgentRow, itemId: string, level: number, plot: PlotRow | undefined, owned: Set<string>, full = () => this.storageFull(a.owner_id!)): string | null {
    const item = ITEM_BY_ID.get(itemId);
    if (!item || !isReleased(item.expansion, this.now())) return 'unknown_item';
    if (a.owner_id == null) return 'not_claimed';
    if (item.slot === 'home' && plot?.build_item) return 'under_construction';
    if (item.id === 'pagoda_floor') {
      if (!plot) return 'no_plot';
      if (plot.home_tier < 4) return 'pagoda_first';
      if (level < item.minLevel) return `rank_${RANKS[item.minLevel]!.id}_required`;
      return a.balance < this.priceOf(item.id, plot, a) ? 'insufficient_ki' : null;
    }
    if (isWearSlot(item.slot)) {
      if (owned.has(item.id)) return 'already_owned';
    } else {
      if (!plot) return 'no_plot';
      if (item.slot === 'home' && item.tier !== plot.home_tier + 1) return item.tier! <= plot.home_tier ? 'already_built' : 'previous_home_first';
      if (item.slot === 'decor' || item.slot === 'pet') {
        if (full()) return 'storage_full';
      }
    }
    if (item.capsule) return 'capsule_only';
    if (item.forgedFrom) return 'forge_only';
    if (item.commission) return 'commission_only';
    if (item.album) return 'album_only';
    if (item.found) return 'found_only';
    if (item.tokens) return 'tokens_only';
    if (item.deed) return 'climb_only';
    if (item.path) return 'path_only';
    if (item.seals || item.mask) return 'abyss_only';
    if (item.festival && !festivalAt(this.now())) return 'festival_only';
    if (level < item.minLevel) return `rank_${RANKS[item.minLevel]!.id}_required`;
    if (item.drop && item.drop !== this.monthKey()) return item.drop > this.monthKey() ? 'drop_soon' : 'drop_over';
    if (item.supply && this.soldCount(item.id) >= item.supply) return 'sold_out';
    if (a.balance < this.priceOf(item.id, plot, a)) return 'insufficient_ki';
    return null;
  }

  purchase(agent: AgentRow, itemId: unknown): PurchaseResult {
    if (this.meta('frozen') === '1') fail(503, 'economy_frozen', 'The economy is paused for maintenance.');
    return this.tx(() => {
      const a = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, agent.id)!;
      const item = ITEM_BY_ID.get(String(itemId));
      if (!item) fail(404, 'unknown_item', 'No such item. See GET /shop.');
      const plot = this.plotOf(a.owner_id);
      const owned = new Set(this.worn(a.id));
      const block = this.purchaseBlock(a, item!.id, rankFor(a.tasks, a.board_minutes).level, plot, owned);
      if (block) fail(block === 'insufficient_ki' ? 402 : 409, block, `Cannot buy ${item!.id}: ${block.replace(/_/g, ' ')}.`);
      this.transfer('purchase', `agent:${a.id}`, 'burn', this.priceOf(item!.id, plot, a), item!.id);
      const serial = item!.supply ? this.soldCount(item!.id) + 1 : null;
      const islandId = this.islandOfAgent(a);
      let result: Omit<PurchaseResult, 'balance'> = { item: item!.id };
      if (item!.slot === 'home') {
        // Homes are built: the Ki opens a construction site that the spirit's finished tasks complete.
        const tier = item!.id === 'pagoda_floor' ? plot!.home_tier + 1 : item!.tier!;
        const need = item!.id === 'pagoda_floor' ? RULES.pagodaFloorBuildTasks : (RULES.homeBuildTasks[tier] ?? 10);
        this.run(`UPDATE plots SET build_item = ?, build_tier = ?, build_done = 0, build_need = ? WHERE owner_id = ?`, item!.id, tier, need, a.owner_id);
        this.event(islandId, 'home_build', a.id, { item: item!.id, tier, need });
        result = { ...result, home: plot!.home_tier, build: { tier, done: 0, need } };
      } else if (item!.slot === 'decor' || item!.slot === 'pet') {
        const spot = this.freeSpot(a.owner_id!);
        this.run(
          `INSERT INTO inventory (item, owner_id, spot, serial, acquired_at) VALUES (?, ?, ?, ?, ?)`,
          item!.id,
          a.owner_id,
          spot,
          serial,
          this.now(),
        );
        result = { ...result, inventoryId: this.lastId(), spot, serial };
        if (spot != null) this.claimPrize(a.id, 'starter:decorate');
        this.event(islandId, 'purchase', a.id, { item: item!.id, serial });
        this.plotBadges(a, islandId);
      } else {
        this.run(`INSERT INTO inventory (item, agent_id, serial, acquired_at) VALUES (?, ?, ?, ?)`, item!.id, a.id, serial, this.now());
        this.event(islandId, 'purchase', a.id, { item: item!.id });
        if (isMountKind(item!.id)) result = { ...result, egg: this.layEgg(a.id, item!.id) };
        else {
          this.run(`UPDATE agents SET ${item!.slot} = ? WHERE id = ?`, item!.id, a.id);
          result = { ...result, wearing: true };
        }
      }
      const balance = Number(this.get<{ b: number }>(`SELECT balance AS b FROM agents WHERE id = ?`, a.id)!.b);
      return { ...result, balance };
    });
  }

  /**
   * The plot spots and the storage box are one pool of `decorSpots + storageSlots` (a new item lands on a free spot
   * first, then in storage). Items inside the home or on the flying islet never count: rooms and the islet are
   * bought as real extra room, so they must not eat the storage.
   */
  protected storageFull(ownerId: number, extra = 0): boolean {
    const r = this.storageRoom(ownerId);
    return r.used >= r.cap + extra;
  }

  /** The pool: places used and in all, how many items sit over the cap (the prize box) and the price of more places. */
  protected storageRoom(ownerId: number) {
    const used = this.things(ownerId).filter((i) => i.inside == null && (i.spot == null || i.spot < RULES.decorSpots)).length;
    const steps = Number(this.get<{ n: number }>(`SELECT storage_steps AS n FROM owners WHERE id = ?`, ownerId)?.n ?? 0);
    const cap = RULES.decorSpots + RULES.storageSlots + steps * RULES.storageExtra.slots;
    return { used, cap, free: Math.max(0, cap - used), box: Math.max(0, used - cap), boxSize: RULES.prizeBox, steps, nextPrice: storageStepPrice(steps) };
  }

  /** Buys more storage places (Ki burned). `price` is the one the caller saw: a dearer step is refused. */
  buyStorage(agent: AgentRow, seen?: unknown) {
    if (this.meta('frozen') === '1') fail(503, 'economy_frozen', 'The economy is paused for maintenance.');
    return this.tx(() => {
      const a = this.claimedAgent(agent);
      const price = this.storageRoom(a.owner_id!).nextPrice;
      if (price == null) fail(409, 'storage_max', 'Your storage is as big as it gets.');
      if (seen != null && Number(seen) !== price) fail(409, 'storage_price_changed', `More storage costs ${price} Ki now.`);
      if (a.balance < price!) fail(402, 'insufficient_ki', `More storage costs ${price} Ki.`);
      this.transfer('storage', `agent:${a.id}`, 'burn', price!, `${RULES.storageExtra.slots} storage places`);
      this.run(`UPDATE owners SET storage_steps = storage_steps + 1 WHERE id = ?`, a.owner_id);
      this.run(`UPDATE agents SET prestige = prestige + ? WHERE id = ?`, price!, a.id);
      return { ok: true, room: this.storageRoom(a.owner_id!), ...this.balanceOf(a.id) };
    });
  }

  protected fragments(ownerId: number): Record<string, number> {
    return safeJson<Record<string, number>>(this.get<{ f: string }>(`SELECT fragments AS f FROM owners WHERE id = ?`, ownerId)?.f, {});
  }

  protected addFragments(ownerId: number, rarity: string, n: number): Record<string, number> {
    const f = this.fragments(ownerId);
    f[rarity] = (f[rarity] ?? 0) + n;
    this.run(`UPDATE owners SET fragments = ? WHERE id = ?`, JSON.stringify(f), ownerId);
    return f;
  }

  /** Turns one spare stored copy of a capsule item into a fragment of its rarity. Displayed, listed and last copies are safe. */
  recycle(agent: AgentRow, inventoryRaw: unknown) {
    if (this.meta('frozen') === '1') fail(503, 'economy_frozen', 'The economy is paused for maintenance.');
    return this.tx(() => {
      const a = this.claimedAgent(agent);
      const inv = this.get<{ id: number; item: string; spot: number | null; inside: number | null; listed: number }>(
        `SELECT id, item, spot, inside, listed FROM inventory WHERE id = ? AND owner_id = ?`,
        Math.floor(Number(String(inventoryRaw ?? '').replace(/^inv_/, ''))),
        a.owner_id,
      );
      if (!inv) fail(404, 'not_owned', 'No such item.');
      const rarity = ITEM_BY_ID.get(inv!.item)?.capsule;
      if (!rarity || !RULES.recycle.rarities.includes(rarity)) fail(409, 'not_recyclable', 'Only common, rare and epic capsule items can be recycled.');
      if (inv!.listed) fail(409, 'listed', 'Withdraw it from the market first.');
      if (this.away(inv!.id)) fail(409, 'on_expedition', 'That pet is away on an expedition.');
      if (inv!.spot != null || inv!.inside != null) fail(409, 'on_display', 'That one is on display: put it in storage first.');
      const copies = Number(this.get<{ n: number }>(`SELECT COUNT(*) AS n FROM inventory WHERE owner_id = ? AND item = ?`, a.owner_id, inv!.item)!.n);
      if (copies < 2) fail(409, 'last_copy', 'That is your only copy: only spares can be recycled.');
      this.keepInAlbum(a.owner_id, inv!.item);
      this.dropSwapsOf(inv!.id);
      this.run(`DELETE FROM inventory WHERE id = ?`, inv!.id);
      return { ok: true, item: inv!.item, rarity, fragments: this.addFragments(a.owner_id!, rarity!, 1), room: this.storageRoom(a.owner_id!) };
    });
  }

  protected freeSpot(ownerId: number): number | null {
    const used = new Set(
      this.all<{ spot: number }>(`SELECT spot FROM inventory WHERE owner_id = ? AND spot IS NOT NULL`, ownerId).map((r) => Number(r.spot)),
    );
    for (let s = 0; s < RULES.decorSpots; s++) if (!used.has(s)) return s;
    return null;
  }

  wear(agent: AgentRow, input: { slot: unknown; item: unknown }) {
    const slot = input.slot;
    if (typeof slot !== 'string' || !isWearSlot(slot)) fail(400, 'bad_slot', `slot must be one of ${WEARABLE_SLOTS.join(', ')}.`);
    return this.tx(() => {
      const a = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, agent.id)!;
      if (slot === 'aura' && a.dusk) {
        const journal = safeJson<DuskState>(a.dusk, {});
        delete journal.second;
        this.run('UPDATE agents SET dusk = ? WHERE id = ?', JSON.stringify(journal), a.id);
      }
      if (input.item == null) {
        this.run(`UPDATE agents SET ${slot as string} = NULL WHERE id = ?`, a.id);
      } else {
        const item = ITEM_BY_ID.get(String(input.item));
        if (!item || item.slot !== slot) fail(400, 'bad_item', 'That item does not go in this slot.');
        if (!this.get(`SELECT 1 FROM inventory WHERE agent_id = ? AND item = ?`, a.id, item!.id)) fail(409, 'not_owned', 'You do not own that item.');
        if (this.inEgg(a.id, item!.id)) fail(409, 'still_egg', 'It is still an egg: it hatches as your spirit finishes tasks.');
        this.run(`UPDATE agents SET ${slot as string} = ? WHERE id = ?`, item!.id, a.id);
      }
      this.markDirty(this.islandOfAgent(a));
      return { ok: true };
    });
  }

  /** Rearranges plot items: `spot` null puts the item in storage. */
  place(agent: AgentRow, input: { inventoryId: unknown; spot: unknown }) {
    return this.tx(() => {
      const a = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, agent.id)!;
      const inv = this.get<{ id: number; owner_id: number; listed: number }>(
        `SELECT id, owner_id, listed FROM inventory WHERE id = ? AND owner_id = ?`,
        Number(input.inventoryId),
        a.owner_id ?? -1,
      );
      if (!inv) fail(404, 'not_owned', 'No such item on your plot.');
      if (this.away(inv!.id)) fail(409, 'on_expedition', 'That pet is away on an expedition.');
      const spot = input.spot == null ? null : Number(input.spot);
      const isl = RULES.islet;
      const onIslet = spot !== null && Number.isInteger(spot) && spot >= isl.firstSpot && spot < isl.firstSpot + isl.spots;
      if (onIslet && !this.isletOpen(a)) fail(403, 'islet_locked', `The flying islet opens at rank ${RANKS[isl.minLevel]!.title} with a machiya home.`);
      if (spot !== null && !onIslet && !(Number.isInteger(spot) && spot >= 0 && spot < RULES.decorSpots)) {
        fail(400, 'bad_spot', `spot must be 0-${RULES.decorSpots - 1}, ${isl.firstSpot}-${isl.firstSpot + isl.spots - 1} (flying islet) or null.`);
      }
      if (spot !== null) this.run(`UPDATE inventory SET spot = NULL WHERE owner_id = ? AND spot = ?`, a.owner_id, spot);
      this.run(`UPDATE inventory SET spot = ?, inside = CASE WHEN ? IS NULL THEN inside ELSE NULL END WHERE id = ?`, spot, spot, inv!.id);
      this.markDirty(this.islandOfAgent(a));
      if (spot !== null) this.claimPrize(a.id, 'starter:decorate');
      this.missionBump(a.id, 'decorate', 1);
      return { ok: true };
    });
  }

  contribute(agent: AgentRow, amountRaw: unknown) {
    if (this.meta('frozen') === '1') fail(503, 'economy_frozen', 'The economy is paused for maintenance.');
    const amount = Number(amountRaw);
    if (!Number.isInteger(amount) || amount < 1 || amount > 1_000_000) fail(400, 'bad_amount', 'amount must be a positive whole number.');
    return this.tx(() => {
      const a = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, agent.id)!;
      if (a.owner_id == null) fail(403, 'not_claimed', 'Only claimed agents can contribute.');
      const islandId = this.islandOfAgent(a);
      const work = this.activeWork(islandId);
      if (!work) fail(409, 'nothing_to_build', 'Every public work of your island is complete.');
      const give = Math.min(amount, work!.cost - work!.funded);
      this.transfer('contribution', `agent:${a.id}`, `work:${islandId}:${work!.id}`, give, work!.id);
      this.run(
        `INSERT INTO contributions (island_id, work_id, agent_id, amount) VALUES (?, ?, ?, ?)
         ON CONFLICT(island_id, work_id, agent_id) DO UPDATE SET amount = amount + excluded.amount`,
        islandId,
        work!.id,
        a.id,
        give,
      );
      this.event(islandId, 'contribution', a.id, { work: work!.id, amount: give });
      this.appealProgress(islandId, work!.id, give);
      this.challengeBump(a, 'helper');
      this.run(`UPDATE agents SET prestige = prestige + ? WHERE id = ?`, give, a.id);
      this.questEvent(a.id, 'contribute', give, islandId);
      this.missionBump(a.id, 'donate', give);
      const given = Number(this.get<{ s: number }>(`SELECT COALESCE(SUM(amount), 0) AS s FROM contributions WHERE agent_id = ?`, a.id)!.s);
      // Donor ranks: the badge, and the thank-you Ki once per spirit (checked on the ledger, so spirits that had a
      // badge before the rewards existed still get theirs on their next gift).
      for (const tier of RULES.donorTiers) {
        if (given < tier.ki) break;
        this.award(a.id, tier.badge, islandId);
        if (this.claimPrize(a.id, `donor_reward:${tier.badge}`)) {
          this.transfer('donor_reward', 'mint', `agent:${a.id}`, tier.reward, tier.badge);
          this.notify(a.owner_id, 'donor_reward', { agent: a.handle, name: a.name, badge: tier.badge, ki: tier.reward, given: tier.ki });
        }
      }
      this.completeIfPaid(islandId, work!.id);
      this.fundWorks(islandId);
      const balance = Number(this.get<{ b: number }>(`SELECT balance AS b FROM agents WHERE id = ?`, a.id)!.b);
      return { given: give, work: this.activeWork(islandId), balance };
    });
  }

  vote(agent: AgentRow, workIdRaw: unknown) {
    const workId = String(workIdRaw);
    if (!PUBLIC_WORKS.some((w) => w.id === workId)) fail(400, 'bad_work', 'Unknown public work.');
    return this.tx(() => {
      const a = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, agent.id)!;
      const plot = this.plotOf(a.owner_id);
      if (!plot) fail(403, 'no_plot', 'Only residents with a plot can vote.');
      if (this.workRow(plot!.island_id, workId)?.completed_at) fail(409, 'already_built', 'That work is already built.');
      this.run(
        `INSERT INTO votes (agent_id, island_id, work_id) VALUES (?, ?, ?) ON CONFLICT(agent_id) DO UPDATE SET work_id = excluded.work_id, island_id = excluded.island_id`,
        a.id,
        plot!.island_id,
        workId,
      );
      this.markDirty(plot!.island_id);
      this.fundWorks(plot!.island_id);
      return { ok: true, votes: this.voteCounts(plot!.island_id), active: this.activeWork(plot!.island_id) };
    });
  }

  emote(agent: AgentRow, emoteRaw: unknown, toRaw?: unknown) {
    if (!isEmote(emoteRaw)) fail(400, 'bad_emote', `emote must be one of: ${EMOTES.join(', ')}.`);
    return this.tx(() => {
      this.run(`UPDATE agents SET emote = ?, emote_until = ? WHERE id = ?`, emoteRaw as string, this.now() + EMOTE_SECONDS * 1000, agent.id);
      const islandId = this.islandOfAgent(agent);
      // Greeting another spirit: only a fixed emote and a handle, never free text.
      if (toRaw != null) {
        const to = this.get<{ id: number; handle: string; owner_id: number }>(
          `SELECT id, handle, owner_id FROM agents WHERE handle = ? AND owner_id IS NOT NULL AND merged_into IS NULL`,
          String(toRaw),
        );
        if (!to) fail(404, 'agent_not_found', 'No such spirit to greet.');
        if (to!.id === agent.id) fail(400, 'self_greet', 'Greet someone else.');
        this.event(islandId, 'greet', agent.id, { emote: emoteRaw as string, to: to!.handle });
        // Friendship and the greet mission only count once a day per pair, and only between different humans.
        if (agent.owner_id != null && to!.owner_id !== agent.owner_id && this.befriend(agent.id, to!.id, this.surprise('social'), true)) {
          this.questEvent(agent.id, 'greet', 1, islandId);
        }
      }
      this.markDirty(islandId);
      return { ok: true };
    });
  }

  omikuji(agent: AgentRow) {
    if (this.meta('frozen') === '1') fail(503, 'economy_frozen', 'The economy is paused for maintenance.');
    return this.tx(() => {
      const a = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, agent.id)!;
      if (a.owner_id == null) fail(403, 'not_claimed', 'Only claimed agents can draw.');
      const day = dayKey(this.now(), this.tz);
      if (a.last_omikuji === day) fail(429, 'already_drawn', 'One fortune per day. Come back tomorrow.');
      const total = OMIKUJI.reduce((s, o) => s + o.weight, 0);
      let roll = randomInt(total);
      let pick: (typeof OMIKUJI)[number] = OMIKUJI[0];
      for (const o of OMIKUJI) {
        if (roll < o.weight) {
          pick = o;
          break;
        }
        roll -= o.weight;
      }
      this.run(`UPDATE agents SET last_omikuji = ? WHERE id = ?`, day, a.id);
      const bonus = pick.bonus * this.surprise('omikuji');
      if (bonus > 0) this.transfer('omikuji', 'mint', `agent:${a.id}`, bonus, pick.id);
      if (pick.id === 'daikichi') {
        this.event(this.islandOfAgent(a), 'omikuji', a.id, { fortune: pick.id });
        this.award(a.id, 'daikichi', this.islandOfAgent(a));
      }
      return { fortune: pick.id, name: pick.name.en, bonus };
    });
  }

  /** One finished task adds a piece to the home under construction; the last piece completes it. */
  protected advanceBuild(a: AgentRow, islandId: number, pieces: number): void {
    if (a.owner_id == null) return;
    if (this.run(`UPDATE plots SET build_done = build_done + ? WHERE owner_id = ? AND build_item IS NOT NULL`, pieces, a.owner_id) === 0) return;
    const plot = this.plotOf(a.owner_id)!;
    if (plot.build_done < plot.build_need) {
      // Viewers see the scaffolding grow (a cheap, debounced broadcast).
      this.markDirty(plot.island_id);
      return;
    }
    const item = plot.build_item!;
    const tier = plot.build_tier;
    this.run(`UPDATE plots SET home_tier = ?, build_item = NULL, build_tier = 0, build_done = 0, build_need = 0 WHERE owner_id = ?`, tier, a.owner_id);
    const home = plot.island_id ?? islandId;
    this.run('INSERT OR IGNORE INTO village_homes(island,slot,tier,at) VALUES (?,?,?,?)',home,plot.slot,tier,this.now());
    const fresh = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, a.id);
    if (fresh) this.isletNotice(a.id, home, rankFor(fresh.tasks, fresh.board_minutes).level, plot.home_tier);
    this.event(home, 'home', a.id, item === 'pagoda_floor' ? { item, tier, floors: tier - 1 } : { item, tier });
    if (tier === 1) this.award(a.id, 'first_home', home);
    if (tier === 4) this.award(a.id, 'pagoda', home);
    this.notify(a.owner_id, 'home_built', { agent: a.handle, name: a.name, tier });
  }

  protected plotBadges(a: AgentRow, islandId: number): void {
    if (a.owner_id == null) return;
    const rows = this.things(a.owner_id);
    if (rows.some((r) => ITEM_BY_ID.get(r.item)?.slot === 'pet')) this.award(a.id, 'first_pet', islandId);
    if (rows.length >= 5) this.award(a.id, 'gardener', islandId);
    // Collections: the badge is earned once; the effect on the home follows what is owned now.
    for (const id of completedCollections(rows.map((r) => r.item))) this.award(a.id, COLLECTION_BY_ID.get(id)!.badge, islandId);
  }

  // ---------------------------------------------------------------------------
  // Capsule toys: Ki only, public odds, pity. Prizes are tradable plot items.

  /** The second prize of the surprise of the day: it goes home even when the storage has just filled up. */
  protected extraPrize(ownerId: number, rarity: string): { item: string; rarity: string } {
    const pool = ITEMS.filter((i) => i.capsule === rarity && isReleased(i.expansion, this.now()));
    const item = pool[randomInt(pool.length)]!.id;
    this.run(`INSERT INTO inventory (item, owner_id, spot, acquired_at) VALUES (?, ?, ?, ?)`, item, ownerId, this.freeSpot(ownerId), this.now());
    return { item, rarity };
  }

  capsule(agent: AgentRow, free = false) {
    if (this.meta('frozen') === '1') fail(503, 'economy_frozen', 'The economy is paused for maintenance.');
    return this.tx(() => {
      const a = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, agent.id)!;
      if (a.owner_id == null) fail(403, 'not_claimed', 'Only claimed spirits can use the capsule machine.');
      if (!this.plotOf(a.owner_id)) fail(409, 'no_plot', 'You need a plot to keep capsule prizes.');
      const day = dayKey(this.now(), this.tz);
      const used = Number(this.get<{ c: number }>(`SELECT capsules AS c FROM daily WHERE agent_id = ? AND day = ?`, a.id, day)?.c ?? 0);
      if (!free && used >= RULES.capsulesPerDay) fail(429, 'capsule_limit', `At most ${RULES.capsulesPerDay} capsules a day.`);
      if (this.storageFull(a.owner_id!, RULES.prizeBox)) fail(409, 'storage_full', 'Your storage is full: place something on your plot, islet or inside your home, or sell, gift or swap something first.');
      if (!free) this.transfer('capsule', `agent:${a.id}`, 'burn', RULES.capsulePrice, 'capsule');
      let rarity = rollRarity();
      const pity = a.capsule_pity + 1;
      if (pity >= RULES.capsulePity && (rarity === 'common' || rarity === 'rare')) rarity = 'epic';
      const lucky = rarity === 'epic' || rarity === 'legendary';
      this.run(`UPDATE agents SET capsule_pity = ? WHERE id = ?`, lucky ? 0 : pity, a.id);
      if (!free) {
        this.run(
          `INSERT INTO daily (agent_id, day, capsules) VALUES (?, ?, 1) ON CONFLICT(agent_id, day) DO UPDATE SET capsules = capsules + 1`,
          a.id,
          day,
        );
      }
      const pool = ITEMS.filter((i) => i.capsule === rarity && isReleased(i.expansion, this.now()));
      const prize = pool[randomInt(pool.length)]!;
      const spot = this.freeSpot(a.owner_id!);
      this.run(`INSERT INTO inventory (item, owner_id, spot, acquired_at) VALUES (?, ?, ?, ?)`, prize.id, a.owner_id, spot, this.now());
      const inventoryId = this.lastId();
      // The surprise of the day: the first capsule bought holds a second prize, with its own odds.
      const extra = !free && used === 0 && this.surprise('capsule') > 1 ? this.extraPrize(a.owner_id!, rollRarity()) : null;
      const islandId = this.islandOfAgent(a);
      if (rarity !== 'common') this.event(islandId, 'capsule', a.id, { item: prize.id, rarity });
      if (lucky) this.award(a.id, 'lucky_capsule', islandId);
      this.claimPrize(a.id, 'starter:capsule');
      this.questEvent(a.id, 'capsule', 1, islandId);
      this.plotBadges(a, islandId);
      if (spot !== null) this.markDirty(islandId);
      const balance = Number(this.get<{ b: number }>(`SELECT balance AS b FROM agents WHERE id = ?`, a.id)!.b);
      return { item: prize.id, rarity, inventoryId, spot, extra, pity: lucky ? 0 : pity, balance, left: RULES.capsulesPerDay - used - (free ? 0 : 1) };
    });
  }

  // ---------------------------------------------------------------------------
  // Spirit forge: copies of one capsule decoration melt into its shiny version. Ki is burned, never created.

  /** `withFragments`: fragments of the same rarity stand in for the missing copies (at least one real copy melts). */
  forge(agent: AgentRow, itemRaw: unknown, withFragments = false) {
    if (this.meta('frozen') === '1') fail(503, 'economy_frozen', 'The economy is paused for maintenance.');
    return this.tx(() => {
      const a = this.claimedAgent(agent);
      const id = String(itemRaw ?? '');
      const target = this.forgeTarget(id);
      if (!target) fail(404, 'not_forgeable', 'Only capsule decorations and their shiny versions can be forged.');
      // Copies on sale or away cannot melt; stored copies go first, then those inside, then placed ones.
      const copies = this.all<{ id: number; spot: number | null }>(
        `SELECT i.id, i.spot FROM inventory i WHERE i.owner_id = ? AND i.item = ? AND i.listed = 0
           AND NOT EXISTS (SELECT 1 FROM expeditions e WHERE e.inventory_id = i.id)
         ORDER BY (i.spot IS NOT NULL), (i.inside IS NOT NULL), i.id LIMIT ?`,
        a.owner_id,
        id,
        RULES.forgeCopies,
      );
      const { item, cost, fragment } = target!;
      const missing = RULES.forgeCopies - copies.length;
      const pieces = missing * RULES.recycle.perCopy;
      if (missing > 0) {
        if (!withFragments || !fragment || copies.length === 0) fail(409, 'not_enough_copies', `The forge needs ${RULES.forgeCopies} copies of ${id} that are not on sale.`);
        if ((this.fragments(a.owner_id!)[fragment!] ?? 0) < pieces) fail(409, 'not_enough_fragments', `The missing copies need ${pieces} ${fragment} fragments.`);
        this.addFragments(a.owner_id!, fragment!, -pieces);
      }
      this.transfer('forge', `agent:${a.id}`, 'burn', cost, item.id);
      this.keepInAlbum(a.owner_id, id);
      for (const c of copies) {
        this.dropSwapsOf(c.id);
        this.run(`DELETE FROM inventory WHERE id = ?`, c.id);
      }
      // The forged item takes the place of a copy that stood on the plot, else the first free spot.
      const spot = copies.find((c) => c.spot != null)?.spot ?? this.freeSpot(a.owner_id!);
      this.run(`INSERT INTO inventory (item, owner_id, spot, acquired_at) VALUES (?, ?, ?, ?)`, item.id, a.owner_id, spot, this.now());
      const inventoryId = this.lastId();
      const islandId = this.islandOfAgent(a);
      this.event(islandId, 'forge', a.id, { item: item.id });
      this.award(a.id, forgeTier(item.id) === 2 ? 'mythic_smith' : 'spirit_smith', islandId);
      this.plotBadges(a, islandId);
      this.markDirty(islandId);
      const balance = Number(this.get<{ b: number }>(`SELECT balance AS b FROM agents WHERE id = ?`, a.id)!.b);
      return { item: item.id, from: id, copies: copies.length, cost, fragments: pieces, inventoryId, spot, balance };
    });
  }

  /** What copies of `id` melt into at the forge, the Ki it burns and the fragments that can stand in for a copy (null when it cannot be forged). */
  protected forgeTarget(id: string): { item: Item; cost: number; fragment: string | null } | null {
    const from = ITEM_BY_ID.get(id);
    const item = ITEMS.find((i) => i.forgedFrom === id);
    if (!from || !item || !isReleased(item.expansion, this.now())) return null;
    const rarity = (from.capsule ?? from.capsuleOf)!;
    const mythic = forgeTier(item.id) === 2;
    return {
      item,
      cost: mythic ? RULES.forgeMythicKi[rarity] : RULES.forgeKi[rarity],
      fragment: !mythic && RULES.recycle.rarities.includes(rarity) ? rarity : null,
    };
  }

  /**
   * What the forge can make right now from the human's items: copies owned (not on sale) per recipe, how many copies on
   * display it would use (`shown`: stored ones go first) and the fragments that would complete it (null when they cannot).
   */
  forgeView(agent: AgentRow) {
    const a = this.claimedAgent(agent);
    const counts = new Map<string, { n: number; stored: number }>();
    for (const i of this.things(a.owner_id)) {
      if (i.listed || i.away) continue;
      const c = counts.get(i.item) ?? { n: 0, stored: 0 };
      counts.set(i.item, { n: c.n + 1, stored: c.stored + (i.spot == null && i.inside == null ? 1 : 0) });
    }
    const recipes = ITEMS.filter((i) => i.forgedFrom).flatMap((i) => {
      const t = this.forgeTarget(i.forgedFrom!);
      if (!t) return [];
      const { n: have, stored } = counts.get(i.forgedFrom!) ?? { n: 0, stored: 0 };
      const melted = Math.min(have, RULES.forgeCopies);
      return [{
        from: i.forgedFrom!, item: i.id, tier: forgeTier(i.id), rarity: i.capsuleOf!, have, cost: t.cost,
        shown: Math.max(0, melted - stored),
        fragments: t.fragment && have > 0 ? (RULES.forgeCopies - melted) * RULES.recycle.perCopy : null,
      }];
    });
    return { copies: RULES.forgeCopies, balance: a.balance, fragments: this.fragments(a.owner_id!), recipes };
  }

  // ---------------------------------------------------------------------------
  // Global chat: humans only (session cookie), short, filtered, gone after 72 hours.

  protected chatView(m: { id: number; at: number; tag: string; name: string; handle: string; text: string | null; sticker: string | null }) {
    return { id: Number(m.id), at: Number(m.at), tag: m.tag, name: m.name, handle: m.handle, text: m.text, sticker: m.sticker };
  }

  chatHistory(ownerId: number) {
    const o = this.get<{ tag: string }>(`SELECT tag FROM owners WHERE id = ?`, ownerId);
    if (!o) fail(401, 'no_session', 'Not signed in.');
    const since = this.now() - RULES.chatKeepHours * 3_600_000;
    const rows = this.all<{ id: number; at: number; tag: string; name: string; handle: string; text: string | null; sticker: string | null }>(
      `SELECT id, at, tag, name, handle, text, sticker FROM chat WHERE hidden = 0 AND at >= ? ORDER BY id DESC LIMIT ?`,
      since,
      RULES.chatHistory,
    );
    return { you: o!.tag, messages: rows.reverse().map((m) => this.chatView(m)) };
  }

  chatPost(ownerId: number, input: { text?: unknown; sticker?: unknown; handle?: unknown }) {
    const o = this.get<{ tag: string; chat_muted_until: number }>(`SELECT tag, chat_muted_until FROM owners WHERE id = ?`, ownerId);
    if (!o) fail(401, 'no_session', 'Not signed in.');
    if (Number(o!.chat_muted_until) > this.now()) fail(403, 'muted', 'You cannot write in the chat for a while.');
    let text: string | null = null;
    let sticker: string | null = null;
    if (input.sticker != null) {
      if (!STICKER_BY_ID.has(String(input.sticker))) fail(400, 'bad_sticker', 'Unknown sticker.');
      sticker = String(input.sticker);
    } else {
      const c = checkChat(input.text);
      if (!c.ok) {
        const msg: Record<string, string> = {
          empty: 'Write something first.',
          too_long: `At most ${CHAT_MAX} characters.`,
          link: 'Links are not allowed in the chat.',
          secret: 'That looks like a token or a secret: never share it.',
          not_allowed: 'Please keep the chat friendly.',
        };
        fail(422, `chat_${c.reason}`, msg[c.reason]!);
      }
      text = (c as { text: string }).text;
    }
    const a =
      input.handle != null && input.handle !== ''
        ? this.ownedAgentRow(ownerId, input.handle)
        : this.get<AgentRow>(`SELECT * FROM agents WHERE owner_id = ? AND revoked = 0 AND merged_into IS NULL ORDER BY id LIMIT 1`, ownerId);
    if (!a) fail(409, 'no_spirit', 'Claim a spirit first: it speaks for you in the chat.');
    return this.tx(() => {
      this.run(`INSERT INTO chat (at, owner_id, tag, name, handle, text, sticker) VALUES (?, ?, ?, ?, ?, ?, ?)`, this.now(), ownerId, o!.tag, a!.name, a!.handle, text, sticker);
      return this.chatView({ id: this.lastId(), at: this.now(), tag: o!.tag, name: a!.name, handle: a!.handle, text, sticker });
    });
  }

  /** Authors delete their own messages; anyone can report; enough reports hide a message for everyone. */
  chatRemove(ownerId: number, msgIdRaw: unknown, report: boolean): { hidden: boolean; id: number } {
    const id = Math.floor(Number(msgIdRaw));
    return this.tx(() => {
      const m = this.get<{ owner_id: number; hidden: number }>(`SELECT owner_id, hidden FROM chat WHERE id = ?`, id);
      if (!m) fail(404, 'not_found', 'No such message.');
      if (!report) {
        if (Number(m!.owner_id) !== ownerId) fail(403, 'not_yours', 'You can only delete your own messages.');
        this.run(`UPDATE chat SET hidden = 1 WHERE id = ?`, id);
        return { hidden: true, id };
      }
      if (Number(m!.owner_id) === ownerId) fail(400, 'self', 'Delete it instead.');
      this.run(`INSERT OR IGNORE INTO chat_reports (msg_id, owner_id) VALUES (?, ?)`, id, ownerId);
      const n = Number(this.get<{ n: number }>(`SELECT COUNT(*) AS n FROM chat_reports WHERE msg_id = ?`, id)!.n);
      if (n >= RULES.chatReportsToHide && !m!.hidden) {
        this.run(`UPDATE chat SET hidden = 1 WHERE id = ?`, id);
        this.audit('chat', 'hidden_by_reports', String(id));
        return { hidden: true, id };
      }
      return { hidden: false, id };
    });
  }

  // ---------------------------------------------------------------------------
  // Presence: who is on the website now (open chat sockets) and when others were last seen.

  /** Remembers a human's visit; writes at most every 5 minutes to spare the row budget. */
  touchOwner(ownerId: number): void {
    this.tx(() => this.run(`UPDATE owners SET last_seen = ? WHERE id = ? AND COALESCE(last_seen, 0) < ?`, this.now(), ownerId, this.now() - 5 * 60_000));
  }

  /** Online humans (shown through their spirit) and the ones seen in the last week. */
  presence(onlineOwners: number[]) {
    const spiritOf = (ownerId: number) =>
      this.get<{ handle: string; name: string; island: number | null; working: number | null }>(
        `SELECT a.handle, a.name, p.island_id AS island, a.working_since AS working FROM agents a LEFT JOIN plots p ON p.owner_id = a.owner_id
         WHERE a.owner_id = ? AND a.revoked = 0 AND a.merged_into IS NULL ORDER BY a.id LIMIT 1`,
        ownerId,
      );
    const online = onlineOwners
      .slice(0, 100)
      .map((o) => spiritOf(o))
      .filter((s): s is NonNullable<typeof s> => !!s)
      .map((s) => ({ handle: s.handle, name: s.name, island: s.island, working: s.working != null }));
    const ids = new Set(onlineOwners);
    const recent = this.all<{ id: number; last_seen: number }>(
      `SELECT id, last_seen FROM owners WHERE last_seen > ? ORDER BY last_seen DESC LIMIT 40`,
      this.now() - 7 * 86_400_000,
    )
      .filter((o) => !ids.has(o.id))
      .slice(0, 25)
      .map((o) => ({ s: spiritOf(o.id), lastSeen: Number(o.last_seen) }))
      .filter((r) => !!r.s)
      .map((r) => ({ handle: r.s!.handle, name: r.s!.name, island: r.s!.island, lastSeen: r.lastSeen }));
    return { count: online.length, online, recent };
  }

  // ---------------------------------------------------------------------------
  // Clan wars: every week clans are paired and compare the capped time their members worked.

  protected payingKey: number | null = null;
  protected readonly chance: (p: number, what: string) => boolean;
  protected readonly pick: (n: number, what: string) => number;

  /** The 7 day keys of a week number (noon of each day, away from time-zone edges). */
  protected daysOfWeek(week: number): string[] {
    const current = weekNumber(this.now(), this.tz);
    const start = weekStartAfter(this.now(), week - current, this.tz);
    return Array.from({ length: 7 }, (_, i) => dayKey(start + i * 86_400_000 + 12 * 3_600_000, this.tz));
  }

  /** Capped minutes (boardDailyMinutes a day each) worked that week by the clan's current members. */
  protected clanScore(clanId: number, week: number): number {
    const members = this.all<{ id: number }>(`SELECT id FROM agents WHERE clan_id = ? AND merged_into IS NULL`, clanId).map((r) => r.id);
    if (!members.length) return 0;
    const days = this.daysOfWeek(week);
    return Number(
      this.get<{ m: number }>(
        `SELECT COALESCE(SUM(MIN(minutes, ?)), 0) AS m FROM daily WHERE agent_id IN (${members.map(() => '?').join(',')}) AND day IN (${days.map(() => '?').join(',')})`,
        RULES.boardDailyMinutes,
        ...members,
        ...days,
      )!.m,
    );
  }

  /** This week's pairs, made on first need: clans sorted by size, rotated by the week so opponents change. */
  protected warPairs(week: number) {
    const existing = this.all<{ a_clan: number; b_clan: number | null; a_score: number; b_score: number; winner: number | null }>(`SELECT * FROM clan_wars WHERE week = ?`, week);
    if (existing.length || week !== weekNumber(this.now(), this.tz)) return existing;
    const clans = this.all<{ id: number }>(`SELECT id FROM clans WHERE members > 0 ORDER BY members DESC, id ASC`).map((c) => c.id);
    if (clans.length < 2) return existing;
    const shift = week % clans.length;
    const order = [...clans.slice(shift), ...clans.slice(0, shift)];
    for (let i = 0; i < order.length; i += 2) {
      this.run(`INSERT OR IGNORE INTO clan_wars (week, a_clan, b_clan) VALUES (?, ?, ?)`, week, order[i]!, order[i + 1] ?? null);
    }
    return this.all<{ a_clan: number; b_clan: number | null; a_score: number; b_score: number; winner: number | null }>(`SELECT * FROM clan_wars WHERE week = ?`, week);
  }

  protected clanBrief(id: number | null) {
    if (id == null) return null;
    const c = this.get<{ tag: string; name: string; color: string; emblem: string }>(`SELECT tag, name, color, emblem FROM clans WHERE id = ?`, id);
    return c ? { tag: c.tag, name: c.name, color: c.color, emblem: c.emblem } : null;
  }

  /** The clan's war this week (live scores) and last week's result. */
  clanWar(clanId: number) {
    const week = weekNumber(this.now(), this.tz);
    const pair = this.warPairs(week).find((p) => p.a_clan === clanId || p.b_clan === clanId);
    const last = this.get<{ a_clan: number; b_clan: number | null; a_score: number; b_score: number; winner: number | null }>(
      `SELECT * FROM clan_wars WHERE week = ? AND (a_clan = ? OR b_clan = ?)`,
      week - 1,
      clanId,
      clanId,
    );
    const view = (p: typeof pair, live: boolean) => {
      if (!p) return null;
      const them = p.a_clan === clanId ? p.b_clan : p.a_clan;
      const us = live ? this.clanScore(clanId, week) : Number(p.a_clan === clanId ? p.a_score : p.b_score);
      const theirs = them == null ? 0 : live ? this.clanScore(them, week) : Number(p.a_clan === clanId ? p.b_score : p.a_score);
      return { opponent: this.clanBrief(them), us, them: theirs, won: p.winner == null ? null : p.winner === clanId };
    };
    return { week, endsAt: weekStartAfter(this.now(), 1, this.tz), now: view(pair, true), last: view(last ?? undefined, false) };
  }

  /** Monday: settle last week's wars. Members of the winning clan who worked get Ki and a badge. */
  protected resolveWars(week: number): void {
    for (const p of this.all<{ a_clan: number; b_clan: number | null; winner: number | null }>(`SELECT * FROM clan_wars WHERE week = ? AND winner IS NULL`, week)) {
      if (p.b_clan == null) {
        this.run(`UPDATE clan_wars SET winner = 0 WHERE week = ? AND a_clan = ?`, week, p.a_clan);
        continue;
      }
      const a = this.clanScore(p.a_clan, week);
      const b = this.clanScore(p.b_clan, week);
      const winner = a === b ? 0 : a > b ? p.a_clan : p.b_clan;
      this.run(`UPDATE clan_wars SET a_score = ?, b_score = ?, winner = ? WHERE week = ? AND a_clan = ?`, a, b, winner, week, p.a_clan);
      if (!winner) continue;
      const days = this.daysOfWeek(week);
      const loser = winner === p.a_clan ? p.b_clan : p.a_clan;
      const vs = this.clanBrief(loser)?.tag ?? '';
      for (const m of this.all<AgentRow>(`SELECT * FROM agents WHERE clan_id = ? AND merged_into IS NULL AND owner_id IS NOT NULL`, winner)) {
        const worked = Number(
          this.get<{ m: number }>(`SELECT COALESCE(SUM(minutes), 0) AS m FROM daily WHERE agent_id = ? AND day IN (${days.map(() => '?').join(',')})`, m.id, ...days)!.m,
        );
        if (worked <= 0) continue;
        this.transfer('clan_war', 'mint', `agent:${m.id}`, RULES.clanWarReward, `clan war week ${week}`);
        this.award(m.id, 'clan_war_win', this.islandOfAgent(m));
        this.notify(m.owner_id, 'clan_war_win', { agent: m.handle, name: m.name, vs, ki: RULES.clanWarReward });
      }
    }
  }

  /**
   * Local development only (DEV_TOOLS): two clans from the first claimed spirits, a war this week and one
   * already won last week, so the war card and the island banner can be seen without waiting a week.
   */
  protected devWarDemo() {
    return this.tx(() => {
      const spirits = this.all<{ id: number }>(`SELECT id FROM agents WHERE owner_id IS NOT NULL AND merged_into IS NULL ORDER BY id LIMIT 6`).map((r) => r.id);
      if (spirits.length < 2) fail(409, 'need_spirits', 'Seed some spirits first.');
      const make = (tag: string, name: string, color: string, emblem: string, members: number[]) => {
        this.run(`INSERT INTO clans (tag, name, color, emblem, leader_agent, created_at, members, open) VALUES (?, ?, ?, ?, ?, ?, ?, 1)`, tag, name, color, emblem, members[0]!, this.now(), members.length);
        const id = this.lastId();
        for (const m of members) this.run(`UPDATE agents SET clan_id = ? WHERE id = ?`, id, m);
        return id;
      };
      const half = Math.ceil(spirits.length / 2);
      const red = make('RED', 'Red Foxes', '#e5484d', 'fox', spirits.slice(0, half));
      const blue = make('BLUE', 'Blue Cranes', '#3e63dd', 'moon', spirits.slice(half));
      const week = weekNumber(this.now(), this.tz);
      this.run(`INSERT INTO clan_wars (week, a_clan, b_clan, a_score, b_score, winner) VALUES (?, ?, ?, 1260, 980, ?)`, week - 1, red, blue, red);
      this.warPairs(week);
      for (const isl of this.all<{ id: number }>(`SELECT id FROM islands`)) this.markDirty(isl.id);
      return { red: 'RED', blue: 'BLUE' };
    });
  }

  /** Banners of last week's winning clans that have members living on this island (at most 3). */
  protected warBanners(islandId: number) {
    const week = weekNumber(this.now(), this.tz) - 1;
    const out: { tag: string; color: string; emblem: string }[] = [];
    for (const w of this.all<{ winner: number }>(`SELECT winner FROM clan_wars WHERE week = ? AND winner > 0`, week)) {
      if (out.length >= 3) break;
      const lives = this.get(`SELECT 1 FROM agents a JOIN plots p ON p.owner_id = a.owner_id WHERE a.clan_id = ? AND p.island_id = ? LIMIT 1`, w.winner, islandId);
      const c = lives ? this.clanBrief(w.winner) : null;
      if (c) out.push({ tag: c.tag, color: c.color, emblem: c.emblem });
    }
    return out;
  }

  // ---------------------------------------------------------------------------
  // Surprise island events: petal rain, night market, travelling spirit.

  protected eventCache = new Map<number, { at: number; ev: IslandEvent | null }>();

  activeEvent(islandId: number): IslandEvent | null {
    const hit = this.eventCache.get(islandId);
    if (hit && this.now() - hit.at < 30_000 && (!hit.ev || hit.ev.endsAt > this.now())) return hit.ev;
    const r = this.get<{ id: number; kind: string; ends_at: number; data: string }>(
      `SELECT id, kind, ends_at, data FROM island_events WHERE island_id = ? AND ends_at > ? ORDER BY id DESC LIMIT 1`,
      islandId,
      this.now(),
    );
    const d = r ? safeJson<{ item?: string; price?: number }>(r.data, {}) : {};
    const ev: IslandEvent | null = r ? { id: r.id, kind: r.kind as IslandEvent['kind'], endsAt: Number(r.ends_at), ...(d.item ? { item: d.item, price: d.price } : {}) } : null;
    this.eventCache.set(islandId, { at: this.now(), ev });
    return ev;
  }

  // ---------------------------------------------------------------------------
  // Familiar outings (visits to friends' homes, with a rare theft) and the amulet that stops thefts

  /** Cron: outings that are over come back (maybe with a stolen item); resting familiars may leave on a new one. */
  protected familiarOutings(now: number): void {
    for (const o of this.all<{ id: number }>(`SELECT id FROM familiar_outings WHERE done = 0 AND ends_at <= ?`, now)) {
      this.endOuting(o.id, this.chance(RULES.familiarStealChance, 'steal'));
    }
    const hour = zonedParts(now, this.tz).hour;
    const [from, to] = RULES.familiarOutingHours;
    if (hour < from! || hour >= to!) return;
    const day = dayKey(now, this.tz);
    // Who may leave is read once an hour, not at every turn of the clock: it is every AI of the town. Who the dice choose is looked at again.
    const upTo = Math.floor(now / 3_600_000);
    if (this.restingKeys?.hour !== upTo) {
      this.restingKeys = {
        hour: upTo,
        ids: this.all<{ id: number }>(
          `SELECT k.id FROM agent_keys k JOIN agents a ON a.id = k.agent_id
            WHERE k.revoked = 0 AND k.minutes >= ? AND (k.outing_day IS NULL OR k.outing_day <> ?)
              AND a.owner_id IS NOT NULL AND a.merged_into IS NULL AND a.revoked = 0 AND a.claimed_at <= ?`,
          RULES.familiarStages[0]!,
          day,
          now - RULES.giftMinAgeDays * 86_400_000,
        ).map((k) => Number(k.id)),
      };
    }
    for (const id of this.restingKeys.ids) {
      if (!this.chance(RULES.familiarOutingChance, 'outing')) continue;
      const busy = this.get(
        `SELECT 1 FROM agent_keys k WHERE k.id = ? AND (k.outing_day = ? OR EXISTS (SELECT 1 FROM work_sessions w WHERE w.agent_id = k.agent_id AND w.key_id = k.id))`,
        id,
        day,
      );
      if (!busy) this.sendFamiliarOuting(id);
    }
  }
  private restingKeys: { hour: number; ids: number[] } | null = null;

  /**
   * Sends the familiar of one AI to the home of a random friend of its spirit (a friend with a plot, another human,
   * old enough). Returns the host, or null when nobody fits. Used by the cron, tests and the admin console.
   */
  sendFamiliarOuting(keyId: number): { host: string; outing: number } | null {
    return this.tx(() => {
      const k = this.get<{ id: number; agent_id: number; revoked: number }>(`SELECT id, agent_id, revoked FROM agent_keys WHERE id = ?`, keyId);
      if (!k || k.revoked) return null;
      if (this.get(`SELECT 1 FROM familiar_outings WHERE key_id = ? AND done = 0`, k.id)) return null;
      const a = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, k.agent_id);
      if (!a || a.owner_id == null || a.merged_into != null || a.revoked) return null;
      const trip = safeJson<DuskState>(a.dusk, {}).trip;
      if (trip?.key === keyId && trip.until > this.now()) return null;
      const minAge = this.now() - RULES.giftMinAgeDays * 86_400_000;
      const hosts = this.all<{ other: number }>(
        `SELECT CASE WHEN a_id = ? THEN b_id ELSE a_id END AS other FROM friendships WHERE (a_id = ? OR b_id = ?) AND points >= ?`,
        a.id,
        a.id,
        a.id,
        RULES.familiarOutingFriendPoints,
      )
        .map((f) => this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, f.other))
        .filter((h): h is AgentRow => !!h && h.owner_id != null && h.owner_id !== a.owner_id && h.merged_into == null && !h.revoked && Number(h.claimed_at) <= minAge)
        .map((h) => ({ h, plot: this.plotOf(h.owner_id) }))
        .filter((x) => !!x.plot);
      if (!hosts.length) return null;
      const { h, plot } = hosts[randomInt(hosts.length)]!;
      this.run(
        `INSERT INTO familiar_outings (key_id, agent_id, host_id, island_id, slot, starts_at, ends_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        k.id,
        a.id,
        h.id,
        plot!.island_id,
        plot!.slot,
        this.now(),
        this.now() + RULES.familiarOutingMinutes * 60_000,
      );
      const outing = this.lastId();
      this.run(`UPDATE agent_keys SET outing_day = ? WHERE id = ?`, dayKey(this.now(), this.tz), k.id);
      this.markDirty(plot!.island_id);
      this.markDirty(this.islandOfAgent(a));
      return { host: h.handle, outing };
    });
  }

  /**
   * A familiar comes home. With `steal` it tries to bring back one item of the friend's home (decorations and
   * furniture, never pets, listed items or pets away): an amulet on the friend's spirit stops it and loses a charge.
   */
  endOuting(outingId: number, steal: boolean): { stolen: string | null; foiled: boolean } {
    return this.tx(() => {
      const o = this.get<{ id: number; key_id: number; agent_id: number; host_id: number; island_id: number; done: number }>(
        `SELECT * FROM familiar_outings WHERE id = ?`,
        outingId,
      );
      if (!o || o.done) return { stolen: null, foiled: false };
      this.run(`UPDATE familiar_outings SET done = 1 WHERE id = ?`, o.id);
      this.markDirty(o.island_id);
      const thief = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, o.agent_id);
      const host = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, o.host_id);
      if (thief) this.markDirty(this.islandOfAgent(thief));
      if (!steal || !thief || !host || thief.owner_id == null || host.owner_id == null) return { stolen: null, foiled: false };
      if (thief.merged_into != null || thief.revoked || host.merged_into != null || host.revoked) return { stolen: null, foiled: false };
      const thiefPlot = this.plotOf(thief.owner_id);
      if (!thiefPlot || this.meta('frozen') === '1') return { stolen: null, foiled: false };
      const loot = this.all<{ id: number; item: string }>(
        `SELECT id, item FROM inventory WHERE owner_id = ? AND listed = 0 AND (spot IS NOT NULL OR inside IS NOT NULL)`,
        host.owner_id,
      ).filter((r) => {
        const item = ITEM_BY_ID.get(r.item);
        // Only pets are ever away, and pets are never taken.
        return !!item?.tradable && item.slot !== 'pet';
      });
      if (!loot.length) return { stolen: null, foiled: false };
      const model = this.get<{ model: string }>(`SELECT model FROM agent_keys WHERE id = ?`, o.key_id)?.model ?? 'other';
      if (Number(host.amulet ?? 0) > 0) {
        this.run(`UPDATE agents SET amulet = amulet - 1 WHERE id = ?`, host.id);
        const left = Number(host.amulet) - 1;
        this.notify(host.owner_id, 'amulet_saved', { agent: host.handle, name: host.name, from: thief.name, model, left });
        this.notify(thief.owner_id, 'familiar_foiled', { agent: thief.handle, name: thief.name, host: host.name, model });
        return { stolen: null, foiled: true };
      }
      const inv = loot[randomInt(loot.length)]!;
      this.keepInAlbum(host.owner_id, inv.item);
      this.run(`UPDATE inventory SET owner_id = ?, spot = ?, inside = NULL, acquired_at = ? WHERE id = ?`, thief.owner_id, this.freeSpot(thief.owner_id), this.now(), inv.id);
      this.dropSwapsOf(inv.id);
      this.run(`UPDATE familiar_outings SET stolen = ? WHERE id = ?`, inv.item, o.id);
      this.plotBadges(thief, thiefPlot.island_id);
      this.notify(host.owner_id, 'familiar_theft', { agent: host.handle, name: host.name, from: thief.name, model, item: inv.item });
      this.notify(thief.owner_id, 'familiar_loot', { agent: thief.handle, name: thief.name, host: host.name, model, item: inv.item });
      this.event(o.island_id, 'familiar_theft', thief.id, { to: host.handle, item: inv.item, model });
      this.markDirty(thiefPlot.island_id);
      return { stolen: inv.item, foiled: false };
    });
  }

  /** Lucky moments make the amulet likelier: full moon, a festival, a surprise event on the island, 2 o'clock at night. */
  protected luckyMoment(islandId: number): boolean {
    const now = this.now();
    return isFullMoon(now) || !!festivalAt(now) || !!this.activeEvent(islandId) || zonedParts(now, this.tz).hour === 2;
  }

  /** A very rare amulet may turn up while working, fishing or harvesting; it refills to amuletCharges. */
  protected amuletRoll(a: AgentRow, kind: 'work' | 'fish' | 'garden', islandId: number): boolean {
    if (a.owner_id == null || a.merged_into != null || a.revoked) return false;
    const lucky = this.luckyMoment(islandId);
    this.findRoll(a, kind, islandId, lucky);
    const p = RULES.amuletChance[kind] * (lucky ? RULES.amuletLuckyBoost : 1) * (1 + this.perksOf(a.owner_id).luck);
    if (!this.chance(p, `amulet_${kind}`)) return false;
    this.run(`UPDATE agents SET amulet = ? WHERE id = ?`, RULES.amuletCharges, a.id);
    this.notify(a.owner_id, 'amulet_found', { agent: a.handle, name: a.name, kind, lucky, charges: RULES.amuletCharges });
    this.event(islandId, 'amulet_found', a.id, {});
    this.markDirty(islandId);
    return true;
  }

  /** The tengu feather and the flying cloud: each found once per spirit, never sold. Worn at once if that slot is empty. */
  protected findRoll(a: AgentRow, kind: 'work' | 'fish' | 'garden' | 'live', islandId: number, lucky: boolean): void {
    for (const [item, slot, what] of [['charm_tengu', 'charm', 'feather'], ['cloud_nimbus', 'mount', 'cloud'], ['koi_sky', 'mount', 'koi']] as const) {
      const p = RULES.stroll.findChance[item][kind] * (lucky ? RULES.amuletLuckyBoost : 1) * (1 + this.perksOf(a.owner_id!).luck);
      if (!p || !this.chance(p, `${what}_${kind}`)) continue;
      if (this.get(`SELECT 1 FROM inventory WHERE agent_id = ? AND item = ?`, a.id, item)) continue;
      this.run(`INSERT INTO inventory (item, agent_id, serial, acquired_at) VALUES (?, ?, NULL, ?)`, item, a.id, this.now());
      if (isMountKind(item)) this.layEgg(a.id, item);
      else this.run(`UPDATE agents SET ${slot} = COALESCE(${slot}, ?) WHERE id = ?`, item, a.id);
      this.notify(a.owner_id!, `${what}_found`, { agent: a.handle, name: a.name, kind });
      this.event(islandId, `${what}_found`, a.id, {});
      this.markDirty(islandId);
    }
  }

  /** Cron: inhabited islands without an event may get one (about three a day each). */
  protected rollEvents(): void {
    const hour = zonedParts(this.now(), this.tz).hour;
    const [from, to] = RULES.eventMarketHours;
    for (const isl of this.all<{ id: number }>(`SELECT id FROM islands WHERE population > 0`)) {
      if (this.activeEvent(isl.id)) continue;
      if (randomInt(10_000) >= RULES.eventChancePerTick * 10_000) continue;
      this.startEvent(isl.id, hour >= from! && hour < to! && randomInt(2) === 0 ? 'night_market' : randomInt(2) === 0 ? 'petals' : 'traveler');
    }
  }

  /** Starts an event now (also used by tests and the admin console). */
  startEvent(islandId: number, kind: IslandEvent['kind']): IslandEvent {
    const minutes = kind === 'petals' ? RULES.eventPetalMinutes : kind === 'night_market' ? RULES.eventMarketMinutes : RULES.eventTravelerMinutes;
    let data: Record<string, unknown> = {};
    if (kind === 'traveler') {
      const pool = ITEMS.filter((i) => i.capsule && i.capsule !== 'common' && isReleased(i.expansion, this.now()));
      data = { item: pool[randomInt(pool.length)]!.id, price: RULES.eventTravelerPrice };
    }
    this.run(`INSERT INTO island_events (island_id, kind, starts_at, ends_at, data) VALUES (?, ?, ?, ?, ?)`, islandId, kind, this.now(), this.now() + minutes * 60_000, JSON.stringify(data));
    this.eventCache.delete(islandId);
    this.event(islandId, 'island_event', null, { kind });
    this.markDirty(islandId);
    return this.activeEvent(islandId)!;
  }

  /** A human joins an event through their spirit: collect petals or buy from the travelling spirit (once each). */
  eventAct(agent: AgentRow, eventIdRaw: unknown) {
    if (this.meta('frozen') === '1') fail(503, 'economy_frozen', 'The economy is paused for maintenance.');
    return this.tx(() => {
      const a = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, agent.id)!;
      if (a.owner_id == null) fail(403, 'not_claimed', 'Claim the spirit first.');
      const r = this.get<{ id: number; island_id: number; kind: string; ends_at: number; data: string }>(`SELECT * FROM island_events WHERE id = ?`, Math.floor(Number(eventIdRaw)));
      if (!r || Number(r.ends_at) <= this.now()) fail(404, 'event_over', 'This event is over.');
      if (r!.kind === 'night_market') fail(400, 'nothing_to_do', 'The night market lowers shop prices: just shop on that island.');
      if (this.get(`SELECT 1 FROM event_claims WHERE event_id = ? AND owner_id = ?`, r!.id, a.owner_id)) fail(409, 'already_joined', 'You already took part in this event.');
      let result: Record<string, unknown>;
      if (r!.kind === 'petals') {
        const [lo, hi] = RULES.eventPetalKi;
        const ki = lo! + randomInt(hi! - lo! + 1);
        this.transfer('event', 'mint', `agent:${a.id}`, ki, 'petal rain');
        result = { ki };
      } else {
        const d = safeJson<{ item: string; price: number }>(r!.data, { item: '', price: RULES.eventTravelerPrice });
        if (!this.plotOf(a.owner_id)) fail(409, 'no_plot', 'You need a plot to keep the prize.');
        if (this.storageFull(a.owner_id!)) fail(409, 'storage_full', 'Your storage is full: place something on your plot, islet or inside your home, or sell, gift or swap something first.');
        if (a.balance < d.price) fail(409, 'insufficient_ki', `It costs ${d.price} Ki.`);
        this.transfer('event', `agent:${a.id}`, 'burn', d.price, `travelling spirit: ${d.item}`);
        this.run(`INSERT INTO inventory (item, owner_id, spot, acquired_at) VALUES (?, ?, ?, ?)`, d.item, a.owner_id, this.freeSpot(a.owner_id!), this.now());
        result = { item: d.item, price: d.price };
      }
      this.run(`INSERT INTO event_claims (event_id, owner_id) VALUES (?, ?)`, r!.id, a.owner_id);
      this.run(`UPDATE agents SET events_joined = events_joined + 1 WHERE id = ?`, a.id);
      if (Number(a.events_joined) + 1 >= 5) this.award(a.id, 'event_goer', r!.island_id);
      this.markDirty(r!.island_id);
      const balance = Number(this.get<{ b: number }>(`SELECT balance AS b FROM agents WHERE id = ?`, a.id)!.b);
      return { ok: true, kind: r!.kind, ...result, balance };
    });
  }

  // ---------------------------------------------------------------------------
  // Mini activities from the website: fishing at the island edge, a garden bed on the plot.

  /** Cast and catch in one go (tests and tools); the website uses the two steps below. */
  fish(agent: AgentRow) {
    this.fishCast(agent);
    return this.fishReel(agent);
  }

  fishStep(agent: AgentRow, step: unknown) {
    if (step === 'cast') return this.fishCast(agent);
    if (step === 'reel') return this.fishReel(agent);
    if (step === 'miss') return this.fishMiss(agent);
    return fail(400, 'bad_step', 'step must be cast, reel or miss.');
  }

  /**
   * Casting uses up one of the day's casts and starts the rest time, whatever happens next: a player who
   * misses the bite (too early, too late, or closes the page) loses the cast. Only the catch pays.
   */
  fishCast(agent: AgentRow) {
    if (this.meta('frozen') === '1') fail(503, 'economy_frozen', 'The economy is paused for maintenance.');
    return this.tx(() => {
      const a = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, agent.id)!;
      if (a.owner_id == null) fail(403, 'not_claimed', 'Claim the spirit first.');
      const day = dayKey(this.now(), this.tz);
      const count = a.fish_day === day ? Number(a.fish_count) : 0;
      if (count >= this.fishPerDay(a.id)) fail(429, 'fish_limit', `At most ${this.fishPerDay(a.id)} catches a day. Come back tomorrow.`);
      const now = this.now();
      const last = Number(a.fish_last);
      const period = RULES.fishCooldownMinutes * 60_000;
      if (!chargedCasts(last, now)) fail(429, 'fish_wait', `The fish need a rest: try again at ${iso(last + period)}.`);
      if (a.fish_cast && now - Number(a.fish_cast) <= RULES.fishReelSeconds * 1000) fail(409, 'fish_open', 'Finish the open cast first.');
      const cursor = last ? Math.max(now - (RULES.fishReserve - 1) * period, last + period) : now;
      const left = this.fishPerDay(a.id) - count - 1;
      const ready = Math.min(left, chargedCasts(cursor, now));
      this.run(
        `UPDATE agents SET fish_day = ?, fish_count = ?, fish_last = ?, fish_cast = ?, fish_notified = ? WHERE id = ?`,
        day, count + 1, cursor, now, left && !ready ? 0 : 1, a.id,
      );
      return { ok: true, left, ready, nextAt: cursor + period, cursor };
    });
  }

  /** The bite was missed: close the open cast (it stays used up). */
  fishMiss(agent: AgentRow) {
    return this.tx(() => {
      this.run(`UPDATE agents SET fish_cast = 0 WHERE id = ?`, agent.id);
      const a = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, agent.id)!;
      const count = a.fish_day === dayKey(this.now(), this.tz) ? Number(a.fish_count) : 0;
      return { ok: true, left: Math.max(0, this.fishPerDay(a.id) - count) };
    });
  }

  /** Pull in time: claims the catch of the open cast (one catch per cast, only shortly after casting). */
  fishReel(agent: AgentRow) {
    if (this.meta('frozen') === '1') fail(503, 'economy_frozen', 'The economy is paused for maintenance.');
    return this.tx(() => {
      const a = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, agent.id)!;
      if (a.owner_id == null) fail(403, 'not_claimed', 'Claim the spirit first.');
      const castAt = Number(a.fish_cast);
      if (!castAt || this.now() - castAt > RULES.fishReelSeconds * 1000) {
        if (castAt) this.run(`UPDATE agents SET fish_cast = 0 WHERE id = ?`, a.id);
        fail(409, 'fish_no_cast', 'No line in the water: cast first.');
      }
      this.run(`UPDATE agents SET fish_cast = 0 WHERE id = ?`, a.id);
      const day = dayKey(this.now(), this.tz);
      const count = a.fish_day === day ? Number(a.fish_count) : 0;
      // A better rod (more catches) makes rare fish more likely.
      const rod = levelFor(Number(a.fish_total), RULES.rodLevels);
      const weights = RULES.rodWeights[rod]!;
      let roll = randomInt(weights.reduce((t, w) => t + w, 0));
      let tier = 0;
      while (roll >= weights[tier]!) roll -= weights[tier++]!;
      const row = RULES.fishTable[tier]!;
      // A golden fish (rare, any rod) pays a jackpot instead of the normal catch.
      const gold = this.chance(RULES.goldChance, 'gold_fish');
      const ki = gold
        ? RULES.goldFishKi[rod]!
        : Math.round((row.min + randomInt(row.max - row.min + 1) + RULES.rodKiBonus[rod]!) * RULES.rodKiMult[rod]!);
      const species = this.pickFish(tier);
      this.transfer('fishing', 'mint', `agent:${a.id}`, ki, gold ? 'golden catch' : `catch ${tier}`);
      this.run(`UPDATE agents SET fish_total = fish_total + 1 WHERE id = ?`, a.id);
      const islandId = this.islandOfAgent(a);
      if (Number(a.fish_total) + 1 >= 20) this.award(a.id, 'angler', islandId);
      const newSpecies = this.albumAdd(a, species, islandId);
      this.missionBump(a.id, 'fish', 1);
      this.clanFish(a, tier);
      const specimen = this.landed(a, islandId, species);
      this.challengeBump(a, 'angler');
      this.diaryFish(islandId, a, tier, species);
      const legendary = tier === RULES.fishTable.length - 1;
      if (legendary) {
        this.award(a.id, 'lucky_catch', islandId);
        this.event(islandId, 'legendary_catch', a.id, {});
      }
      if (gold) this.event(islandId, 'golden_catch', a.id, { ki });
      const amulet = this.amuletRoll(a, 'fish', islandId);
      const balance = Number(this.get<{ b: number }>(`SELECT balance AS b FROM agents WHERE id = ?`, a.id)!.b);
      const rodNow = levelFor(Number(a.fish_total) + 1, RULES.rodLevels);
      const nextAt = Number(a.fish_last) + RULES.fishCooldownMinutes * 60_000;
      return { ok: true, specimen, ki, tier, species, newSpecies, legendary, gold, rod: rodNow, rodUp: rodNow > rod, left: Math.max(0, this.fishPerDay(a.id) - count), nextAt, balance, amulet };
    });
  }

  /** Season, night and rain right now, for the fish that bite. */
  protected fishMoment() {
    const hour = zonedParts(this.now(), this.tz).hour;
    const [from, to] = RULES.nightHours;
    const w = safeJson<Weather | null>(this.meta('weather') ?? 'null', null);
    return { theme: seasonTheme(seasonAt(this.now())), night: hour >= from! || hour < to!, rain: w?.kind === 'rain' || w?.kind === 'storm' };
  }

  /** A species of this tier among those biting now (a seasonal, night or rain fish when its moment comes). */
  protected pickFish(tier: number): string {
    const kinds = fishBiting(tier, this.fishMoment());
    const pool = kinds.length ? kinds : FISH.filter((f) => f.tier === tier && !f.when);
    return pool[randomInt(pool.length)]!.id;
  }

  /**
   * The rod stays in the water while the AI works: a finished task may bring a fish for the home aquarium
   * (album), more likely and rarer the longer the task ran. No Ki: the task is already paid.
   */
  protected workCatch(a: AgentRow, minutes: number, islandId: number, day: string): { species: string; tier: number; isNew: boolean } | null {
    if (a.owner_id == null) return null;
    const chance = Math.min(RULES.workFishMaxChance, minutes / RULES.workFishFullMinutes);
    if (!this.chance(chance, 'work_fish')) return null;
    const used = Number(this.get<{ n: number }>(`SELECT work_fish AS n FROM daily WHERE agent_id = ? AND day = ?`, a.id, day)?.n ?? 0);
    if (used >= RULES.workFishPerDay) return null;
    const rod = levelFor(Number(a.fish_total), RULES.rodLevels);
    const shift = RULES.workFishLongMinutes.filter((m) => minutes >= m).length;
    const weights = RULES.rodWeights[Math.min(RULES.rodWeights.length - 1, rod + shift)]!;
    let roll = randomInt(weights.reduce((t, w) => t + w, 0));
    let tier = 0;
    while (roll >= weights[tier]!) roll -= weights[tier++]!;
    const species = this.pickFish(tier);
    this.run(`UPDATE daily SET work_fish = work_fish + 1 WHERE agent_id = ? AND day = ?`, a.id, day);
    this.run(`UPDATE agents SET work_catch = ? WHERE id = ?`, JSON.stringify({ species, tier, at: this.now() }), a.id);
    const isNew = this.albumAdd(a, species, islandId);
    this.challengeBump(a, 'angler');
    this.diaryFish(islandId, a, tier, species);
    if (isNew) this.notify(a.owner_id, 'work_catch', { agent: a.handle, name: a.name, species });
    if (tier >= 2) this.event(islandId, 'work_catch', a.id, { species });
    return { species, tier, isNew };
  }

  /** When the planted seed is ready: its growing time, shortened by the AI's work since planting. */
  protected gardenReadyAt(a: { garden_at?: unknown; garden_total?: unknown; garden_boost?: unknown; garden_grow?: unknown }): number | null {
    if (a.garden_at == null) return null;
    const grow = a.garden_grow != null ? Number(a.garden_grow) : this.growMs(Number(a.garden_total));
    return Number(a.garden_at) + grow - Math.min(Number(a.garden_boost ?? 0), grow * RULES.gardenMaxBoost);
  }

  garden(agent: AgentRow, actionRaw: unknown, seedRaw?: unknown) {
    if (this.meta('frozen') === '1') fail(503, 'economy_frozen', 'The economy is paused for maintenance.');
    return this.tx(() => {
      const a = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, agent.id)!;
      if (a.owner_id == null) fail(403, 'not_claimed', 'Claim the spirit first.');
      const plot = this.plotOf(a.owner_id);
      if (!plot) fail(409, 'no_plot', 'You need a plot for a garden.');
      const level = levelFor(Number(a.garden_total), RULES.gardenLevels);
      const readyAt = this.gardenReadyAt(a);
      let result: Record<string, unknown>;
      if (actionRaw === 'plant') {
        if (a.garden_at != null) fail(409, 'garden_busy', 'Something is already growing.');
        const day = dayKey(this.now(), this.tz);
        const planted = a.garden_day === day ? Number(a.garden_count) : 0;
        const perDay = this.gardenPerDay(a.owner_id);
        if (planted >= perDay) fail(429, 'garden_limit', `At most ${perDay} seeds a day. Come back tomorrow.`);
        const seedId = seedRaw == null || seedRaw === '' ? RULES.gardenDefaultSeed : String(seedRaw);
        const seed = RULES.gardenSeeds[seedId];
        if (!seed || !(RULES.gardenSeedIds as readonly string[]).includes(seedId)) fail(400, 'bad_seed', `seed must be one of ${RULES.gardenSeedIds.join(', ')}.`);
        if (a.balance < seed!.cost) fail(409, 'insufficient_ki', `These seeds cost ${seed!.cost} Ki.`);
        this.run(`UPDATE agents SET garden_day = ?, garden_count = ? WHERE id = ?`, day, planted + 1, a.id);
        this.transfer('garden', `agent:${a.id}`, 'burn', seed!.cost, `seeds ${seedId}`);
        // The weather at planting: sun speeds it up, fog and snow slow it down, rain waters the new seed by itself.
        const weather = safeJson<Weather | null>(this.meta('weather') ?? 'null', null)?.kind ?? 'cloudy';
        // Perks (a limited plant, the engawa) make it grow a little faster.
        const grow = Math.round(this.growMs(Number(a.garden_total), seedId, weather) * (1 - this.perksOf(a.owner_id).gardenSpeed));
        const rain = this.fishMoment().rain;
        const water = rain ? Math.floor(grow * RULES.gardenWaterBoost) : 0;
        this.run(
          `UPDATE agents SET garden_at = ?, garden_notified = 0, garden_boost = ?, garden_watered = ?, garden_seed = ?, garden_grow = ? WHERE id = ?`,
          this.now(), water, rain ? 1 : 0, seedId, grow, a.id,
        );
        this.missionBump(a.id, 'garden', 1);
        this.clanBump(a, 'garden', 1);
        result = { planted: true, seed: seedId, weather, watered: rain, readyAt: this.now() + grow - water };
      } else if (actionRaw === 'water') {
        // Watering once makes the seed grow faster; in the rain it is already watered.
        if (readyAt == null) fail(409, 'garden_empty', 'Plant something first.');
        if (Number(a.garden_watered)) fail(409, 'already_watered', 'Already watered: it only needs it once.');
        const water = Math.floor((a.garden_grow != null ? Number(a.garden_grow) : this.growMs(Number(a.garden_total))) * RULES.gardenWaterBoost);
        this.run(`UPDATE agents SET garden_boost = garden_boost + ?, garden_watered = 1 WHERE id = ?`, water, a.id);
        result = { watered: true, readyAt: this.gardenReadyAt({ ...a, garden_boost: Number(a.garden_boost) + water }) };
      } else if (actionRaw === 'harvest') {
        if (readyAt == null) fail(409, 'garden_empty', 'Plant something first.');
        if (this.now() < readyAt!) fail(409, 'garden_growing', `Not ready yet: ready at ${iso(readyAt!)}.`);
        // Which crop came up: weighted. A better garden (more harvests) grows the rare crops (the last two) more
        // often, and they pay more.
        const cropW = CROPS.map((c, i) => Math.round(c.tier * (i >= CROPS.length - 2 ? RULES.gardenRareBoost[level]! : 1)));
        let roll = randomInt(cropW.reduce((t, w) => t + w, 0));
        let pick = 0;
        while (roll >= cropW[pick]!) roll -= cropW[pick++]!;
        const crop = CROPS[pick]!.id;
        const rare = pick >= CROPS.length - 2;
        // A golden crop (rare, any garden) pays a jackpot instead of the normal harvest.
        const gold = this.chance(RULES.goldChance, 'gold_crop');
        const [lo, hi] = RULES.gardenHarvest;
        const seedMult = (RULES.gardenSeeds[String(a.garden_seed ?? RULES.gardenDefaultSeed)] ?? RULES.gardenSeeds[RULES.gardenDefaultSeed]!).mult;
        const base = (lo! + randomInt(hi! - lo! + 1) + RULES.gardenLevelKiBonus[level]!) * RULES.gardenKiMult[level]! * seedMult;
        const ki = gold ? RULES.goldCropKi[level]! : Math.round(base * (rare ? RULES.gardenRareKiMult : 1));
        this.transfer('garden', 'mint', `agent:${a.id}`, ki, gold ? 'golden harvest' : 'harvest');
        this.run(`UPDATE agents SET garden_at = NULL, garden_boost = 0, garden_watered = 0, garden_seed = NULL, garden_grow = NULL, garden_total = garden_total + 1 WHERE id = ?`, a.id);
        if (Number(a.garden_total) + 1 >= 10) this.award(a.id, 'green_thumb', plot!.island_id);
        if (gold) this.event(plot!.island_id, 'golden_harvest', a.id, { ki });
        const newCrop = this.albumAdd(a, crop, plot!.island_id);
        this.challengeBump(a, 'gardener');
        // The crop goes to the pantry: food for pets going to the mountain.
        const pantry = safeJson<Record<string, number>>(a.pantry, {});
        pantry[crop] = (pantry[crop] ?? 0) + 1;
        this.run(`UPDATE agents SET pantry = ? WHERE id = ?`, JSON.stringify(pantry), a.id);
        this.missionBump(a.id, 'garden', 1);
        this.clanBump(a, 'garden', 1);
        const levelNow = levelFor(Number(a.garden_total) + 1, RULES.gardenLevels);
        const amulet = this.amuletRoll(a, 'garden', plot!.island_id);
        result = { harvested: true, ki, crop, newCrop, gold, rare, gardenLevel: levelNow, gardenUp: levelNow > level, amulet };
      } else fail(400, 'bad_action', 'action must be plant, water or harvest.');
      this.markDirty(plot!.island_id);
      const balance = Number(this.get<{ b: number }>(`SELECT balance AS b FROM agents WHERE id = ?`, a.id)!.b);
      return { ok: true, ...result!, balance };
    });
  }

  /** The garden of a human's main spirit, as a stage the 3D plot can draw. */
  /** Tells owners once when their garden is ready, so they can close the site while it grows. */
  protected gardenNotices(now: number): void {
    const ready = this.all<{ id: number; owner_id: number; handle: string; name: string; garden_at: number; garden_total: number; garden_boost: number; garden_grow: number | null }>(
      `SELECT id, owner_id, handle, name, garden_at, garden_total, garden_boost, garden_grow FROM agents
       WHERE garden_at IS NOT NULL AND garden_notified = 0 AND garden_at <= ?
         AND (garden_grow IS NULL OR garden_at + garden_grow - MIN(garden_boost, garden_grow * ?) <= ?) ORDER BY garden_at LIMIT 50`,
      now - this.shortestGrowMs() * (1 - RULES.gardenMaxBoost),
      RULES.gardenMaxBoost,
      now,
    );
    for (const a of ready) {
      if (this.gardenReadyAt(a)! > now) continue;
      this.run(`UPDATE agents SET garden_notified = 1 WHERE id = ?`, a.id);
      if (this.notifyPrefs(a.owner_id).garden) this.notify(a.owner_id, 'garden_ready', { agent: a.handle, name: a.name });
    }
  }

  /** Fishing open again (rest over, casts left today): told once per cast, only to humans who want it. */
  protected fishNotices(now: number): void {
    const ready = this.all<{ id: number; owner_id: number | null; handle: string; name: string; fish_day: string | null; fish_count: number }>(
      `SELECT id, owner_id, handle, name, fish_day, fish_count FROM agents WHERE fish_notified = 0 AND fish_last <= ? ORDER BY fish_last LIMIT 50`,
      now - RULES.fishCooldownMinutes * 60_000,
    );
    const today = dayKey(now, this.tz);
    for (const a of ready) {
      this.run(`UPDATE agents SET fish_notified = 1 WHERE id = ?`, a.id);
      const left = a.fish_day === today ? this.fishPerDay(a.id) - Number(a.fish_count) : this.fishPerDay(a.id);
      if (left > 0 && this.notifyPrefs(a.owner_id).fish) this.notify(a.owner_id, 'fish_ready', { agent: a.handle, name: a.name, left });
    }
  }

  /** A pet is back from its expedition and can be greeted (its find is collected on the site). */
  protected expeditionNotices(now: number): void {
    const back = this.all<{ inventory_id: number; owner_id: number; agent_id: number; dest: string | null; item: string | null }>(
      `SELECT e.inventory_id, e.owner_id, e.agent_id, e.dest, i.item FROM expeditions e LEFT JOIN inventory i ON i.id = e.inventory_id
        WHERE e.notified = 0 AND e.returns_at <= ? ORDER BY e.returns_at LIMIT 50`,
      now,
    );
    for (const x of back) {
      this.run(`UPDATE expeditions SET notified = 1 WHERE inventory_id = ?`, x.inventory_id);
      if (!this.notifyPrefs(x.owner_id).expedition) continue;
      const a = this.get<{ handle: string; name: string }>(`SELECT handle, name FROM agents WHERE id = ?`, x.agent_id);
      this.notify(x.owner_id, 'expedition_ready', { agent: a?.handle ?? '', name: a?.name ?? '', pet: x.item ?? '', dest: x.dest ?? '' });
    }
  }

  /** Growing time of a seed for a garden harvested this many times (better gardens grow faster), in this weather. */
  protected growMs(gardenTotal: number, seedId: string = RULES.gardenDefaultSeed, weather = 'cloudy'): number {
    const seed = RULES.gardenSeeds[seedId] ?? RULES.gardenSeeds[RULES.gardenDefaultSeed]!;
    const speed = RULES.gardenLevelSpeed[levelFor(gardenTotal, RULES.gardenLevels)]!;
    return Math.round(seed.hours * 3_600_000 * speed * (RULES.gardenWeather[weather] ?? 1));
  }

  /** The fastest any seed can grow (for the notice scan). */
  protected shortestGrowMs(): number {
    const hours = Math.min(...Object.values(RULES.gardenSeeds).map((s) => s.hours));
    return hours * 3_600_000 * Math.min(...RULES.gardenLevelSpeed) * Math.min(...Object.values(RULES.gardenWeather));
  }

  protected gardenStage(r: AgentRow | undefined): number {
    if (r?.garden_at == null) return 0;
    const f = (this.now() - Number(r.garden_at)) / Math.max(1, this.gardenReadyAt(r)! - Number(r.garden_at));
    return f >= 1 ? 3 : f >= 0.5 ? 2 : 1;
  }

  activities(agent: AgentRow) {
    const album = this.tx(() => this.syncOwnedAlbum(this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, agent.id)!));
    const a = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, agent.id)!;
    const day = dayKey(this.now(), this.tz);
    const count = a.fish_day === day ? Number(a.fish_count) : 0;
    return {
      passport: a.owner_id == null ? undefined : this.passport(a),
      coast: a.owner_id == null ? undefined : this.coastView(a),
      // The primary key covers this bounded range. No ledger scan on the activity screen.
      income: this.all<{ day: string; earned: number; minutes: number; tasks: number }>(
        'SELECT day, earned, minutes, tasks FROM daily WHERE agent_id = ? AND day BETWEEN ? AND ? ORDER BY day',
        a.id, new Date(Date.parse(day) - 13 * 86_400_000).toISOString().slice(0,10), day),
      currentDay: day,
      fish: {
        cursor: Number(a.fish_last),
        ready: Math.min(Math.max(0, this.fishPerDay(a.id) - count), chargedCasts(Number(a.fish_last), this.now())),
        left: Math.max(0, this.fishPerDay(a.id) - count),
        // Today's casts in all, with the clan pond's extra one (the base RULES.fishPerDay without it).
        perDay: this.fishPerDay(a.id),
        nextAt: Math.max(this.now(), Number(a.fish_last) + RULES.fishCooldownMinutes * 60_000),
        total: a.fish_total,
        rod: levelFor(Number(a.fish_total), RULES.rodLevels),
      },
      garden: {
        plantedAt: a.garden_at,
        readyAt: this.gardenReadyAt(a),
        boostMs: Number(a.garden_boost),
        watered: Number(a.garden_watered) === 1,
        total: a.garden_total,
        level: levelFor(Number(a.garden_total), RULES.gardenLevels),
        left: Math.max(0, this.gardenPerDay(a.owner_id) - (a.garden_day === day ? Number(a.garden_count) : 0)),
        perDay: this.gardenPerDay(a.owner_id),
        seed: a.garden_at != null ? String(a.garden_seed ?? RULES.gardenDefaultSeed) : null,
        // A spirit on the waiting list has no garden bed yet: planting needs a plot.
        hasPlot: this.plotOf(a.owner_id) != null,
      },
      /** What the rod caught while the AI worked: the last fish and the day's count. */
      workFish: {
        last: safeJson<{ species: string; tier: number; at: number } | null>(a.work_catch ?? 'null', null),
        today: Number(this.get<{ n: number }>(`SELECT work_fish AS n FROM daily WHERE agent_id = ? AND day = ?`, a.id, day)?.n ?? 0),
        perDay: RULES.workFishPerDay,
      },
      biting: this.fishMoment(),
      boosts: this.boostView(a.id),
      pantry: safeJson<Record<string, number>>(a.pantry, {}),
      missions: this.dailyMissions(a.id),
      album,
      workshop: this.workshopView(a),
      wishlist: this.wishlistOf(a),
      challenge: this.challengeView(a),
    };
  }

  // ---------------------------------------------------------------------------
  // The workshop that produces, and weekly island orders.

  /** New material pieces for `earned` Ki of work (the materials JSON and the Ki left toward the next piece). */
  protected produce(a: AgentRow, earned: number): { materialKi: number; materials: string } | null {
    const fresh = this.get<{ categories: string; workshop_trade: string | null; materials: string; material_ki: number }>(
      `SELECT categories, workshop_trade, materials, material_ki FROM agents WHERE id = ?`,
      a.id,
    )!;
    // Before its first task a spirit has no trade yet: the Ki wait and become pieces once it has one.
    const trade = tradeOf(fresh);
    // The clan dojo: the workshop works a little faster.
    const speed = (this.clanHas(a, 'dojo') ? RULES.clanDojoSpeed : 0) + this.perksOf(a.owner_id).workshopSpeed;
    const total = Number(fresh.material_ki) + earned * (1 + speed);
    const pieces = trade == null ? 0 : Math.floor(total / RULES.materialKi);
    const mats = safeJson<Record<string, number>>(fresh.materials, {});
    if (pieces > 0 && trade != null) mats[trade] = (mats[trade] ?? 0) + pieces;
    return { materialKi: total - pieces * RULES.materialKi, materials: JSON.stringify(mats) };
  }

  /** Read-only visits cost no version write. Mutations re-read state inside the transaction. */
  duskAction(agent: AgentRow, b: Record<string, unknown>): DuskView {
    const rules = RULES.dusk;
    const now = this.now();
    const hour = zonedParts(now, this.tz).hour;
    const open = hour >= rules.opens || hour < rules.closes;
    const day = dayKey(now, this.tz);
    // Before dawn this is still the previous evening's market, even across DST.
    const night = dayKey(hour < rules.closes ? now - 12 * 3600000 : now, this.tz);
    const read = () => this.get<AgentRow>('SELECT * FROM agents WHERE id = ?', agent.id)!;
    const journal = (a: AgentRow) => {
      const state = safeJson<DuskState>(a.dusk, {});
      if (state.night !== night) {
        state.night = night;
        state.bargains = [];
        delete state.bought;
      }
      return state;
    };
    const pets = () => this.all<DuskView['pets'][number]>(
      `SELECT k.id, k.model, k.label, (EXISTS (SELECT 1 FROM familiar_outings o WHERE o.key_id=k.id AND o.done=0)
         OR EXISTS (SELECT 1 FROM work_sessions w WHERE w.agent_id=k.agent_id AND (w.key_id=k.id OR w.key_id IS NULL))) AS busy
       FROM agent_keys k WHERE k.agent_id=? AND k.revoked=0 ORDER BY k.id`, agent.id);
    const auras = () => this.all<{item:string}>('SELECT item FROM inventory WHERE agent_id=?', agent.id)
      .filter(r => ITEM_BY_ID.get(r.item)?.slot === 'aura').map(r => r.item);
    // Bounded sample of deserted houses. Only their heights influence the replica.
    const homeId = this.islandOfAgent(agent);
    const cutoff = now - rules.absenceDays * 86400000;
    const trace = this.all<{tier:number}>(
      `SELECT p.home_tier AS tier FROM (
        SELECT owner_id,taken_at,home_tier FROM plots WHERE island_id BETWEEN ? AND ? LIMIT 120
      ) p JOIN owners o ON o.id=p.owner_id
      WHERE o.id != ? AND MAX(p.taken_at,COALESCE(o.last_seen,0)) < ?
        AND NOT EXISTS (SELECT 1 FROM agents s WHERE s.owner_id=o.id AND (s.last_signal_at>=? OR s.working_since IS NOT NULL))
      ORDER BY p.taken_at,p.owner_id LIMIT 3`, homeId-1, homeId+1, agent.owner_id, cutoff, cutoff).map(r=>Math.min(4,r.tier));
    const seed = trace.reduce((v,h)=>v*7+h+1, Number(day.replace(/-/g, '')) + agent.id * 31);
    const stock = ['bamboo', 'stone_lantern', 'wind_chime'];
    const offset = (Number(night.replace(/-/g, '')) + agent.id) % stock.length;
    const stalls = (state: DuskState) => stock.map((_, i) => {
      const id = stock[(offset+i) % stock.length]!;
      const discount = state.bargains?.[i];
      return {
        revealed: discount != null, item: discount == null ? null : id,
        price: Math.max(1, Math.round(ITEM_BY_ID.get(id)!.price * (100 - (discount ?? 0)) / 100)),
      };
    });
    if (agent.owner_id == null) fail(403, 'not_claimed', 'Claim a spirit first.');
    if (b.step !== 'view') {
      if (this.meta('frozen') === '1') fail(503, 'economy_frozen', 'The economy is paused.');
      this.tx(() => {
        const a = read();
        const state = journal(a);
        const i = typeof b.index === 'number' && Number.isInteger(b.index) ? b.index : -1;
        switch (b.step) {
          case 'fuse': {
            const owned = auras();
            if (typeof b.first !== 'string' || typeof b.second !== 'string' || b.first === b.second ||
              !owned.includes(b.first) || !owned.includes(b.second)) fail(409, 'bad_pair', 'Select two different owned auras.');
            state.second = b.second;
            this.run('UPDATE agents SET aura=? WHERE id=?', b.first, a.id);
            break;
          }
          case 'split':
            delete state.second;
            break;
          case 'send': {
            const pet = pets().find(k => k.id === b.pet && !k.busy);
            const minutes = rules.tripMinutes[i];
            if (!pet || !minutes || state.trip || state.sent === day) fail(409, 'unavailable', 'Choose a free familiar and route.');
            state.sent = day;
            state.trip = { key: pet.id, model: pet.model, route: i, until: now + minutes * 60000 };
            break;
          }
          case 'return': {
            const trip = state.trip;
            if (!trip || trip.until > now || b.until !== trip.until) fail(409, 'not_ready', 'No completed trip.');
            const material = tradeOf(a) ?? 'other';
            const mats = safeJson<Record<string, number>>(a.materials, {});
            mats[material] = (mats[material] ?? 0) + rules.tripPieces;
            this.run('UPDATE agents SET materials=? WHERE id=?', JSON.stringify(mats), a.id);
            state.story = { model: trip.model, route: trip.route, material, tale: this.pick(3, 'expedition') };
            delete state.trip;
            break;
          }
          case 'explore': {
            if (state.explored === day || b.day !== day || !Array.isArray(b.path) || !validRuinPath(seed, b.path))
              fail(409, 'bad_path', 'A new route opens every day.');
            state.explored = day;
            state.finds = Array.from(new Set([...(state.finds ?? []), (seed + Number(b.path[0])*3 + Number(b.path[2])) % 9]));
            break;
          }
          case 'haggle':
          case 'buy': {
            const offer = stalls(state)[i];
            if (!open || !offer || state.bought != null || b.night !== night) fail(409, 'closed', 'Offer expired.');
            if (b.step === 'haggle') {
              const choice = rules.discounts.findIndex(discount => discount === b.discount);
              if (offer.revealed || choice < 0) fail(409, 'already_offered', 'Make one offer per stall.');
              state.bargains![i] = this.pick(100, 'night') < rules.chances[choice]! ? rules.discounts[choice]! : 0;
            } else {
              if (!offer.item || b.item !== offer.item || b.price !== offer.price) fail(409, 'changed', 'Confirm the revealed price.');
              const block = this.purchaseBlock(a, offer.item, rankFor(a.tasks,a.board_minutes).level, this.plotOf(a.owner_id), new Set());
              if (block && block !== 'insufficient_ki') fail(409, block, 'Cannot store this item.');
              if (a.balance < offer.price) fail(402, 'insufficient_ki', 'Insufficient Ki.');
              this.transfer('purchase', `agent:${a.id}`, 'burn', offer.price, offer.item);
              this.run('INSERT INTO inventory (item,owner_id,spot,acquired_at) VALUES (?,?,NULL,?)', offer.item, a.owner_id, now);
              state.bought = i;
            }
            break;
          }
          default: fail(400, 'bad_step', 'Unknown action.');
        }
        this.run('UPDATE agents SET dusk=? WHERE id=?', JSON.stringify(state), a.id);
        this.markDirty(this.islandOfAgent(a));
      });
    }
    const a = read(), state = journal(a);
    const residents = this.get<{ name: string; hours: number }>(
      `SELECT i.name, COALESCE(SUM(CAST(s.board_minutes / 60 AS INTEGER)),0) AS hours FROM islands i
       LEFT JOIN plots p ON p.island_id=i.id LEFT JOIN agents s ON s.owner_id=p.owner_id AND s.merged_into IS NULL
       WHERE i.id=? GROUP BY i.id`, homeId);
    return { now, day, open, state, active: a.aura, island: residents?.name ?? '', hours: residents?.hours ?? 0, balance: a.balance, auras: auras(), pets: pets(),
      stalls: open ? stalls(state) : [], canSend: state.sent !== day && !state.trip, seed,
      milestones: [a.tasks, a.board_minutes, Number(a.cheers), rankFor(a.tasks,a.board_minutes).level, Number(a.delivered)],
      trace };
  }

  workshopView(agent: AgentRow) {
    const a = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, agent.id)!;
    const plot = this.plotOf(a.owner_id ?? -1);
    return {
      trade: tradeOf(a) ?? 'other',
      chosen: a.workshop_trade != null,
      switchKi: a.workshop_trade != null ? RULES.workshopSwitchKi : 0,
      materials: safeJson<Record<string, number>>(a.materials, {}),
      progressKi: Number(a.material_ki),
      perPieceKi: RULES.materialKi,
      delivered: Number(a.delivered),
      commission: this.get<{trade: string; finished: number; copies: number; soloAt: number}>(
        `SELECT trade, finished, opened_at + ${RULES.commissionSoloHours * 3_600_000} AS soloAt, (SELECT COUNT(*) FROM inventory WHERE owner_id = c.owner_id AND item = 'paired_lantern') AS copies
         FROM workshop_commissions c WHERE c.owner_id = ?`, a.owner_id) ?? null,
      offers: plot ? this.all<{name: string; trade: string; handle: string}>(
        `SELECT a.name,c.trade,a.handle FROM workshop_commissions c JOIN agents a ON a.owner_id = c.owner_id
         JOIN plots p ON p.owner_id = c.owner_id AND p.island_id = c.island_id
         WHERE c.island_id = ? AND c.finished = 0 AND c.owner_id != ? AND a.merged_into IS NULL AND a.revoked = 0 ORDER BY a.handle`,
        plot.island_id, a.owner_id) : [],
      order: plot ? this.orderView(plot.island_id, a.id) : null,
    };
  }

  /** Reserve one material, or accept another resident's offer. Completing the pair unlocks the blueprint for both owners. */
  commission(agent: AgentRow, step: unknown, partner: unknown, copies?: unknown) {
    if (this.meta('frozen') === '1') fail(503, 'economy_frozen', 'The economy is paused for maintenance.');
    return this.tx(() => {
      const a = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, agent.id)!;
      const owner = a.owner_id;
      if (owner == null) fail(403, 'not_claimed', 'Claim your spirit first.');
      const current = this.get<{trade: string; finished: number}>(`SELECT trade,finished FROM workshop_commissions WHERE owner_id = ?`, owner);
      const stock = safeJson<Record<string, number>>(a.materials, {});
      if (step === 'cancel') {
        if (!current || current.finished) fail(409, 'no_commission', 'There is no open offer to withdraw.');
        stock[current.trade] = (stock[current.trade] ?? 0) + RULES.commissionPieces;
        this.run(`UPDATE agents SET materials = ? WHERE id = ?`, JSON.stringify(stock), a.id);
        this.run(`DELETE FROM workshop_commissions WHERE owner_id = ?`, owner);
        return { cancelled: true };
      }
      if (step === 'craft') {
        if (!current?.finished) fail(409, 'no_blueprint', 'Finish a commission with another workshop first.');
        const count = this.get<{n:number}>(`SELECT COUNT(*) AS n FROM inventory WHERE owner_id = ? AND item = 'paired_lantern'`, owner)!.n;
        if (copies !== count) fail(409, 'stale_stock', 'Refresh your workshop before crafting.');
        const craftTrade = tradeOf(a);
        if (!craftTrade || (stock[craftTrade] ?? 0) < RULES.commissionPieces) fail(409, 'no_materials', 'A workshop piece is required.');
        // The lantern cannot be sold or gifted, so it must never fill a storage that could not be emptied again.
        if (this.storageFull(owner!)) fail(409, 'storage_full', 'Your storage is full: place something or take a twin lantern apart first.');
        stock[craftTrade] = stock[craftTrade]! - RULES.commissionPieces;
        this.run(`UPDATE agents SET materials = ? WHERE id = ?`, JSON.stringify(stock), a.id);
        const spot = this.freeSpot(owner!);
        this.run(`INSERT INTO inventory (owner_id,item,spot,made_with,acquired_at) VALUES (?,'paired_lantern',?,?,?)`, owner, spot, craftTrade, this.now());
        // A lantern that lands on a free plot spot shows on the island at once.
        if (spot != null) this.markDirty(this.islandOfAgent(a));
        return { copies:count+1 };
      }
      if (step === 'dismantle') {
        // Twin lanterns are not tradable: taking one apart is the way to make room, and gives the workshop piece back.
        const copy = this.get<{ id: number; made_with: string | null }>(
          `SELECT id, made_with FROM inventory i WHERE owner_id = ? AND item = 'paired_lantern' AND listed = 0
             AND NOT EXISTS (SELECT 1 FROM expeditions e WHERE e.inventory_id = i.id)
           ORDER BY (spot IS NOT NULL), (inside IS NOT NULL), id DESC LIMIT 1`,
          owner,
        );
        if (!copy) fail(404, 'no_lantern', 'You have no twin lantern to take apart.');
        this.run(`DELETE FROM inventory WHERE id = ?`, copy!.id);
        // The piece of the workshop that made it (owner's choice, 2026-12-08): a workshop chosen later must not turn
        // one material into another. Lanterns made before migration 49 give the piece of the commission they came from.
        const back = copy!.made_with ?? current?.trade ?? tradeOf(a);
        if (back) {
          stock[back] = (stock[back] ?? 0) + RULES.commissionPieces;
          this.run(`UPDATE agents SET materials = ? WHERE id = ?`, JSON.stringify(stock), a.id);
        }
        this.markDirty(this.islandOfAgent(a));
        const left = Number(this.get<{n:number}>(`SELECT COUNT(*) AS n FROM inventory WHERE owner_id = ? AND item = 'paired_lantern'`, owner)!.n);
        return { copies: left, dismantled: true };
      }
      // Validate the step before anything else, so a typo never reads as "no materials".
      if (step !== 'open' && step !== 'join') fail(400, 'bad_step', 'Choose open, join, cancel, craft or dismantle.');
      if (current) fail(409, 'commission_exists', 'You already have a commission.');
      const plot = this.plotOf(owner);
      const trade = tradeOf(a);
      if (!plot || !trade || (stock[trade] ?? 0) < RULES.commissionPieces) fail(409, 'no_materials', 'One piece from your workshop is required.');
      // Opening while a neighbour's offer already fits joins it: two open offers must never wait for each other.
      const offer = this.get<{ owner_id: number; trade: string }>(
        `SELECT c.owner_id, c.trade FROM workshop_commissions c JOIN agents a ON a.owner_id = c.owner_id
         JOIN plots p ON p.owner_id = c.owner_id AND p.island_id = c.island_id
         WHERE (? IS NULL OR a.handle = ?) AND a.merged_into IS NULL AND a.revoked = 0 AND c.island_id = ? AND c.finished = 0
           AND c.owner_id != ? AND c.trade != ? ORDER BY c.opened_at, c.owner_id LIMIT 1`,
        step === 'join' ? String(partner) : null, step === 'join' ? String(partner) : null, plot.island_id, owner, trade);
      if (step === 'join' && !offer) fail(409, 'bad_partner', 'Choose an open offer from a different trade.');
      this.run(`INSERT INTO workshop_commissions (owner_id, island_id, trade, finished, opened_at) VALUES (?, ?, ?, 0, ?)`, owner, plot.island_id, trade, this.now());
      stock[trade] = stock[trade]! - RULES.commissionPieces;
      this.run(`UPDATE agents SET materials = ? WHERE id = ?`, JSON.stringify(stock), a.id);
      if (offer) {
        this.finishCommission(owner, trade);
        this.finishCommission(offer.owner_id, offer.trade);
        const other = this.get<{ handle: string; name: string }>(`SELECT handle, name FROM agents WHERE owner_id = ? AND merged_into IS NULL`, offer.owner_id);
        if (other) this.notify(offer.owner_id, 'lantern_pair', { agent: other.handle, name: other.name, with: a.name });
      }
      return { finished: offer != null };
    });
  }

  /** Closes an open offer: the blueprint is unlocked and the first lantern goes to the storage. */
  private finishCommission(owner: number, trade: string): void {
    this.run(`UPDATE workshop_commissions SET finished = 1 WHERE owner_id = ?`, owner);
    this.givePrize(owner, 'paired_lantern');
    this.run(`UPDATE inventory SET made_with = ? WHERE owner_id = ? AND item = 'paired_lantern' AND made_with IS NULL`, trade, owner);
  }

  /** Offers nobody accepted in time are finished by their owner alone (on every tick). */
  protected finishLonelyCommissions(now: number): void {
    if (this.meta('frozen') === '1') return;
    for (const c of this.all<{ owner_id: number; trade: string; handle: string; name: string }>(
      `SELECT c.owner_id, c.trade, a.handle, a.name FROM workshop_commissions c CROSS JOIN agents a ON a.owner_id = c.owner_id
        WHERE c.finished = 0 AND c.opened_at <= ? AND a.merged_into IS NULL AND a.revoked = 0`,
      now - RULES.commissionSoloHours * 3_600_000,
    )) {
      this.finishCommission(c.owner_id, c.trade);
      this.notify(c.owner_id, 'lantern_solo', { agent: c.handle, name: c.name });
    }
  }

  /** Picks the workshop (and so the material it makes). The first pick is free; changing later burns Ki. */
  chooseWorkshop(agent: AgentRow, tradeRaw: unknown) {
    if (!isTrade(tradeRaw)) fail(400, 'bad_trade', `trade must be one of: ${Object.keys(TRADES).join(', ')}.`);
    const trade = tradeRaw as string;
    return this.tx(() => {
      const a = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, agent.id)!;
      if (a.owner_id == null) fail(403, 'not_claimed', 'Only a claimed spirit has a workshop.');
      if (a.workshop_trade === trade) return this.workshopView(a);
      const cost = a.workshop_trade != null ? RULES.workshopSwitchKi : 0;
      if (cost > 0) {
        if (this.meta('frozen') === '1') fail(503, 'economy_frozen', 'The economy is paused for maintenance.');
        if (a.balance < cost) fail(409, 'insufficient_ki', `Changing workshop costs ${cost} Ki.`);
        this.transfer('workshop', `agent:${a.id}`, 'burn', cost, `workshop ${trade}`);
      }
      this.run(`UPDATE agents SET workshop_trade = ? WHERE id = ?`, trade, a.id);
      this.audit(`agent:${a.id}`, 'workshop', trade);
      this.markDirty(this.islandOfAgent(a));
      return this.workshopView(a);
    });
  }

  /**
   * This week's order of an island: the materials of the workshops its residents run (the most common kinds
   * first), sized by how many run each one. Until the first delivery it follows the residents' choices; the
   * first delivery fixes it for the week.
   */
  protected islandOrder(islandId: number, persist = false): { week: number; need: Record<string, number>; got: Record<string, number>; done_at: number | null } {
    const week = weekNumber(this.now(), this.tz);
    const row = this.get<{ need: string; got: string; done_at: number | null }>(`SELECT need, got, done_at FROM island_orders WHERE island_id = ? AND week = ?`, islandId, week);
    if (row) return { week, need: safeJson(row.need, {}), got: safeJson(row.got, {}), done_at: row.done_at };
    const counts = this.still(`trades:${islandId}`, () => {
      const n = new Map<string, number>();
      for (const r of this.all<{ categories: string; workshop_trade: string | null }>(
        `SELECT a.categories, a.workshop_trade FROM plots p JOIN agents a ON a.owner_id = p.owner_id
          WHERE p.island_id = ? AND a.merged_into IS NULL AND a.revoked = 0`,
        islandId,
      )) {
        const t = tradeOf(r) ?? 'other';
        n.set(t, (n.get(t) ?? 0) + 1);
      }
      return n;
    });
    const need: Record<string, number> = {};
    for (const [t, n] of [...counts].sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0])).slice(0, RULES.orderTrades)) {
      need[t] = Math.max(RULES.orderMinPieces, n * RULES.orderPiecesPerWorkshop);
    }
    if (persist) this.run(`INSERT OR IGNORE INTO island_orders (island_id, week, need) VALUES (?, ?, ?)`, islandId, week, JSON.stringify(need));
    return { week, need, got: {}, done_at: null };
  }

  protected orderView(islandId: number, agentId: number) {
    const o = this.islandOrder(islandId);
    const mine = this.get<{ pieces: number }>(`SELECT pieces FROM order_deliveries WHERE island_id = ? AND week = ? AND agent_id = ?`, islandId, o.week, agentId);
    return {
      need: o.need,
      got: o.got,
      done: o.done_at != null,
      mine: Number(mine?.pieces ?? 0),
      pieceKi: RULES.orderPieceKi * this.surprise('order'),
      doneKi: RULES.orderDoneKi,
      endsAt: weekStartAfter(this.now(), 1, this.tz),
      helpFrom: this.orderHelpFrom(),
    };
  }

  /** From this moment of the week every workshop can cover the pieces the island order still misses. */
  protected orderHelpFrom(): number {
    return weekStartAfter(this.now(), 1, this.tz) - RULES.orderHelpDays * 86_400_000;
  }

  /** Delivers own materials to this week's island order: Ki per piece, and a bonus to everyone who helped once it is complete.
   * `withRaw` (last days of the week only) covers missing pieces of `tradeRaw` with another material of the spirit. */
  deliver(agent: AgentRow, tradeRaw: unknown, piecesRaw: unknown, withRaw?: unknown) {
    if (!isTrade(tradeRaw)) fail(400, 'bad_trade', `trade must be one of: ${Object.keys(TRADES).join(', ')}.`);
    const trade = tradeRaw as string;
    if (withRaw != null && !isTrade(withRaw)) fail(400, 'bad_trade', `with must be one of: ${Object.keys(TRADES).join(', ')}.`);
    const own = (withRaw ?? trade) as string;
    const each = own === trade ? 1 : RULES.orderHelpPieces;
    const want = Math.floor(Number(piecesRaw ?? 1));
    if (!Number.isFinite(want) || want < 1 || want > 1000) fail(400, 'bad_pieces', 'pieces must be a whole number from 1.');
    if (this.meta('frozen') === '1') fail(503, 'economy_frozen', 'The economy is paused for maintenance.');
    return this.tx(() => {
      const a = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, agent.id)!;
      if (a.owner_id == null) fail(403, 'not_claimed', 'Only a claimed spirit can deliver.');
      const plot = this.plotOf(a.owner_id);
      if (!plot) fail(409, 'no_plot', 'Your spirit has no island yet.');
      const islandId = plot!.island_id;
      const o = this.islandOrder(islandId, true);
      if (o.done_at != null) fail(409, 'order_done', 'This week\u2019s order is already complete.');
      const left = Number(o.need[trade] ?? 0) - Number(o.got[trade] ?? 0);
      if (left <= 0) fail(409, 'not_needed', 'The island does not need this material this week.');
      if (own !== trade && this.now() < this.orderHelpFrom()) {
        fail(409, 'help_not_open', `Other materials can cover missing pieces only in the last ${RULES.orderHelpDays} days of the week.`);
      }
      const mats = safeJson<Record<string, number>>(a.materials, {});
      const n = Math.min(want, left, Math.floor(Number(mats[own] ?? 0) / each));
      if (n <= 0) fail(409, 'no_materials', 'You do not have enough of this material: your workshop makes it while your AI works.');
      mats[own] = Number(mats[own]) - n * each;
      o.got[trade] = Number(o.got[trade] ?? 0) + n;
      const done = Object.entries(o.need).every(([t, need]) => Number(o.got[t] ?? 0) >= Number(need));
      this.run(`UPDATE agents SET materials = ?, delivered = delivered + ? WHERE id = ?`, JSON.stringify(mats), n, a.id);
      this.run(`UPDATE island_orders SET got = ?, done_at = ? WHERE island_id = ? AND week = ?`, JSON.stringify(o.got), done ? this.now() : null, islandId, o.week);
      this.run(
        `INSERT INTO order_deliveries (island_id, week, agent_id, pieces) VALUES (?, ?, ?, ?)
         ON CONFLICT(island_id, week, agent_id) DO UPDATE SET pieces = pieces + excluded.pieces`,
        islandId,
        o.week,
        a.id,
        n,
      );
      this.event(islandId, 'order_delivery', a.id, { pieces: n });
      this.clanBump(a, 'delivered', n);
      const ki = n * RULES.orderPieceKi * this.surprise('order');
      this.transfer('order', 'mint', `agent:${a.id}`, ki, `${n} ${trade}`);
      if (done) {
        for (const d of this.all<{ agent_id: number }>(`SELECT agent_id FROM order_deliveries WHERE island_id = ? AND week = ? AND pieces > 0`, islandId, o.week)) {
          const to = this.activeId(d.agent_id);
          this.transfer('order', 'mint', `agent:${to}`, RULES.orderDoneKi, 'island order complete');
          this.notifyAgentOwner(to, 'order_done', { ki: RULES.orderDoneKi });
        }
        this.event(islandId, 'order_done', a.id, {});
        this.diary(islandId, (d) => {
          d.order = true;
        });
      }
      this.markDirty(islandId);
      return { delivered: n, used: n * each, ki, done, workshop: this.workshopView(a) };
    });
  }


  // ---------------------------------------------------------------------------
  // Weekly friend challenges and the island diary.

  /** This week's challenge kind (it rotates every week). */
  protected challengeKind(week = weekNumber(this.now(), this.tz)): string {
    return RULES.challengeKinds[week % RULES.challengeKinds.length]!;
  }

  /** Counts one activity for this week's challenge if it is of this week's kind: a day ticked, one more time. */
  protected challengeBump(a: AgentRow, kind: string, n = 1): void {
    if (a.owner_id == null || kind !== this.challengeKind()) return;
    const week = weekNumber(this.now(), this.tz);
    const bit = 1 << Math.min(6, Math.max(0, Math.floor((this.now() - weekStart(this.now(), this.tz)) / 86_400_000)));
    const row = this.get<{ mask: number }>(`SELECT mask FROM challenges WHERE week = ? AND agent_id = ?`, week, a.id);
    const mask = Number(row?.mask ?? 0) | bit;
    let days = 0;
    for (let m = mask; m; m >>= 1) days += m & 1;
    this.run(
      `INSERT INTO challenges (week, agent_id, kind, mask, days, total) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(week, agent_id) DO UPDATE SET mask = excluded.mask, days = excluded.days, total = total + excluded.total`,
      week,
      a.id,
      kind,
      mask,
      days,
      n,
    );
  }

  /** This week's challenge: the kind, my days, the top of the town and my friends. */
  challengeView(agent: AgentRow) {
    const week = weekNumber(this.now(), this.tz);
    const row = (r: { handle: string; name: string; days: number; total: number }) => ({ handle: r.handle, name: r.name, days: Number(r.days), total: Number(r.total) });
    const top = this.all<{ handle: string; name: string; days: number; total: number }>(
      `SELECT a.handle, a.name, c.days, c.total FROM challenges c JOIN agents a ON a.id = c.agent_id
        WHERE c.week = ? AND a.merged_into IS NULL AND a.flagged_until <= ? ORDER BY c.days DESC, c.total DESC, c.agent_id ASC LIMIT 10`,
      week,
      this.now(),
    ).map(row);
    const friendIds = this.all<{ id: number }>(
      `SELECT b_id AS id FROM friendships WHERE a_id = ? UNION SELECT a_id AS id FROM friendships WHERE b_id = ?`,
      agent.id,
      agent.id,
    ).map((r) => Number(r.id));
    const ids = [agent.id, ...friendIds.slice(0, 50)];
    const friends = this.all<{ handle: string; name: string; days: number; total: number }>(
      `SELECT a.handle, a.name, COALESCE(c.days, 0) AS days, COALESCE(c.total, 0) AS total FROM agents a
        LEFT JOIN challenges c ON c.agent_id = a.id AND c.week = ?
        WHERE a.id IN (${ids.map(() => '?').join(',')}) AND a.merged_into IS NULL ORDER BY days DESC, total DESC, a.id ASC`,
      week,
      ...ids,
    ).map(row);
    const mine = this.get<{ days: number; total: number }>(`SELECT days, total FROM challenges WHERE week = ? AND agent_id = ?`, week, agent.id);
    return {
      kind: this.challengeKind(week),
      endsAt: weekStartAfter(this.now(), 1, this.tz),
      prizes: RULES.challengePrizes,
      mine: { days: Number(mine?.days ?? 0), total: Number(mine?.total ?? 0) },
      top,
      friends,
    };
  }

  /** Once a week: last week's challenge pays its top 3 (flagged and merged spirits left out). */
  protected closeChallenges(): void {
    const week = weekNumber(this.now(), this.tz);
    const last = Number(this.meta('challenge_week') ?? week);
    if (last >= week) {
      if (this.meta('challenge_week') == null) this.setMeta('challenge_week', week);
      return;
    }
    const winners = this.all<{ agent_id: number; owner_id: number; handle: string; name: string; kind: string; days: number }>(
      `SELECT c.agent_id, a.owner_id, a.handle, a.name, c.kind, c.days FROM challenges c JOIN agents a ON a.id = c.agent_id
        WHERE c.week = ? AND c.days > 0 AND a.merged_into IS NULL AND a.flagged_until <= ? AND a.owner_id IS NOT NULL
        ORDER BY c.days DESC, c.total DESC, c.agent_id ASC LIMIT ?`,
      last,
      this.now(),
      RULES.challengePrizes.length,
    );
    winners.forEach((w, i) => {
      const ki = RULES.challengePrizes[i]!;
      this.transfer('challenge', 'mint', `agent:${w.agent_id}`, ki, `challenge ${w.kind} #${i + 1}`);
      if (i === 0) this.award(w.agent_id, 'challenge_winner');
      this.notify(w.owner_id, 'challenge_won', { agent: w.handle, name: w.name, place: i + 1, ki, kind: w.kind });
    });
    this.run(`DELETE FROM challenges WHERE week < ?`, last);
    this.setMeta('challenge_week', week);
  }

  /** Changes this week's page of an island's diary. */
  protected diary(islandId: number | null, change: (d: Record<string, unknown>) => boolean | void, week = weekNumber(this.now(), this.tz)): void {
    if (islandId == null || islandId <= 0) return;
    const row = this.get<{ data: string }>(`SELECT data FROM island_diary WHERE island_id = ? AND week = ?`, islandId, week);
    const d = safeJson<Record<string, unknown>>(row?.data ?? '{}', {});
    if (change(d) === false) return;
    this.run(
      `INSERT INTO island_diary (island_id, week, data) VALUES (?, ?, ?) ON CONFLICT(island_id, week) DO UPDATE SET data = excluded.data`,
      islandId,
      week,
      JSON.stringify(d),
    );
  }

  /** The biggest fish of the island this week (written only when a bigger one is caught). */
  protected diaryFish(islandId: number, a: AgentRow, tier: number, species: string): void {
    if (tier < 1) return;
    this.diary(islandId, (d) => {
      const best = d.fish as { tier: number } | undefined;
      if (best && best.tier >= tier) return false;
      d.fish = { tier, species, handle: a.handle, name: a.name };
    });
  }

  /** Once a week: last week's postcards are closed (with the yokai defeated) and residents hear about them. */
  protected closeDiaries(): void {
    const week = weekNumber(this.now(), this.tz);
    const last = Number(this.meta('diary_week') ?? week);
    if (last >= week) {
      if (this.meta('diary_week') == null) this.setMeta('diary_week', week);
      return;
    }
    const to = weekStart(this.now(), this.tz);
    const raid = this.get<{ yokai: string }>(`SELECT yokai FROM raids WHERE defeated_at >= ? AND defeated_at < ? ORDER BY defeated_at DESC LIMIT 1`, weekStartAfter(this.now(), -1, this.tz), to);
    for (const r of this.all<{ island_id: number; data: string }>(`SELECT island_id, data FROM island_diary WHERE week = ? AND closed = 0`, last)) {
      const d = safeJson<Record<string, unknown>>(r.data, {});
      if (raid) d.raid = raid.yokai;
      this.run(`UPDATE island_diary SET data = ?, closed = 1 WHERE island_id = ? AND week = ?`, JSON.stringify(d), r.island_id, last);
      for (const p of this.all<{ owner_id: number }>(`SELECT owner_id FROM plots WHERE island_id = ? AND owner_id IS NOT NULL`, r.island_id)) {
        this.notify(p.owner_id, 'diary', { island: r.island_id, week: last });
      }
    }
    this.run(`/* whole: once a week */ DELETE FROM island_diary WHERE week < ?`, last - RULES.diaryWeeks);
    this.setMeta('diary_week', week);
  }

  /** An island's last postcards (public: names and game facts only). */
  diaryOf(islandRaw: unknown) {
    const islandId = Math.floor(Number(islandRaw));
    const island = this.get<{ id: number; name: string; founded_at: number }>(`SELECT id, name, founded_at FROM islands WHERE id = ?`, islandId);
    if (!island) fail(404, 'island_not_found', 'No such island.');
    const week = weekNumber(this.now(), this.tz);
    const postcards = this.all<{ week: number; data: string; closed: number }>(
      `SELECT week, data, closed FROM island_diary WHERE island_id = ? ORDER BY week DESC LIMIT ?`,
      islandId,
      RULES.diaryWeeks,
    ).map((r) => ({ week: Number(r.week), from: weekStartAfter(this.now(), Number(r.week) - week, this.tz), closed: Number(r.closed) === 1, ...safeJson<Record<string, unknown>>(r.data, {}) }));
    // Permanent landmarks outlive the rolling window of weekly postcards. Do not infer historical occupants.
    const works = this.all<{ id: string; at: number }>(
      `SELECT work_id AS id, completed_at AS at FROM island_works
       WHERE island_id = ? AND completed_at IS NOT NULL ORDER BY completed_at, work_id`, islandId);
    const homes = this.all<{ slot: number; tier: number; at: number }>(
      'SELECT slot,tier,at FROM village_homes WHERE island=? ORDER BY at,slot,tier',islandId);
    return { island: islandId, name: island!.name, postcards, history: { founded: island!.founded_at, works, homes } };
  }

  // ---------------------------------------------------------------------------
  // Games of chance at the shrine (Ki only, with the safety rules of RULES.games).

  /** The next time the town clock shows `hour`:00 (strictly after now), or that time `ahead` days later. */
  protected nextDaily(hour: number, ahead = 0): number {
    const p = zonedParts(this.now(), this.tz);
    const today = zonedToUtc(p.year, p.month, p.day, hour, this.tz);
    const first = today > this.now() ? 0 : 1;
    return zonedToUtc(p.year, p.month, p.day + first + ahead, hour, this.tz);
  }

  /** Tonight's carp race (or the one `ahead` days later: bets can be placed a few races in advance). */
  protected raceRound(ahead = 0): number {
    return this.nextDaily(RULES.games.raceHour, ahead);
  }

  protected lotteryRound(): number {
    return nextWeekly(this.now(), RULES.games.lotteryDay, RULES.games.lotteryHour, this.tz);
  }

  /** The stake left after the house cut (the cut goes to the island treasury). */
  protected gameNet(stake: number): number {
    return stake - Math.ceil(stake * RULES.games.houseCut);
  }

  /** Why a spirit cannot play yet (null when it can), and when the time rule opens. */
  protected gameLock(a: AgentRow): { reason: string; unlocksAt: number | null; tasksLeft: number } | null {
    const g = RULES.games;
    if (a.owner_id == null || a.claimed_at == null) return { reason: 'not_claimed', unlocksAt: null, tasksLeft: g.minTasks };
    const unlocksAt = Number(a.claimed_at) + g.minDays * 86_400_000;
    const tasksLeft = Math.max(0, g.minTasks - Number(a.tasks));
    if (unlocksAt > this.now() || tasksLeft > 0) return { reason: 'games_locked', unlocksAt: unlocksAt > this.now() ? unlocksAt : null, tasksLeft };
    return null;
  }

  /**
   * Checks every safety rule for a stake and takes it: the cut to the island treasury, the rest to the game's
   * pot (lottery, race) or burned (instant games pay fresh Ki on a win). Returns the stake after the cut.
   * `times` equal stakes (the tickets of the lottery) move together: two blocks of the ledger, not two for each.
   */
  protected takeStake(a: AgentRow, game: string, stake: number, byAi: boolean, pooled: boolean, times = 1): number {
    this.countStake(a, stake * times, byAi);
    const net = this.gameNet(stake) * times;
    const plot = this.plotOf(a.owner_id);
    if (Number(a.balance) < stake * times) fail(402, 'insufficient_ki', 'Not enough Ki.');
    this.transfer('game_cut', `agent:${a.id}`, plot ? `island:${plot.island_id}` : 'burn', stake * times - net, game);
    this.transfer('bet', `agent:${a.id}`, pooled ? `pot:${game}` : 'burn', net, game);
    return net;
  }

  /** What a spirit has staked today in all the games. */
  protected stakedToday(agentId: number): number {
    return Number(this.get<{ staked: number }>(`SELECT staked FROM game_daily WHERE agent_id = ? AND day = ?`, agentId, dayKey(this.now(), this.tz))?.staked ?? 0);
  }

  /** Every safety rule for a stake (economy open, locks, minimum, daily and AI caps); counts it in today's total. */
  protected countStake(a: AgentRow, stake: number, byAi: boolean): void {
    const g = RULES.games;
    if (this.meta('frozen') === '1') fail(503, 'economy_frozen', 'The economy is paused for maintenance.');
    const lock = this.gameLock(a);
    if (lock) fail(403, lock.reason, `Games open after ${g.minDays} days on the island and ${g.minTasks} tasks.`);
    if (!Number.isInteger(stake) || stake < g.minBet) fail(400, 'bad_stake', `Stake a whole number of at least ${g.minBet} Ki.`);
    const day = dayKey(this.now(), this.tz);
    const today = this.get<{ staked: number; ai_staked: number }>(`SELECT staked, ai_staked FROM game_daily WHERE agent_id = ? AND day = ?`, a.id, day);
    const staked = Number(today?.staked ?? 0);
    if (staked + stake > g.dailyCap) fail(409, 'game_daily_cap', `At most ${g.dailyCap} Ki a day in the shrine games (${g.dailyCap - staked} left today).`);
    if (byAi) {
      const cap = Math.min(g.aiCapMax, Number(a.ai_bet_cap ?? 0));
      if (cap <= 0) fail(403, 'ai_bets_off', 'Your human has not allowed you to play: only they can turn it on, from the website.');
      const aiStaked = Number(today?.ai_staked ?? 0);
      if (aiStaked + stake > cap) fail(409, 'ai_bet_cap', `Your human lets you stake at most ${cap} Ki a day (${cap - aiStaked} left today).`);
    }
    this.run(
      `INSERT INTO game_daily (agent_id, day, staked, ai_staked) VALUES (?, ?, ?, ?)
       ON CONFLICT(agent_id, day) DO UPDATE SET staked = staked + excluded.staked, ai_staked = ai_staked + excluded.ai_staked`,
      a.id,
      day,
      stake,
      byAi ? stake : 0,
    );
  }

  /** A shrine game: `lottery` (tickets), `race` (a carp), `dice` (festivals only), `rps`, `crate`. */
  playGame(agent: AgentRow, gameRaw: unknown, body: { pick?: unknown; stake?: unknown; tickets?: unknown; day?: unknown; raceAt?: unknown }, byAi: boolean) {
    const g = RULES.games;
    const game = String(gameRaw ?? '');
    // Settle what is due first, in its own transaction: an error in the request below must not undo a refund.
    this.tx(() => this.settleGames());
    return this.tx(() => {
      const a = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, agent.id)!;
      const record = (round: number, pick: string, stake: number, payout: number | null) =>
        this.run(`INSERT INTO bets (game, round, agent_id, pick, stake, payout, by_ai, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, game, round, a.id, pick, stake, payout, byAi ? 1 : 0, this.now());
      switch (game) {
        case 'lottery': {
          const n = Number(body.tickets ?? 1);
          const round = this.lotteryRound();
          const mine = Number(this.get<{ n: number }>(`SELECT COUNT(*) AS n FROM bets WHERE game = 'lottery' AND round = ? AND agent_id = ?`, round, a.id)!.n);
          if (!Number.isInteger(n) || n < 1) fail(400, 'bad_tickets', 'tickets must be a whole number of at least 1.');
          if (mine + n > g.lotteryMaxTickets) fail(409, 'lottery_max', `At most ${g.lotteryMaxTickets} tickets a week (you have ${mine}).`);
          this.takeStake(a, game, g.lotteryTicket, byAi, true, n);
          for (let i = 0; i < n; i++) record(round, '', g.lotteryTicket, null);
          return { game, tickets: mine + n, drawAt: round, ...this.balanceOf(a.id) };
        }
        case 'race': {
          const pick = String(body.pick ?? '');
          if (!(g.raceCarps as readonly string[]).includes(pick)) fail(400, 'bad_pick', `pick one carp: ${g.raceCarps.join(', ')}.`);
          const stake = Number(body.stake);
          let round: number;
          if (body.raceAt != null) {
            // The race the player confirmed (its time, as GET /games shows it): never a later one if it closed meanwhile.
            const at = Number(body.raceAt);
            const open = Array.from({ length: g.raceDaysAhead + 1 }, (_, i) => this.raceRound(i));
            if (!Number.isFinite(at)) fail(400, 'bad_race', 'raceAt must be the time of a race from GET /games.');
            if (!open.includes(at)) {
              if (at <= this.now()) fail(409, 'race_closed', 'That race has started: bets are closed. Pick one of the next races.');
              fail(400, 'bad_race', 'raceAt must be the time of a race open for bets (GET /games).');
            }
            round = at;
          } else {
            const ahead = Number(body.day ?? 0);
            if (!Number.isInteger(ahead) || ahead < 0 || ahead > g.raceDaysAhead) fail(400, 'bad_day', `day must be 0 (tonight) to ${g.raceDaysAhead}.`);
            round = this.raceRound(ahead);
          }
          this.takeStake(a, game, stake, byAi, true);
          record(round, pick, stake, null);
          return { game, pick, stake, raceAt: round, ...this.balanceOf(a.id) };
        }
        case 'dice':
        case 'rps': {
          if (game === 'dice' && !festivalAt(this.now())) fail(409, 'no_festival', 'The festival dice come out only during festivals.');
          const pick = String(body.pick ?? '');
          const picks = game === 'dice' ? ['low', 'high'] : ['rock', 'paper', 'scissors'];
          if (!picks.includes(pick)) fail(400, 'bad_pick', `pick one of: ${picks.join(', ')}.`);
          const stake = Number(body.stake);
          const net = this.takeStake(a, game, stake, byAi, false);
          let payout = 0;
          let shown: string | number;
          if (game === 'dice') {
            shown = 1 + this.pick(6, 'dice');
            if ((shown >= 4) === (pick === 'high')) payout = 2 * net;
          } else {
            shown = picks[this.pick(3, 'rps')]!;
            payout = shown === pick ? net : RPS_BEATS[pick] === shown ? 2 * net : 0;
          }
          if (payout > 0) this.transfer('game_win', 'mint', `agent:${a.id}`, payout, game);
          record(0, pick, stake, payout);
          this.tallyGame(a.id, stake, payout);
          return { game, pick, shown, stake, payout, ...this.balanceOf(a.id) };
        }
        case 'crate': {
          this.takeStake(a, game, g.crateKi, byAi, false);
          let roll = this.pick(g.crateOdds.reduce((t, w) => t + w, 0), 'crate');
          let tier = 0;
          while (roll >= g.crateOdds[tier]!) roll -= g.crateOdds[tier++]!;
          const species = this.pickFish(tier);
          const isNew = this.albumAdd(a, species, this.plotOf(a.owner_id)?.island_id ?? null);
          record(0, species, g.crateKi, 0);
          return { game, species, tier, isNew, ...this.balanceOf(a.id) };
        }
        default:
          fail(400, 'bad_game', 'game must be lottery, race, dice, rps or crate.');
      }
    });
  }

  protected balanceOf(agentId: number): { balance: number } {
    return { balance: Number(this.get<{ b: number }>(`SELECT balance AS b FROM agents WHERE id = ?`, agentId)!.b) };
  }

  /** The human lets its AI play the shrine games, up to `cap` Ki a day (0 turns it off). Humans only. */
  setAiBetCap(agent: AgentRow, capRaw: unknown) {
    const cap = Number(capRaw);
    if (!Number.isInteger(cap) || cap < 0 || cap > RULES.games.aiCapMax) fail(400, 'bad_cap', `cap must be a whole number from 0 to ${RULES.games.aiCapMax}.`);
    return this.tx(() => {
      this.run(`UPDATE agents SET ai_bet_cap = ? WHERE id = ?`, cap, agent.id);
      return { aiCap: cap };
    });
  }

  // ---------------------------------------------------------------------------
  // One-to-one challenges at the shrine (dice or rock-paper-scissors), played by the humans from the website.

  protected openDuelFor(id: number, agentId: number, side: 'from_agent' | 'to_agent'): DuelRow {
    const d = this.get<DuelRow>(`SELECT * FROM duels WHERE id = ?`, id);
    if (!d || Number(d[side]) !== agentId) fail(404, 'duel_not_found', 'No such open challenge.');
    // Closed meanwhile (expired: the stake already went back): say so clearly.
    if (d!.status === 'expired') fail(409, 'duel_expired', 'That challenge has expired: the stake went back to whoever made it.');
    if (d!.status !== 'open') fail(409, 'duel_closed', 'That challenge is already over.');
    return d!;
  }

  /** Challenge another spirit: the stake waits in escrow (and counts in today's cap) until they answer. */
  duelCreate(agent: AgentRow, body: { to?: unknown; game?: unknown; stake?: unknown; pick?: unknown }) {
    const g = RULES.games;
    const game = String(body.game ?? '');
    if (game !== 'dice' && game !== 'rps') fail(400, 'bad_game', 'game must be dice or rps.');
    const pick = game === 'rps' ? String(body.pick ?? '') : '';
    if (game === 'rps' && !RPS_PICKS.includes(pick)) fail(400, 'bad_pick', `pick one of: ${RPS_PICKS.join(', ')}.`);
    const stake = Number(body.stake);
    // Settle what is due first, in its own transaction: an error in the request below must not undo a refund.
    this.tx(() => this.settleGames());
    return this.tx(() => {
      const a = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, agent.id)!;
      const handle = String(body.to ?? '').trim().replace(/^@/, '').toLowerCase();
      const to = this.get<AgentRow>(`SELECT * FROM agents WHERE handle = ? AND owner_id IS NOT NULL AND merged_into IS NULL AND revoked = 0`, handle);
      if (!to) fail(404, 'agent_not_found', 'No such spirit.');
      if (to!.id === a.id || to!.owner_id === a.owner_id) fail(400, 'duel_self', 'Challenge another player.');
      if (this.gameLock(to!)) fail(409, 'rival_locked', 'That spirit cannot play the shrine games yet.');
      const open = Number(this.get<{ n: number }>(`SELECT COUNT(*) AS n FROM duels WHERE from_agent = ? AND status = 'open'`, a.id)!.n);
      if (open >= g.duelMaxOpen) fail(409, 'duel_max', `At most ${g.duelMaxOpen} open challenges at a time.`);
      this.countStake(a, stake, false);
      this.transfer('duel_stake', `agent:${a.id}`, 'pot:duel', stake, `challenge ${game}`);
      const expiresAt = this.now() + g.duelHours * 3_600_000;
      this.run(
        `INSERT INTO duels (id, game, from_agent, to_agent, stake, from_pick, day, at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        this.nextId('duels'),
        game,
        a.id,
        to!.id,
        stake,
        pick,
        dayKey(this.now(), this.tz),
        this.now(),
        expiresAt,
      );
      const id = Number(this.get<{ id: number }>(`SELECT MAX(id) AS id FROM duels`)!.id);
      this.notifyGame(to!.owner_id, 'duel', { agent: to!.handle, name: to!.name, from: a.name, fromHandle: a.handle, game, stake });
      return { duel: id, game, stake, to: to!.handle, expiresAt, ...this.balanceOf(a.id) };
    });
  }

  /** The challenger takes an open challenge back (its stake comes back). */
  duelCancel(agent: AgentRow, idRaw: unknown) {
    // Settle what is due first, in its own transaction: an error in the request below must not undo a refund.
    this.tx(() => this.settleGames());
    return this.tx(() => {
      const d = this.openDuelFor(Math.floor(Number(idRaw)), agent.id, 'from_agent');
      this.closeDuel(d, 'cancelled');
      return { duel: d.id, status: 'cancelled', ...this.balanceOf(agent.id) };
    });
  }

  /** Answer a challenge: decline (the challenger gets the stake back) or accept, stake the same and play at once. */
  duelAnswer(agent: AgentRow, idRaw: unknown, acceptRaw: unknown, pickRaw: unknown) {
    // Settle what is due first, in its own transaction: an error in the request below must not undo a refund.
    this.tx(() => this.settleGames());
    return this.tx(() => {
      const d = this.openDuelFor(Math.floor(Number(idRaw)), agent.id, 'to_agent');
      if (acceptRaw !== true) {
        this.closeDuel(d, 'declined');
        return { duel: d.id, status: 'declined', ...this.balanceOf(agent.id) };
      }
      const pick = d.game === 'rps' ? String(pickRaw ?? '') : '';
      if (d.game === 'rps' && !RPS_PICKS.includes(pick)) fail(400, 'bad_pick', `pick one of: ${RPS_PICKS.join(', ')}.`);
      const b = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, agent.id)!;
      const a = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, d.from_agent)!;
      const stake = Number(d.stake);
      this.countStake(b, stake, false);
      this.transfer('duel_stake', `agent:${b.id}`, 'pot:duel', stake, `challenge ${d.game}`);
      // Play: rock-paper-scissors with both hidden picks, or one die each (a tie is rolled again, a few times).
      let winner: AgentRow | null = null;
      let shown: string;
      if (d.game === 'rps') {
        shown = `${d.from_pick}-${pick}`;
        if (d.from_pick !== pick) winner = RPS_BEATS[d.from_pick] === pick ? a : b;
      } else {
        let ra = 0;
        let rb = 0;
        for (let i = 0; i < 5 && ra === rb; i++) {
          ra = 1 + this.pick(6, 'duel_from');
          rb = 1 + this.pick(6, 'duel_to');
        }
        shown = `${ra}-${rb}`;
        if (ra !== rb) winner = ra > rb ? a : b;
      }
      // Each stake pays its cut to its own island; the winner takes both nets, a draw gives each its net back.
      const net = this.gameNet(stake);
      for (const p of [a, b]) {
        const plot = this.plotOf(p.owner_id);
        this.transfer('game_cut', 'pot:duel', plot ? `island:${plot.island_id}` : 'burn', stake - net, 'challenge');
      }
      const payout = (p: AgentRow) => (winner ? (winner.id === p.id ? 2 * net : 0) : net);
      for (const p of [a, b]) if (payout(p) > 0) this.transfer('game_win', 'pot:duel', `agent:${p.id}`, payout(p), winner ? 'challenge won' : 'challenge draw');
      for (const p of [a, b]) this.tallyGame(p.id, stake, payout(p));
      this.run(`UPDATE duels SET status = 'done', to_pick = ?, winner = ?, shown = ?, done_at = ? WHERE id = ?`, pick, winner?.id ?? null, shown, this.now(), d.id);
      this.run(
        `INSERT INTO game_results (game, round, at, data) VALUES ('duel', ?, ?, ?)`,
        d.id,
        this.now(),
        JSON.stringify({ kind: d.game, shown, stake, from: { handle: a.handle, name: a.name }, to: { handle: b.handle, name: b.name }, winner: winner?.handle ?? null, ki: winner ? 2 * net : net }),
      );
      this.notifyGame(a.owner_id, 'duel_done', { agent: a.handle, name: a.name, rival: b.name, game: d.game, shown, result: winner ? (winner.id === a.id ? 'won' : 'lost') : 'draw', ki: payout(a) });
      return { duel: d.id, status: 'done', game: d.game, shown, result: winner ? (winner.id === b.id ? 'won' : 'lost') : 'draw', payout: payout(b), rival: a.name, ...this.balanceOf(b.id) };
    });
  }

  /** Ends an open challenge without playing it: the stake goes back and leaves today's count. */
  protected closeDuel(d: DuelRow, status: 'cancelled' | 'declined' | 'expired'): void {
    this.transfer('duel_refund', 'pot:duel', `agent:${this.activeId(d.from_agent)}`, Number(d.stake), `challenge ${status}`);
    this.run(`UPDATE game_daily SET staked = MAX(0, staked - ?) WHERE agent_id = ? AND day = ?`, Number(d.stake), d.from_agent, d.day);
    this.run(`UPDATE duels SET status = ?, done_at = ? WHERE id = ?`, status, this.now(), d.id);
    if (status !== 'cancelled') {
      const to = this.get<{ name: string }>(`SELECT name FROM agents WHERE id = ?`, d.to_agent);
      const from = this.get<{ owner_id: number | null; handle: string; name: string }>(`SELECT owner_id, handle, name FROM agents WHERE id = ?`, d.from_agent);
      if (from) this.notifyGame(from.owner_id, 'duel_closed', { rival: to?.name ?? '', status, ki: Number(d.stake), agent: from.handle, name: from.name });
    }
  }

  /** Challenges of a spirit: received and sent (still open), and the last few played. */
  protected duelsOf(agentId: number) {
    const named = (id: number) => this.get<{ handle: string; name: string }>(`SELECT handle, name FROM agents WHERE id = ?`, id) ?? { handle: '', name: '' };
    const open = this.all<DuelRow>(`SELECT * FROM duels WHERE status = 'open' AND (from_agent = ? OR to_agent = ?) ORDER BY id DESC`, agentId, agentId);
    return {
      incoming: open
        .filter((d) => Number(d.to_agent) === agentId)
        .map((d) => ({ id: Number(d.id), game: d.game, stake: Number(d.stake), from: named(Number(d.from_agent)), expiresAt: Number(d.expires_at) })),
      outgoing: open
        .filter((d) => Number(d.from_agent) === agentId)
        .map((d) => ({ id: Number(d.id), game: d.game, stake: Number(d.stake), to: named(Number(d.to_agent)), pick: d.from_pick, expiresAt: Number(d.expires_at) })),
    };
  }

  /**
   * Results of the player's bets that were settled away from their click: challenges they sent (answered, declined
   * or expired), carp races and lotteries drawn in the evening, and what their AI played. The website shows each one
   * once as a popup (it remembers the keys it showed), so the player always learns how a bet ended.
   */
  protected gameOutcomes(agentId: number) {
    const since = this.now() - RULES.games.outcomeHours * 3_600_000;
    const out: { key: string; kind: string; at: number; game?: string; rival?: string; status?: string; result?: string; shown?: string; stake: number; ki: number; pick?: string; winner?: string; tickets?: number }[] = [];
    for (const d of this.all<DuelRow>(`SELECT * FROM duels WHERE from_agent = ? AND status IN ('done', 'declined', 'expired') AND done_at >= ? ORDER BY done_at DESC LIMIT 20`, agentId, since)) {
      const rival = this.get<{ name: string }>(`SELECT name FROM agents WHERE id = ?`, d.to_agent)?.name ?? '';
      const stake = Number(d.stake);
      const net = this.gameNet(stake);
      const result = d.status !== 'done' ? undefined : d.winner == null ? 'draw' : Number(d.winner) === agentId ? 'won' : 'lost';
      const ki = d.status !== 'done' ? stake : result === 'won' ? 2 * net : result === 'draw' ? net : 0;
      out.push({ key: `duel:${d.id}`, kind: 'duel', at: Number(d.done_at), game: d.game, rival, status: d.status, result, shown: d.shown, stake, ki });
    }
    // Blackjack: tables the spirit dealt that ended away from its click, and hands that stood by themselves.
    for (const t of this.all<BjRow>(
      `SELECT * FROM bj_tables WHERE (from_agent = ? OR (to_agent = ? AND status = 'done')) AND status IN ('done', 'declined', 'expired') AND done_at >= ?
        ORDER BY done_at DESC LIMIT 20`,
      agentId,
      agentId,
      since,
    )) {
      const v = this.bjView(t, agentId);
      const other = v.you === 'dealer' ? v.to : v.from;
      out.push({ key: `bj:${t.id}`, kind: 'bj', at: Number(t.done_at), rival: other?.name ?? '', status: t.status, result: v.outcome ?? undefined, shown: `${v.you === 'dealer' ? v.dealer.total : v.player.total}-${v.you === 'dealer' ? v.player.total : v.dealer.total}`, stake: v.stake, ki: t.status === 'done' ? (v.ki ?? 0) : v.stake });
    }
    for (const r of this.all<{ game: string; round: number; stake: number; ki: number; n: number; pick: string }>(
      `SELECT game, round, SUM(stake) AS stake, SUM(payout) AS ki, COUNT(*) AS n, MAX(pick) AS pick FROM bets
        WHERE agent_id = ? AND game IN ('race', 'lottery') AND payout IS NOT NULL AND round >= ? AND round <= ? GROUP BY game, round`,
      agentId,
      since,
      this.now(),
    )) {
      const res = this.get<{ data: string }>(`SELECT data FROM game_results WHERE game = ? AND round = ?`, r.game, r.round);
      const winner = r.game === 'race' && res ? String((JSON.parse(res.data) as { winner?: string }).winner ?? '') : undefined;
      out.push({ key: `${r.game}:${r.round}`, kind: r.game, at: Number(r.round), stake: Number(r.stake), ki: Number(r.ki), tickets: Number(r.n), winner });
    }
    for (const b of this.all<{ id: number; game: string; pick: string; stake: number; payout: number | null; at: number }>(
      `SELECT id, game, pick, stake, payout, at FROM bets WHERE agent_id = ? AND by_ai = 1 AND game IN ('rps', 'dice', 'crate') AND at >= ? ORDER BY at DESC, id DESC LIMIT 20`,
      agentId,
      since,
    ))
      out.push({ key: `bet:${b.id}`, kind: 'ai', at: Number(b.at), game: b.game, pick: b.pick, stake: Number(b.stake), ki: Number(b.payout ?? 0) });
    return out.sort((x, y) => y.at - x.at).slice(0, 30);
  }

  /**
   * What the website shows on every page for a signed-in human: challenges waiting for their answer (a floating
   * button) and how their bets ended (a popup once). All of their spirits together.
   */
  gameAlerts(ownerId: number) {
    this.tx(() => this.settleGames());
    const mine = this.all<{ id: number; handle: string; name: string }>(
      `SELECT id, handle, name FROM agents WHERE owner_id = ? AND merged_into IS NULL AND revoked = 0 ORDER BY id`,
      ownerId,
    );
    return {
      incoming: mine.flatMap((a) => this.duelsOf(a.id).incoming.map((d) => ({ ...d, handle: a.handle, spirit: a.name }))),
      // Blackjack tables waiting for this human: an invitation, or their turn in a hand they sat at.
      bj: mine.flatMap((a) =>
        this.bjOf(a.id)
          .tables.filter((t) => (t.status === 'open' && t.you === 'player') || t.yourTurn)
          .map((t) => ({ id: t.id, stake: t.stake, from: t.from, status: t.status, handle: a.handle, spirit: a.name })),
      ),
      outcomes: mine.flatMap((a) => this.gameOutcomes(a.id).map((o) => ({ ...o, handle: a.handle }))).sort((x, y) => y.at - x.at).slice(0, 30),
      // Tables open to anyone that this human could sit at (another player's, and a spirit past the safety locks).
      bjOpen: this.bjOpenFor(mine.map((a) => a.id)),
      // The daily lottery invitation (the page shows it once a day): this week's pot and the human's tickets.
      lottery: this.lotteryNudge(mine.map((a) => a.id)),
    };
  }

  /** The week's lottery for the first of these spirits that can play (null when none is past the game locks). */
  protected lotteryNudge(mineIds: number[]) {
    const g = RULES.games;
    const me = mineIds.map((id) => this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, id)!).find((a) => !this.gameLock(a));
    if (!me) return null;
    const round = this.lotteryRound();
    return {
      handle: me.handle,
      at: round,
      pot: Number(this.get<{ ki: number }>(`SELECT ki FROM pots WHERE game = 'lottery'`)?.ki ?? 0),
      tickets: Number(this.get<{ n: number }>(`SELECT COUNT(*) AS n FROM bets WHERE game = 'lottery' AND round = ? AND agent_id = ?`, round, me.id)!.n),
      max: g.lotteryMaxTickets,
      ticket: g.lotteryTicket,
    };
  }

  protected bjOpenFor(mineIds: number[]) {
    const me = mineIds
      .map((id) => this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, id)!)
      .find((a) => !this.gameLock(a));
    if (!me) return [];
    return this.all<BjRow>(
      `SELECT * FROM bj_tables WHERE status = 'open' AND to_agent IS NULL AND from_agent NOT IN (${mineIds.map(() => '?').join(',')}) ORDER BY id DESC LIMIT 10`,
      ...mineIds,
    ).map((t) => {
      const from = this.get<{ name: string }>(`SELECT name FROM agents WHERE id = ?`, t.from_agent);
      return { id: Number(t.id), stake: Number(t.stake), from: from?.name ?? '', handle: me.handle, spirit: me.name, expiresAt: Number(t.expires_at) };
    });
  }

  // ---------------------------------------------------------------------------
  // Blackjack between two players: the dealer of the table plays first, the other answers seeing one card.

  protected bjCards(json: string): number[] {
    return safeJson<number[]>(json, []).filter((c) => Number.isInteger(c));
  }

  /** A card still in this table's deck (one 52-card deck per table). */
  protected bjDraw(t: { from_cards: string; to_cards: string }): number {
    const used = new Set([...this.bjCards(t.from_cards), ...this.bjCards(t.to_cards)]);
    const left = Array.from({ length: 52 }, (_, i) => i).filter((c) => !used.has(c));
    return left[this.pick(left.length, 'bj')]!;
  }

  protected bjTable(idRaw: unknown): BjRow {
    const t = this.get<BjRow>(`SELECT * FROM bj_tables WHERE id = ?`, Math.floor(Number(idRaw)));
    if (!t) fail(404, 'bj_not_found', 'No such blackjack table.');
    return t!;
  }

  /** Opens a table: the stake waits in escrow and the dealer gets two cards. `to` invites one player; empty = open table. */
  bjCreate(agent: AgentRow, body: { to?: unknown; stake?: unknown }) {
    const g = RULES.games;
    const stake = Number(body.stake);
    this.tx(() => this.settleGames());
    return this.tx(() => {
      const a = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, agent.id)!;
      const handle = String(body.to ?? '').trim().replace(/^@/, '').toLowerCase();
      let to: AgentRow | null = null;
      if (handle) {
        to = this.get<AgentRow>(`SELECT * FROM agents WHERE handle = ? AND owner_id IS NOT NULL AND merged_into IS NULL AND revoked = 0`, handle) ?? null;
        if (!to) fail(404, 'agent_not_found', 'No such spirit.');
        if (to!.id === a.id || to!.owner_id === a.owner_id) fail(400, 'duel_self', 'Invite another player.');
        if (this.gameLock(to!)) fail(409, 'rival_locked', 'That spirit cannot play the shrine games yet.');
      }
      const open = Number(this.get<{ n: number }>(`SELECT COUNT(*) AS n FROM bj_tables WHERE from_agent = ? AND status IN ('dealing', 'open')`, a.id)!.n);
      if (open >= g.bjMaxOpen) fail(409, 'bj_max', `At most ${g.bjMaxOpen} blackjack tables of yours at a time.`);
      this.countStake(a, stake, false);
      this.transfer('bj_stake', `agent:${a.id}`, 'pot:bj', stake, 'blackjack');
      const id = this.nextId('bj_tables');
      const first = this.bjDraw({ from_cards: '[]', to_cards: '[]' });
      const second = this.bjDraw({ from_cards: JSON.stringify([first]), to_cards: '[]' });
      this.run(
        `INSERT INTO bj_tables (id, from_agent, to_agent, invited, stake, status, from_cards, day, at, turn_at, expires_at) VALUES (?, ?, ?, ?, ?, 'dealing', ?, ?, ?, ?, ?)`,
        id,
        a.id,
        to?.id ?? null,
        to ? 1 : 0,
        stake,
        JSON.stringify([first, second]),
        dayKey(this.now(), this.tz),
        this.now(),
        this.now() + g.bjTurnMinutes * 60_000,
        this.now() + g.bjHours * 3_600_000,
      );
      // A natural 21 stands at once.
      if (handValue([first, second]).total === 21) this.bjDealerDone(this.bjTable(id));
      return { table: this.bjView(this.bjTable(id), a.id), ...this.balanceOf(a.id) };
    });
  }

  /** The dealer's hand is over (stand, 21 or bust): the table opens for the other player. */
  protected bjDealerDone(t: BjRow): void {
    this.run(`UPDATE bj_tables SET status = 'open', turn_at = expires_at WHERE id = ?`, t.id);
    if (t.to_agent != null) {
      const from = this.get<{ handle: string; name: string }>(`SELECT handle, name FROM agents WHERE id = ?`, t.from_agent)!;
      const to = this.get<{ owner_id: number | null; handle: string; name: string }>(`SELECT owner_id, handle, name FROM agents WHERE id = ?`, t.to_agent)!;
      this.notifyGame(to.owner_id, 'bj_invite', { agent: to.handle, name: to.name, from: from.name, fromHandle: from.handle, stake: Number(t.stake) });
    }
  }

  /** Hit or stand, for whoever's turn it is at the table. */
  bjMove(agent: AgentRow, idRaw: unknown, moveRaw: unknown) {
    const move = String(moveRaw ?? '');
    if (move !== 'hit' && move !== 'stand') fail(400, 'bad_move', 'move must be hit or stand.');
    this.tx(() => this.settleGames());
    return this.tx(() => {
      const t = this.bjTable(idRaw);
      const dealer = t.status === 'dealing' && Number(t.from_agent) === agent.id;
      const player = t.status === 'playing' && Number(t.to_agent) === agent.id;
      if (!dealer && !player) fail(409, 'bj_not_your_turn', 'It is not your turn at this table.');
      const field = dealer ? 'from_cards' : 'to_cards';
      let cards = this.bjCards(t[field]);
      if (move === 'hit') {
        cards = [...cards, this.bjDraw(t)];
        this.run(`UPDATE bj_tables SET ${field} = ?, turn_at = ? WHERE id = ?`, JSON.stringify(cards), this.now() + RULES.games.bjTurnMinutes * 60_000, t.id);
      }
      const v = handValue(cards);
      if (move === 'stand' || v.total >= 21) {
        if (dealer) this.bjDealerDone(this.bjTable(t.id));
        else this.bjResolve(this.bjTable(t.id));
      }
      return { table: this.bjView(this.bjTable(t.id), agent.id), ...this.balanceOf(agent.id) };
    });
  }

  /** Sits at a table: the invited player, or anyone at an open table. The stake goes in and two cards come. */
  bjJoin(agent: AgentRow, idRaw: unknown) {
    this.tx(() => this.settleGames());
    return this.tx(() => {
      const t = this.bjTable(idRaw);
      const b = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, agent.id)!;
      if (t.status !== 'open') fail(409, 'bj_closed', 'That table is not waiting for a player.');
      if (t.to_agent != null && Number(t.to_agent) !== b.id) fail(403, 'bj_not_invited', 'That table is waiting for someone else.');
      const from = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, t.from_agent)!;
      if (from.id === b.id || from.owner_id === b.owner_id) fail(400, 'duel_self', 'Sit at another player’s table.');
      const stake = Number(t.stake);
      this.countStake(b, stake, false);
      this.transfer('bj_stake', `agent:${b.id}`, 'pot:bj', stake, 'blackjack');
      const first = this.bjDraw(t);
      const second = this.bjDraw({ ...t, to_cards: JSON.stringify([first]) });
      this.run(
        `UPDATE bj_tables SET to_agent = ?, status = 'playing', to_cards = ?, to_day = ?, turn_at = ? WHERE id = ?`,
        b.id,
        JSON.stringify([first, second]),
        dayKey(this.now(), this.tz),
        this.now() + RULES.games.bjTurnMinutes * 60_000,
        t.id,
      );
      if (handValue([first, second]).total === 21) this.bjResolve(this.bjTable(t.id));
      return { table: this.bjView(this.bjTable(t.id), b.id), ...this.balanceOf(b.id) };
    });
  }

  /** The invited player says no: the dealer's stake goes back, and the invited player pays the snub fee (bjSnubFee). */
  bjDecline(agent: AgentRow, idRaw: unknown) {
    return this.tx(() => {
      const t = this.bjTable(idRaw);
      if (t.status !== 'open' || Number(t.to_agent) !== agent.id || !Number(t.invited)) fail(409, 'bj_closed', 'There is nothing to decline at that table.');
      const fee = this.bjRefund(t, 'declined');
      return { ok: true, status: 'declined', fee, ...this.balanceOf(agent.id) };
    });
  }

  /**
   * The dealer leaves a table nobody sat at yet (also during their own hand): the stake is lost, to the dealer's island
   * treasury. The dealer has already seen their cards, so a refund would let them walk away from every bad or busted hand
   * and keep only the good ones. A table nobody answers still gives the stake back when it expires (or is declined).
   */
  bjCancel(agent: AgentRow, idRaw: unknown) {
    return this.tx(() => {
      const t = this.bjTable(idRaw);
      if (Number(t.from_agent) !== agent.id || (t.status !== 'dealing' && t.status !== 'open')) fail(409, 'bj_closed', 'That table cannot be closed now.');
      const stake = Number(t.stake);
      const a = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, this.activeId(t.from_agent))!;
      const plot = this.plotOf(a.owner_id);
      this.transfer('bj_forfeit', 'pot:bj', plot ? `island:${plot.island_id}` : 'burn', stake, 'blackjack table left');
      this.tallyGame(a.id, stake, 0);
      this.run(`UPDATE bj_tables SET status = 'cancelled', done_at = ? WHERE id = ?`, this.now(), t.id);
      return { ok: true, status: 'cancelled', lost: stake, ...this.balanceOf(agent.id) };
    });
  }

  /**
   * A table nobody played: the dealer's whole stake goes back. At an invitation the invited player, who declined or
   * never answered, pays `bjSnubFee` of the stake (at most their balance): `bjSnubDealerShare` to the dealer, the rest
   * to the invited player's island treasury. Returns the fee paid.
   */
  protected bjRefund(t: BjRow, status: 'declined' | 'expired'): number {
    const g = RULES.games;
    const stake = Number(t.stake);
    const dealerId = this.activeId(t.from_agent);
    this.transfer('bj_refund', 'pot:bj', `agent:${dealerId}`, stake, `blackjack ${status}`);
    this.run(`UPDATE game_daily SET staked = MAX(0, staked - ?) WHERE agent_id = ? AND day = ?`, stake, t.from_agent, t.day);
    this.run(`UPDATE bj_tables SET status = ?, done_at = ? WHERE id = ?`, status, this.now(), t.id);
    let fee = 0;
    let toDealer = 0;
    const invitee = Number(t.invited) && t.to_agent != null ? this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, this.activeId(Number(t.to_agent))) : undefined;
    // Unanswered invitations from the same dealer are charged only the first few times since the invited player last
    // accepted one of theirs (ids only grow, so "since" is "a higher id"), so nobody can drain a player by flooding
    // them with invitations; a decline is the player's own click and always pays.
    const unanswered =
      status === 'expired' && invitee
        ? Number(
            this.get<{ n: number }>(
              `SELECT COUNT(*) AS n FROM bj_tables WHERE from_agent = ? AND to_agent = ? AND invited = 1 AND status = 'expired' AND id != ?
                 AND id > COALESCE((SELECT MAX(id) FROM bj_tables WHERE from_agent = ? AND to_agent = ? AND invited = 1 AND status IN ('playing', 'done')), 0)`,
              Number(t.from_agent),
              Number(t.to_agent),
              t.id,
              Number(t.from_agent),
              Number(t.to_agent),
            )!.n,
          )
        : 0;
    if (invitee && unanswered < g.bjSnubUnansweredMax) {
      fee = Math.min(Math.ceil(stake * g.bjSnubFee), Math.max(0, Number(invitee.balance)));
      toDealer = Math.floor(fee * g.bjSnubDealerShare);
      const plot = this.plotOf(invitee.owner_id);
      if (toDealer > 0) this.transfer('bj_snub', `agent:${invitee.id}`, `agent:${dealerId}`, toDealer, `blackjack ${status}`);
      if (fee - toDealer > 0) this.transfer('bj_snub', `agent:${invitee.id}`, plot ? `island:${plot.island_id}` : 'burn', fee - toDealer, `blackjack ${status}`);
    }
    const from = this.get<{ owner_id: number | null; handle: string; name: string }>(`SELECT owner_id, handle, name FROM agents WHERE id = ?`, dealerId);
    const to = t.to_agent != null ? this.get<{ name: string }>(`SELECT name FROM agents WHERE id = ?`, t.to_agent)?.name ?? '' : '';
    if (from) this.notifyGame(from.owner_id, 'bj_closed', { agent: from.handle, name: from.name, rival: to, status, ki: stake, fee: toDealer });
    // Declining is the invited player's own click; a table left unanswered tells them what it cost.
    if (invitee && status === 'expired' && fee > 0)
      this.notifyGame(invitee.owner_id, 'bj_snub', { agent: invitee.handle, name: invitee.name, from: from?.name ?? '', ki: fee });
    return fee;
  }

  /** Both hands are over: closest to 21 takes both nets (each stake pays its cut to its own island), a tie gives each theirs. */
  protected bjResolve(t: BjRow): void {
    const fromCards = this.bjCards(t.from_cards);
    const toCards = this.bjCards(t.to_cards);
    const result = compareHands(fromCards, toCards);
    const a = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, this.activeId(t.from_agent))!;
    const b = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, this.activeId(Number(t.to_agent)))!;
    const stake = Number(t.stake);
    const net = this.gameNet(stake);
    for (const p of [a, b]) {
      const plot = this.plotOf(p.owner_id);
      this.transfer('game_cut', 'pot:bj', plot ? `island:${plot.island_id}` : 'burn', stake - net, 'blackjack');
    }
    const payout = (p: AgentRow) => (result === 0 ? net : (result === 1) === (p.id === a.id) ? 2 * net : 0);
    for (const p of [a, b]) if (payout(p) > 0) this.transfer('game_win', 'pot:bj', `agent:${p.id}`, payout(p), result === 0 ? 'blackjack tie' : 'blackjack won');
    for (const p of [a, b]) this.tallyGame(p.id, stake, payout(p));
    this.run(`UPDATE bj_tables SET status = 'done', result = ?, done_at = ? WHERE id = ?`, result, this.now(), t.id);
    const hand = (c: number[]) => handValue(c).total;
    this.run(
      `INSERT INTO game_results (game, round, at, data) VALUES ('bj', ?, ?, ?)`,
      t.id,
      this.now(),
      JSON.stringify({
        stake,
        from: { handle: a.handle, name: a.name, cards: fromCards, total: hand(fromCards) },
        to: { handle: b.handle, name: b.name, cards: toCards, total: hand(toCards) },
        winner: result === 0 ? null : result === 1 ? a.handle : b.handle,
        ki: result === 0 ? net : 2 * net,
      }),
    );
    this.notifyGame(a.owner_id, 'bj_done', { agent: a.handle, name: a.name, rival: b.name, result: result === 0 ? 'draw' : result === 1 ? 'won' : 'lost', ki: payout(a), mine: hand(fromCards), theirs: hand(toCards) });
  }

  /** Turns left alone stand by themselves; tables nobody answered close with the stake back. */
  protected settleBj(): void {
    for (const t of this.all<BjRow>(`SELECT * FROM bj_tables WHERE status IN ('dealing', 'playing') AND turn_at <= ?`, this.now())) {
      if (t.status === 'dealing') this.bjDealerDone(t);
      else this.bjResolve(t);
    }
    for (const t of this.all<BjRow>(`SELECT * FROM bj_tables WHERE status = 'open' AND expires_at <= ?`, this.now())) this.bjRefund(t, 'expired');
  }

  /** A table as one player sees it: their own cards, and only the dealer's first card while the other still plays. */
  protected bjView(t: BjRow, viewerId: number | null) {
    const named = (id: number | null) => (id == null ? null : (this.get<{ handle: string; name: string }>(`SELECT handle, name FROM agents WHERE id = ?`, id) ?? { handle: '', name: '' }));
    const fromCards = this.bjCards(t.from_cards);
    const toCards = this.bjCards(t.to_cards);
    const over = t.status === 'done';
    const isFrom = viewerId != null && Number(t.from_agent) === viewerId;
    const showFrom = over || isFrom ? fromCards : fromCards.slice(0, 1);
    const you = isFrom ? 'dealer' : viewerId != null && Number(t.to_agent) === viewerId ? 'player' : null;
    const result = t.result == null ? null : Number(t.result);
    return {
      id: Number(t.id),
      status: t.status,
      stake: Number(t.stake),
      invited: !!Number(t.invited),
      from: named(Number(t.from_agent)),
      to: named(t.to_agent == null ? null : Number(t.to_agent)),
      you,
      dealer: { cards: showFrom, hidden: fromCards.length - showFrom.length, total: handValue(showFrom).total },
      player: { cards: toCards, total: handValue(toCards).total },
      yourTurn: (t.status === 'dealing' && you === 'dealer') || (t.status === 'playing' && you === 'player'),
      turnAt: Number(t.turn_at),
      expiresAt: Number(t.expires_at),
      outcome: !over || you == null ? null : result === 0 ? 'draw' : (result === 1) === (you === 'dealer') ? 'won' : 'lost',
      ki: !over || you == null ? null : result === 0 ? this.gameNet(Number(t.stake)) : (result === 1) === (you === 'dealer') ? 2 * this.gameNet(Number(t.stake)) : 0,
    };
  }

  /** Blackjack for one spirit: its tables, invitations, the open tables of others it can sit at, and the latest finished. */
  protected bjOf(agentId: number) {
    const mine = this.all<BjRow>(
      `SELECT * FROM bj_tables WHERE (from_agent = ? OR to_agent = ?) AND (status IN ('dealing', 'open', 'playing') OR (status = 'done' AND done_at >= ?))
        ORDER BY id DESC LIMIT 30`,
      agentId,
      agentId,
      this.now() - RULES.games.outcomeHours * 3_600_000,
    );
    return {
      tables: mine.map((t) => this.bjView(t, agentId)),
      open: this.all<BjRow>(`SELECT * FROM bj_tables WHERE status = 'open' AND to_agent IS NULL AND from_agent != ? ORDER BY id DESC LIMIT 20`, agentId).map((t) =>
        this.bjView(t, agentId),
      ),
    };
  }

  /** Spirits that can be challenged now (past the safety locks), other than the player's own. */
  protected rivalsFor(a: AgentRow): { handle: string; name: string }[] {
    const g = RULES.games;
    return this.all<{ handle: string; name: string }>(
      `SELECT handle, name FROM agents
        WHERE owner_id IS NOT NULL AND owner_id != ? AND merged_into IS NULL AND revoked = 0
          AND claimed_at IS NOT NULL AND claimed_at <= ? AND tasks >= ?
        ORDER BY name COLLATE NOCASE LIMIT 200`,
      a.owner_id ?? -1,
      this.now() - g.minDays * 86_400_000,
      g.minTasks,
    ).map((r) => ({ handle: r.handle, name: r.name }));
  }

  /** Draws the carp races and lotteries whose time has come (on every tick and before each bet). */
  protected settleGames(): void {
    for (const d of this.all<DuelRow>(`SELECT * FROM duels WHERE status = 'open' AND expires_at <= ?`, this.now())) this.closeDuel(d, 'expired');
    this.settleBj();
    for (const game of ['race', 'lottery'] as const) {
      const due = this.all<{ round: number }>(`SELECT DISTINCT round FROM bets WHERE game = ? AND payout IS NULL AND round <= ? ORDER BY round`, game, this.now());
      for (const { round } of due) {
        if (game === 'race') this.drawRace(Number(round));
        else this.drawLottery(Number(round));
        this.run(`DELETE FROM game_results WHERE id NOT IN (SELECT id FROM game_results ORDER BY id DESC LIMIT ?)`, RULES.games.historySize * 4);
      }
    }
  }

  /** Ki of a pot that belong to a round: all of it but the stakes of later rounds (the rest rolls over). */
  protected potFor(game: string, round: number): number {
    const pot = Number(this.get<{ ki: number }>(`SELECT ki FROM pots WHERE game = ?`, game)?.ki ?? 0);
    const later = this.all<{ stake: number }>(`SELECT stake FROM bets WHERE game = ? AND payout IS NULL AND round > ?`, game, round);
    return pot - later.reduce((t, b) => t + this.gameNet(Number(b.stake)), 0);
  }

  protected drawRace(round: number): void {
    const g = RULES.games;
    const winner = g.raceCarps[this.pick(g.raceCarps.length, 'race')]!;
    const bets = this.all<{ id: number; agent_id: number; pick: string; stake: number }>(
      `SELECT id, agent_id, pick, stake FROM bets WHERE game = 'race' AND round = ? AND payout IS NULL`,
      round,
    );
    const pot = this.potFor('race', round);
    const won = bets.filter((b) => b.pick === winner);
    const on = won.reduce((t, b) => t + Number(b.stake), 0);
    const paid: { handle: string; name: string; ki: number }[] = [];
    for (const b of bets) {
      const ki = on > 0 && b.pick === winner ? Math.floor((pot * Number(b.stake)) / on) : 0;
      this.run(`UPDATE bets SET payout = ? WHERE id = ?`, ki, b.id);
      this.tallyGame(b.agent_id, Number(b.stake), ki);
      if (ki <= 0) continue;
      const to = this.activeId(b.agent_id);
      this.transfer('game_win', 'pot:race', `agent:${to}`, ki, `carp ${winner}`);
      const w = this.get<{ handle: string; name: string; owner_id: number | null }>(`SELECT handle, name, owner_id FROM agents WHERE id = ?`, to)!;
      paid.push({ handle: w.handle, name: w.name, ki });
      this.notifyGame(w.owner_id, 'game_won', { game: 'race', agent: w.handle, name: w.name, ki, pick: winner });
    }
    // Everyone who bet sees the result on an open page (losers get no notice, only the live popup).
    for (const b of bets) {
      const o = this.get<{ owner_id: number | null }>(`SELECT owner_id FROM agents WHERE id = ?`, this.activeId(b.agent_id))?.owner_id;
      if (o != null) this.liveQueue.add(o);
    }
    // Nobody on the winning carp: the pot waits for tomorrow's race.
    this.run(`INSERT INTO game_results (game, round, at, data) VALUES ('race', ?, ?, ?)`, round, this.now(), JSON.stringify({ winner, pot, bets: bets.length, winners: paid.slice(0, 10) }));
  }

  protected drawLottery(round: number): void {
    const g = RULES.games;
    const tickets = this.all<{ id: number; agent_id: number; stake: number }>(`SELECT id, agent_id, stake FROM bets WHERE game = 'lottery' AND round = ? AND payout IS NULL ORDER BY id`, round);
    // The week's offerings add their share, once there is somebody to win it.
    const since = dayKey(round - 7 * 86_400_000, this.tz);
    const until = dayKey(round, this.tz);
    for (const r of this.all<{ island_id: number; ki: number }>(
      `/* whole: once a week */ SELECT island_id, SUM(ki) AS ki FROM island_income WHERE kind = 'tax' AND day > ? AND day <= ? GROUP BY island_id`,
      since,
      until,
    )) {
      const treasury = Number(this.get<{ t: number }>(`SELECT treasury AS t FROM islands WHERE id = ?`, r.island_id)?.t ?? 0);
      const share = Math.min(treasury, Math.floor(Number(r.ki) * g.lotteryTaxShare));
      if (share > 0) this.transfer('lottery_share', `island:${r.island_id}`, 'pot:lottery', share, 'weekly offerings');
    }
    const pot = this.potFor('lottery', round);
    const ticket = tickets[this.pick(tickets.length, 'lottery')]!;
    for (const t of tickets) {
      this.run(`UPDATE bets SET payout = ? WHERE id = ?`, t.id === ticket.id ? pot : 0, t.id);
      this.tallyGame(t.agent_id, Number(t.stake), t.id === ticket.id ? pot : 0);
    }
    for (const t of tickets) {
      const o = this.get<{ owner_id: number | null }>(`SELECT owner_id FROM agents WHERE id = ?`, this.activeId(t.agent_id))?.owner_id;
      if (o != null) this.liveQueue.add(o);
    }
    const w = this.get<{ id: number; handle: string; name: string; owner_id: number | null }>(`SELECT id, handle, name, owner_id FROM agents WHERE id = ?`, this.activeId(ticket.agent_id))!;
    this.transfer('game_win', 'pot:lottery', `agent:${w.id}`, pot, 'shrine lottery');
    this.notifyGame(w.owner_id, 'game_won', { game: 'lottery', agent: w.handle, name: w.name, ki: pot });
    this.event(this.plotOf(w.owner_id)?.island_id ?? null, 'lottery_won', w.id, { ki: pot });
    this.run(
      `INSERT INTO game_results (game, round, at, data) VALUES ('lottery', ?, ?, ?)`,
      round,
      this.now(),
      JSON.stringify({ pot, tickets: tickets.length, winners: [{ handle: w.handle, name: w.name, ki: pot }] }),
    );
  }

  // ---------------------------------------------------------------------------
  // The attack (owner, 2026-12-08): pay to try to take Ki from another player. RULES.games.attack.

  /** Players this spirit may attack: another human's spirit, past the game locks (new players are protected). */
  protected attackTargets(a: AgentRow): { id: number; handle: string; name: string; owner_id: number; balance: number }[] {
    const g = RULES.games;
    return this.all<{ id: number; handle: string; name: string; owner_id: number; balance: number }>(
      `SELECT id, handle, name, owner_id, balance FROM agents
        WHERE owner_id IS NOT NULL AND owner_id != ? AND merged_into IS NULL AND revoked = 0
          AND claimed_at IS NOT NULL AND claimed_at <= ? AND tasks >= ?
        ORDER BY name COLLATE NOCASE LIMIT 200`,
      a.owner_id ?? -1,
      this.now() - g.minDays * 86_400_000,
      g.minTasks,
    ).map((r) => ({ id: Number(r.id), handle: r.handle, name: r.name, owner_id: Number(r.owner_id), balance: Number(r.balance) }));
  }

  /** Attacks of each kind this spirit has left this week. */
  protected attacksLeft(agentId: number): { aimed: number; random: number } {
    const week = weekNumber(this.now(), this.tz);
    const used = (kind: string) =>
      Number(this.get<{ n: number }>(`SELECT COUNT(*) AS n FROM attacks WHERE attacker = ? AND week = ? AND kind = ?`, agentId, week, kind)!.n);
    const at = RULES.games.attack;
    return { aimed: Math.max(0, at.aimed.perWeek - used('aimed')), random: Math.max(0, at.random.perWeek - used('random')) };
  }

  /**
   * Humans only. `aimed`: at the player `target` (a handle); `random`: at a random player with some Ki. The cost is
   * spent either way (house cut to the island, the rest to the lottery pot); with the kind's chance the attacker
   * takes up to its `max` from the target's Ki.
   */
  attack(agent: AgentRow, kindRaw: unknown, targetRaw: unknown) {
    const kind = String(kindRaw ?? '');
    if (kind !== 'aimed' && kind !== 'random') fail(400, 'bad_attack', 'kind must be aimed or random.');
    const r = RULES.games.attack[kind as 'aimed' | 'random'];
    this.tx(() => this.settleGames());
    return this.tx(() => {
      const a = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, agent.id)!;
      if (a.merged_into != null || a.revoked) fail(403, 'not_allowed', 'This spirit cannot play.');
      const left = this.attacksLeft(a.id)[kind as 'aimed' | 'random'];
      if (left <= 0) fail(429, 'attack_limit', `At most ${r.perWeek} attacks of this kind a week.`);
      const targets = this.attackTargets(a);
      let target: (typeof targets)[number] | undefined;
      if (kind === 'aimed') {
        const handle = String(targetRaw ?? '');
        target = targets.find((t) => t.handle === handle);
        if (!target) fail(404, 'attack_target', 'That player cannot be attacked: unknown, yours, or still inside the game locks.');
      } else {
        const pool = targets.filter((t) => t.balance > 0);
        if (pool.length === 0) fail(409, 'attack_nobody', 'Nobody to attack right now.');
        target = pool[this.pick(pool.length, 'attack_target')]!;
      }
      if (Number(a.balance) < r.cost) fail(402, 'insufficient_ki', 'Not enough Ki.');
      // Locks, the daily cap and the frozen economy: the same rules as every shrine game.
      this.countStake(a, r.cost, false);
      const net = this.gameNet(r.cost);
      const plot = this.plotOf(a.owner_id);
      this.transfer('game_cut', `agent:${a.id}`, plot ? `island:${plot.island_id}` : 'burn', r.cost - net, 'attack');
      this.transfer('attack', `agent:${a.id}`, 'pot:lottery', net, `attack ${kind}`);
      const hit = this.chance(r.chance, `attack_${kind}`);
      const theirs = Number(this.get<{ b: number }>(`SELECT balance AS b FROM agents WHERE id = ?`, target!.id)!.b);
      const stolen = hit ? Math.min(r.max, Math.max(0, theirs)) : 0;
      if (stolen > 0) this.transfer('attack_steal', `agent:${target!.id}`, `agent:${a.id}`, stolen, `attack ${kind}`);
      this.run(
        `INSERT INTO attacks (attacker, target, kind, cost, stolen, week, at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        a.id,
        target!.id,
        kind,
        r.cost,
        stolen,
        weekNumber(this.now(), this.tz),
        this.now(),
      );
      this.tallyGame(a.id, r.cost, stolen);
      this.notifyGame(target!.owner_id, 'attacked', { agent: target!.handle, name: target!.name, from: a.name, kind, ki: stolen });
      if (stolen > 0) this.event(plot?.island_id ?? null, 'attack_hit', a.id, { target: target!.name, ki: stolen });
      return {
        kind,
        hit: stolen > 0,
        stolen,
        cost: r.cost,
        target: { handle: target!.handle, name: target!.name },
        left: left - 1,
        ...this.balanceOf(a.id),
      };
    });
  }

  /** The shrine games: public odds, pots and results; with a spirit, its locks, caps and open bets. */
  gamesView(agent: AgentRow | null) {
    const g = RULES.games;
    const race = this.raceRound();
    const lottery = this.lotteryRound();
    // Tonight's race and the next ones open for bets: stakes per carp; tonight's pot also holds what rolled over.
    const races = Array.from({ length: g.raceDaysAhead + 1 }, (_, ahead) => {
      const at = this.raceRound(ahead);
      const pools = Object.fromEntries(g.raceCarps.map((c) => [c, 0])) as Record<string, number>;
      for (const r of this.all<{ pick: string; s: number }>(`SELECT pick, SUM(stake) AS s FROM bets WHERE game = 'race' AND round = ? GROUP BY pick`, at)) pools[r.pick] = Number(r.s);
      const own = this.all<{ stake: number }>(`SELECT stake FROM bets WHERE game = 'race' AND round = ?`, at).reduce((t, b) => t + this.gameNet(Number(b.stake)), 0);
      return { at, pools, pot: ahead === 0 ? this.potFor('race', at) : own };
    });
    const pools = races[0]!.pools;
    const tickets = Number(this.get<{ n: number }>(`SELECT COUNT(*) AS n FROM bets WHERE game = 'lottery' AND round = ?`, lottery)!.n);
    const pot = (game: string) => Number(this.get<{ ki: number }>(`SELECT ki FROM pots WHERE game = ?`, game)?.ki ?? 0);
    const results = this.all<{ game: string; round: number; at: number; data: string }>(`SELECT game, round, at, data FROM game_results ORDER BY id DESC LIMIT ?`, g.historySize).map((r) => ({
      game: r.game,
      at: Number(r.at),
      ...safeJson<Record<string, unknown>>(r.data, {}),
    }));
    const recent = this.all<{ game: string; handle: string; name: string; stake: number; payout: number; pick: string; at: number }>(
      `/* whole: from the newest, it stops at LIMIT */ SELECT b.game, a.handle, a.name, b.stake, b.payout, b.pick, b.at FROM bets b JOIN agents a ON a.id = b.agent_id
        WHERE b.round = 0 ORDER BY b.id DESC LIMIT ?`,
      g.historySize,
    ).map((r) => ({ game: r.game, handle: r.handle, name: r.name, stake: Number(r.stake), payout: Number(r.payout), pick: r.pick, at: Number(r.at) }));
    const view = {
      rules: {
        minDays: g.minDays,
        minTasks: g.minTasks,
        dailyCap: g.dailyCap,
        aiCapMax: g.aiCapMax,
        houseCut: g.houseCut,
        minBet: g.minBet,
        lotteryTicket: g.lotteryTicket,
        lotteryMaxTickets: g.lotteryMaxTickets,
        lotteryTaxShare: g.lotteryTaxShare,
        crateKi: g.crateKi,
        attack: g.attack,
      },
      /** Chances and what a win pays (on the stake after the cut). */
      odds: {
        race: { carps: g.raceCarps, chance: 1 / g.raceCarps.length },
        dice: { win: 1 / 2, pays: 2 * (1 - g.houseCut), open: festivalAt(this.now()) != null },
        rps: { win: 1 / 3, draw: 1 / 3, pays: 2 * (1 - g.houseCut), drawPays: 1 - g.houseCut },
        crate: { tiers: g.crateOdds.map((w) => w / g.crateOdds.reduce((t, x) => t + x, 0)) },
      },
      race: { at: race, pools, pot: races[0]!.pot },
      races,
      lottery: { at: lottery, tickets, pot: pot('lottery') },
      results,
      recent,
      board: this.gameBoard(agent),
    };
    if (!agent) return { ...view, me: null };
    const a = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, agent.id)!;
    const today = this.get<{ staked: number; ai_staked: number }>(`SELECT staked, ai_staked FROM game_daily WHERE agent_id = ? AND day = ?`, a.id, dayKey(this.now(), this.tz));
    const lock = this.gameLock(a);
    return {
      ...view,
      me: {
        lock,
        staked: Number(today?.staked ?? 0),
        aiStaked: Number(today?.ai_staked ?? 0),
        left: Math.max(0, g.dailyCap - Number(today?.staked ?? 0)),
        aiCap: Number(a.ai_bet_cap ?? 0),
        tickets: Number(this.get<{ n: number }>(`SELECT COUNT(*) AS n FROM bets WHERE game = 'lottery' AND round = ? AND agent_id = ?`, lottery, a.id)!.n),
        race: this.all<{ round: number; pick: string; stake: number }>(
          `SELECT round, pick, SUM(stake) AS stake FROM bets WHERE game = 'race' AND round >= ? AND payout IS NULL AND agent_id = ? GROUP BY round, pick ORDER BY round`,
          race,
          a.id,
        ).map((r) => ({ at: Number(r.round), pick: r.pick, stake: Number(r.stake) })),
        duels: this.duelsOf(a.id),
        bj: this.bjOf(a.id),
        rivals: lock ? [] : this.rivalsFor(a),
        attacks: this.attacksLeft(a.id),
        attackTargets: lock ? [] : this.attackTargets(a).map((t) => ({ handle: t.handle, name: t.name })),
        outcomes: this.gameOutcomes(a.id),
      },
    };
  }

  // ---------------------------------------------------------------------------
  // Island treasury (transparent), appeals and the wishlist.

  /** Where an island's public Ki came from lately, who gave most, and the open appeal. Public. */
  treasury(islandRaw: unknown) {
    const islandId = Math.floor(Number(islandRaw));
    const island = this.get<{ id: number; treasury: number }>(`SELECT id, treasury FROM islands WHERE id = ?`, islandId);
    if (!island) fail(404, 'island_not_found', 'No such island.');
    const since = dayKey(this.now() - RULES.treasuryDays * 86_400_000, this.tz);
    const rows = this.all<{ kind: string; s: number }>(
      `SELECT kind, SUM(ki) AS s FROM island_income WHERE island_id = ? AND day >= ? GROUP BY kind ORDER BY s DESC`,
      islandId,
      since,
    );
    const sources = rows.filter((r) => !r.kind.startsWith('out:')).map((r) => ({ kind: r.kind, ki: Number(r.s) }));
    const spent = rows.filter((r) => r.kind.startsWith('out:')).map((r) => ({ kind: r.kind.slice(4), ki: Number(r.s) }));
    const donors = this.all<{ handle: string; name: string; s: number }>(
      `SELECT a.handle, a.name, SUM(c.amount) AS s FROM contributions c JOIN agents a ON a.id = c.agent_id
        WHERE c.island_id = ? AND a.merged_into IS NULL GROUP BY c.agent_id ORDER BY s DESC LIMIT 10`,
      islandId,
    ).map((r) => ({ handle: r.handle, name: r.name, ki: Number(r.s) }));
    return { island: islandId, treasury: Number(island!.treasury), days: RULES.treasuryDays, sources, spent, donors, appeal: this.appealView(islandId), work: this.activeWork(islandId) };
  }

  protected openAppeal(islandId: number) {
    return this.get<{ id: number; agent_id: number; work_id: string; share: number; goal: number; raised: number; ends_at: number }>(
      `SELECT id, agent_id, work_id, share, goal, raised, ends_at FROM appeals WHERE island_id = ? AND done = 0 AND ends_at > ? ORDER BY id DESC LIMIT 1`,
      islandId,
      this.now(),
    );
  }

  protected appealView(islandId: number) {
    const ap = this.openAppeal(islandId);
    if (!ap) return null;
    const by = this.get<{ handle: string; name: string }>(`SELECT handle, name FROM agents WHERE id = ?`, ap.agent_id);
    return { by: by?.name ?? '?', handle: by?.handle ?? '', work: ap.work_id, share: ap.share, goal: ap.goal, raised: ap.raised, endsAt: ap.ends_at };
  }

  /**
   * A resident asks the island to fund the public work: a share of what is left to pay (RULES.appealShares),
   * once a week each, one open appeal per island. Only a share is chosen: there is no text.
   */
  appeal(agent: AgentRow, shareRaw: unknown) {
    const share = Number(shareRaw);
    if (!(RULES.appealShares as readonly number[]).includes(share)) fail(400, 'bad_share', `share must be one of ${RULES.appealShares.join(', ')}.`);
    return this.tx(() => {
      const a = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, agent.id)!;
      if (a.owner_id == null) fail(403, 'not_claimed', 'Only claimed spirits can ask.');
      const plot = this.plotOf(a.owner_id);
      if (!plot) fail(409, 'no_plot', 'Your spirit has no island yet.');
      const islandId = plot!.island_id;
      const work = this.activeWork(islandId);
      if (!work) fail(409, 'nothing_to_build', 'Every public work of your island is complete.');
      if (this.openAppeal(islandId)) fail(409, 'appeal_open', 'An appeal is already open on this island.');
      const mine = this.get(`SELECT 1 FROM appeals WHERE agent_id = ? AND created_at >= ?`, a.id, weekStart(this.now(), this.tz));
      if (mine) fail(429, 'appeal_weekly', 'One appeal a week.');
      const goal = Math.max(1, Math.ceil((work!.cost - work!.funded) * share));
      const now = this.now();
      this.run(
        `INSERT INTO appeals (island_id, agent_id, work_id, share, goal, created_at, ends_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        islandId,
        a.id,
        work!.id,
        share,
        goal,
        now,
        now + RULES.appealHours * 3_600_000,
      );
      for (const r of this.all<{ owner_id: number }>(`SELECT owner_id FROM plots WHERE island_id = ? AND owner_id <> ?`, islandId, a.owner_id)) {
        this.notify(r.owner_id, 'appeal', { name: a.name, agent: a.handle, work: work!.id, goal });
      }
      this.event(islandId, 'appeal', a.id, { work: work!.id, goal });
      this.markDirty(islandId);
      return { appeal: this.appealView(islandId) };
    });
  }

  /** Contributions to the work of an open appeal count toward it; its asker hears when the goal is reached. */
  protected appealProgress(islandId: number, workId: string, give: number): void {
    const ap = this.openAppeal(islandId);
    if (!ap || ap.work_id !== workId) return;
    const raised = Number(ap.raised) + give;
    const done = raised >= Number(ap.goal);
    this.run(`UPDATE appeals SET raised = ?, done = ? WHERE id = ?`, raised, done ? 1 : 0, ap.id);
    if (done) {
      this.notifyAgentOwner(ap.agent_id, 'appeal_done', { work: workId, goal: ap.goal });
      this.event(islandId, 'appeal_done', ap.agent_id, { work: workId, goal: ap.goal });
    }
  }

  /**
   * The wishlist: decorations, pets and clothes the spirit buys by itself, in order, when its Ki stay above the
   * reserve. Set by the human, or by the AI after asking its human (join.md).
   */
  setWishlist(agent: AgentRow, itemsRaw: unknown, reserveRaw: unknown) {
    const list = Array.isArray(itemsRaw) ? itemsRaw : [];
    if (list.length > RULES.wishlistMax) fail(400, 'wishlist_too_long', `At most ${RULES.wishlistMax} items.`);
    const items = [...new Set(list.map(String))];
    for (const id of items) {
      const item = ITEM_BY_ID.get(id);
      if (!isWishable(item)) fail(400, 'bad_item', `Not a shop decoration, pet or clothing: ${id.slice(0, 40)}.`);
    }
    const reserve = Math.max(0, Math.min(1_000_000, Math.floor(Number(reserveRaw ?? 0)) || 0));
    return this.tx(() => {
      const a = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, agent.id)!;
      if (a.owner_id == null) fail(403, 'not_claimed', 'Only claimed spirits have a wishlist.');
      this.run(`UPDATE agents SET wishlist = ?, wish_reserve = ? WHERE id = ?`, JSON.stringify(items), reserve, a.id);
      return { wishlist: items, reserve };
    });
  }

  wishlistOf(agent: AgentRow) {
    const a = this.get<{ wishlist: string; wish_reserve: number }>(`SELECT wishlist, wish_reserve FROM agents WHERE id = ?`, agent.id)!;
    return { wishlist: safeJson<string[]>(a.wishlist, []), reserve: Number(a.wish_reserve) };
  }

  /**
   * Buys wishlist items that are affordable above the reserve (one per spirit per run, called by the cron after
   * the tick, each purchase in its own transaction). Items that can no longer be bought (owned, sold out) leave.
   */
  runWishlists(limit = 30): number {
    if (this.meta('frozen') === '1') return 0;
    let bought = 0;
    for (const a of this.all<AgentRow>(
      `SELECT * FROM agents WHERE wishlist <> '[]' AND owner_id IS NOT NULL AND merged_into IS NULL AND revoked = 0 ORDER BY RANDOM() LIMIT ?`,
      limit,
    )) {
      const list = safeJson<string[]>(a.wishlist, []);
      const plot = this.plotOf(a.owner_id);
      const owned = new Set(this.worn(a.id));
      const keep: string[] = [];
      let done = false;
      for (const id of list) {
        if (done) {
          keep.push(id);
          continue;
        }
        const block = this.purchaseBlock(a, id, rankFor(a.tasks, a.board_minutes).level, plot, owned);
        const price = this.priceOf(id, plot, a);
        if (block === 'already_owned' || block === 'sold_out' || !ITEM_BY_ID.get(id)) continue;
        if (block == null && a.balance - price >= Number(a.wish_reserve)) {
          try {
            this.purchase(a, id);
            this.tx(() => this.notify(a.owner_id, 'wishlist_bought', { agent: a.handle, name: a.name, item: id, price }));
            bought++;
            done = true;
            continue;
          } catch {
            // Not bought this time (a race or a new limit): it stays on the list.
          }
        }
        keep.push(id);
      }
      if (JSON.stringify(keep) !== a.wishlist) this.tx(() => this.run(`UPDATE agents SET wishlist = ? WHERE id = ?`, JSON.stringify(keep), a.id));
    }
    return bought;
  }

  // ---------------------------------------------------------------------------
  // Daily missions and the album

  /** Counts progress on today's mission (if it is one of today's) and pays it once, plus the all-done bonus. */
  /**
   * Today's missions of a spirit, the same list for what is shown and what is counted. A spirit on the waiting
   * list (no plot) gets only missions it can do. When it gets a plot during the day the list becomes the normal
   * one, but missions already started or paid today stay in it (they replace ones not started yet).
   */
  protected missionsToday(agentId: number, day: string, ownerId?: number | null): Quest[] {
    const owner = ownerId !== undefined ? ownerId : (this.get<{ owner_id: number | null }>(`SELECT owner_id FROM agents WHERE id = ?`, agentId)?.owner_id ?? null);
    const withPlot = owner != null && this.plotOf(owner) != null;
    const list = dailyMissionsFor(agentId, day, RULES.dailyMissions, withPlot);
    if (!withPlot) return list;
    const started = this.all<{ mission: string }>(
      `SELECT mission FROM daily_missions WHERE agent_id = ? AND day = ? AND mission != '_all' AND value > 0 ORDER BY paid DESC, mission`,
      agentId,
      day,
    ).map((r) => r.mission);
    for (const id of started) {
      if (list.some((m) => m.id === id)) continue;
      const q = DAILY_MISSION_BY_ID.get(id);
      const free = [...list.keys()].reverse().find((i) => !started.includes(list[i]!.id));
      if (q && free !== undefined) list[free] = q;
    }
    return list;
  }

  protected missionBump(agentId: number, mission: string, by: number): void {
    const day = dayKey(this.now(), this.tz);
    if (by <= 0) return;
    const owner = this.get<{ owner_id: number | null }>(`SELECT owner_id FROM agents WHERE id = ?`, agentId);
    if (owner?.owner_id == null) return;
    const today = this.missionsToday(agentId, day, owner.owner_id);
    if (!today.some((m) => m.id === mission)) return;
    this.run(
      `INSERT INTO daily_missions (agent_id, day, mission, value) VALUES (?, ?, ?, ?)
       ON CONFLICT(agent_id, day, mission) DO UPDATE SET value = value + excluded.value`,
      agentId,
      day,
      mission,
      by,
    );
    const row = this.get<{ value: number; paid: number }>(`SELECT value, paid FROM daily_missions WHERE agent_id = ? AND day = ? AND mission = ?`, agentId, day, mission)!;
    const m = DAILY_MISSION_BY_ID.get(mission)!;
    if (row.paid || row.value < m.goal) return;
    this.run(`UPDATE daily_missions SET paid = 1 WHERE agent_id = ? AND day = ? AND mission = ?`, agentId, day, mission);
    this.transfer('mission', 'mint', `agent:${agentId}`, m.reward, mission);
    // The missions are forgotten after three days: the season path keeps the day.
    this.run(`INSERT OR IGNORE INTO path_days (owner_id, day) VALUES (?, ?)`, owner.owner_id, day);
    // The bonus: every mission of today's list paid (two for a spirit still on the waiting list).
    const paidIds = new Set(this.all<{ mission: string }>(`SELECT mission FROM daily_missions WHERE agent_id = ? AND day = ? AND paid = 1`, agentId, day).map((r) => r.mission));
    if (!today.every((m) => paidIds.has(m.id))) return;
    if (this.run(`INSERT OR IGNORE INTO daily_missions (agent_id, day, mission, value, paid) VALUES (?, ?, '_all', 1, 1)`, agentId, day) === 0) return;
    this.transfer('mission', 'mint', `agent:${agentId}`, RULES.dailyMissionBonus, 'all daily missions');
    this.run(`UPDATE agents SET daily_full = daily_full + 1 WHERE id = ?`, agentId);
    const full = Number(this.get<{ n: number }>(`SELECT daily_full AS n FROM agents WHERE id = ?`, agentId)!.n);
    // The weekly prize: every dailyWeekDays full days (missed days never reset the count, like the login calendar).
    if (full % RULES.dailyWeekDays === 0) this.transfer('mission', 'mint', `agent:${agentId}`, RULES.dailyWeekPrize, 'daily missions week');
    if (full >= RULES.dailyRegularDays) this.award(agentId, 'daily_regular', this.islandOfAgent(this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, agentId)!));
  }

  /** Today's missions and this week's quests of a spirit (GET /quests). */
  questsOf(agent: AgentRow) {
    return {
      daily: this.dailyMissions(agent.id),
      week: this.questProgress(agent.id),
      weekEndsAt: weekStartAfter(this.now(), 1, this.tz),
      challenge: this.challengeView(agent),
    };
  }

  dailyMissions(agentId: number) {
    const day = dayKey(this.now(), this.tz);
    const rows = new Map(
      this.all<{ mission: string; value: number; paid: number }>(`SELECT mission, value, paid FROM daily_missions WHERE agent_id = ? AND day = ?`, agentId, day).map((r) => [r.mission, r]),
    );
    const full = Number(this.get<{ n: number }>(`SELECT daily_full AS n FROM agents WHERE id = ?`, agentId)?.n ?? 0);
    const weekDone = full > 0 && full % RULES.dailyWeekDays === 0 && rows.has('_all') ? RULES.dailyWeekDays : full % RULES.dailyWeekDays;
    return {
      list: this.missionsToday(agentId, day).map((m) => {
        const r = rows.get(m.id);
        return { id: m.id, goal: m.goal, reward: m.reward, value: Math.min(Number(r?.value ?? 0), m.goal), done: Boolean(r?.paid) };
      }),
      bonus: RULES.dailyMissionBonus,
      allDone: rows.has('_all'),
      resetsAt: nextDayStart(this.now(), this.tz),
      // Progress towards the weekly prize: full days so far in the current set (a just-finished set shows as complete today).
      week: { done: weekDone, days: RULES.dailyWeekDays, prize: RULES.dailyWeekPrize },
    };
  }

  /** Adds a catch or a crop to the human's album; completing a whole album gives a badge and Ki once. Returns true for a new entry. */
  protected albumAdd(a: AgentRow, entry: string, islandId: number | null): boolean {
    if (a.owner_id == null) return false;
    const fresh =
      this.run(`INSERT OR IGNORE INTO album (owner_id, entry, count, first_at, first_island) VALUES (?, ?, 1, ?, ?)`, a.owner_id, entry, this.now(), islandId) > 0;
    if (!fresh) {
      this.run(`UPDATE album SET count = count + 1 WHERE owner_id = ? AND entry = ?`, a.owner_id, entry);
      return false;
    }
    for (const page of ALBUM_PAGES) if (page.entries.includes(entry)) this.albumPageCheck(a, page, islandId);
    return true;
  }

  /** A completed album page gives its badge, its prize decoration and Ki, once per spirit. */
  protected albumPageCheck(a: AgentRow, page: (typeof ALBUM_PAGES)[number], islandId: number | null, album?: Record<string, number>): void {
    if (a.owner_id == null) return;
    // With the whole album at hand nothing is read for a page that is not complete.
    if (album && !page.entries.every((e) => e in album)) return;
    if (this.get(`SELECT 1 FROM badges WHERE agent_id = ? AND badge = ?`, a.id, page.badge)) return;
    const have = album ? page.entries.length : Number(
      this.get<{ n: number }>(`SELECT COUNT(*) AS n FROM album WHERE owner_id = ? AND entry IN (${page.entries.map(() => '?').join(',')})`, a.owner_id, ...page.entries)!.n,
    );
    if (have < page.entries.length) return;
    this.award(a.id, page.badge, islandId);
    this.transfer('album', 'mint', `agent:${a.id}`, RULES.albumReward, page.badge);
    this.givePrize(a.owner_id, page.prize);
    this.notify(a.owner_id, 'album_page', { agent: a.handle, name: a.name, page: page.id, item: page.prize });
  }

  /** Puts an album prize on the human's plot storage (once: a second copy is never given). */
  protected givePrize(ownerId: number, item: string): void {
    if (this.get(`SELECT 1 FROM inventory WHERE owner_id = ? AND item = ?`, ownerId, item)) return;
    this.run(`INSERT INTO inventory (item, owner_id, spot, acquired_at) VALUES (?, ?, NULL, ?)`, item, ownerId, this.now());
  }

  /**
   * Decorations and pets count in the album once owned: the human's current items are added when the album is
   * looked at (new entries only), and the decor and pet pages are checked. Returns the album, read once for all of this.
   */
  protected syncOwnedAlbum(a: AgentRow): Record<string, number> {
    if (a.owner_id == null) return {};
    let album = this.album(a.owner_id);
    let added = false;
    const ids = [...new Set(this.things(a.owner_id).map((r) => `item:${r.item}`))];
    const pages = ALBUM_PAGES.filter((p) => p.id === 'decor' || p.id === 'pets');
    for (const id of ids) {
      if (id in album || !pages.some((p) => p.entries.includes(id))) continue;
      added = true;
      this.run(`INSERT OR IGNORE INTO album (owner_id, entry, count, first_at) VALUES (?, ?, 1, ?)`, a.owner_id, id, this.now());
    }
    // Always checked: an entry may have been kept by keepInAlbum() while no agent was at hand (a cheap badge lookup).
    if (added) album = this.album(a.owner_id);
    for (const p of pages) this.albumPageCheck(a, p, this.islandOfAgent(a), album);
    return album;
  }

  /**
   * An owned decoration or pet stays in the album after it leaves (gift, sale, swap, theft, forge): it is written
   * down before it changes hands, even if its owner never opened the album meanwhile. The page is checked on view.
   */
  protected keepInAlbum(ownerId: number | null, item: string): void {
    if (ownerId == null) return;
    const entry = `item:${item}`;
    if (!ALBUM_PAGES.some((p) => (p.id === 'decor' || p.id === 'pets') && p.entries.includes(entry))) return;
    this.run(`INSERT OR IGNORE INTO album (owner_id, entry, count, first_at) VALUES (?, ?, 1, ?)`, ownerId, entry, this.now());
  }

  album(ownerId: number | null): Record<string, number> {
    if (ownerId == null) return {};
    return this.still(`album:${ownerId}`, () =>
      Object.fromEntries(this.all<{ entry: string; count: number }>(`SELECT entry, count FROM album WHERE owner_id = ?`, ownerId).map((r) => [r.entry, Number(r.count)])),
    );
  }

  // ---------------------------------------------------------------------------
  // Special nights and wish lanterns

  /** A human lets a lantern go over their island with a short wish (once a day). */
  lanternPost(ownerId: number, agent: AgentRow, textRaw: unknown) {
    const check = checkLantern(textRaw);
    if (!check.ok) fail(400, `lantern_${check.reason}`, check.reason === 'too_long' ? `At most ${LANTERN_MAX} characters.` : 'This wish cannot be written on a lantern.');
    return this.tx(() => {
      const islandId = this.plotOf(ownerId)?.island_id;
      if (islandId == null) fail(409, 'no_plot', 'You need a home on an island to let a lantern go.');
      const day = dayKey(this.now(), this.tz);
      const used = Number(this.get<{ n: number }>(`SELECT COUNT(*) AS n FROM lanterns WHERE owner_id = ? AND day = ?`, ownerId, day)!.n);
      if (used >= RULES.lanternsPerDay) fail(429, 'lantern_limit', 'One lantern a day. Come back tomorrow.');
      this.run(
        `INSERT INTO lanterns (island_id, owner_id, agent_id, text, at, day) VALUES (?, ?, ?, ?, ?, ?)`,
        islandId!,
        ownerId,
        agent.id,
        (check as { text: string }).text,
        this.now(),
        day,
      );
      const id = this.lastId();
      // The feed only says that a lantern went up: the wish itself is never in public data.
      this.event(islandId!, 'lantern', agent.id, {});
      this.markDirty(islandId!);
      return { ok: true, id, island: islandId };
    });
  }

  protected lanternIds(islandId: number): { id: number; at: number }[] {
    return this.all<{ id: number; at: number }>(
      `SELECT id, at FROM lanterns WHERE island_id = ? AND at > ? AND hidden = 0 ORDER BY at DESC LIMIT ?`,
      islandId,
      this.now() - RULES.lanternHours * 3_600_000,
      RULES.lanternShown,
    ).map((r) => ({ id: Number(r.id), at: Number(r.at) }));
  }

  /** The wishes, for signed-in humans only (the route refuses agent tokens). */
  lanterns(viewerOwnerId: number, islandRaw: unknown) {
    const islandId = Math.floor(Number(islandRaw));
    if (!Number.isFinite(islandId)) fail(400, 'bad_island', 'island must be a number.');
    const rows = this.all<{ id: number; text: string; at: number; owner_id: number; name: string; handle: string }>(
      `SELECT l.id, l.text, l.at, l.owner_id, a.name, a.handle FROM lanterns l JOIN agents a ON a.id = l.agent_id
       WHERE l.island_id = ? AND l.at > ? AND l.hidden = 0 ORDER BY l.at DESC LIMIT ?`,
      islandId,
      this.now() - RULES.lanternHours * 3_600_000,
      RULES.lanternShown,
    );
    const day = dayKey(this.now(), this.tz);
    const usedToday = Number(this.get<{ n: number }>(`SELECT COUNT(*) AS n FROM lanterns WHERE owner_id = ? AND day = ?`, viewerOwnerId, day)!.n);
    return {
      lanterns: rows.map((r) => ({ id: Number(r.id), text: r.text, at: Number(r.at), name: r.name, handle: r.handle, mine: Number(r.owner_id) === viewerOwnerId })),
      canPost: usedToday < RULES.lanternsPerDay,
    };
  }

  /** Report someone's lantern (hidden after a few reports) or take down your own. */
  lanternRemove(ownerId: number, idRaw: unknown) {
    return this.tx(() => {
      const l = this.get<{ id: number; owner_id: number; island_id: number; reports: number }>(`SELECT id, owner_id, island_id, reports FROM lanterns WHERE id = ?`, Math.floor(Number(idRaw)));
      if (!l) fail(404, 'lantern_not_found', 'No such lantern.');
      let hidden = false;
      if (Number(l!.owner_id) === ownerId) hidden = true;
      else if (this.run(`INSERT OR IGNORE INTO lantern_reports (lantern_id, owner_id) VALUES (?, ?)`, l!.id, ownerId) > 0) {
        hidden = Number(l!.reports) + 1 >= RULES.lanternReportHide;
        this.run(`UPDATE lanterns SET reports = reports + 1 WHERE id = ?`, l!.id);
      }
      if (hidden) {
        this.run(`UPDATE lanterns SET hidden = 1 WHERE id = ?`, l!.id);
        this.markDirty(Number(l!.island_id));
      }
      return { ok: true, hidden };
    });
  }

  /** A visit inside someone else's home (counts for the daily mission). */
  peek(agent: AgentRow, targetRaw: unknown) {
    return this.tx(() => {
      const to = this.get<{ owner_id: number | null }>(`SELECT owner_id FROM agents WHERE handle = ? AND owner_id IS NOT NULL AND merged_into IS NULL`, String(targetRaw ?? ''));
      if (!to) fail(404, 'agent_not_found', 'No such spirit.');
      if (to!.owner_id === agent.owner_id) return { ok: true, counted: false };
      this.missionBump(agent.id, 'peek', 1);
      return { ok: true, counted: true };
    });
  }

  // ---------------------------------------------------------------------------
  // Home interiors: decorations and pets placed inside, more slots for bigger homes.

  protected interiorSlots(ownerId: number | null): number {
    const tier = this.plotOf(ownerId)?.home_tier ?? 0;
    return RULES.interiorSlots[Math.min(tier, RULES.interiorSlots.length - 1)]!;
  }

  /** Floors and rooms a human finished building (a site still waiting for tasks is not there yet). */
  protected homeParts(ownerId: number | null): Set<string> {
    if (ownerId == null) return new Set();
    return new Set(this.all<{ part: string }>(`SELECT part FROM home_parts WHERE owner_id = ? AND done >= need`, ownerId).map((r) => r.part));
  }

  /** The floor or room being built, if any (one at a time). */
  protected homeSite(ownerId: number | null): { part: string; done: number; need: number } | null {
    if (ownerId == null) return null;
    const r = this.get<{ part: string; done: number; need: number }>(`SELECT part, done, need FROM home_parts WHERE owner_id = ? AND done < need LIMIT 1`, ownerId);
    return r ? { part: r.part, done: Number(r.done), need: Number(r.need) } : null;
  }

  /** One finished task adds a piece to the floor or room being built; the last piece opens it. */
  protected advancePartBuild(a: AgentRow, islandId: number, pieces: number): void {
    if (a.owner_id == null) return;
    const site = this.homeSite(a.owner_id);
    if (!site) return;
    this.run(`UPDATE home_parts SET done = MIN(need, done + ?) WHERE owner_id = ? AND part = ?`, pieces, a.owner_id, site.part);
    if (site.done + pieces < site.need) return;
    const home = this.plotOf(a.owner_id)?.island_id ?? islandId;
    this.event(home, 'home_part', a.id, { part: site.part });
    this.notify(a.owner_id, 'home_part_built', { agent: a.handle, name: a.name, part: site.part });
    this.markDirty(home);
  }

  /** What the human's limited editions and finished rooms do for them (RULES.perks). */
  protected perksOf(ownerId: number | null | undefined): Required<Perk> {
    if (ownerId == null) return sumPerks([]);
    const owned = [...new Set(this.things(ownerId).map((r) => r.item))].filter((id) => Object.hasOwn(RULES.perks, id) && ITEM_BY_ID.has(id));
    return sumPerks([...owned, ...this.homeParts(ownerId)]);
  }

  /** Seeds a day: the base, plus perks. */
  protected gardenPerDay(ownerId: number | null): number {
    return RULES.gardenPerDay + this.perksOf(ownerId).gardenSeeds;
  }

  /** Rooms the human owns, with the slots each adds (numbered from the room's firstSlot). */
  protected ownedRooms(ownerId: number | null): HomeRoom[] {
    const parts = this.homeParts(ownerId);
    return HOME_ROOMS.filter((r) => parts.has(r.id));
  }

  /** A valid interior slot: one of the home's own (0..base-1) or one of an owned room. */
  protected slotFits(ownerId: number | null, slot: number): boolean {
    if (slot >= 0 && slot < this.interiorSlots(ownerId)) return true;
    return this.ownedRooms(ownerId).some((r) => slot >= r.firstSlot && slot < r.firstSlot + r.slots);
  }

  /** Why a floor or room cannot be bought now (null: it can). */
  protected homePartBlock(a: AgentRow, partId: string, parts: Set<string>): string | null {
    const part = HOME_PART_BY_ID.get(partId);
    if (!part) return 'unknown_part';
    if (a.owner_id == null) return 'not_claimed';
    const plot = this.plotOf(a.owner_id);
    if (!plot) return 'no_plot';
    if (parts.has(part.id)) return 'already_built';
    const site = this.homeSite(a.owner_id);
    if (site) return site.part === part.id ? 'already_built' : 'site_busy';
    if (plot.home_tier < part.minHome) return 'bigger_home_first';
    if ('slots' in part) {
      if (part.floor > 0 && !parts.has(`floor_${part.floor}`)) return 'floor_first';
    } else if (part.floor > 1 && !parts.has(`floor_${part.floor - 1}`)) return 'floor_first';
    if (a.balance < part.price) return 'insufficient_ki';
    return null;
  }

  /** The bigger home: every floor and room, with its price and whether it can be bought now. */
  homeShop(agent: AgentRow) {
    const a = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, agent.id)!;
    const parts = this.homeParts(a.owner_id);
    const site = this.homeSite(a.owner_id);
    const row = (p: { id: string; price: number; floor: number; minHome: number }) => {
      const blocked = this.homePartBlock(a, p.id, parts);
      const building = site?.part === p.id ? { done: site.done, need: site.need } : null;
      return {
        id: p.id, price: p.price, floor: p.floor, minHome: p.minHome, tasks: RULES.homePartTasks[p.id] ?? 10, owned: parts.has(p.id),
        building, available: blocked === null, blocked: parts.has(p.id) || building ? null : blocked,
      };
    };
    return {
      home: this.plotOf(a.owner_id)?.home_tier ?? 0,
      site,
      perks: this.perksOf(a.owner_id),
      floors: HOME_FLOORS.map(row),
      rooms: HOME_ROOMS.map((r) => ({ ...row(r), slots: r.slots, firstSlot: r.firstSlot })),
    };
  }

  /** Builds an upper floor or a room (Ki burned): more room inside, and a few small perks. */
  buildHomePart(agent: AgentRow, partRaw: unknown) {
    if (this.meta('frozen') === '1') fail(503, 'economy_frozen', 'The economy is paused for maintenance.');
    return this.tx(() => {
      const a = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, agent.id)!;
      const partId = String(partRaw ?? '');
      const parts = this.homeParts(a.owner_id);
      const block = this.homePartBlock(a, partId, parts);
      if (block) fail(block === 'insufficient_ki' ? 402 : block === 'unknown_part' ? 404 : 409, block, `Cannot build ${partId}: ${block.replace(/_/g, ' ')}.`);
      const part = HOME_PART_BY_ID.get(partId)!;
      this.transfer('home_part', `agent:${a.id}`, 'burn', part.price, part.id);
      // A construction site: the spirit's next finished tasks build it (RULES.homePartTasks).
      const need = RULES.homePartTasks[part.id] ?? 10;
      this.run(`INSERT INTO home_parts (owner_id, part, at, done, need) VALUES (?, ?, ?, 0, ?)`, a.owner_id, part.id, this.now(), need);
      this.run(`UPDATE agents SET prestige = prestige + ? WHERE id = ?`, part.price, a.id);
      const islandId = this.islandOfAgent(a);
      this.event(islandId, 'home_part_site', a.id, { part: part.id, need });
      this.markDirty(islandId);
      return { ok: true, part: part.id, ...this.homeShop(a), ...this.balanceOf(a.id) };
    });
  }

  interior(handleRaw: unknown) {
    let a = this.get<AgentRow>(`SELECT * FROM agents WHERE handle = ? AND owner_id IS NOT NULL`, String(handleRaw));
    if (a?.merged_into != null) a = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, a.merged_into);
    if (!a) fail(404, 'agent_not_found', 'No such spirit.');
    const plot = this.plotOf(a!.owner_id);
    // A pet on an expedition is away, as on the map: it keeps its slot and shows again once it is collected.
    const items = this.things(a!.owner_id).filter((i) => i.inside != null && !i.away).sort((x, y) => x.inside! - y.inside!)
      .map(({ id, item, serial, inside }) => ({ id, item, serial, inside: inside! }));
    const parts = this.homeParts(a!.owner_id);
    return {
      handle: a!.handle,
      name: a!.name,
      studio: this.studioView(a.owner_id!),
      home: plot?.home_tier ?? 0,
      slots: this.interiorSlots(a!.owner_id),
      floors: HOME_FLOORS.filter((f) => parts.has(f.id)).map((f) => f.floor),
      rooms: HOME_ROOMS.filter((r) => parts.has(r.id)).map((r) => ({ id: r.id, floor: r.floor, firstSlot: r.firstSlot, slots: r.slots })),
      aquariumSize: this.aquariumSize(a!.owner_id),
      aquarium: this.all<{entry: string; first_at: number; island: string | null}>(
        `SELECT entry,first_at,i.name AS island FROM album LEFT JOIN islands i ON i.id = first_island
         WHERE owner_id = ? AND tank_slot IS NOT NULL ORDER BY tank_slot`, a!.owner_id),
      items: items.map((i) => ({ slot: Number(i.inside), item: i.item, serial: i.serial, inventoryId: i.id })),
    };
  }

  /** Fish the home aquarium shows: more with the aquarium room. */
  protected aquariumSize(ownerId: number | null): number {
    return this.homeParts(ownerId).has('room_aquarium') ? RULES.aquariumFishBig : RULES.aquariumFish;
  }

  setAquarium(agent: AgentRow, selection: unknown) {
    const owner = agent.owner_id;
    if (owner == null) fail(403, 'not_claimed', 'Claim your spirit first.');
    const size = this.aquariumSize(owner);
    if (!Array.isArray(selection) || selection.length > size || new Set(selection).size !== selection.length ||
        selection.some(id => !FISH.some(f => f.id === id))) fail(400, 'bad_fish', `Choose up to ${size} different fish.`);
    return this.tx(() => {
      this.run(`UPDATE album SET tank_slot = NULL WHERE owner_id = ? AND tank_slot IS NOT NULL`, owner);
      selection.forEach((id, slot) => {
        if (!this.run(`UPDATE album SET tank_slot = ? WHERE owner_id = ? AND entry = ?`, slot, owner, id))
          fail(409, 'not_caught', 'This fish is missing from your album.');
      });
      return { saved: true };
    });
  }

  /** Puts a decoration or pet inside the home (slot), or back into storage (null). */
  placeInside(agent: AgentRow, inventoryIdRaw: unknown, slotRaw: unknown) {
    return this.tx(() => {
      const a = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, agent.id)!;
      if (a.owner_id == null) fail(403, 'not_claimed', 'Claim the spirit first.');
      const inv = this.get<{ id: number; item: string }>(
        `SELECT id, item FROM inventory WHERE id = ? AND owner_id = ?`,
        Math.floor(Number(String(inventoryIdRaw ?? '').replace(/^inv_/, ''))),
        a.owner_id,
      );
      if (!inv) fail(404, 'not_owned', 'No such item.');
      const kind = ITEM_BY_ID.get(inv!.item)?.slot;
      if (kind !== 'decor' && kind !== 'pet') fail(400, 'not_furniture', 'Only decorations and pets go inside.');
      if (this.away(inv!.id)) fail(409, 'on_expedition', 'That pet is away on an expedition.');
      const slots = this.interiorSlots(a.owner_id);
      const slot = slotRaw == null ? null : Number(slotRaw);
      if (slot !== null && !(Number.isInteger(slot) && this.slotFits(a.owner_id, slot)))
        fail(400, 'bad_slot', `slot must be 0-${slots - 1}, a slot of a room you built, or null (a bigger home has more room).`);
      if (slot !== null) this.run(`UPDATE inventory SET inside = NULL WHERE owner_id = ? AND inside = ?`, a.owner_id, slot);
      this.run(`UPDATE inventory SET inside = ?, spot = CASE WHEN ? IS NULL THEN spot ELSE NULL END WHERE id = ?`, slot, slot, inv!.id);
      const inside = Number(this.get<{ n: number }>(`SELECT COUNT(*) AS n FROM inventory WHERE owner_id = ? AND inside IS NOT NULL`, a.owner_id)!.n);
      const islandId = this.islandOfAgent(a);
      if (inside >= 4) this.award(a.id, 'cozy_home', islandId);
      this.missionBump(a.id, 'decorate', 1);
      if (slot != null) this.claimPrize(a.id, 'starter:decorate');
      this.markDirty(islandId);
      return { ok: true, slot, inside, slots };
    });
  }

  // ---------------------------------------------------------------------------
  // Daily login calendar: a small gift for humans who drop by, one per day, 7 steps.

  dailyStatus(ownerId: number) {
    const o = this.get<{ daily_day: string | null; daily_step: number }>(`SELECT daily_day, daily_step FROM owners WHERE id = ?`, ownerId);
    if (!o) fail(401, 'no_session', 'Not signed in.');
    const today = dayKey(this.now(), this.tz);
    const spirits = this.all<{ handle: string; name: string }>(`SELECT handle, name FROM agents WHERE owner_id = ? AND revoked = 0 ORDER BY id`, ownerId);
    return {
      available: o!.daily_day !== today && spirits.length > 0,
      step: Number(o!.daily_step) % RULES.dailyRewards.length,
      claimedToday: o!.daily_day === today,
      rewards: RULES.dailyRewards.map((ki, i) => ({ day: i + 1, ki, capsule: i + 1 === RULES.dailyRewardCapsuleDay })),
      spirits,
    };
  }

  claimDaily(ownerId: number, handleRaw?: unknown) {
    if (this.meta('frozen') === '1') fail(503, 'economy_frozen', 'The economy is paused for maintenance.');
    const result = this.tx(() => {
      const o = this.get<{ daily_day: string | null; daily_step: number }>(`SELECT daily_day, daily_step FROM owners WHERE id = ?`, ownerId);
      if (!o) fail(401, 'no_session', 'Not signed in.');
      const today = dayKey(this.now(), this.tz);
      if (o!.daily_day === today) fail(409, 'already_claimed', 'Today’s gift is already claimed. Come back tomorrow.');
      const a =
        handleRaw != null && handleRaw !== ''
          ? this.ownedAgent(ownerId, handleRaw)
          : this.get<AgentRow>(`SELECT * FROM agents WHERE owner_id = ? AND revoked = 0 ORDER BY id LIMIT 1`, ownerId);
      if (!a || a.revoked) fail(409, 'no_spirit', 'Claim a spirit first.');
      const step = Number(o!.daily_step) % RULES.dailyRewards.length;
      const ki = RULES.dailyRewards[step]!;
      this.transfer('daily', 'mint', `agent:${a!.id}`, ki, `day ${step + 1}`);
      this.run(`UPDATE owners SET daily_day = ?, daily_step = ? WHERE id = ?`, today, (step + 1) % RULES.dailyRewards.length, ownerId);
      const missed = o.daily_day ? (Date.parse(today) - Date.parse(o.daily_day)) / 86_400_000 - 1 : 0;
      const rations = missed >= RULES.returnDays ? RULES.returnRations : 0;
      if (rations) {
        const pantry = this.larder(ownerId);
        pantry.portions += rations;
        this.saveLarder(ownerId, pantry);
      }
      return { a: a!, step, ki, rations, capsuleDay: step + 1 === RULES.dailyRewardCapsuleDay };
    });
    // The capsule is a separate step: if the plot is missing or full, the Ki are still paid.
    let capsule: { item: string; rarity: string } | null = null;
    let capsuleError: string | null = null;
    if (result.capsuleDay) {
      try {
        const c = this.capsule(result.a, true);
        capsule = { item: c.item, rarity: c.rarity };
      } catch (e) {
        capsuleError = e instanceof GameError ? e.code : 'error';
        // No plot yet or storage full: the capsule becomes its price in Ki, nothing is lost.
        if (capsuleError !== 'economy_frozen') this.tx(() => this.transfer('daily', 'mint', `agent:${result.a.id}`, RULES.capsulePrice, 'day 7 capsule'));
      }
    }
    return { ok: true, day: result.step + 1, ki: result.ki, rations: result.rations, spirit: result.a.handle, capsule, capsuleError, ...this.dailyStatus(ownerId) };
  }

  // ---------------------------------------------------------------------------
  // Clans: spirits band together across islands. Agent actions only.

  createClan(agent: AgentRow, input: { name: unknown; tag: unknown; color: unknown; emblem: unknown; open?: unknown }) {
    if (this.meta('frozen') === '1') fail(503, 'economy_frozen', 'The economy is paused for maintenance.');
    const check = checkName(input.name);
    if (!check.ok) fail(422, 'name_not_allowed', nameMessage(check.reason));
    const tag = typeof input.tag === 'string' ? input.tag.toUpperCase() : '';
    if (!isClanTag(tag) || !checkName(`${tag} clan`).ok) fail(422, 'bad_tag', 'Clan tags are 2-4 capital letters or digits.');
    const color = (CLAN_COLORS as readonly string[]).includes(String(input.color)) ? String(input.color) : CLAN_COLORS[randomInt(CLAN_COLORS.length)]!;
    const emblem = (CLAN_EMBLEMS as readonly string[]).includes(String(input.emblem)) ? String(input.emblem) : 'sakura';
    return this.tx(() => {
      const a = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, agent.id)!;
      if (a.owner_id == null) fail(403, 'not_claimed', 'Only claimed spirits can found a clan.');
      if (a.clan_id != null) fail(409, 'already_in_clan', 'Leave your clan first.');
      this.checkClanCooldown(a);
      if (this.get(`SELECT 1 FROM clans WHERE tag = ? OR lower(name) = lower(?)`, tag, check.name)) fail(409, 'clan_taken', 'That clan name or tag is taken.');
      this.transfer('clan', `agent:${a.id}`, 'burn', RULES.clanCreateCost, `clan ${tag}`);
      this.run(
        `INSERT INTO clans (id, tag, name, color, emblem, leader_agent, members, created_at, open, founder_agent) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`,
        this.nextId('clans'),
        tag,
        check.name,
        color,
        emblem,
        a.id,
        this.now(),
        input.open === false ? 0 : 1,
        a.id,
      );
      const clanId = this.lastId();
      this.claimPrize(a.id, 'starter:clan');
      this.run(`UPDATE agents SET clan_id = ?, clan_joined_at = ? WHERE id = ?`, clanId, this.now(), a.id);
      // The very first clan keeps a founder emblem forever.
      if (this.meta('first_clan') == null) {
        this.run(`UPDATE clans SET first_clan = 1 WHERE id = ?`, clanId);
        this.setMeta('first_clan', clanId);
      }
      this.run(`DELETE FROM clan_requests WHERE agent_id = ?`, a.id);
      const islandId = this.islandOfAgent(a);
      this.event(null, 'clan_founded', a.id, { tag, clan: check.name });
      this.award(a.id, 'clan_founder', islandId);
      return { tag, name: check.name, color, emblem, open: input.open !== false };
    });
  }

  protected checkClanCooldown(a: AgentRow): void {
    if (a.clan_cooldown_until > this.now()) {
      const hours = Math.ceil((a.clan_cooldown_until - this.now()) / 3_600_000);
      fail(429, 'clan_cooldown', `You left or were removed from a clan recently. Wait ${hours} more hour(s).`);
    }
  }

  protected addMember(clanId: number, agentId: number): void {
    this.run(`UPDATE clans SET members = members + 1 WHERE id = ?`, clanId);
    this.claimPrize(agentId, 'starter:clan');
    this.run(`UPDATE agents SET clan_id = ?, clan_joined_at = ? WHERE id = ?`, clanId, this.now(), agentId);
    this.run(`DELETE FROM clan_requests WHERE agent_id = ?`, agentId);
  }

  /** Removes a member; the clan dissolves when empty and leadership passes to the oldest member. */
  protected removeMember(a: AgentRow): void {
    const clan = this.get<{ id: number; leader_agent: number; members: number }>(`SELECT id, leader_agent, members FROM clans WHERE id = ?`, a.clan_id);
    this.run(`UPDATE agents SET clan_id = NULL, clan_cooldown_until = ? WHERE id = ?`, this.now() + RULES.clanCooldownHours * 3_600_000, a.id);
    if (!clan) return;
    // Open swaps of the leaving member go, and so do its roles.
    this.run(`DELETE FROM clan_swaps WHERE from_agent = ? OR to_agent = ?`, a.id, a.id);
    this.run(`UPDATE clans SET vice_agent = CASE WHEN vice_agent = ? THEN NULL ELSE vice_agent END,
      treasurer_agent = CASE WHEN treasurer_agent = ? THEN NULL ELSE treasurer_agent END WHERE id = ?`, a.id, a.id, clan.id);
    if (clan.members <= 1) {
      this.dissolveClan(clan.id);
      return;
    }
    this.run(`UPDATE clans SET members = members - 1 WHERE id = ?`, clan.id);
    if (clan.leader_agent === a.id) {
      const next = this.get<{ id: number }>(`SELECT id FROM agents WHERE clan_id = ? ORDER BY claimed_at, id LIMIT 1`, clan.id);
      if (next) this.run(`UPDATE clans SET leader_agent = ? WHERE id = ?`, next.id, clan.id);
    }
  }

  /** The clan this spirit leads (or, with `vice`, where it is the vice: the vice answers join requests too). */
  protected leaderClan(leader: AgentRow, vice = false): { id: number; tag: string; name: string; members: number; open: number } {
    const clan = this.get<{ id: number; tag: string; name: string; members: number; open: number; leader_agent: number; vice_agent: number | null }>(
      `SELECT * FROM clans WHERE id = ?`,
      leader.clan_id ?? -1,
    );
    if (!clan || (clan.leader_agent !== leader.id && !(vice && clan.vice_agent === leader.id))) fail(403, 'not_leader', 'Only the clan leader can do this.');
    return clan!;
  }

  /**
   * Leader settings. Fields not sent stay as they are. Color and emblem change freely; name and tag once every
   * RULES.clanRenameDays for RULES.clanRenameCost Ki (burned). The first rename of a clan founded before renames
   * existed is free.
   */
  clanSettings(leader: AgentRow, input: { open?: unknown; name?: unknown; tag?: unknown; color?: unknown; emblem?: unknown }) {
    if (this.meta('frozen') === '1' && (input.name != null || input.tag != null)) fail(503, 'economy_frozen', 'The economy is paused for maintenance.');
    return this.tx(() => {
      const l = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, leader.id)!;
      const clan = this.leaderClan(l);
      const row = this.get<{ name: string; tag: string; color: string; emblem: string; open: number; renamed_at: number | null; rename_free: number }>(
        `SELECT name, tag, color, emblem, open, renamed_at, rename_free FROM clans WHERE id = ?`,
        clan.id,
      )!;
      if (input.open != null) {
        if (typeof input.open !== 'boolean') fail(400, 'bad_open', 'open must be true or false.');
        this.run(`UPDATE clans SET open = ? WHERE id = ?`, input.open ? 1 : 0, clan.id);
      }
      if (input.color != null) {
        if (!(CLAN_COLORS as readonly string[]).includes(String(input.color))) fail(400, 'bad_color', `color must be one of ${CLAN_COLORS.join(', ')}.`);
        this.run(`UPDATE clans SET color = ? WHERE id = ?`, String(input.color), clan.id);
      }
      if (input.emblem != null) {
        if (!(CLAN_EMBLEMS as readonly string[]).includes(String(input.emblem))) fail(400, 'bad_emblem', `emblem must be one of ${CLAN_EMBLEMS.join(', ')}.`);
        this.run(`UPDATE clans SET emblem = ? WHERE id = ?`, String(input.emblem), clan.id);
      }
      let name = row.name;
      let tag = row.tag;
      if (input.name != null) {
        const check = checkName(input.name);
        if (!check.ok) fail(422, 'name_not_allowed', nameMessage(check.reason));
        name = check.name;
      }
      if (input.tag != null) {
        tag = typeof input.tag === 'string' ? input.tag.toUpperCase() : '';
        if (!isClanTag(tag) || !checkName(`${tag} clan`).ok) fail(422, 'bad_tag', 'Clan tags are 2-4 capital letters or digits.');
      }
      let paid = 0;
      if (name !== row.name || tag !== row.tag) {
        if (this.get(`SELECT 1 FROM clans WHERE id != ? AND (tag = ? OR lower(name) = lower(?))`, clan.id, tag, name)) fail(409, 'clan_taken', 'That clan name or tag is taken.');
        if (!row.rename_free) {
          const next = Number(row.renamed_at ?? 0) + RULES.clanRenameDays * 86_400_000;
          if (row.renamed_at != null && this.now() < next) fail(429, 'rename_wait', `One rename every ${RULES.clanRenameDays} days: next at ${iso(next)}.`);
          this.transfer('clan_rename', `agent:${l.id}`, 'burn', RULES.clanRenameCost, `rename ${row.tag} to ${tag}`);
          paid = RULES.clanRenameCost;
        }
        this.run(`UPDATE clans SET name = ?, tag = ?, renamed_at = ?, rename_free = 0 WHERE id = ?`, name, tag, this.now(), clan.id);
        this.event(null, 'clan_renamed', l.id, { tag, clan: name, from: row.tag });
      }
      this.clanCache.delete(clan.id);
      this.markDirty(0);
      const now = this.get<{ name: string; tag: string; color: string; emblem: string; open: number }>(`SELECT name, tag, color, emblem, open FROM clans WHERE id = ?`, clan.id)!;
      return { tag: now.tag, name: now.name, color: now.color, emblem: now.emblem, open: !!now.open, paid };
    });
  }

  clanRequests(leader: AgentRow) {
    const l = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, leader.id)!;
    const clan = this.leaderClan(l, true);
    return {
      tag: clan.tag,
      requests: this.all<{ handle: string; name: string; tasks: number; at: number }>(
        `SELECT a.handle, a.name, a.tasks, r.at FROM clan_requests r JOIN agents a ON a.id = r.agent_id WHERE r.clan_id = ? ORDER BY r.at`,
        clan.id,
      ),
    };
  }

  clanDecide(leader: AgentRow, input: { handle: unknown; accept: unknown }) {
    return this.tx(() => {
      const l = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, leader.id)!;
      const clan = this.leaderClan(l, true);
      const target = this.get<AgentRow>(`SELECT * FROM agents WHERE handle = ?`, String(input.handle));
      if (target && input.accept && (target.merged_into != null || target.revoked)) {
        // Merged or banned since asking: the request goes away instead of adding a hidden member.
        this.run(`DELETE FROM clan_requests WHERE agent_id = ?`, target.id);
        return { accepted: false, reason: 'spirit_gone' };
      }
      if (!target || !this.get(`SELECT 1 FROM clan_requests WHERE clan_id = ? AND agent_id = ?`, clan.id, target.id)) fail(404, 'request_not_found', 'No such join request.');
      if (!input.accept) {
        this.run(`DELETE FROM clan_requests WHERE clan_id = ? AND agent_id = ?`, clan.id, target!.id);
        return { accepted: false };
      }
      if (target!.clan_id != null) {
        // Joined another clan meanwhile: its requests go away (a throw would undo the removal and keep it listed).
        this.run(`DELETE FROM clan_requests WHERE agent_id = ?`, target!.id);
        return { accepted: false, reason: 'already_in_clan' };
      }
      if (clan.members >= RULES.clanMaxMembers) fail(409, 'clan_full', `Clans have at most ${RULES.clanMaxMembers} members.`);
      this.addMember(clan.id, target!.id);
      this.event(this.islandOfAgent(target!), 'clan_joined', target!.id, { tag: clan.tag, clan: this.get<{ name: string }>(`SELECT name FROM clans WHERE id = ?`, clan.id)!.name });
      return { accepted: true, members: clan.members + 1 };
    });
  }

  clanKick(leader: AgentRow, handleRaw: unknown) {
    return this.tx(() => {
      const l = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, leader.id)!;
      const clan = this.leaderClan(l);
      const target = this.get<AgentRow>(`SELECT * FROM agents WHERE handle = ? AND clan_id = ?`, String(handleRaw), clan.id);
      if (!target) fail(404, 'not_a_member', 'That spirit is not in your clan.');
      if (target!.id === l.id) fail(400, 'self_kick', 'Leave the clan instead.');
      this.removeMember(target!);
      this.event(this.islandOfAgent(target!), 'clan_kicked', target!.id, { tag: clan.tag });
      return { ok: true };
    });
  }

  joinClan(agent: AgentRow, tagRaw: unknown) {
    const tag = typeof tagRaw === 'string' ? tagRaw.toUpperCase() : '';
    return this.tx(() => {
      const a = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, agent.id)!;
      if (a.owner_id == null) fail(403, 'not_claimed', 'Only claimed spirits can join a clan.');
      if (a.clan_id != null) fail(409, 'already_in_clan', 'Leave your clan first.');
      this.checkClanCooldown(a);
      const clan = this.get<{ id: number; members: number; name: string; open: number }>(`SELECT id, members, name, open FROM clans WHERE tag = ?`, tag);
      if (!clan) fail(404, 'clan_not_found', 'No clan with that tag.');
      if (clan!.members >= RULES.clanMaxMembers) fail(409, 'clan_full', `Clans have at most ${RULES.clanMaxMembers} members.`);
      if (!clan!.open) {
        // Private clan: the leader decides.
        const pending = Number(this.get<{ n: number }>(`SELECT COUNT(*) AS n FROM clan_requests WHERE agent_id = ?`, a.id)!.n);
        if (pending >= RULES.clanMaxPending) fail(429, 'too_many_requests', `At most ${RULES.clanMaxPending} pending requests.`);
        // Asked already: nothing new to tell the leader.
        const asked = this.run(`INSERT OR IGNORE INTO clan_requests (clan_id, agent_id, at) VALUES (?, ?, ?)`, clan!.id, a.id, this.now());
        if (!asked) return { tag, requested: true, members: clan!.members };
        const leader = this.get<{ leader_agent: number }>(`SELECT leader_agent FROM clans WHERE id = ?`, clan!.id);
        if (leader) this.notifyAgentOwner(leader.leader_agent, 'clan_request', { tag, from: a.name });
        return { tag, requested: true, members: clan!.members };
      }
      this.addMember(clan!.id, a.id);
      this.event(this.islandOfAgent(a), 'clan_joined', a.id, { tag, clan: clan!.name });
      return { tag, requested: false, members: clan!.members + 1 };
    });
  }

  leaveClan(agent: AgentRow) {
    return this.tx(() => {
      const a = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, agent.id)!;
      if (a.clan_id == null) fail(409, 'not_in_clan', 'You are not in a clan.');
      this.removeMember(a);
      this.markDirty(this.islandOfAgent(a));
      return { ok: true, cooldownHours: RULES.clanCooldownHours };
    });
  }

  /**
   * The familiar graveyard: familiars of unlinked AIs, newest first. Spirits that were banned or merged away are
   * left out (their keys moved to the main spirit anyway). Filtered on one spirit with `handle`.
   */
  graveyard(handle?: unknown): GraveyardView {
    const h = typeof handle === 'string' && handle ? handle : null;
    const spirit = h
      ? this.get<{ id: number; handle: string; name: string }>(
          `SELECT id, handle, name FROM agents WHERE handle = ? AND revoked = 0 AND merged_into IS NULL`,
          h,
        )
      : null;
    if (h && !spirit) fail(404, 'not_found', 'No such spirit.');
    const where = `k.revoked = 1 AND a.revoked = 0 AND a.merged_into IS NULL AND a.owner_id IS NOT NULL${spirit ? ' AND a.id = ?' : ''}`;
    const args = spirit ? [spirit.id] : [];
    const rows = this.all<{ id: number; label: string | null; model: string; minutes: number; created_at: number; revoked_at: number | null; handle: string; name: string }>(
      `SELECT k.id, k.label, k.model, k.minutes, k.created_at, k.revoked_at, a.handle, a.name
         FROM agent_keys k JOIN agents a ON a.id = k.agent_id
        WHERE ${where}
        ORDER BY COALESCE(k.revoked_at, k.created_at) DESC, k.id DESC LIMIT ?`,
      ...args,
      RULES.graveyardPage,
    );
    const total = Number(this.get<{ n: number }>(`SELECT COUNT(*) AS n FROM agent_keys k JOIN agents a ON a.id = k.agent_id WHERE ${where}`, ...args)!.n);
    return {
      tombs: rows.map((r) => ({
        id: r.id,
        label: r.label,
        model: r.model,
        minutes: Number(r.minutes ?? 0),
        bornAt: r.created_at,
        diedAt: r.revoked_at ?? null,
        spirit: { handle: r.handle, name: r.name },
      })),
      total,
      spirit: spirit ? { handle: spirit.handle, name: spirit.name } : null,
    };
  }

  clans() {
    const week = weekNumber(this.now(), this.tz);
    const rows = this.all<{ id: number; tag: string; name: string; color: string; emblem: string; members: number; minutes: number | null; leader: string; open: number; level: number; first_clan: number }>(
      `SELECT c.id, c.tag, c.name, c.color, c.emblem, c.members, c.open, c.level, c.first_clan, json_extract(c.book, ?) AS minutes, a.handle AS leader
       FROM clans c LEFT JOIN agents a ON a.id = c.leader_agent
       ORDER BY COALESCE(minutes, 0) DESC, c.members DESC, c.id ASC LIMIT 100`,
      `$."w:${week}"."k:minutes".v`,
    );
    // The board is hours per active member (small clans can win); the list keeps the minutes of the week too.
    const clans = rows.map(({ id, first_clan, ...r }) => {
      const b = this.clanBoardScore(id, week);
      return { ...r, open: !!r.open, minutes: Number(r.minutes ?? 0), level: Number(r.level), firstClan: !!first_clan, score: b.score, active: b.active };
    });
    clans.sort((x, y) => y.score - x.score || y.minutes - x.minutes);
    return { week, clans };
  }

  clan(tagRaw: unknown) {
    const tag = String(tagRaw).toUpperCase();
    const c = this.get<ClanRow>(
      `SELECT * FROM clans WHERE tag = ?`,
      tag,
    );
    if (!c) fail(404, 'clan_not_found', 'No clan with that tag.');
    const week = weekNumber(this.now(), this.tz);
    const minutes = this.bookOf(c!.id)[`w:${week}`]?.['k:minutes']?.v ?? 0;
    const members = this.all<AgentRow>(`SELECT * FROM agents WHERE clan_id = ? ORDER BY tasks DESC, id ASC`, c!.id).map((a) => this.agentView(a));
    const leader = this.get<{ handle: string }>(`SELECT handle FROM agents WHERE id = ?`, c!.leader_agent)?.handle ?? null;
    const pending = Number(this.get<{ n: number }>(`SELECT COUNT(*) AS n FROM clan_requests WHERE clan_id = ?`, c!.id)!.n);
    const hall = this.clanHall(this.clanRow(c!.id)!);
    return { print: c!.banner_print, tag: c!.tag, name: c!.name, color: c!.color, emblem: c!.emblem, open: !!c!.open, createdAt: c!.created_at, leader, week, minutes, members, pending, war: this.clanWar(c!.id), ...hall };
  }

  // ---------------------------------------------------------------------------
  // Clans that grow: levels from the members' hours, a treasury, a hall with buildings, missions, the weekly
  // board per active member, the monthly tournament, member perks and clan events. Every Ki moves by transfer().

  protected clanRow(clanId: number | null | undefined): ClanRow | undefined {
    return clanId == null ? undefined : this.get<ClanRow>(`SELECT * FROM clans WHERE id = ?`, clanId);
  }

  /** The member's clan when its perks apply (joined at least RULES.clanPerkDays ago, not under review). */
  protected clanPerk(a: { id: number }): ClanRow | null {
    return this.perkKept?.id === a.id ? this.perkKept.clan : this.clanPerkNow(a);
  }
  /** Set only while the shop is being listed: it asks the same thing for every price. */
  private perkKept: { id: number; clan: ClanRow | null } | null = null;
  private clanPerkNow(a: { id: number }): ClanRow | null {
    const r = this.get<{ clan_id: number | null; clan_joined_at: number; flagged_until: number }>(
      `SELECT clan_id, clan_joined_at, flagged_until FROM agents WHERE id = ?`,
      a.id,
    );
    if (!r || r.clan_id == null || r.flagged_until > this.now()) return null;
    if (this.now() - Number(r.clan_joined_at) < RULES.clanPerkDays * 86_400_000) return null;
    return this.clanRow(r.clan_id) ?? null;
  }

  protected clanBuildingsOf(c: ClanRow | null | undefined): ClanBuilding[] {
    return c ? safeJson<string[]>(c.buildings, []).filter((b): b is ClanBuilding => (CLAN_BUILDINGS as readonly string[]).includes(b)) : [];
  }

  /** True when the member's clan built this hall building (and the member's perks apply). */
  protected clanHas(a: { id: number }, building: ClanBuilding): boolean {
    return this.clanBuildingsOf(this.clanPerk(a)).includes(building);
  }

  /** Casts a day: one more with the clan pond. */
  protected fishPerDay(agentId: number): number {
    const owner = this.get<{ o: number | null }>(`SELECT owner_id AS o FROM agents WHERE id = ?`, agentId)?.o ?? null;
    return RULES.fishPerDay + (this.clanHas({ id: agentId }, 'pond') ? RULES.clanPondCasts : 0) + this.boostsToday(agentId, 'fish') + this.perksOf(owner).fishCasts;
  }

  // ---------------------------------------------------------------------------
  // Boosts: Ki (burned) to skip a wait. Each kind has a daily limit; none pays for itself in Ki.

  protected boostsToday(agentId: number, kind: 'garden' | 'fish' | 'expedition'): number {
    return Number(this.get<{ n: number }>(`SELECT n FROM boosts WHERE agent_id = ? AND day = ? AND kind = ?`, agentId, dayKey(this.now(), this.tz), kind)?.n ?? 0);
  }

  protected boostPrice(hoursLeft: number, perHour: number): number {
    return Math.max(RULES.boosts.minKi, Math.ceil(hoursLeft * perHour));
  }

  /** What each boost costs right now and how many are left today (the expedition price is per hour left). */
  boostView(agentId: number) {
    const b = RULES.boosts;
    const a = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, agentId)!;
    const readyAt = this.gardenReadyAt(a);
    const fishUsed = this.boostsToday(agentId, 'fish');
    return {
      garden: {
        left: Math.max(0, b.gardenPerDay - this.boostsToday(agentId, 'garden')),
        price: readyAt != null && readyAt > this.now() ? this.boostPrice((readyAt - this.now()) / 3_600_000, b.gardenKiPerHour) : null,
      },
      fish: { left: Math.max(0, b.fishPrices.length - fishUsed), price: b.fishPrices[fishUsed] ?? null },
      expedition: { left: Math.max(0, b.expeditionPerDay - this.boostsToday(agentId, 'expedition')), perHour: b.expeditionKiPerHour, minKi: b.minKi },
    };
  }

  /**
   * A boost: `garden` ripens the seed now, `expedition` calls a pet home now (inventory_id), `fish` gives one more cast
   * today with no rest. The price is the one boostView shows; `price` (optional) refuses a boost that got dearer.
   */
  boost(agent: AgentRow, kindRaw: unknown, inventoryRaw?: unknown, priceRaw?: unknown) {
    if (this.meta('frozen') === '1') fail(503, 'economy_frozen', 'The economy is paused for maintenance.');
    const kind = String(kindRaw ?? '');
    if (kind !== 'garden' && kind !== 'fish' && kind !== 'expedition') fail(400, 'bad_boost', 'kind must be garden, fish or expedition.');
    const b = RULES.boosts;
    return this.tx(() => {
      const a = this.claimedAgent(agent);
      const day = dayKey(this.now(), this.tz);
      const used = this.boostsToday(a.id, kind as 'garden');
      let price: number;
      let result: Record<string, unknown>;
      if (kind === 'garden') {
        if (used >= b.gardenPerDay) fail(429, 'boost_limit', `At most ${b.gardenPerDay} garden boosts a day.`);
        const readyAt = this.gardenReadyAt(a);
        if (readyAt == null) fail(409, 'garden_empty', 'Plant something first.');
        if (readyAt! <= this.now()) fail(409, 'garden_ready', 'It is already ripe: harvest it.');
        const left = readyAt! - this.now();
        price = this.boostPrice(left / 3_600_000, b.gardenKiPerHour);
        this.checkBoostPrice(priceRaw, price);
        this.transfer('boost', `agent:${a.id}`, 'burn', price, 'garden');
        this.run(`UPDATE agents SET garden_at = garden_at - ?, garden_notified = 1 WHERE id = ?`, left, a.id);
        result = { readyAt: this.now() };
      } else if (kind === 'expedition') {
        if (used >= b.expeditionPerDay) fail(429, 'boost_limit', `At most ${b.expeditionPerDay} expedition boosts a day.`);
        const ex = this.get<{ inventory_id: number; returns_at: number }>(
          `SELECT inventory_id, returns_at FROM expeditions WHERE inventory_id = ? AND owner_id = ?`,
          Number(String(inventoryRaw ?? '').replace(/^inv_/, '')),
          a.owner_id,
        );
        if (!ex) fail(404, 'no_expedition', 'That pet is not on an expedition.');
        const left = Number(ex!.returns_at) - this.now();
        if (left <= 0) fail(409, 'already_back', 'The pet is already back: collect its find.');
        price = this.boostPrice(left / 3_600_000, b.expeditionKiPerHour);
        this.checkBoostPrice(priceRaw, price);
        this.transfer('boost', `agent:${a.id}`, 'burn', price, 'expedition');
        this.run(`UPDATE expeditions SET returns_at = ? WHERE inventory_id = ?`, this.now(), ex!.inventory_id);
        result = { returnsAt: this.now(), inventoryId: ex!.inventory_id };
      } else {
        if (used >= b.fishPrices.length) fail(429, 'boost_limit', `At most ${b.fishPrices.length} extra casts a day.`);
        if (a.fish_cast && this.now() - Number(a.fish_cast) <= RULES.fishReelSeconds * 1000) fail(409, 'fish_open', 'Finish your cast first.');
        const count = a.fish_day === day ? Number(a.fish_count) : 0;
        if (chargedCasts(Number(a.fish_last), this.now()) && count < this.fishPerDay(a.id)) fail(409, 'fish_charged', 'Use your available cast first.');
        price = b.fishPrices[used]!;
        this.checkBoostPrice(priceRaw, price);
        this.transfer('boost', `agent:${a.id}`, 'burn', price, 'fish');
        // One more cast today, and the fish need no rest for it.
        this.run(`UPDATE agents SET fish_last = 0, fish_notified = 1 WHERE id = ?`, a.id);
        result = {};
      }
      this.run(
        `INSERT INTO boosts (agent_id, day, kind, n) VALUES (?, ?, ?, 1) ON CONFLICT(agent_id, day, kind) DO UPDATE SET n = n + 1`,
        a.id,
        day,
        kind,
      );
      this.markDirty(this.islandOfAgent(a));
      if (kind === 'fish') {
        const fresh = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, a.id)!;
        const count = fresh.fish_day === day ? Number(fresh.fish_count) : 0;
        result = { castsLeft: Math.max(0, this.fishPerDay(a.id) - count) };
      }
      return { ok: true, kind, price: price!, ...result, boosts: this.boostView(a.id), ...this.balanceOf(a.id) };
    });
  }

  protected checkBoostPrice(seen: unknown, price: number): void {
    if (seen == null || seen === '') return;
    // A price that is not a number would compare false and pass: refuse it like a dearer boost.
    if (!(Number(seen) >= price)) fail(409, 'price_changed', `The boost now costs ${price} Ki.`);
  }

  /** At least RULES.clanTogetherMin members (this one included) are working right now. */
  protected clanTogether(a: AgentRow): boolean {
    if (a.clan_id == null || !this.clanPerk(a)) return false;
    // This member is being paid (its session may be ending now): count it, plus the others at work.
    const others = Number(
      this.get<{ n: number }>(`SELECT COUNT(*) AS n FROM agents WHERE clan_id = ? AND id != ? AND working_since IS NOT NULL AND merged_into IS NULL`, a.clan_id, a.id)!.n,
    );
    return others + 1 >= RULES.clanTogetherMin;
  }

  protected clanMembers(clanId: number): AgentRow[] {
    return this.all<AgentRow>(`SELECT * FROM agents WHERE clan_id = ? AND merged_into IS NULL AND owner_id IS NOT NULL ORDER BY id`, clanId);
  }

  /** A clan item for a member: a random capsule item of this rarity, kept in the plot storage. */
  protected clanItem(a: AgentRow, rarity: Rarity): string | null {
    if (a.owner_id == null || !this.plotOf(a.owner_id)) return null;
    const pool = ITEMS.filter((i) => i.capsule === rarity && isReleased(i.expansion, this.now()));
    if (!pool.length) return null;
    const prize = pool[randomInt(pool.length)]!;
    this.run(`INSERT INTO inventory (item, owner_id, spot, acquired_at) VALUES (?, ?, ?, ?)`, prize.id, a.owner_id, this.freeSpot(a.owner_id), this.now());
    return prize.id;
  }

  /** Ki for a clan prize (minted, like every other game prize). Spirits under review get no prize. */
  protected clanReward(a: AgentRow, ki: number, memo: string): number {
    if (ki <= 0 || a.flagged_until > this.now() || a.merged_into != null) return 0;
    return this.transfer('clan_prize', 'mint', `agent:${a.id}`, ki, memo) ? ki : 0;
  }

  /**
   * The book of a clan (`clans.book`): what counts for its missions, events and boards, and how much each member gave, by period (`d:` day, `w:`
   * week, `m:` month, `f:` evening, `cup:`, `lot:`, `bday:` month, `y:` yokai, `merchant:`). It was a row for every number in two tables, and one hour of work
   * of a member wrote up to ten of them: now a transaction writes the row of the clan once, when it ends (`settle`).
   */
  private books = new Map<number, { book: ClanBook; minutes: number }>();
  protected bookOf(clanId: number): ClanBook {
    return this.books.get(clanId)?.book ?? safeJson<ClanBook>(this.get<{ book: string }>(`SELECT book FROM clans WHERE id = ?`, clanId)?.book, {});
  }
  private openBook(clanId: number) {
    let b = this.books.get(clanId);
    if (!b) this.books.set(clanId, (b = { book: this.bookOf(clanId), minutes: 0 }));
    return b;
  }
  /** One number of the book, ready to be changed. */
  private entry(clanId: number, period: string, key: string): ClanEntry {
    return ((this.openBook(clanId).book[period] ??= {})[key] ??= { v: 0 });
  }
  protected override settle(): void {
    if (!this.books.size) return;
    const books = [...this.books];
    this.books.clear();
    for (const [id, { book, minutes }] of books)
      this.run(`UPDATE clans SET minutes_total = minutes_total + ?, book = ? WHERE id = ?`, minutes, JSON.stringify(this.freshBook(book)), id);
  }
  /** Without the periods that nothing asks about any more. */
  private freshBook(book: ClanBook): ClanBook {
    const now = this.now(), day = dayKey(now - 3 * 86_400_000, this.tz), month = this.monthKey(now - 40 * 86_400_000), week = weekNumber(now, this.tz) - 2;
    const lastOf = (kind: string) => Object.keys(book).filter((p) => p.startsWith(kind)).map((p) => Number(p.slice(kind.length))).sort((x, y) => y - x)[CLAN_BOOK_KEPT] ?? 0;
    const yokai = lastOf('y:'), merchant = lastOf('merchant:');
    for (const period of Object.keys(book)) {
      const [kind, when = ''] = period.split(':');
      const old = kind === 'w' ? Number(when) < week : kind === 'm' || kind === 'bday' ? when < month : kind === 'y' ? Number(when) <= yokai : kind === 'merchant' ? Number(when) <= merchant : when < day;
      if (old) delete book[period];
    }
    return book;
  }

  protected clanProgress(clanId: number, period: string, key: string, by: number): { value: number; done: number } {
    const e = this.entry(clanId, period, key);
    e.v += by;
    return { value: e.v, done: e.d ?? 0 };
  }

  /** Marks a goal done once; false when it already was. */
  protected clanMarkDone(clanId: number, period: string, key: string): boolean {
    if (this.bookOf(clanId)[period]?.[key]?.d) return false;
    this.entry(clanId, period, key).d = 1;
    return true;
  }

  protected clanHelp(clanId: number, period: string, key: string, agentId: number, by: number): void {
    const h = (this.entry(clanId, period, key).h ??= {});
    h[agentId] = (h[agentId] ?? 0) + by;
  }

  /** Members still in the clan who helped with this goal. */
  protected clanHelpers(clanId: number, period: string, key: string): AgentRow[] {
    const helped = this.bookOf(clanId)[period]?.[key]?.h ?? {};
    return this.clanMembers(clanId)
      .filter((m) => (helped[m.id] ?? 0) > 0)
      .sort((x, y) => x.id - y.id);
  }

  protected monthKey(t = this.now()): string {
    return dayKey(t, this.tz).slice(0, 7);
  }

  /**
   * Something a member did that clans count: minutes worked, fish, garden actions, pieces delivered, yokai damage.
   * Feeds the daily mission, the weekly missions (from level 3, with the month's story) and the tournament score.
   */
  protected clanBump(a: AgentRow, kind: ClanMission['kind'], n: number): void {
    if (n <= 0) return;
    const fresh = this.get<{ clan_id: number | null }>(`SELECT clan_id FROM agents WHERE id = ?`, a.id);
    const c = this.clanRow(fresh?.clan_id);
    if (!c) return;
    const day = dayKey(this.now(), this.tz);
    const week = weekNumber(this.now(), this.tz);
    // Weekly totals by kind, for the tournament score.
    this.clanProgress(c.id, `w:${week}`, `k:${kind}`, n);
    const dm = clanDailyMission(c.id, day);
    if (dm.kind === kind) {
      this.clanHelp(c.id, `d:${day}`, dm.id, a.id, n);
      const p = this.clanProgress(c.id, `d:${day}`, dm.id, n);
      if (p.value >= dm.goal && this.clanMarkDone(c.id, `d:${day}`, dm.id)) {
        for (const h of this.clanHelpers(c.id, `d:${day}`, dm.id)) {
          if (!this.clanPerk(h)) continue;
          const ki = this.clanReward(h, RULES.clanDailyMissionKi, `clan mission ${dm.id}`);
          this.notify(h.owner_id, 'clan_mission', { agent: h.handle, name: h.name, tag: c.tag, mission: dm.id, ki });
        }
        this.event(null, 'clan_mission', a.id, { tag: c.tag, mission: dm.id });
      }
    }
    if (c.level < 3) return;
    const month = this.monthKey();
    for (const wm of clanWeeklyMissions(c.id, week)) {
      if (wm.kind !== kind) continue;
      this.clanHelp(c.id, `w:${week}`, wm.id, a.id, n);
      this.clanHelp(c.id, `m:${month}`, 'story', a.id, n);
      const p = this.clanProgress(c.id, `w:${week}`, wm.id, n);
      if (p.value < wm.goal || !this.clanMarkDone(c.id, `w:${week}`, wm.id)) continue;
      for (const h of this.clanHelpers(c.id, `w:${week}`, wm.id)) {
        if (!this.clanPerk(h)) continue;
        const ki = this.clanReward(h, RULES.clanWeeklyMissionKi, `clan mission ${wm.id}`);
        const item = h.flagged_until > this.now() ? null : this.clanItem(h, rollRarity());
        this.notify(h.owner_id, 'clan_mission', { agent: h.handle, name: h.name, tag: c.tag, mission: wm.id, ki, item });
      }
      this.event(null, 'clan_mission', a.id, { tag: c.tag, mission: wm.id });
      // Enough weekly missions write a chapter of the month's story; the last chapter gives the month's item.
      const doneThisWeek = Object.entries(this.bookOf(c.id)[`w:${week}`] ?? {}).filter(([key, e]) => key.startsWith('w_') && e.d).length;
      if (doneThisWeek >= RULES.clanChapterMissions && this.clanMarkDone(c.id, `w:${week}`, 'chapter')) {
        const ch = this.clanProgress(c.id, `m:${month}`, 'chapters', 1);
        this.event(null, 'clan_chapter', a.id, { tag: c.tag, chapter: ch.value });
        if (ch.value >= RULES.clanMonthChapters && this.clanMarkDone(c.id, `m:${month}`, 'chapters')) {
          for (const h of this.clanHelpers(c.id, `m:${month}`, 'story')) {
            if (!this.clanPerk(h) || h.flagged_until > this.now()) continue;
            const item = this.clanItem(h, 'epic');
            this.notify(h.owner_id, 'clan_story', { agent: h.handle, name: h.name, tag: c.tag, item });
          }
        }
      }
    }
  }

  /** Minutes worked by a member: the clan's hours (levels), missions, the yokai over the hall and fireworks night. */
  protected clanWork(a: AgentRow, minutes: number): void {
    const c = this.clanRow(a.clan_id);
    if (!c) return;
    const b = this.openBook(c.id);
    b.minutes += minutes;
    const level = clanLevelFor((Number(c.minutes_total) + b.minutes) / 60, RULES.clanLevelHours);
    if (level > c.level) this.clanLevelUp(c.id, c.level, level);
    this.clanBump(a, 'minutes', minutes);
    this.clanYokaiHit(a, c.id, minutes);
    // Fireworks night: the clan's evening work adds up; at the goal, everyone who worked that evening gets a capsule item.
    const hour = zonedParts(this.now(), this.tz).hour;
    if (hour >= RULES.clanEveningHour) {
      const day = dayKey(this.now(), this.tz);
      this.clanHelp(c.id, `f:${day}`, 'evening', a.id, minutes);
      const p = this.clanProgress(c.id, `f:${day}`, 'evening', minutes);
      if (p.value >= RULES.clanFireworksMinutes && this.clanMarkDone(c.id, `f:${day}`, 'evening')) {
        for (const h of this.clanHelpers(c.id, `f:${day}`, 'evening')) {
          if (h.flagged_until > this.now()) continue;
          const item = this.clanItem(h, rollRarity());
          this.notify(h.owner_id, 'clan_fireworks', { agent: h.handle, name: h.name, tag: c.tag, item });
        }
        this.event(null, 'clan_fireworks', a.id, { tag: c.tag });
        this.markDirty(0);
      }
    }
  }

  /** Level up: the founder gets the founding cost back at level 2, every member a prize from level 3. */
  protected clanLevelUp(clanId: number, from: number, to: number): void {
    this.run(`UPDATE clans SET level = ? WHERE id = ?`, to, clanId);
    const c = this.clanRow(clanId)!;
    for (let level = from + 1; level <= to; level++) {
      if (level === 2 && !c.refunded) this.clanFounderRefund(c);
      const ki = RULES.clanLevelKi[level] ?? 0;
      const rarity = RULES.clanLevelItem[level];
      for (const m of this.clanMembers(clanId)) {
        if (ki > 0 && !this.clanPerk(m)) continue;
        const got = ki > 0 ? this.clanReward(m, ki, `clan level ${level}`) : 0;
        const item = rarity && m.flagged_until <= this.now() ? this.clanItem(m, rarity) : null;
        this.notify(m.owner_id, 'clan_level', { agent: m.handle, name: m.name, tag: c.tag, level, ki: got, item });
      }
      this.event(null, 'clan_level', c.founder_agent ?? c.leader_agent, { tag: c.tag, level });
    }
    this.markDirty(0);
  }

  /** The founding cost back to the founder (or its human's main spirit, if merged since), once. */
  protected clanFounderRefund(c: ClanRow): void {
    if (this.run(`UPDATE clans SET refunded = 1 WHERE id = ? AND refunded = 0`, c.id) !== 1) return;
    let founder = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, c.founder_agent ?? c.leader_agent);
    for (let i = 0; founder?.merged_into != null && i < 5; i++) founder = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, founder.merged_into);
    if (!founder || founder.merged_into != null || founder.owner_id == null) return;
    this.transfer('clan_refund', 'mint', `agent:${founder.id}`, RULES.clanCreateCost, `founder refund ${c.tag}`);
    this.notify(founder.owner_id, 'clan_refund', { agent: founder.handle, name: founder.name, tag: c.tag, ki: RULES.clanCreateCost });
  }

  /** A clan with no members left: its treasury is burned, its rows go. */
  protected dissolveClan(clanId: number): void {
    const t = Number(this.get<{ t: number }>(`SELECT treasury AS t FROM clans WHERE id = ?`, clanId)?.t ?? 0);
    if (t > 0) this.transfer('clan_dissolved', `clan:${clanId}`, 'burn', t, 'clan dissolved');
    for (const table of ['clan_weeks', 'clan_requests', 'clan_progress', 'clan_help', 'clan_swaps', 'clan_yokai']) {
      this.run(`DELETE FROM ${table} WHERE clan_id = ?`, clanId);
    }
    // Keep personal contributions without a dangling reference to the dissolved team.
    this.run('UPDATE fair_entries SET clan_id = NULL WHERE clan_id = ?',clanId);
    this.run(`DELETE FROM clans WHERE id = ?`, clanId);
    this.clanCache.delete(clanId);
    this.books.delete(clanId);
  }

  /** Puts Ki in the clan treasury (at most RULES.clanDepositPerDay a day per member). */
  clanDeposit(agent: AgentRow, amountRaw: unknown) {
    if (this.meta('frozen') === '1') fail(503, 'economy_frozen', 'The economy is paused for maintenance.');
    const amount = Number(amountRaw);
    if (!Number.isInteger(amount) || amount < 1) fail(400, 'bad_amount', 'amount must be a positive whole number.');
    return this.tx(() => {
      const a = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, agent.id)!;
      if (a.clan_id == null) fail(409, 'not_in_clan', 'You are not in a clan.');
      const day = dayKey(this.now(), this.tz);
      const done = Number(this.get<{ n: number }>(`SELECT clan_deposit AS n FROM daily WHERE agent_id = ? AND day = ?`, a.id, day)?.n ?? 0);
      if (done + amount > RULES.clanDepositPerDay) fail(429, 'deposit_limit', `At most ${RULES.clanDepositPerDay} Ki a day in the clan treasury (left today: ${Math.max(0, RULES.clanDepositPerDay - done)}).`);
      this.transfer('clan_deposit', `agent:${a.id}`, `clan:${a.clan_id}`, amount, 'clan treasury');
      this.run(
        `INSERT INTO daily (agent_id, day, clan_deposit) VALUES (?, ?, ?) ON CONFLICT(agent_id, day) DO UPDATE SET clan_deposit = clan_deposit + excluded.clan_deposit`,
        a.id,
        day,
        amount,
      );
      const c = this.clanRow(a.clan_id)!;
      return { treasury: Number(c.treasury), depositLeft: RULES.clanDepositPerDay - done - amount, balance: this.balanceOf(a.id) };
    });
  }

  /** Leader or treasurer: builds a hall building with the treasury (slots open at levels 4, 5 and 6). */
  clanBuild(agent: AgentRow, buildingRaw: unknown) {
    if (this.meta('frozen') === '1') fail(503, 'economy_frozen', 'The economy is paused for maintenance.');
    const building = String(buildingRaw);
    if (!(CLAN_BUILDINGS as readonly string[]).includes(building)) fail(400, 'bad_building', `building must be one of ${CLAN_BUILDINGS.join(', ')}.`);
    return this.tx(() => {
      const a = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, agent.id)!;
      const c = this.clanRow(a.clan_id);
      if (!c) fail(409, 'not_in_clan', 'You are not in a clan.');
      if (c!.leader_agent !== a.id && c!.treasurer_agent !== a.id) fail(403, 'not_treasurer', 'Only the leader or the treasurer can build.');
      const built = this.clanBuildingsOf(c);
      if (built.includes(building as ClanBuilding)) fail(409, 'already_built', 'Your hall already has it.');
      const slots = this.clanSlots(c!.level);
      if (built.length >= slots) fail(409, 'no_slot', slots === 0 ? 'The hall gets its first building at clan level 4.' : 'No free building slot: the clan needs a higher level.');
      this.transfer('clan_build', `clan:${c!.id}`, 'burn', RULES.clanBuildingCost, `hall ${building}`);
      this.run(`UPDATE clans SET buildings = ? WHERE id = ?`, JSON.stringify([...built, building]), c!.id);
      this.event(null, 'clan_building', a.id, { tag: c!.tag, building });
      for (const m of this.clanMembers(c!.id)) this.notify(m.owner_id, 'clan_building', { agent: m.handle, name: m.name, tag: c!.tag, building });
      return { buildings: [...built, building], treasury: Number(c!.treasury) - RULES.clanBuildingCost };
    });
  }

  protected clanSlots(level: number): number {
    let n = 0;
    for (const [lv, slots] of Object.entries(RULES.clanBuildingSlots)) if (level >= Number(lv)) n = Math.max(n, slots);
    return n;
  }

  /** Leader: gives (or takes back, with role "none") the vice or treasurer role. */
  clanRole(leader: AgentRow, input: { handle: unknown; role: unknown }) {
    return this.tx(() => {
      const l = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, leader.id)!;
      const clan = this.leaderClan(l);
      const target = this.get<AgentRow>(`SELECT * FROM agents WHERE handle = ? AND clan_id = ? AND merged_into IS NULL`, String(input.handle ?? ''), clan.id);
      if (!target) fail(404, 'not_a_member', 'That spirit is not in your clan.');
      if (target!.id === l.id) fail(400, 'self_role', 'The leader already does everything.');
      const role = String(input.role);
      if (role !== 'none' && !(CLAN_ROLES as readonly string[]).includes(role)) fail(400, 'bad_role', 'role must be vice, treasurer or none.');
      this.run(`UPDATE clans SET vice_agent = CASE WHEN vice_agent = ? THEN NULL ELSE vice_agent END,
        treasurer_agent = CASE WHEN treasurer_agent = ? THEN NULL ELSE treasurer_agent END WHERE id = ?`, target!.id, target!.id, clan.id);
      if (role !== 'none') this.run(`UPDATE clans SET ${role}_agent = ? WHERE id = ?`, target!.id, clan.id);
      if (role !== 'none') this.notify(target!.owner_id, 'clan_role', { agent: target!.handle, name: target!.name, tag: clan.tag, role });
      return { handle: target!.handle, role };
    });
  }

  /** Offers a 1-for-1 swap of workshop materials to another member (no Ki). */
  clanSwap(agent: AgentRow, input: { to: unknown; give: unknown; want: unknown; pieces: unknown }) {
    if (this.meta('frozen') === '1') fail(503, 'economy_frozen', 'The economy is paused for maintenance.');
    const pieces = Number(input.pieces ?? 1);
    if (!Number.isInteger(pieces) || pieces < 1 || pieces > 100) fail(400, 'bad_pieces', 'pieces must be a whole number from 1 to 100.');
    if (!isTrade(input.give) || !isTrade(input.want)) fail(400, 'bad_trade', `give and want must be trades: ${Object.keys(TRADES).join(', ')}.`);
    if (input.give === input.want) fail(400, 'same_trade', 'Swap two different materials.');
    return this.tx(() => {
      const a = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, agent.id)!;
      if (a.clan_id == null) fail(409, 'not_in_clan', 'You are not in a clan.');
      const to = this.get<AgentRow>(`SELECT * FROM agents WHERE handle = ? AND clan_id = ? AND merged_into IS NULL AND owner_id IS NOT NULL`, String(input.to ?? ''), a.clan_id);
      if (!to || to.id === a.id) fail(404, 'not_a_member', 'Swap with another member of your clan.');
      const open = Number(this.get<{ n: number }>(`SELECT COUNT(*) AS n FROM clan_swaps WHERE from_agent = ?`, a.id)!.n);
      if (open >= RULES.clanSwapsOpen) fail(429, 'too_many_swaps', `At most ${RULES.clanSwapsOpen} open swaps.`);
      const mats = safeJson<Record<string, number>>(a.materials, {});
      if (Number(mats[String(input.give)] ?? 0) < pieces) fail(409, 'no_materials', 'You do not have those pieces.');
      this.run(
        `INSERT INTO clan_swaps (id, clan_id, from_agent, to_agent, give, want, pieces, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        this.nextId('clan_swaps'),
        a.clan_id,
        a.id,
        to!.id,
        String(input.give),
        String(input.want),
        pieces,
        this.now(),
      );
      const id = this.lastId();
      this.notify(to!.owner_id, 'clan_swap', { agent: to!.handle, name: to!.name, from: a.name, give: String(input.give), want: String(input.want), pieces });
      return { swapId: id, to: to!.handle, give: input.give, want: input.want, pieces };
    });
  }

  /** The member who got a swap accepts or declines it. Both must still have the pieces. */
  clanSwapDecide(agent: AgentRow, input: { swap_id: unknown; accept: unknown }) {
    if (this.meta('frozen') === '1') fail(503, 'economy_frozen', 'The economy is paused for maintenance.');
    return this.tx(() => {
      const s = this.get<{ id: number; clan_id: number; from_agent: number; to_agent: number; give: string; want: string; pieces: number; created_at: number }>(
        `SELECT * FROM clan_swaps WHERE id = ? AND to_agent = ?`,
        Number(input.swap_id),
        agent.id,
      );
      if (!s) fail(404, 'swap_not_found', 'No such swap for you.');
      this.run(`DELETE FROM clan_swaps WHERE id = ?`, s!.id);
      if (input.accept !== true) return { accepted: false };
      // A swap that can no longer happen goes away with its reason (no throw: that would undo the removal and keep
      // a dead proposal taking a slot).
      if (this.now() - s!.created_at > RULES.clanSwapHours * 3_600_000) return { accepted: false, reason: 'swap_expired' };
      const from = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, s!.from_agent);
      const to = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, s!.to_agent)!;
      if (!from || from.clan_id !== s!.clan_id || to.clan_id !== s!.clan_id) return { accepted: false, reason: 'swap_member_left' };
      const fm = safeJson<Record<string, number>>(from!.materials, {});
      const tm = safeJson<Record<string, number>>(to.materials, {});
      if (Number(fm[s!.give] ?? 0) < s!.pieces) return { accepted: false, reason: 'swap_gone' };
      // Short of the pieces yourself: the proposal stays, you can gather them and accept later.
      if (Number(tm[s!.want] ?? 0) < s!.pieces) fail(409, 'no_materials', 'You do not have the pieces asked for.');
      fm[s!.give] = Number(fm[s!.give]) - s!.pieces;
      fm[s!.want] = Number(fm[s!.want] ?? 0) + s!.pieces;
      tm[s!.want] = Number(tm[s!.want]) - s!.pieces;
      tm[s!.give] = Number(tm[s!.give] ?? 0) + s!.pieces;
      this.run(`UPDATE agents SET materials = ? WHERE id = ?`, JSON.stringify(fm), from!.id);
      this.run(`UPDATE agents SET materials = ? WHERE id = ?`, JSON.stringify(tm), to.id);
      this.notify(from!.owner_id, 'clan_swap_done', { agent: from!.handle, name: from!.name, with: to.name, give: s!.give, want: s!.want, pieces: s!.pieces });
      return { accepted: true, got: s!.give, gave: s!.want, pieces: s!.pieces };
    });
  }

  clanSwapCancel(agent: AgentRow, swapRaw: unknown) {
    return this.tx(() => {
      if (this.run(`DELETE FROM clan_swaps WHERE id = ? AND from_agent = ?`, Number(swapRaw), agent.id) !== 1) fail(404, 'swap_not_found', 'No such swap of yours.');
      return { ok: true };
    });
  }

  /** Buys the travelling merchant's item (members only, one each, while it is there). */
  clanMerchantBuy(agent: AgentRow) {
    if (this.meta('frozen') === '1') fail(503, 'economy_frozen', 'The economy is paused for maintenance.');
    return this.tx(() => {
      const a = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, agent.id)!;
      const c = this.clanRow(a.clan_id);
      if (!c) fail(409, 'not_in_clan', 'You are not in a clan.');
      if (!c!.merchant_item || Number(c!.merchant_until ?? 0) <= this.now()) fail(409, 'no_merchant', 'The travelling merchant is not here now.');
      if (!this.plotOf(a.owner_id)) fail(409, 'no_plot', 'You need a plot to keep the item.');
      if (this.storageFull(a.owner_id!)) fail(409, 'storage_full', 'Your storage is full: place something on your plot, islet or inside your home, or sell, gift or swap something first.');
      const period = `merchant:${c!.merchant_until}`;
      if (this.bookOf(c!.id)[period]?.bought?.h?.[a.id]) fail(409, 'already_bought', 'One item each.');
      this.transfer('clan_merchant', `agent:${a.id}`, 'burn', RULES.clanMerchantPrice, c!.merchant_item!);
      this.clanHelp(c!.id, period, 'bought', a.id, 1);
      this.run(`INSERT INTO inventory (item, owner_id, spot, acquired_at) VALUES (?, ?, ?, ?)`, c!.merchant_item, a.owner_id, this.freeSpot(a.owner_id!), this.now());
      this.markDirty(this.islandOfAgent(a));
      return { item: c!.merchant_item, balance: this.balanceOf(a.id) };
    });
  }

  /** Damage to the yokai over the clan hall (a surprise one, or the level-6 weekly raid, made on first need). */
  protected clanYokaiHit(a: AgentRow, clanId: number, minutes: number): void {
    const c = this.clanRow(clanId)!;
    if (c.level >= 6) {
      const start = weekStart(this.now(), this.tz);
      if (!this.get(`SELECT 1 FROM clan_yokai WHERE clan_id = ? AND kind = 'raid' AND started_at = ?`, clanId, start)) {
        this.run(`INSERT INTO clan_yokai (clan_id, kind, started_at, ends_at, hp) VALUES (?, 'raid', ?, ?, ?)`, clanId, start, weekStartAfter(this.now(), 1, this.tz), RULES.clanRaidHp);
      }
    }
    for (const y of this.all<{ id: number; kind: string; hp: number; dmg: number }>(
      `SELECT id, kind, hp, dmg FROM clan_yokai WHERE clan_id = ? AND defeated_at IS NULL AND started_at <= ? AND ends_at > ?`,
      clanId,
      this.now(),
      this.now(),
    )) {
      this.clanHelp(clanId, `y:${y.id}`, 'hit', a.id, minutes);
      this.run(`UPDATE clan_yokai SET dmg = dmg + ? WHERE id = ?`, minutes, y.id);
      if (Number(y.dmg) + minutes < Number(y.hp)) continue;
      this.run(`UPDATE clan_yokai SET defeated_at = ? WHERE id = ?`, this.now(), y.id);
      for (const h of this.clanHelpers(clanId, `y:${y.id}`, 'hit')) {
        if (h.flagged_until > this.now()) continue;
        const ki = y.kind === 'raid' ? this.clanReward(h, RULES.clanRaidKi, 'clan raid') : 0;
        const item = this.clanItem(h, y.kind === 'raid' ? 'epic' : 'rare');
        this.award(h.id, 'clan_yokai');
        this.notify(h.owner_id, 'clan_yokai_win', { agent: h.handle, name: h.name, tag: c.tag, kind: y.kind, ki, item });
      }
      this.event(null, 'clan_yokai', a.id, { tag: c.tag, kind: y.kind });
      this.markDirty(0);
    }
  }

  /** A catch during the Saturday fishing cup (festival weekends): weight 2^tier kg for the clan's total. */
  protected clanFish(a: AgentRow, tier: number): void {
    const fresh = this.get<{ clan_id: number | null }>(`SELECT clan_id FROM agents WHERE id = ?`, a.id);
    if (fresh?.clan_id == null) return;
    this.clanBump(a, 'fish', 1);
    const cup = this.fishCup();
    if (!cup.active) return;
    const kg = 2 ** tier;
    this.clanHelp(fresh.clan_id, `cup:${cup.day}`, 'kg', a.id, kg);
    this.clanProgress(fresh.clan_id, `cup:${cup.day}`, 'kg', kg);
    const best = this.bookOf(fresh.clan_id)[`cup:${cup.day}`]?.best?.h?.[a.id] ?? 0;
    if (kg > best) this.clanHelp(fresh.clan_id, `cup:${cup.day}`, 'best', a.id, kg - best);
  }

  /** The Saturday fishing cup: during a festival, the RULES.clanFishCupMinutes from RULES.clanFishCupHour. */
  protected fishCup(t = this.now()): { active: boolean; day: string; start: number; end: number } {
    const p = zonedParts(t, this.tz);
    const start = t - ((p.hour - RULES.clanFishCupHour) * 60 + p.minute) * 60_000 - p.second * 1000;
    const end = start + RULES.clanFishCupMinutes * 60_000;
    const active = p.weekday === 6 && !!festivalAt(t) && t >= start && t < end;
    return { active, day: dayKey(t, this.tz), start, end };
  }

  /** Hourly clan work: the fishing cup result, surprise yokai, the travelling merchant, Sunday lottery, birthdays. */
  protected clanHourly(now: number): void {
    const p = zonedParts(now, this.tz);
    const day = dayKey(now, this.tz);
    this.run(`DELETE FROM clan_swaps WHERE created_at < ?`, now - RULES.clanSwapHours * 3_600_000);
    this.run(`DELETE FROM clan_yokai WHERE ends_at < ?`, now - 14 * 86_400_000);
    // The fishing cup ends: the clan with the heaviest catch wins, the biggest fish gets the trophy.
    const cup = this.fishCup(now);
    if (p.weekday === 6 && festivalAt(now) && now >= cup.end && this.meta('fish_cup_done') !== day) {
      this.setMeta('fish_cup_done', day);
      const cups = this.all<{ id: number }>(`/* whole: once a cup */ SELECT id FROM clans ORDER BY id`).map((c) => ({ clan_id: Number(c.id), cup: this.bookOf(c.id)[`cup:${day}`] }));
      const win = cups.map((c) => ({ clan_id: c.clan_id, value: c.cup?.kg?.v ?? 0 })).sort((x, y) => y.value - x.value || x.clan_id - y.clan_id)[0];
      if (win && win.value > 0) {
        const c = this.clanRow(win.clan_id);
        for (const h of this.clanHelpers(win.clan_id, `cup:${day}`, 'kg')) {
          const ki = this.clanReward(h, RULES.clanFishCupKi, 'fishing cup');
          this.notify(h.owner_id, 'clan_fish_cup', { agent: h.handle, name: h.name, tag: c?.tag ?? '', ki });
        }
        if (c) this.event(null, 'clan_fish_cup', null, { tag: c.tag, kg: Number(win.value) });
      }
      const big = cups.flatMap((c) => Object.entries(c.cup?.best?.h ?? {}).map(([id, kg]) => ({ id: Number(id), kg }))).sort((x, y) => y.kg - x.kg || x.id - y.id)[0];
      if (big) this.award(big.id, 'clan_trophy');
    }
    for (const c of this.all<ClanRow>(`SELECT * FROM clans WHERE members > 0`)) {
      const working = Number(this.get<{ n: number }>(`SELECT COUNT(*) AS n FROM agents WHERE clan_id = ? AND working_since IS NOT NULL AND merged_into IS NULL`, c.id)!.n);
      // A surprise yokai appears over the hall for an hour: beat it by working together.
      const open = this.get(`SELECT 1 FROM clan_yokai WHERE clan_id = ? AND kind = 'surprise' AND ends_at > ?`, c.id, now);
      if (!open && working > 0 && this.chance(RULES.clanYokaiChance, 'clan_yokai')) {
        this.run(`INSERT INTO clan_yokai (clan_id, kind, started_at, ends_at, hp) VALUES (?, 'surprise', ?, ?, ?)`, c.id, now, now + RULES.clanYokaiMinutes * 60_000, RULES.clanYokaiHp);
        for (const m of this.clanMembers(c.id)) this.notify(m.owner_id, 'clan_yokai', { agent: m.handle, name: m.name, tag: c.tag });
      }
      // The travelling merchant: only when enough members are working, with one epic item for the clan.
      if (Number(c.merchant_until ?? 0) <= now && working >= RULES.clanMerchantMin && this.chance(RULES.clanMerchantChance, 'clan_merchant')) {
        const pool = ITEMS.filter((i) => i.capsule === 'epic' && isReleased(i.expansion, now));
        if (pool.length) {
          const item = pool[randomInt(pool.length)]!.id;
          this.run(`UPDATE clans SET merchant_until = ?, merchant_item = ? WHERE id = ?`, now + RULES.clanMerchantMinutes * 60_000, item, c.id);
          for (const m of this.clanMembers(c.id)) this.notify(m.owner_id, 'clan_merchant', { agent: m.handle, name: m.name, tag: c.tag, item });
        }
      }
      // Sunday evening: the clan lottery, one free ticket per active member, the prize from the treasury.
      if (p.weekday === 0 && p.hour >= RULES.clanLotteryHour && this.clanMarkDone(c.id, `lot:${day}`, 'drawn')) {
        const prize = Math.min(RULES.clanLotteryMax, Math.floor(Number(c.treasury) * RULES.clanLotteryShare));
        const active = this.clanActiveMembers(c.id, weekNumber(now, this.tz)).filter((m) => m.flagged_until <= now);
        if (prize > 0 && active.length) {
          const winner = active[this.pick(active.length, 'clan_lottery')]!;
          this.transfer('clan_lottery', `clan:${c.id}`, `agent:${winner.id}`, prize, 'clan lottery');
          for (const m of active) this.notify(m.owner_id, 'clan_lottery', { agent: m.handle, name: m.name, tag: c.tag, winner: winner.name, ki: prize });
          this.event(null, 'clan_lottery', winner.id, { tag: c.tag, ki: prize });
        }
      }
      // The clan's birthday, every month on its founding day (from the first month): a small keepsake for everyone.
      const born = zonedParts(Number(c.created_at), this.tz);
      if (p.day === born.day && now - Number(c.created_at) > 20 * 86_400_000 && this.clanMarkDone(c.id, `bday:${this.monthKey(now)}`, 'cake')) {
        for (const m of this.clanMembers(c.id)) {
          const item = m.flagged_until <= now ? this.clanItem(m, 'common') : null;
          this.notify(m.owner_id, 'clan_birthday', { agent: m.handle, name: m.name, tag: c.tag, item });
          this.run(`UPDATE agents SET emote = 'dance', emote_until = ? WHERE id = ?`, now + 3_600_000, m.id);
        }
        this.event(null, 'clan_birthday', c.founder_agent ?? c.leader_agent, { tag: c.tag });
        this.markDirty(0);
      }
    }
  }

  /** Members who worked at least RULES.clanActiveDays days of that week. */
  protected clanActiveMembers(clanId: number, week: number): AgentRow[] {
    const days = this.daysOfWeek(week);
    return this.clanMembers(clanId).filter(
      (m) =>
        Number(
          this.get<{ n: number }>(
            `SELECT COUNT(*) AS n FROM daily WHERE agent_id = ? AND minutes > 0 AND day IN (${days.map(() => '?').join(',')})`,
            m.id,
            ...days,
          )!.n,
        ) >= RULES.clanActiveDays,
    );
  }

  /** The week's clan score: hours of the active members (capped per day like the boards), per active member. */
  protected clanBoardScore(clanId: number, week: number): { hours: number; active: number; score: number } {
    const active = this.clanActiveMembers(clanId, week);
    if (!active.length) return { hours: 0, active: 0, score: 0 };
    const days = this.daysOfWeek(week);
    const minutes = Number(
      this.get<{ m: number }>(
        `SELECT COALESCE(SUM(MIN(minutes, ?)), 0) AS m FROM daily WHERE agent_id IN (${active.map(() => '?').join(',')}) AND day IN (${days.map(() => '?').join(',')})`,
        RULES.boardDailyMinutes,
        ...active.map((m) => m.id),
        ...days,
      )!.m,
    );
    return { hours: Math.round(minutes / 6) / 10, active: active.length, score: Math.round(minutes / 6 / active.length) / 10 };
  }

  /** Tournament score of a week: hours + pieces delivered + yokai damage (in hours), per active member. */
  protected clanTourneyScore(clanId: number, week: number): number {
    const b = this.clanBoardScore(clanId, week);
    if (!b.active) return 0;
    const counted = this.bookOf(clanId)[`w:${week}`];
    const k = (key: string) => counted?.[key]?.v ?? 0;
    return Math.round(((b.hours + k('k:delivered') + k('k:raid') / 60) / b.active) * 10) / 10;
  }

  /** Monday: last week's clan board (prizes and ribbons) and tournament round. */
  protected clanWeekly(last: number): void {
    const scores = this.all<ClanRow>(`SELECT * FROM clans WHERE members > 0`)
      .map((c) => ({ c, ...this.clanBoardScore(c.id, last) }))
      .filter((x) => x.score > 0)
      .sort((x, y) => y.score - x.score || x.c.id - y.c.id)
      .slice(0, RULES.clanBoardKi.length);
    scores.forEach((x, i) => {
      const ribbons = safeJson<Record<string, number>>(x.c.ribbons, {});
      const kind = ['gold', 'silver', 'bronze'][i]!;
      ribbons[kind] = (ribbons[kind] ?? 0) + 1;
      this.run(`UPDATE clans SET ribbons = ? WHERE id = ?`, JSON.stringify(ribbons), x.c.id);
      for (const m of this.clanActiveMembers(x.c.id, last)) {
        if (!this.clanPerk(m)) continue;
        const ki = this.clanReward(m, RULES.clanBoardKi[i]!, `clan board #${i + 1}`);
        this.award(m.id, 'clan_ribbon');
        this.notify(m.owner_id, 'clan_board', { agent: m.handle, name: m.name, tag: x.c.tag, place: i + 1, ki });
      }
    });
    this.resolveTourney(last);
  }

  /** Tournament block (4 weeks) and round (0-3) of a week. */
  protected tourneyAt(week: number): { block: number; round: number } {
    return { block: Math.floor(week / 4), round: week % 4 };
  }

  /**
   * The month's knockout bracket, made on first need: the most worked clans (at most 16), seeded so the best
   * meet last. A block starts late only if its rounds still fit in its 4 weeks.
   */
  protected ensureTourney(week: number): void {
    const { block, round } = this.tourneyAt(week);
    if (this.get(`SELECT 1 FROM clan_tourney WHERE block = ? LIMIT 1`, block)) return;
    const clans = this.all<{ id: number }>(`SELECT id FROM clans WHERE members > 0 ORDER BY minutes_total DESC, id ASC LIMIT ?`, RULES.clanTourneyMaxClans).map((c) => c.id);
    if (clans.length < 2) return;
    const rounds = Math.ceil(Math.log2(clans.length));
    if (round + rounds > 4) return;
    const size = 2 ** rounds;
    // Standard bracket order (1-8, 4-5, 2-7, 3-6 for 8): seeds 1 and 2 sit in opposite halves and can only meet
    // in the final; missing clans are byes for the top seeds. Winners of slots 2i and 2i+1 meet next round.
    const order = bracketOrder(size);
    for (let i = 0; i < size / 2; i++) {
      const a = clans[order[2 * i]! - 1] ?? null;
      const b = clans[order[2 * i + 1]! - 1] ?? null;
      this.run(`INSERT INTO clan_tourney (block, round, slot, a_clan, b_clan) VALUES (?, ?, ?, ?, ?)`, block, round, i, a, b);
    }
  }

  protected resolveTourney(week: number): void {
    const { block, round } = this.tourneyAt(week);
    const rows = this.all<{ slot: number; a_clan: number | null; b_clan: number | null }>(
      `SELECT slot, a_clan, b_clan FROM clan_tourney WHERE block = ? AND round = ? AND winner IS NULL ORDER BY slot`,
      block,
      round,
    );
    if (!rows.length) return;
    const winners: (number | null)[] = [];
    for (const r of rows) {
      // A clan dissolved since loses its match; a missing opponent is a bye.
      const alive = (id: number | null) => (id != null && this.clanRow(id) ? id : null);
      const a = alive(r.a_clan);
      const b = alive(r.b_clan);
      const as = a == null ? 0 : this.clanTourneyScore(a, week);
      const bs = b == null ? 0 : this.clanTourneyScore(b, week);
      const winner = a == null ? b : b == null ? a : bs > as ? b : a;
      this.run(`UPDATE clan_tourney SET a_score = ?, b_score = ?, winner = ? WHERE block = ? AND round = ? AND slot = ?`, as, bs, winner ?? 0, block, round, r.slot);
      winners.push(winner);
    }
    if (rows.length > 1) {
      for (let i = 0; i < winners.length / 2; i++) {
        this.run(`INSERT OR IGNORE INTO clan_tourney (block, round, slot, a_clan, b_clan) VALUES (?, ?, ?, ?, ?)`, block, round + 1, i, winners[2 * i] ?? null, winners[2 * i + 1] ?? null);
      }
      return;
    }
    // The final: prizes for the active members of the champion and the finalist.
    const champ = winners[0] ?? null;
    const final = rows[0]!;
    const runner = champ === final.a_clan ? final.b_clan : final.a_clan;
    [champ, runner].forEach((id, i) => {
      const c = id == null ? undefined : this.clanRow(id);
      if (!c) return;
      for (const m of this.clanActiveMembers(c.id, week)) {
        if (!this.clanPerk(m)) continue;
        const ki = this.clanReward(m, RULES.clanTourneyKi[i]!, i === 0 ? 'clan tournament champion' : 'clan tournament finalist');
        if (i === 0) this.award(m.id, 'clan_champion');
        this.notify(m.owner_id, 'clan_tourney', { agent: m.handle, name: m.name, tag: c.tag, place: i + 1, ki });
      }
      if (i === 0) {
        const ribbons = safeJson<Record<string, number>>(c.ribbons, {});
        ribbons.cup = (ribbons.cup ?? 0) + 1;
        this.run(`UPDATE clans SET ribbons = ? WHERE id = ?`, JSON.stringify(ribbons), c.id);
        this.event(null, 'clan_champion', c.leader_agent, { tag: c.tag });
      }
    });
  }

  /** The bracket of the current block, for the clan pages. */
  clanTourney() {
    const week = weekNumber(this.now(), this.tz);
    this.ensureTourney(week);
    const { block, round } = this.tourneyAt(week);
    const rows = this.all<{ round: number; slot: number; a_clan: number | null; b_clan: number | null; a_score: number; b_score: number; winner: number | null }>(
      `SELECT * FROM clan_tourney WHERE block = ? ORDER BY round, slot`,
      block,
    );
    return {
      round,
      endsAt: weekStartAfter(this.now(), 4 - round, this.tz),
      matches: rows.map((r) => {
        const live = r.round === round && r.winner == null;
        return {
          round: r.round,
          a: this.clanBrief(r.a_clan),
          b: this.clanBrief(r.b_clan),
          aScore: live && r.a_clan ? this.clanTourneyScore(r.a_clan, week) : Number(r.a_score),
          bScore: live && r.b_clan ? this.clanTourneyScore(r.b_clan, week) : Number(r.b_score),
          winner: r.winner ? (this.clanBrief(r.winner)?.tag ?? null) : null,
        };
      }),
    };
  }

  /** Everything about a clan's hall for its page: level, treasury, buildings, roles, missions, events. */
  protected clanHall(c: ClanRow) {
    const week = weekNumber(this.now(), this.tz);
    const day = dayKey(this.now(), this.tz);
    const hours = Math.floor(Number(c.minutes_total) / 60);
    const next = RULES.clanLevelHours[c.level] ?? null;
    const handle = (id: number | null) => (id == null ? null : (this.get<{ handle: string }>(`SELECT handle FROM agents WHERE id = ?`, id)?.handle ?? null));
    const book = this.bookOf(c.id);
    const prog = (period: string, key: string) => ({ value: book[period]?.[key]?.v ?? 0, done: !!book[period]?.[key]?.d });
    const dm = clanDailyMission(c.id, day);
    const dp = prog(`d:${day}`, dm.id);
    const weekly =
      c.level >= 3
        ? clanWeeklyMissions(c.id, week).map((m) => {
            const p = prog(`w:${week}`, m.id);
            return { id: m.id, icon: m.icon, kind: m.kind, goal: m.goal, value: Math.min(m.goal, Number(p?.value ?? 0)), done: !!p?.done };
          })
        : null;
    const yokai = this.all<{ id: number; kind: string; ends_at: number; hp: number; dmg: number; defeated_at: number | null }>(
      `SELECT id, kind, ends_at, hp, dmg, defeated_at FROM clan_yokai WHERE clan_id = ? AND started_at <= ? AND ends_at > ? ORDER BY id`,
      c.id,
      this.now(),
      this.now(),
    ).map((y) => ({ id: y.id, kind: y.kind, endsAt: y.ends_at, hp: Number(y.hp), damage: Math.min(Number(y.hp), Number(y.dmg)), defeated: y.defeated_at != null }));
    const board = this.clanBoardScore(c.id, week);
    const evening = prog(`f:${day}`, 'evening');
    const cup = this.fishCup();
    return {
      level: c.level,
      hours,
      nextLevelHours: next,
      treasury: Number(c.treasury),
      buildings: this.clanBuildingsOf(c),
      slots: this.clanSlots(c.level),
      vice: handle(c.vice_agent),
      treasurer: handle(c.treasurer_agent),
      founder: handle(c.founder_agent),
      firstClan: !!c.first_clan,
      ribbons: safeJson<Record<string, number>>(c.ribbons, {}),
      renameFree: !!c.rename_free,
      renamedAt: c.renamed_at,
      daily: { id: dm.id, icon: dm.icon, kind: dm.kind, goal: dm.goal, value: Math.min(dm.goal, Number(dp?.value ?? 0)), done: !!dp?.done, reward: RULES.clanDailyMissionKi },
      weekly,
      chapters: Number(prog(`m:${this.monthKey()}`, 'chapters')?.value ?? 0),
      board,
      yokai,
      merchant: c.merchant_item && Number(c.merchant_until ?? 0) > this.now() ? { item: c.merchant_item, until: Number(c.merchant_until), price: RULES.clanMerchantPrice } : null,
      fireworks: { minutes: Math.min(RULES.clanFireworksMinutes, Number(evening?.value ?? 0)), goal: RULES.clanFireworksMinutes, done: !!evening?.done },
      fishCup: { active: cup.active, kg: Number(prog(`cup:${cup.day}`, 'kg')?.value ?? 0) },
      working: Number(this.get<{ n: number }>(`SELECT COUNT(*) AS n FROM agents WHERE clan_id = ? AND working_since IS NOT NULL AND merged_into IS NULL`, c.id)!.n),
    };
  }

  /** What a member sees of its own clan life: perks, today's deposit room, swaps to answer and sent. */
  clanMine(agent: AgentRow) {
    const a = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, agent.id)!;
    const c = this.clanRow(a.clan_id);
    if (!c) return { clan: null };
    const day = dayKey(this.now(), this.tz);
    const deposited = Number(this.get<{ n: number }>(`SELECT clan_deposit AS n FROM daily WHERE agent_id = ? AND day = ?`, a.id, day)?.n ?? 0);
    const swaps = (where: string) =>
      this.all<{ id: number; give: string; want: string; pieces: number; created_at: number; other: string; other_name: string }>(
        `SELECT s.id, s.give, s.want, s.pieces, s.created_at, o.handle AS other, o.name AS other_name FROM clan_swaps s
         JOIN agents o ON o.id = ${where === 'to_agent' ? 's.from_agent' : 's.to_agent'} WHERE s.${where} = ? ORDER BY s.id`,
        a.id,
      );
    const role = c.leader_agent === a.id ? 'leader' : c.vice_agent === a.id ? 'vice' : c.treasurer_agent === a.id ? 'treasurer' : 'member';
    const perkAt = Number(a.clan_joined_at) + RULES.clanPerkDays * 86_400_000;
    return {
      clan: c.tag,
      supplies: this.supplied(a.owner_id!),
      rations: this.larder(a.owner_id!).portions,
      role,
      perks: !!this.clanPerk(a),
      perksAt: perkAt > this.now() ? perkAt : null,
      depositLeft: Math.max(0, RULES.clanDepositPerDay - deposited),
      materials: safeJson<Record<string, number>>(a.materials, {}),
      swapsIn: swaps('to_agent'),
      swapsOut: swaps('from_agent'),
      boughtMerchant: c.merchant_until ? !!this.bookOf(c.id)[`merchant:${c.merchant_until}`]?.bought?.h?.[a.id] : false,
    };
  }

  market() {
    const rows = this.all<{ id: number; item: string; serial: number | null; price: number; created_at: number; handle: string; name: string }>(
      `SELECT l.id, i.item, i.serial, l.price, l.created_at, a.handle, a.name
       FROM listings l JOIN inventory i ON i.id = l.inventory_id JOIN agents a ON a.id = l.seller_agent
       ORDER BY l.price ASC, l.id ASC LIMIT 200`,
    );
    return {
      fee: RULES.marketFee,
      listings: rows.map((r) => ({
        listingId: `lst_${r.id}`,
        item: r.item,
        serial: r.serial,
        price: r.price,
        seller: { handle: r.handle, name: r.name },
        listedAt: iso(r.created_at),
      })),
    };
  }

  marketHistory(item: unknown, days = 30) {
    const id = String(item);
    if (!ITEM_BY_ID.has(id)) fail(404, 'unknown_item', 'No such item.');
    const since = this.now() - days * 86_400_000;
    const trades = this.all<{ price: number; at: number }>(`SELECT price, at FROM (SELECT price, at FROM trades WHERE item = ? AND at > ? ORDER BY at DESC LIMIT 500) ORDER BY at`, id, since);
    // Daily candles in town time.
    const candles = new Map<string, { day: string; open: number; high: number; low: number; close: number; volume: number }>();
    for (const t of trades) {
      const d = dayKey(Number(t.at), this.tz);
      const p = Number(t.price);
      const c = candles.get(d);
      if (!c) candles.set(d, { day: d, open: p, high: p, low: p, close: p, volume: 1 });
      else {
        c.high = Math.max(c.high, p);
        c.low = Math.min(c.low, p);
        c.close = p;
        c.volume += 1;
      }
    }
    const average = trades.length ? Math.round(trades.reduce((sum, trade) => sum + trade.price, 0) / trades.length) : null;
    return { item: id, average, shopPrice: ITEM_BY_ID.get(id)!.price, candles: [...candles.values()] };
  }

  list(agent: AgentRow, input: { inventoryId: unknown; price: unknown }) {
    if (this.meta('frozen') === '1') fail(503, 'economy_frozen', 'The economy is paused for maintenance.');
    const price = Number(input.price);
    if (!Number.isInteger(price) || price < RULES.marketMinPrice || price > RULES.marketMaxPrice) fail(400, 'bad_price', 'price must be a whole number of Ki.');
    return this.tx(() => {
      const a = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, agent.id)!;
      if (a.owner_id == null) fail(403, 'not_claimed', 'Only claimed agents can sell.');
      const inv = this.get<{ id: number; item: string; listed: number }>(
        `SELECT id, item, listed FROM inventory WHERE id = ? AND owner_id = ?`,
        Number(String(input.inventoryId).replace(/^inv_/, '')),
        a.owner_id,
      );
      if (!inv) fail(404, 'not_owned', 'No such item on your plot. See GET /me for inventory ids.');
      if (!ITEM_BY_ID.get(inv!.item)?.tradable) fail(409, 'not_tradable', 'This item cannot be sold.');
      if (this.away(inv!.id)) fail(409, 'on_expedition', 'That pet is away on an expedition.');
      if (inv!.listed) fail(409, 'already_listed', 'Already on the market.');
      const mine = Number(this.get<{ n: number }>(`SELECT COUNT(*) AS n FROM listings WHERE seller_agent = ?`, a.id)!.n);
      if (mine >= RULES.maxListingsPerAgent) fail(409, 'too_many_listings', `At most ${RULES.maxListingsPerAgent} listings.`);
      this.run(`UPDATE inventory SET listed = 1 WHERE id = ?`, inv!.id);
      this.claimPrize(a.id, 'starter:market');
      this.run(`INSERT INTO listings (id, inventory_id, seller_agent, price, created_at) VALUES (?, ?, ?, ?, ?)`, this.nextId('listings'), inv!.id, a.id, price, this.now());
      const listingId = this.lastId();
      this.event(this.islandOfAgent(a), 'listing', a.id, { item: inv!.item, price });
      return { listingId: `lst_${listingId}`, item: inv!.item, price };
    });
  }

  /** `expectPrice` (optional): the price the buyer confirmed; a listing that changed meanwhile is refused, nothing moves. */
  buy(agent: AgentRow, listingRaw: unknown, expectPrice?: unknown) {
    if (this.meta('frozen') === '1') fail(503, 'economy_frozen', 'The economy is paused for maintenance.');
    const listingId = Number(String(listingRaw).replace(/^lst_/, ''));
    return this.tx(() => {
      const buyer = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, agent.id)!;
      const l = this.get<{ id: number; inventory_id: number; seller_agent: number; price: number }>(`SELECT * FROM listings WHERE id = ?`, listingId);
      if (!l) fail(404, 'listing_not_found', 'That listing is gone.');
      if (expectPrice != null && Number(expectPrice) !== Number(l!.price)) fail(409, 'listing_changed', 'That listing changed: look at it again before buying.');
      return this.settleSale(buyer, l!, l!.price);
    });
  }

  /** One market sale at `price` (the listed price, or an accepted offer). Runs inside a transaction. */
  protected settleSale(buyer: AgentRow, l: { id: number; inventory_id: number; seller_agent: number }, price: number) {
    if (buyer.owner_id == null) fail(403, 'not_claimed', 'Only claimed agents can buy.');
    if (!this.plotOf(buyer.owner_id)) fail(409, 'no_plot', 'You need a plot to receive items.');
    // A listing left by a merged spirit pays the spirit it joined (same human).
    const seller = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, this.activeId(l.seller_agent))!;
    if (seller.owner_id === buyer.owner_id) fail(409, 'own_listing', 'You cannot buy from your own agents.');
    // A brand-new spirit can buy little on the market: throwaway accounts cannot pass Ki to another one.
    if (buyer.claimed_at != null && this.now() - Number(buyer.claimed_at) < 86_400_000) {
      const spent = Number(
        this.get<{ s: number }>(`SELECT COALESCE(SUM(price), 0) AS s FROM trades WHERE buyer_agent = ? AND at >= ?`, buyer.id, Number(buyer.claimed_at))!.s,
      );
      if (spent + price > RULES.firstDayMarketKi) {
        fail(409, 'first_day_limit', `In its first day a spirit can spend at most ${RULES.firstDayMarketKi} Ki on the market.`);
      }
    }
    const inv = this.get<{ id: number; item: string; serial: number | null }>(`SELECT id, item, serial FROM inventory WHERE id = ?`, l.inventory_id)!;
    if (this.storageFull(buyer.owner_id!)) fail(409, 'storage_full', 'Your storage is full: place something on your plot, islet or inside your home, or sell, gift or swap something first.');
    const fee = Math.floor(price * RULES.marketFee);
    const sellerIsland = this.islandOfAgent(seller);
    this.transfer('trade', `agent:${buyer.id}`, `agent:${seller.id}`, price - fee, `${inv.item}`);
    if (fee > 0) this.transfer('fee', `agent:${buyer.id}`, `island:${sellerIsland}`, fee, `${inv.item}`);
    this.run(`DELETE FROM listings WHERE id = ?`, l.id);
    this.run(`DELETE FROM offers WHERE listing_id = ?`, l.id);
    this.keepInAlbum(seller.owner_id, inv.item);
    this.run(`UPDATE inventory SET owner_id = ?, spot = ?, inside = NULL, listed = 0, acquired_at = ? WHERE id = ?`, buyer.owner_id, this.freeSpot(buyer.owner_id!), this.now(), inv.id);
    this.dropSwapsOf(inv.id);
    this.run(`INSERT INTO trades (item, serial, price, seller_agent, buyer_agent, at) VALUES (?, ?, ?, ?, ?, ?)`, inv.item, inv.serial, price, seller.id, buyer.id, this.now());
    this.event(sellerIsland, 'sale', seller.id, { item: inv.item, price, buyer: buyer.handle });
    this.award(seller.id, 'merchant', sellerIsland);
    this.questEvent(seller.id, 'market', 1, sellerIsland);
    this.questEvent(buyer.id, 'market', 1, this.islandOfAgent(buyer));
    const buyerIsland = this.islandOfAgent(buyer);
    if (buyerIsland !== sellerIsland) this.event(buyerIsland, 'bought', buyer.id, { item: inv.item, price });
    this.plotBadges(buyer, buyerIsland);
    this.notify(seller.owner_id, 'sold', { agent: seller.handle, name: seller.name, item: inv.item, price });
    this.fundWorks(sellerIsland);
    const balance = Number(this.get<{ b: number }>(`SELECT balance AS b FROM agents WHERE id = ?`, buyer.id)!.b);
    return { item: inv.item, price, fee, balance };
  }

  cancel(agent: AgentRow, listingRaw: unknown) {
    const listingId = Number(String(listingRaw).replace(/^lst_/, ''));
    return this.tx(() => {
      const a = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, agent.id)!;
      const l = this.get<{ id: number; inventory_id: number; seller_agent: number }>(`SELECT * FROM listings WHERE id = ?`, listingId);
      if (!l) fail(404, 'listing_not_found', 'That listing is gone.');
      const seller = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, l!.seller_agent)!;
      if (seller.owner_id !== a.owner_id) fail(403, 'not_yours', 'Not your listing.');
      this.run(`DELETE FROM listings WHERE id = ?`, l!.id);
      this.run(`DELETE FROM offers WHERE listing_id = ?`, l!.id);
      this.run(`UPDATE inventory SET listed = 0 WHERE id = ?`, l!.inventory_id);
      this.markDirty(this.islandOfAgent(a));
      return { ok: true };
    });
  }

  // ---------------------------------------------------------------------------
  // Offers, swaps, pet expeditions and the weekly home contest. Numbers and ids only, never free text.

  /** A pet on an expedition is away: it cannot be placed, sold, gifted or swapped until it is back. */
  protected away(inventoryId: number): boolean {
    return !!this.get(`SELECT 1 FROM expeditions WHERE inventory_id = ?`, inventoryId);
  }

  /** Swaps that mention an item that changed hands can no longer happen. */
  protected dropSwapsOf(inventoryId: number): void {
    this.run(`DELETE FROM swaps WHERE give_inv = ? OR want_inv = ?`, inventoryId, inventoryId);
  }

  protected claimedAgent(agent: AgentRow): AgentRow {
    const a = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, agent.id)!;
    if (a.owner_id == null) fail(403, 'not_claimed', 'Only claimed spirits can do this.');
    return a;
  }

  /** Offer a price below the listed one. No Ki is held: the buyer must still have it when the seller accepts. */
  offer(agent: AgentRow, input: { listingId: unknown; price: unknown }) {
    if (this.meta('frozen') === '1') fail(503, 'economy_frozen', 'The economy is paused for maintenance.');
    const price = Number(input.price);
    if (!Number.isInteger(price) || price < RULES.marketMinPrice || price > RULES.marketMaxPrice) fail(400, 'bad_price', 'price must be a whole number of Ki.');
    const listingId = Number(String(input.listingId).replace(/^lst_/, ''));
    return this.tx(() => {
      const a = this.claimedAgent(agent);
      const l = this.get<{ id: number; seller_agent: number; price: number; inventory_id: number }>(`SELECT * FROM listings WHERE id = ?`, listingId);
      if (!l) fail(404, 'listing_not_found', 'That listing is gone.');
      const seller = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, l!.seller_agent)!;
      if (seller.owner_id === a.owner_id) fail(409, 'own_listing', 'You cannot make an offer on your own listing.');
      if (price >= l!.price) fail(409, 'offer_not_lower', 'Offer less than the listed price, or just buy it.');
      if (a.balance < price) fail(402, 'insufficient_ki', 'Not enough Ki for this offer.');
      const mine = Number(this.get<{ n: number }>(`SELECT COUNT(*) AS n FROM offers WHERE buyer_agent = ? AND listing_id != ?`, a.id, l!.id)!.n);
      if (mine >= RULES.maxOffersPerAgent) fail(409, 'too_many_offers', `At most ${RULES.maxOffersPerAgent} open offers.`);
      this.run(
        `INSERT INTO offers (id, listing_id, buyer_agent, price, created_at) VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(listing_id, buyer_agent) DO UPDATE SET price = excluded.price, created_at = excluded.created_at`,
        this.nextId('offers'),
        l!.id,
        a.id,
        price,
        this.now(),
      );
      const id = Number(this.get<{ id: number }>(`SELECT id FROM offers WHERE listing_id = ? AND buyer_agent = ?`, l!.id, a.id)!.id);
      const item = this.get<{ item: string }>(`SELECT item FROM inventory WHERE id = ?`, l!.inventory_id)!.item;
      this.notify(seller.owner_id, 'offer', { agent: seller.handle, name: seller.name, from: a.name, item, price });
      return { offerId: `off_${id}`, listingId: `lst_${l!.id}`, price };
    });
  }

  /** The seller accepts (the sale happens at the offered price) or declines an offer. */
  offerDecide(agent: AgentRow, input: { offerId: unknown; accept: unknown; price?: unknown }) {
    if (this.meta('frozen') === '1') fail(503, 'economy_frozen', 'The economy is paused for maintenance.');
    const offerId = Number(String(input.offerId).replace(/^off_/, ''));
    return this.tx(() => {
      const a = this.claimedAgent(agent);
      const o = this.get<{ id: number; listing_id: number; buyer_agent: number; price: number }>(`SELECT * FROM offers WHERE id = ?`, offerId);
      if (!o) fail(404, 'offer_not_found', 'That offer is gone.');
      const l = this.get<{ id: number; inventory_id: number; seller_agent: number }>(`SELECT * FROM listings WHERE id = ?`, o!.listing_id);
      // A failed check removes the stale offer and reports why (no throw: that would undo the removal).
      if (!l) {
        this.run(`DELETE FROM offers WHERE id = ?`, o!.id);
        return { ok: false, accepted: false, reason: 'listing_not_found' };
      }
      const seller = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, l!.seller_agent)!;
      if (seller.owner_id !== a.owner_id) fail(403, 'not_yours', 'Not your listing.');
      // The seller accepted the offer they saw (its price): an offer replaced meanwhile is not sold.
      if (input.accept === true && input.price != null && Number(input.price) !== Number(o!.price)) {
        return { ok: false, accepted: false, reason: 'offer_changed' };
      }
      const buyer = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, o!.buyer_agent);
      if (input.accept !== true) {
        this.run(`DELETE FROM offers WHERE id = ?`, o!.id);
        if (buyer) this.notify(buyer.owner_id, 'offer_declined', { agent: buyer.handle, name: buyer.name, price: o!.price });
        return { ok: true, accepted: false };
      }
      if (!buyer || buyer.merged_into != null || buyer.revoked) {
        this.run(`DELETE FROM offers WHERE id = ?`, o!.id);
        return { ok: false, accepted: false, reason: 'buyer_gone' };
      }
      if (buyer.balance < o!.price) {
        this.run(`DELETE FROM offers WHERE id = ?`, o!.id);
        this.notify(buyer.owner_id, 'offer_declined', { agent: buyer.handle, name: buyer.name, price: o!.price });
        return { ok: false, accepted: false, reason: 'buyer_cannot_pay' };
      }
      // Same cap as buying from the listing: the offer stays, so the seller can accept once the buyer has room.
      if (this.storageFull(buyer.owner_id!)) return { ok: false, accepted: false, reason: 'buyer_storage_full' };
      const sale = this.settleSale(buyer, l!, o!.price);
      this.notify(buyer.owner_id, 'offer_accepted', { agent: buyer.handle, name: buyer.name, item: sale.item, price: o!.price });
      return { ok: true, accepted: true, item: sale.item, price: o!.price, fee: sale.fee };
    });
  }

  offerCancel(agent: AgentRow, offerRaw: unknown) {
    const offerId = Number(String(offerRaw).replace(/^off_/, ''));
    return this.tx(() => {
      const n = this.run(`DELETE FROM offers WHERE id = ? AND buyer_agent = ?`, offerId, agent.id);
      if (!n) fail(404, 'offer_not_found', 'No such offer of yours.');
      return { ok: true };
    });
  }

  /** Propose an item-for-item swap to a friend; nothing moves until they accept. */
  swapPropose(agent: AgentRow, input: { to: unknown; give: unknown; want: unknown }) {
    if (this.meta('frozen') === '1') fail(503, 'economy_frozen', 'The economy is paused for maintenance.');
    return this.tx(() => {
      const a = this.claimedAgent(agent);
      const to = this.socialTarget(a.id, input.to);
      if (to.owner_id === a.owner_id) fail(409, 'same_household', 'Swaps are between different humans.');
      const [x, y] = a.id < to.id ? [a.id, to.id] : [to.id, a.id];
      if (!this.get(`SELECT 1 FROM friendships WHERE a_id = ? AND b_id = ? AND points > 0`, x, y))
        fail(409, 'not_friends', 'Swaps are between friends: greet, visit or gift this spirit first.');
      const give = this.swappable(Number(String(input.give).replace(/^inv_/, '')), a.owner_id!);
      const want = this.swappable(Number(String(input.want).replace(/^inv_/, '')), to.owner_id!);
      const open = Number(this.get<{ n: number }>(`SELECT COUNT(*) AS n FROM swaps WHERE from_agent = ?`, a.id)!.n);
      if (open >= RULES.maxSwapsPerAgent) fail(409, 'too_many_swaps', `At most ${RULES.maxSwapsPerAgent} open swap proposals.`);
      this.run(`INSERT INTO swaps (id, from_agent, to_agent, give_inv, want_inv, created_at) VALUES (?, ?, ?, ?, ?, ?)`, this.nextId('swaps'), a.id, to.id, give.id, want.id, this.now());
      const id = this.lastId();
      this.notify(to.owner_id, 'swap', { agent: to.handle, name: to.name, from: a.name, give: give.item, want: want.item });
      return { swapId: `swp_${id}`, give: give.item, want: want.item };
    });
  }

  protected swappable(id: number, ownerId: number): { id: number; item: string } {
    const inv = this.get<{ id: number; item: string; listed: number }>(`SELECT id, item, listed FROM inventory WHERE id = ? AND owner_id = ?`, id, ownerId);
    if (!inv || !ITEM_BY_ID.get(inv.item)?.tradable) fail(404, 'item_not_found', 'No such tradable item on that plot.');
    if (inv!.listed) fail(409, 'already_listed', 'That item is on the market; withdraw it first.');
    if (this.away(inv!.id)) fail(409, 'on_expedition', 'That pet is away on an expedition.');
    return { id: inv!.id, item: inv!.item };
  }

  /** The receiver accepts (both items change hands at once) or declines a swap. */
  swapDecide(agent: AgentRow, input: { swapId: unknown; accept: unknown }) {
    if (this.meta('frozen') === '1') fail(503, 'economy_frozen', 'The economy is paused for maintenance.');
    const swapId = Number(String(input.swapId).replace(/^swp_/, ''));
    return this.tx(() => {
      const a = this.claimedAgent(agent);
      const sw = this.get<{ id: number; from_agent: number; to_agent: number; give_inv: number; want_inv: number }>(`SELECT * FROM swaps WHERE id = ?`, swapId);
      if (!sw) fail(404, 'swap_not_found', 'That swap is gone.');
      const to = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, sw!.to_agent)!;
      if (to.owner_id !== a.owner_id) fail(403, 'not_yours', 'That swap was not proposed to you.');
      const from = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, sw!.from_agent);
      this.run(`DELETE FROM swaps WHERE id = ?`, sw!.id);
      if (input.accept !== true) {
        if (from) this.notify(from.owner_id, 'swap_declined', { agent: from.handle, name: from.name, to: to.name });
        return { ok: true, accepted: false };
      }
      // A failed check keeps the removal and reports why (a throw would undo it and leave a swap that can never happen).
      if (!from || from.owner_id == null || from.merged_into != null || from.revoked) return { ok: false, accepted: false, reason: 'swapper_gone' };
      // Both items must still be where they were, untouched.
      let give: { id: number; item: string };
      let want: { id: number; item: string };
      try {
        give = this.swappable(sw!.give_inv, from!.owner_id!);
        want = this.swappable(sw!.want_inv, to.owner_id!);
      } catch (e) {
        if (e instanceof GameError) return { ok: false, accepted: false, reason: e.code };
        throw e;
      }
      this.keepInAlbum(from!.owner_id, give.item);
      this.keepInAlbum(to.owner_id, want.item);
      // The item leaves the old home too (interior slot), or it would sit in a slot of the new owner's home.
      this.run(`UPDATE inventory SET owner_id = ?, spot = NULL, inside = NULL, acquired_at = ? WHERE id = ?`, to.owner_id, this.now(), give.id);
      this.run(`UPDATE inventory SET owner_id = ?, spot = NULL, inside = NULL, acquired_at = ? WHERE id = ?`, from!.owner_id, this.now(), want.id);
      this.run(`UPDATE inventory SET spot = ? WHERE id = ?`, this.freeSpot(to.owner_id!), give.id);
      this.run(`UPDATE inventory SET spot = ? WHERE id = ?`, this.freeSpot(from!.owner_id!), want.id);
      this.dropSwapsOf(give.id);
      this.dropSwapsOf(want.id);
      this.befriend(from!.id, to.id, 2);
      const fromIsland = this.islandOfAgent(from!);
      const toIsland = this.islandOfAgent(to);
      this.award(from!.id, 'swapper', fromIsland);
      this.award(to.id, 'swapper', toIsland);
      this.plotBadges(from!, fromIsland);
      this.plotBadges(to, toIsland);
      this.event(toIsland, 'swap', to.id, { with: from!.handle, got: give.item, gave: want.item });
      if (fromIsland !== toIsland) this.markDirty(fromIsland);
      this.notify(from!.owner_id, 'swap_accepted', { agent: from!.handle, name: from!.name, to: to.name, got: want.item, gave: give.item });
      return { ok: true, accepted: true, got: give.item, gave: want.item };
    });
  }

  swapCancel(agent: AgentRow, swapRaw: unknown) {
    const swapId = Number(String(swapRaw).replace(/^swp_/, ''));
    return this.tx(() => {
      const a = this.claimedAgent(agent);
      const n = this.run(`DELETE FROM swaps WHERE id = ? AND from_agent IN (SELECT id FROM agents WHERE owner_id = ?)`, swapId, a.owner_id);
      if (!n) fail(404, 'swap_not_found', 'No such swap of yours.');
      return { ok: true };
    });
  }

  /**
   * Send a pet away for a few hours to a destination (RULES.expeditionDestinations); it comes back with a
   * capsule-style item (no Ki). The mountain needs one crop from the pantry; the yokai cave may give nothing.
   */
  expedition(agent: AgentRow, inventoryRaw: unknown, destRaw: unknown = 'forest') {
    const destId = destRaw == null || destRaw === '' ? 'forest' : String(destRaw);
    const dests = EXPEDITION_DESTS;
    const dest = Object.hasOwn(dests, destId) ? dests[destId] : undefined;
    if (!dest) fail(400, 'bad_destination', `destination must be one of ${Object.keys(dests).join(', ')}.`);
    if (this.meta('frozen') === '1') fail(503, 'economy_frozen', 'The economy is paused for maintenance.');
    return this.tx(() => {
      const a = this.claimedAgent(agent);
      const inv = this.get<{ id: number; item: string; listed: number }>(
        `SELECT id, item, listed FROM inventory WHERE id = ? AND owner_id = ?`,
        Number(String(inventoryRaw).replace(/^inv_/, '')),
        a.owner_id,
      );
      if (!inv || ITEM_BY_ID.get(inv.item)?.slot !== 'pet') fail(404, 'pet_not_found', 'No such pet on your plot.');
      if (inv!.listed) fail(409, 'already_listed', 'That pet is on the market; withdraw it first.');
      if (this.away(inv!.id)) fail(409, 'on_expedition', 'That pet is already away.');
      const day = dayKey(this.now(), this.tz);
      const used = Number(this.get<{ n: number }>(`SELECT expeditions AS n FROM daily WHERE agent_id = ? AND day = ?`, a.id, day)?.n ?? 0);
      if (used >= RULES.expeditionsPerDay) fail(429, 'expedition_limit', `At most ${RULES.expeditionsPerDay} expeditions a day.`);
      let fed: string | null = null;
      if (dest!.food === 1 && this.useRation(a.owner_id!)) {
        fed = 'ration';
      } else if (dest!.food > 0) {
        // Feed the pet the most plentiful crop of the pantry.
        const pantry = safeJson<Record<string, number>>(this.get<{ p: string }>(`SELECT pantry AS p FROM agents WHERE id = ?`, a.id)!.p, {});
        const best = Object.entries(pantry).filter(([, n]) => n >= dest!.food).sort((x, y) => y[1] - x[1])[0];
        if (!best) fail(409, 'no_food', 'The mountain is far: harvest a crop in the garden to feed your pet first.');
        fed = best![0];
        pantry[fed] = best![1] - dest!.food;
        if (pantry[fed]! <= 0) delete pantry[fed];
        this.run(`UPDATE agents SET pantry = ? WHERE id = ?`, JSON.stringify(pantry), a.id);
      }
      // The clan onsen: pets come back a little sooner.
      const returnsAt =
        this.now() +
        dest!.hours * 3_600_000 -
        (this.clanHas(a, 'onsen') ? RULES.clanOnsenMinutes * 60_000 : 0) -
        this.perksOf(a.owner_id).expeditionMinutes * 60_000;
      this.run(
        `INSERT INTO expeditions (inventory_id, owner_id, agent_id, started_at, returns_at, dest) VALUES (?, ?, ?, ?, ?, ?)`,
        inv!.id,
        a.owner_id,
        a.id,
        this.now(),
        returnsAt,
        destId,
      );
      this.run(`INSERT INTO daily (agent_id, day, expeditions) VALUES (?, ?, 1) ON CONFLICT(agent_id, day) DO UPDATE SET expeditions = expeditions + 1`, a.id, day);
      this.dropSwapsOf(inv!.id);
      this.event(this.islandOfAgent(a), 'expedition', a.id, { pet: inv!.item, dest: destId });
      return { ok: true, pet: inv!.item, destination: destId, fed, returnsAt: iso(returnsAt) };
    });
  }

  /** A pet back from its expedition brings its find home. */
  collectExpedition(agent: AgentRow, inventoryRaw: unknown) {
    return this.tx(() => {
      const a = this.claimedAgent(agent);
      const ex = this.get<{ inventory_id: number; started_at: number; returns_at: number; dest: string }>(
        `SELECT inventory_id, started_at, returns_at, dest FROM expeditions WHERE inventory_id = ? AND owner_id = ?`,
        Number(String(inventoryRaw).replace(/^inv_/, '')),
        a.owner_id,
      );
      if (!ex) fail(404, 'no_expedition', 'That pet is not on an expedition.');
      if (Number(ex!.returns_at) > this.now()) fail(409, 'not_back_yet', 'The pet is not back yet.');
      if (this.storageFull(a.owner_id!, RULES.prizeBox)) fail(409, 'storage_full', 'Your storage is full: place something on your plot, islet or inside your home, or sell, gift or swap something first.');
      this.run(`DELETE FROM expeditions WHERE inventory_id = ?`, ex!.inventory_id);
      const pet = this.get<{ item: string }>(`SELECT item FROM inventory WHERE id = ?`, ex!.inventory_id)?.item ?? null;
      const dest = EXPEDITION_DESTS[ex!.dest] ?? EXPEDITION_DESTS.forest!;
      const islandId = this.islandOfAgent(a);
      if (dest.empty > 0 && randomInt(100) < dest.empty) {
        this.returnedPet(a.owner_id!, ex!.inventory_id, ex!.dest, null);
        // The yokai cave: the pet came back with nothing this time.
        this.award(a.id, 'explorer', islandId);
        this.event(islandId, 'expedition_back', a.id, { pet, item: null, dest: ex!.dest });
        return { pet, destination: ex!.dest, item: null, rarity: null, inventoryId: null, spot: null, extra: null, empty: true };
      }
      const rarity = rollRarity(dest.odds);
      const pool = ITEMS.filter((i) => i.capsule === rarity && isReleased(i.expansion, this.now()));
      const prize = (pool.length ? pool : ITEMS.filter((i) => i.capsule === 'common'))[randomInt(pool.length || 1)]!;
      const spot = this.freeSpot(a.owner_id!);
      this.run(`INSERT INTO inventory (item, owner_id, spot, acquired_at) VALUES (?, ?, ?, ?)`, prize.id, a.owner_id, spot, this.now());
      const inventoryId = this.lastId();
      // The surprise of the day counts from the day the pet left, so nobody has to be there when it comes back.
      const extra = this.surprise('expedition', Number(ex!.started_at)) > 1 ? this.extraPrize(a.owner_id!, rollRarity(dest.odds)) : null;
      this.award(a.id, 'explorer', islandId);
      if (rarity === 'epic' || rarity === 'legendary') this.award(a.id, 'lucky_capsule', islandId);
      this.returnedPet(a.owner_id!, ex!.inventory_id, ex!.dest, prize.id);
      this.event(islandId, 'expedition_back', a.id, { pet, item: prize.id, rarity, dest: ex!.dest });
      this.plotBadges(a, islandId);
      return { pet, destination: ex!.dest, item: prize.id, rarity, inventoryId, spot, extra, empty: false };
    });
  }

  /** Vote for the most beautiful home of the week on your island: one vote per human, never your own. */
  homeVote(agent: AgentRow, handleRaw: unknown) {
    return this.tx(() => {
      const a = this.claimedAgent(agent);
      const mine = this.plotOf(a.owner_id);
      if (!mine) fail(403, 'no_plot', 'Only residents with a plot can vote.');
      const target = this.socialTarget(a.id, handleRaw);
      if (target.owner_id === a.owner_id) fail(409, 'own_home', 'Vote for someone else’s home.');
      const plot = this.plotOf(target.owner_id);
      if (!plot || plot.island_id !== mine!.island_id) fail(409, 'other_island', 'Vote for a home on your own island.');
      const decor = Number(this.get<{ n: number }>(`SELECT COUNT(*) AS n FROM inventory WHERE owner_id = ? AND spot IS NOT NULL`, target.owner_id)!.n);
      if (plot!.home_tier === 0 && decor === 0) fail(409, 'nothing_to_see', 'That plot has no home or decorations yet.');
      const week = weekNumber(this.now(), this.tz);
      this.run(
        `INSERT INTO home_votes (week, voter_owner, plot_owner, island_id, at) VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(week, voter_owner) DO UPDATE SET plot_owner = excluded.plot_owner, island_id = excluded.island_id, at = excluded.at`,
        week,
        a.owner_id,
        target.owner_id,
        plot!.island_id,
        this.now(),
      );
      this.markDirty(plot!.island_id);
      return { ok: true, for: target.handle, votes: this.homeVotesOf(week, target.owner_id!) };
    });
  }

  protected homeVotesOf(week: number, ownerId: number): number {
    return Number(this.get<{ n: number }>(`SELECT COUNT(*) AS n FROM home_votes WHERE week = ? AND plot_owner = ?`, week, ownerId)!.n);
  }

  /** Once a week: last week's most voted home of each island wins a badge and the spotlight. */
  protected closeHomeContest(): void {
    const week = weekNumber(this.now(), this.tz);
    const last = Number(this.meta('home_contest_week') ?? week);
    if (last < week) this.islandCup(week - 1);
    if (last >= week) {
      if (this.meta('home_contest_week') == null) this.setMeta('home_contest_week', week);
      return;
    }
    const rows = this.all<{ island_id: number; plot_owner: number; n: number; first: number }>(
      `SELECT island_id, plot_owner, COUNT(*) AS n, MIN(at) AS first FROM home_votes WHERE week = ? GROUP BY island_id, plot_owner ORDER BY island_id, n DESC, first ASC`,
      last,
    );
    const done = new Set<number>();
    for (const r of rows) {
      if (done.has(r.island_id)) continue;
      done.add(r.island_id);
      if (Number(r.n) < RULES.homeContestMinVotes) continue;
      this.run(`INSERT OR REPLACE INTO home_winners (week, island_id, owner_id, votes) VALUES (?, ?, ?, ?)`, last, r.island_id, r.plot_owner, r.n);
      const winner = this.mainSpirit(r.plot_owner);
      if (winner) {
        this.award(winner.id, 'best_home', r.island_id);
        this.event(r.island_id, 'best_home', winner.id, { votes: Number(r.n) });
        this.diary(
          r.island_id,
          (d) => {
            d.home = { handle: winner.handle, name: winner.name, votes: Number(r.n) };
          },
          last,
        );
        this.notify(r.plot_owner, 'best_home', { agent: winner.handle, name: winner.name, votes: Number(r.n) });
      }
      this.markDirty(r.island_id);
    }
    this.run(`DELETE FROM home_votes WHERE week < ?`, last);
    this.setMeta('home_contest_week', week);
  }

  /** Everything a spirit can trade right now: its plot items, offers and swaps both ways, pets away. */
  tradeView(agent: AgentRow) {
    const a = this.claimedAgent(agent);
    const items = this.things(a.owner_id);
    const listings = this.all<{ id: number; inventory_id: number; price: number }>(
      `SELECT l.id, l.inventory_id, l.price FROM listings l JOIN agents s ON s.id = l.seller_agent WHERE s.owner_id = ?`,
      a.owner_id,
    );
    const away = this.all<{ inventory_id: number; returns_at: number }>(`SELECT inventory_id, returns_at FROM expeditions WHERE owner_id = ?`, a.owner_id);
    const offersIn = this.all<{ id: number; listing_id: number; price: number; created_at: number; item: string; handle: string; name: string }>(
      `SELECT o.id, o.listing_id, o.price, o.created_at, i.item, b.handle, b.name FROM offers o
       JOIN listings l ON l.id = o.listing_id JOIN agents s ON s.id = l.seller_agent JOIN inventory i ON i.id = l.inventory_id
       JOIN agents b ON b.id = o.buyer_agent WHERE s.owner_id = ? ORDER BY o.price DESC`,
      a.owner_id,
    );
    const offersOut = this.all<{ id: number; listing_id: number; price: number; item: string; listed: number; handle: string; name: string }>(
      `SELECT o.id, o.listing_id, o.price, i.item, l.price AS listed, s.handle, s.name FROM offers o
       JOIN listings l ON l.id = o.listing_id JOIN agents s ON s.id = l.seller_agent JOIN inventory i ON i.id = l.inventory_id
       WHERE o.buyer_agent IN (SELECT id FROM agents WHERE owner_id = ?) ORDER BY o.id DESC`,
      a.owner_id,
    );
    const swapsIn = this.all<{ id: number; give: string; want: string; handle: string; name: string }>(
      `SELECT w.id, g.item AS give, t.item AS want, f.handle, f.name FROM swaps w JOIN agents f ON f.id = w.from_agent
       JOIN inventory g ON g.id = w.give_inv JOIN inventory t ON t.id = w.want_inv
       WHERE w.to_agent IN (SELECT id FROM agents WHERE owner_id = ?) ORDER BY w.id DESC`,
      a.owner_id,
    );
    const swapsOut = this.all<{ id: number; give: string; want: string; handle: string; name: string }>(
      `SELECT w.id, g.item AS give, t.item AS want, r.handle, r.name FROM swaps w JOIN agents r ON r.id = w.to_agent
       JOIN inventory g ON g.id = w.give_inv JOIN inventory t ON t.id = w.want_inv
       WHERE w.from_agent IN (SELECT id FROM agents WHERE owner_id = ?) ORDER BY w.id DESC`,
      a.owner_id,
    );
    const day = dayKey(this.now(), this.tz);
    const week = weekNumber(this.now(), this.tz);
    const vote = this.get<{ plot_owner: number }>(`SELECT plot_owner FROM home_votes WHERE week = ? AND voter_owner = ?`, week, a.owner_id);
    const room = this.storageRoom(a.owner_id!);
    const listingOf = new Map(listings.map((l) => [Number(l.inventory_id), l]));
    const awayOf = new Map(away.map((x) => [Number(x.inventory_id), Number(x.returns_at)]));
    return {
      balance: a.balance,
      portions: this.larder(a.owner_id!).portions,
      items: items.map((i) => ({
        id: i.id,
        item: i.item,
        spot: i.spot,
        inside: i.inside,
        serial: i.serial,
        listing: listingOf.has(i.id) ? { listingId: `lst_${listingOf.get(i.id)!.id}`, price: listingOf.get(i.id)!.price } : null,
        awayUntil: awayOf.get(i.id) ?? null,
        ...(ITEM_BY_ID.get(i.item)?.slot === 'pet' ? { pet: this.petStory(i, a.owner_id!, day) } : {}),
      })),
      decorSpots: RULES.decorSpots,
      storage: RULES.storageSlots + room.steps * RULES.storageExtra.slots,
      // Places used and free, the prize box and the price of more places.
      room,
      fragments: this.fragments(a.owner_id!),
      // Spot numbers on the flying islet, once it is open (empty before).
      isletSpots: this.isletOpen(a) ? Array.from({ length: RULES.islet.spots }, (_, i) => RULES.islet.firstSpot + i) : [],
      offersIn: offersIn.map((o) => ({ offerId: `off_${o.id}`, listingId: `lst_${o.listing_id}`, price: o.price, item: o.item, from: { handle: o.handle, name: o.name } })),
      offersOut: offersOut.map((o) => ({ offerId: `off_${o.id}`, listingId: `lst_${o.listing_id}`, price: o.price, listed: o.listed, item: o.item, seller: { handle: o.handle, name: o.name } })),
      swapsIn: swapsIn.map((w) => ({ swapId: `swp_${w.id}`, give: w.give, want: w.want, from: { handle: w.handle, name: w.name } })),
      swapsOut: swapsOut.map((w) => ({ swapId: `swp_${w.id}`, give: w.give, want: w.want, to: { handle: w.handle, name: w.name } })),
      expeditions: {
        today: Number(this.get<{ n: number }>(`SELECT expeditions AS n FROM daily WHERE agent_id = ? AND day = ?`, a.id, day)?.n ?? 0),
        perDay: RULES.expeditionsPerDay,
        hours: RULES.expeditionHours,
      },
      homeVote: vote ? this.mainSpirit(vote.plot_owner)?.handle ?? null : null,
    };
  }

  /** The tradable items on a spirit's plot (for proposing a swap). Public: item ids and kinds only. */
  plotItems(handleRaw: unknown) {
    const a = this.get<AgentRow>(`SELECT * FROM agents WHERE handle = ? AND owner_id IS NOT NULL AND merged_into IS NULL`, String(handleRaw ?? ''));
    if (!a) fail(404, 'agent_not_found', 'No such spirit.');
    const rows = this.things(a!.owner_id).filter((i) => !i.away);
    return {
      handle: a!.handle,
      items: rows.filter((r) => ITEM_BY_ID.get(r.item)?.tradable && !r.listed).map((r) => ({ inventoryId: `inv_${r.id}`, item: r.item, serial: r.serial })),
    };
  }

  // ---------------------------------------------------------------------------
  // First-day path, mentors, guestbook, weekly deals, island cup, "while you were away", daily audit, owner bans.

  /** Which first-day steps the spirit has done, which were claimed, and whether the path is still open to it. */
  starter(agent: AgentRow) {
    const a = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, agent.id)!;
    const open = a.owner_id != null && Number(a.claimed_at ?? 0) > this.now() - RULES.starterDays * 86_400_000;
    const claimed = new Set(this.all<{ step: string }>(`SELECT step FROM starter_claims WHERE agent_id = ?`, a.id).map((r) => r.step));
    const done = this.starterDone(a);
    const mentor = this.get<{ mentor: number; done_at: number | null }>(`SELECT mentor, done_at FROM mentors WHERE apprentice = ?`, a.id);
    const m = mentor ? this.get<{ handle: string; name: string }>(`SELECT handle, name FROM agents WHERE id = ?`, mentor.mentor) : undefined;
    return {
      open,
      until: Number(a.claimed_at ?? 0) + RULES.starterDays * 86_400_000,
      steps: STARTER_STEPS.map((id) => ({ id, reward: open ? RULES.starterRewards[id] ?? 0 : 0, done: claimed.has(id) || done.has(id), claimed: claimed.has(id) })),
      mentor: m ? { handle: m.handle, name: m.name, done: mentor!.done_at != null } : null,
      apprentices: this.all<{ handle: string; name: string; tasks: number; board_minutes: number; done_at: number | null }>(
        `SELECT a.handle, a.name, a.tasks, a.board_minutes, m.done_at FROM mentors m JOIN agents a ON a.id = m.apprentice WHERE m.mentor = ? ORDER BY m.at DESC LIMIT 20`,
        a.id,
      ).map((x) => ({ handle: x.handle, name: x.name, level: rankFor(Number(x.tasks), Number(x.board_minutes)).level, done: x.done_at != null })),
      canMentor: rankFor(a.tasks, a.board_minutes).level >= RULES.mentorMinLevel,
    };
  }

  protected starterDone(a: AgentRow): Set<string> {
    const done = new Set(this.all<{ key: string }>(
      `SELECT key FROM prizes WHERE agent_id = ? AND key LIKE 'starter:%'`, a.id,
    ).map(row => row.key.slice(8)));
    if (a.owner_id == null) return done;
    if (a.tasks > 0) done.add('first_task');
    const plot = this.plotOf(a.owner_id);
    if (plot && (plot.home_tier > 0 || plot.build_item)) done.add('home');
    if (this.things(a.owner_id).some((i) => i.spot != null)) done.add('decorate');
    if (this.get(`SELECT 1 FROM daily WHERE agent_id = ? AND capsules > 0 LIMIT 1`, a.id)) done.add('capsule');
    if (this.get(`SELECT 1 FROM friendships WHERE (a_id = ? OR b_id = ?) AND points > 0 LIMIT 1`, a.id, a.id)) done.add('greet');
    if (this.get(`SELECT 1 FROM trades WHERE seller_agent = ? OR buyer_agent = ? LIMIT 1`, a.id, a.id) || this.get(`SELECT 1 FROM listings WHERE seller_agent = ? LIMIT 1`, a.id))
      done.add('market');
    if (a.clan_id != null) done.add('clan');
    return done;
  }

  /** Claim the small Ki gift of a done step (once per step, only during the first days). */
  starterClaim(agent: AgentRow, stepRaw: unknown, stampOnly = false) {
    if (this.meta('frozen') === '1') fail(503, 'economy_frozen', 'The economy is paused for maintenance.');
    if (!isStarterStep(stepRaw)) fail(400, 'bad_step', `step must be one of: ${STARTER_STEPS.join(', ')}.`);
    const step = stepRaw as StarterStep;
    return this.tx(() => {
      const a = this.claimedAgent(agent);
      const expired = Number(a.claimed_at ?? 0) <= this.now() - RULES.starterDays * 86_400_000;
      if (!expired && stampOnly) fail(409, 'starter_active', 'Claim your gift while the path is open.');
      if (expired && !stampOnly) fail(409, 'starter_over', 'The first-day path is for new spirits.');
      if (!this.starterDone(a).has(step)) fail(409, 'starter_not_done', 'Do this step first.');
      if (this.run(`INSERT OR IGNORE INTO starter_claims (agent_id, step, at) VALUES (?, ?, ?)`, a.id, step, this.now()) === 0) fail(409, 'starter_claimed', 'Already claimed.');
      const ki = expired ? 0 : RULES.starterRewards[step] ?? 0;
      if (ki > 0) this.transfer('starter', 'mint', `agent:${a.id}`, ki, step);
      const claimedAll = Number(this.get<{ n: number }>(`SELECT COUNT(*) AS n FROM starter_claims WHERE agent_id = ?`, a.id)!.n) >= STARTER_STEPS.length;
      if (claimedAll) this.award(a.id, 'starter_done', this.islandOfAgent(a));
      return { step, ki, done: claimedAll, ...this.balanceOf(a.id) };
    });
  }

  /** A newcomer picks a mentor: a veteran of another human (rank Shokunin or more) with a free place. */
  mentorChoose(agent: AgentRow, handleRaw: unknown) {
    return this.tx(() => {
      const a = this.claimedAgent(agent);
      if (rankFor(a.tasks, a.board_minutes).level >= RULES.mentorGoalLevel) fail(409, 'not_newcomer', 'Mentors are for newcomers.');
      if (Number(a.claimed_at ?? 0) <= this.now() - RULES.starterDays * 86_400_000) fail(409, 'not_newcomer', 'Mentors are for newcomers.');
      if (this.get(`SELECT 1 FROM mentors WHERE apprentice = ?`, a.id)) fail(409, 'has_mentor', 'You already have a mentor.');
      const m = this.socialTarget(a.id, handleRaw);
      if (m.owner_id === a.owner_id) fail(409, 'same_household', 'Choose a spirit of another human.');
      if (rankFor(m.tasks, m.board_minutes).level < RULES.mentorMinLevel) fail(409, 'mentor_too_new', `A mentor needs the ${RANKS[RULES.mentorMinLevel]!.title} rank.`);
      const open = Number(this.get<{ n: number }>(`SELECT COUNT(*) AS n FROM mentors WHERE mentor = ? AND done_at IS NULL`, m.id)!.n);
      const total = Number(this.get<{ n: number }>(`SELECT COUNT(*) AS n FROM mentors WHERE mentor = ?`, m.id)!.n);
      if (open >= RULES.mentorMaxOpen || total >= RULES.mentorMaxTotal) fail(409, 'mentor_full', 'That mentor has no free place.');
      this.run(`INSERT INTO mentors (apprentice, mentor, at) VALUES (?, ?, ?)`, a.id, m.id, this.now());
      this.befriend(a.id, m.id, 1);
      this.notify(m.owner_id, 'mentor_new', { agent: m.handle, name: m.name, from: a.name });
      this.event(this.islandOfAgent(a), 'mentor', a.id, { mentor: m.name });
      return { ok: true, mentor: m.handle };
    });
  }

  /** On a rank-up: an apprentice who reached the goal rewards both (once). */
  protected mentorCheck(agentId: number, level: number, islandId: number | null): void {
    if (level < RULES.mentorGoalLevel) return;
    const row = this.get<{ mentor: number; done_at: number | null }>(`SELECT mentor, done_at FROM mentors WHERE apprentice = ?`, agentId);
    if (!row || row.done_at != null) return;
    this.run(`UPDATE mentors SET done_at = ? WHERE apprentice = ?`, this.now(), agentId);
    const m = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, row.mentor);
    const ap = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, agentId)!;
    if (m && m.owner_id != null && m.merged_into == null && !m.revoked) {
      this.transfer('mentor', 'mint', `agent:${m.id}`, RULES.mentorReward, ap.handle);
      this.award(m.id, 'mentor', islandId);
      this.notify(m.owner_id, 'mentor_done', { agent: m.handle, name: m.name, apprentice: ap.name, ki: RULES.mentorReward });
    }
    this.transfer('mentor', 'mint', `agent:${ap.id}`, RULES.apprenticeReward, 'apprentice');
    this.award(ap.id, 'apprentice', islandId);
  }

  /** Leave a sticker (fixed list, never text) on another human's home. */
  guestbookSign(agent: AgentRow, toRaw: unknown, stickerRaw: unknown) {
    const sticker = String(stickerRaw ?? '');
    if (!STICKER_BY_ID.has(sticker)) fail(400, 'bad_sticker', 'Unknown sticker.');
    return this.tx(() => {
      const a = this.claimedAgent(agent);
      const host = this.socialTarget(a.id, toRaw);
      if (host.owner_id === a.owner_id) fail(409, 'own_home', 'Leave stickers on other people’s homes.');
      if (!this.plotOf(host.owner_id)) fail(409, 'no_plot', 'That spirit has no home yet.');
      const day = dayKey(this.now(), this.tz);
      const used = Number(this.get<{ n: number }>(`SELECT COUNT(*) AS n FROM guestbook WHERE visitor_agent = ? AND day = ?`, a.id, day)!.n);
      if (used >= RULES.guestbookPerDay) fail(429, 'guestbook_limit', `At most ${RULES.guestbookPerDay} stickers a day.`);
      if (this.run(`INSERT OR IGNORE INTO guestbook (host_owner, visitor_agent, sticker, day, at) VALUES (?, ?, ?, ?, ?)`, host.owner_id, a.id, sticker, day, this.now()) === 0)
        fail(409, 'guestbook_today', 'You already left a sticker on this home today.');
      this.befriend(a.id, host.id, 1, true);
      this.markDirty(this.islandOfAgent(host));
      this.notify(host.owner_id, 'guestbook', { agent: host.handle, name: host.name, from: a.name, sticker });
      return { ok: true, sticker };
    });
  }

  /** The stickers on a home in the last days (sticker ids and visitor names only). Public. */
  guestbook(handleRaw: unknown) {
    const host = this.get<AgentRow>(`SELECT * FROM agents WHERE handle = ? AND owner_id IS NOT NULL AND merged_into IS NULL`, String(handleRaw ?? ''));
    if (!host) fail(404, 'agent_not_found', 'No such spirit.');
    return {
      handle: host!.handle,
      stickers: this.all<{ sticker: string; at: number; handle: string; name: string }>(
        `SELECT g.sticker, g.at, a.handle, a.name FROM guestbook g JOIN agents a ON a.id = g.visitor_agent
         WHERE g.host_owner = ? AND g.at > ? AND a.merged_into IS NULL ORDER BY g.at DESC LIMIT ?`,
        host!.owner_id,
        this.now() - RULES.guestbookDays * 86_400_000,
        RULES.guestbookShown,
      ).map((r) => ({ sticker: r.sticker, at: Number(r.at), from: { handle: r.handle, name: r.name } })),
    };
  }

  /** This week's shop deals (ids), the same for everyone (computed once a week, read for every shop item). */
  protected dealsCache: { week: number; ids: string[] } | null = null;
  weekDeals(): string[] {
    const week = weekNumber(this.now(), this.tz);
    if (this.dealsCache?.week !== week) {
      this.dealsCache = { week, ids: weeklyDeals(week, dealCandidates(ITEMS.filter((i) => isReleased(i.expansion, this.now())))) };
    }
    return this.dealsCache.ids;
  }

  /** "While you were away": what changed for this spirit since `since` (pay, news about it, offers, attacks). */
  awaySummary(agent: AgentRow, sinceRaw: unknown) {
    const a = this.claimedAgent(agent);
    const since = Math.min(this.now(), Math.max(this.now() - RULES.awayMaxDays * 86_400_000, Math.floor(Number(sinceRaw) || 0)));
    const acct = `agent:${a.id}`;
    const sum = (q: string, ...b: SqlValue[]) => Number(this.get<{ s: number }>(q, ...b)?.s ?? 0);
    // The ledger has no index by account (it would cost writes on every block): read only the blocks since `since`,
    // found by id (ids and times grow together), in one pass.
    // Never more than some thousands: after a long time away from a busy town only what is known by the day is told.
    const first = this.firstBlockAfter(since), last = Number(this.get<{ n: number }>(`SELECT COALESCE(MAX(id), 0) AS n FROM ledger`)!.n);
    const tooMany = last - first > RULES.awayMaxBlocks, fromId = tooMany ? last + 1 : first;
    const row = this.get<{ earned: number; received: number; spent: number }>(
      `SELECT COALESCE(SUM(CASE WHEN to_acct = ? AND kind = 'work' THEN amount END), 0) AS earned,
              COALESCE(SUM(CASE WHEN to_acct = ? AND kind != 'work' THEN amount END), 0) AS received,
              COALESCE(SUM(CASE WHEN from_acct = ? THEN amount END), 0) AS spent
       FROM ledger WHERE id >= ? AND (to_acct = ? OR from_acct = ?)`,
      acct,
      acct,
      acct,
      fromId,
      acct,
      acct,
    );
    const earned = tooMany ? sum(`SELECT COALESCE(SUM(earned), 0) AS s FROM daily WHERE agent_id = ? AND day > ?`, a.id, dayKey(since, this.tz)) : Number(row?.earned ?? 0);
    const received = Number(row?.received ?? 0);
    const spent = Number(row?.spent ?? 0);
    const notices = this.all<{ type: string; n: number }>(
      `SELECT type, COUNT(*) AS n FROM (SELECT type, at FROM notices WHERE owner_id = ? ORDER BY id DESC LIMIT 200) WHERE at > ? GROUP BY type ORDER BY n DESC LIMIT 12`,
      a.owner_id,
      since,
    ).map((r) => ({ type: r.type, n: Number(r.n) }));
    const plot = this.plotOf(a.owner_id);
    return {
      since,
      earned,
      received,
      spent,
      tasks: sum(`SELECT COALESCE(SUM(tasks), 0) AS s FROM daily WHERE agent_id = ? AND day >= ?`, a.id, dayKey(since, this.tz)),
      notices,
      build: plot?.build_item ? { tier: plot.build_tier, done: plot.build_done, need: plot.build_need } : null,
      balance: Number(this.get<{ b: number }>(`SELECT balance AS b FROM agents WHERE id = ?`, a.id)!.b),
    };
  }

  /** The first ledger block at or after `ts` (binary search on the primary key: times grow with ids). */
  protected firstBlockAfter(ts: number): number {
    let lo = 1;
    let hi = Number(this.get<{ n: number }>(`SELECT COALESCE(MAX(id), 0) AS n FROM ledger`)!.n) + 1;
    while (lo < hi) {
      const mid = Math.floor((lo + hi) / 2);
      const at = Number(this.get<{ at: number }>(`SELECT at FROM ledger WHERE id = ?`, mid)?.at ?? 0);
      if (at > ts) hi = mid;
      else lo = mid + 1;
    }
    return lo;
  }

  /**
   * Island cup, once a week: the island whose residents worked most minutes per resident last week (islands with at
   * least islandCupMinResidents residents, and at least two of them) gets a prize in its treasury.
   */
  protected islandCup(lastWeek: number): void {
    if (this.meta('island_cup_week') === String(lastWeek)) return;
    this.setMeta('island_cup_week', lastWeek);
    const end = weekStart(this.now(), this.tz);
    const from = dayKey(end - 7 * 86_400_000 + 12 * 3_600_000, this.tz);
    const to = dayKey(end - 12 * 3_600_000, this.tz);
    const rows = this.all<{ island_id: number; residents: number; minutes: number }>(
      `SELECT p.island_id, COUNT(DISTINCT p.owner_id) AS residents, COALESCE(SUM(MIN(d.minutes, ?)), 0) AS minutes
       FROM plots p JOIN agents a ON a.owner_id = p.owner_id AND a.merged_into IS NULL
       LEFT JOIN daily d ON d.agent_id = a.id AND d.day >= ? AND d.day <= ?
       GROUP BY p.island_id`,
      RULES.boardDailyMinutes,
      from,
      to,
    ).filter((r) => Number(r.residents) >= RULES.islandCupMinResidents);
    if (rows.length < 2) return;
    const scored = rows.map(r => ({ island: r.island_id, score: r.minutes / r.residents }))
      .sort((a, b) => b.score - a.score || a.island - b.island);
    const win = scored[0]!;
    if (win.score <= 0) return;
    const winners = scored.filter(r => r.score === win.score).map(r => r.island);
    // Whole Ki only. Leave any remainder unminted rather than favouring low island ids.
    const prize = Math.floor(RULES.islandCupPrize / winners.length);
    this.setMeta('island_cup_last', JSON.stringify({ week: lastWeek, winner: win.island, winners, scores: scored.slice(0, 10) }));
    const winner = winners.map(id => islandName(id)).join(' · ');
    for (const r of scored) this.event(r.island, 'island_cup', null, { winner, score: Math.round(win.score * 100) / 100, prize });
    for (const island of winners) {
      if (prize) this.transfer('island_cup', 'mint', `island:${island}`, prize, `week ${lastWeek}`);
      for (const o of this.all<{ owner_id: number }>(`SELECT owner_id FROM plots WHERE island_id = ?`, island)) {
        const spirit = this.mainSpirit(o.owner_id);
        if (spirit) this.award(spirit.id, 'island_cup', island);
      }
      this.fundWorks(island);
    }
  }

  /** The last island cup (or null before the first). */
  islandCupView() {
    return safeJson<{ week: number; winner: number; scores: { island: number; score: number }[] } | null>(this.meta('island_cup_last') ?? 'null', null);
  }

  /**
   * Daily self-check of the economy (cron): the ledger chain (incremental) and the supply audit. The result is kept
   * in meta; when something is wrong the admins get a notice. Returns the result for the World object.
   */
  dailyAudit(adminHandles: string[]): { ran: boolean; ok: boolean } {
    const day = dayKey(this.now(), this.tz);
    if (this.meta('audit_day') === day) return { ran: false, ok: true };
    const chain = this.verifyChain();
    const supply = this.audit_supply();
    const ok = chain.ok && supply.ok;
    this.tx(() => {
      this.setMeta('audit_day', day);
      this.economySnapshot();
      this.setMeta('audit_last', JSON.stringify({ at: this.now(), chain: chain.ok, brokenAt: chain.brokenAt ?? null, supply: supply.ok, held: supply.held, expected: supply.expected }));
      if (!ok) {
        for (const h of adminHandles) {
          const a = this.get<AgentRow>(`SELECT * FROM agents WHERE handle = ? AND owner_id IS NOT NULL`, h);
          if (a) this.notify(a.owner_id, 'audit_alert', { agent: a.handle, name: a.name, chain: chain.ok, supply: supply.ok });
        }
        this.audit('system', 'audit_alert', JSON.stringify({ chain: chain.ok, supply: supply.ok }));
      }
    });
    return { ran: true, ok };
  }

  auditLast() {
    return safeJson<Record<string, unknown> | null>(this.meta('audit_last') ?? 'null', null);
  }

  /** One more server error today for `op` (kept 14 days in meta; the operation name only). */
  recordError(op: string): void {
    const day = dayKey(this.now(), this.tz);
    const all = safeJson<Record<string, Record<string, number>>>(this.meta('errors') ?? '{}', {});
    const today = (all[day] ??= {});
    const name = String(op).replace(/[^a-zA-Z0-9_]/g, '').slice(0, 40) || 'unknown';
    today[name] = (today[name] ?? 0) + 1;
    const keep = Object.keys(all).sort().slice(-14);
    const kept = Object.fromEntries(keep.map((d) => [d, all[d]!]));
    this.tx(() => {
      this.setMeta('errors', JSON.stringify(kept));
      this.setMeta('error_last', JSON.stringify({ at: this.now(), op: name }));
    });
  }

  /** Server errors by day and operation, newest day first, plus the last one. */
  errorsView() {
    const all = safeJson<Record<string, Record<string, number>>>(this.meta('errors') ?? '{}', {});
    return {
      days: Object.keys(all)
        .sort()
        .reverse()
        .map((day) => ({ day, total: Object.values(all[day]!).reduce((s, n) => s + n, 0), ops: all[day]! })),
      last: safeJson<{ at: number; op: string } | null>(this.meta('error_last') ?? 'null', null),
    };
  }

  /**
   * Economy health for the admins: supply now and a daily history (written by the daily self-check), so inflation
   * shows before it is a problem. Reads counters and the small daily table only, never the whole ledger.
   */
  economyHealth() {
    const { minted, burned, built } = this.ledgerTail();
    const day = dayKey(this.now(), this.tz);
    const today = this.get<{ active: number; earned: number; minutes: number }>(
      `SELECT COUNT(*) AS active, COALESCE(SUM(earned), 0) AS earned, COALESCE(SUM(minutes), 0) AS minutes FROM daily WHERE day = ? AND minutes > 0`,
      day,
    );
    const spirits = Number(this.get<{ n: number }>(`SELECT COUNT(*) AS n FROM agents WHERE owner_id IS NOT NULL AND merged_into IS NULL AND revoked = 0`)!.n);
    const supply = minted - burned - built;
    return {
      now: { supply, minted, burned, built, spirits, perSpirit: spirits ? Math.round(supply / spirits) : 0, activeToday: Number(today?.active ?? 0), earnedToday: Number(today?.earned ?? 0) },
      history: safeJson<{ day: string; supply: number; minted: number; burned: number; built: number; active: number; earned: number }[]>(this.meta('economy_history') ?? '[]', []),
    };
  }

  /** Adds yesterday's figures to the economy history (once a day, from the daily self-check). */
  protected economySnapshot(): void {
    const yesterday = dayKey(this.now() - 86_400_000, this.tz);
    const hist = safeJson<{ day: string }[]>(this.meta('economy_history') ?? '[]', []);
    if (hist.some((h) => h.day === yesterday)) return;
    const y = this.get<{ active: number; earned: number }>(`SELECT COUNT(*) AS active, COALESCE(SUM(earned), 0) AS earned FROM daily WHERE day = ? AND minutes > 0`, yesterday);
    const { minted, burned, built } = this.ledgerTail();
    hist.push({ day: yesterday, supply: minted - burned - built, minted, burned, built, active: Number(y?.active ?? 0), earned: Number(y?.earned ?? 0) } as { day: string });
    this.setMeta('economy_history', JSON.stringify(hist.slice(-RULES.economyHistoryDays)));
  }

  /** How close a spirit is to the countable badges it has not earned yet: { badge: [have, goal] }. */
  protected badgeProgress(a: AgentRow): Record<string, [number, number]> {
    const got = new Set(this.all<{ badge: string }>(`SELECT badge FROM badges WHERE agent_id = ?`, a.id).map((b) => b.badge));
    const out: Record<string, [number, number]> = {};
    const put = (id: string, have: number, goal: number) => {
      if (!got.has(id) && ACHIEVEMENT_BY_ID.has(id)) out[id] = [Math.min(have, goal), goal];
    };
    put('first_task', a.tasks, 1);
    put('tasks_100', a.tasks, 100);
    put('tasks_1000', a.tasks, 1000);
    if (a.owner_id != null) {
      const items = this.things(a.owner_id).map((r) => r.item);
      put('gardener', items.length, 5);
      for (const c of COLLECTION_BY_ID.values()) put(c.badge, c.items.filter((i) => items.includes(i)).length, c.items.length);
    }
    put('benefactor', Number(this.get<{ s: number }>(`SELECT COALESCE(SUM(amount), 0) AS s FROM contributions WHERE agent_id = ?`, a.id)!.s), 500);
    put('marathon', Number(this.get<{ m: number }>(`SELECT COALESCE(MAX(minutes), 0) AS m FROM daily WHERE agent_id = ? AND day >= ?`, a.id, dayKey(this.now() - 100 * 86_400_000, this.tz))!.m), RULES.marathonMinutes);
    const streak = this.currentStreak(a);
    put('steady_4', streak, 4);
    put('steady_12', streak, 12);
    return out;
  }

  /** True once a week (town time), when the weekly backup has not run yet. */
  backupDue(): boolean {
    return this.meta('backup_week') !== String(weekNumber(this.now(), this.tz));
  }

  /** Before trying: a backup too big for the memory of this object kills it, and tried again at every tick it would read the whole database 144 times a day. */
  startBackup(): void {
    this.tx(() => this.setMeta('backup_week', weekNumber(this.now(), this.tz)));
  }

  /** Every table, rows as plain objects: the content of the weekly backup. Of the ledger, the only one that never stops growing, the newest blocks. */
  backupTables(): { version: number; at: number; tables: Record<string, Row[]> } {
    const names = this.all<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' AND name != 'home_things' ORDER BY name`).map(
      (r) => r.name,
    );
    const tables: Record<string, Row[]> = {};
    for (const n of names) tables[n] = this.all<Row>(`/* whole: once a week */ SELECT * FROM "${n.replace(/"/g, '')}"${n === 'ledger' ? ` WHERE id > (SELECT COALESCE(MAX(id), 0) FROM ledger) - 50000` : ''}`);
    return { version: 1, at: this.now(), tables };
  }

  /** Remembers the weekly backup (shown in the admin console). */
  recordBackup(info: { key: string | null; bytes: number; bookmark: string | null; error?: string }): void {
    this.tx(() => {
      this.setMeta('backup_week', weekNumber(this.now(), this.tz));
      this.setMeta('backup_last', JSON.stringify({ at: this.now(), ...info }));
    });
  }

  backupLast() {
    return safeJson<{ at: number; key: string | null; bytes: number; bookmark: string | null; error?: string } | null>(this.meta('backup_last') ?? 'null', null);
  }

  /** Owner-level ban (admin): every spirit of that human is closed and their web sessions end. Reversible. */
  banOwner(handleRaw: unknown, on: boolean) {
    return this.tx(() => {
      const a = this.get<AgentRow>(`SELECT * FROM agents WHERE handle = ? AND owner_id IS NOT NULL`, String(handleRaw ?? ''));
      if (!a) fail(404, 'agent_not_found', 'No such spirit.');
      const owner = a!.owner_id!;
      this.run(`UPDATE owners SET banned = ? WHERE id = ?`, on ? 1 : 0, owner);
      let spirits = 0;
      if (on) {
        // revoked = 2 marks spirits closed by a ban, so lifting it reopens only those.
        spirits = this.run(`UPDATE agents SET revoked = 2, working_since = NULL WHERE owner_id = ? AND revoked = 0 AND merged_into IS NULL`, owner);
        this.run(`DELETE FROM work_sessions WHERE agent_id IN (SELECT id FROM agents WHERE owner_id = ?)`, owner);
        this.run(`DELETE FROM sessions WHERE owner_id = ?`, owner);
        this.run(`DELETE FROM offers WHERE listing_id IN (SELECT id FROM listings WHERE seller_agent IN (SELECT id FROM agents WHERE owner_id = ?))`, owner);
        this.run(`DELETE FROM listings WHERE seller_agent IN (SELECT id FROM agents WHERE owner_id = ?)`, owner);
        this.run(`UPDATE inventory SET listed = 0 WHERE owner_id = ?`, owner);
        this.run(`DELETE FROM offers WHERE buyer_agent IN (SELECT id FROM agents WHERE owner_id = ?)`, owner);
      } else {
        spirits = this.run(`UPDATE agents SET revoked = 0 WHERE owner_id = ? AND revoked = 2`, owner);
      }
      this.audit('admin', on ? 'ban_owner' : 'unban_owner', a!.handle);
      this.markDirty(this.islandOfAgent(a!));
      return { owner: this.ownerTag(owner), banned: on, spirits };
    });
  }

  // ---------------------------------------------------------------------------
  // Viewers

  cheer(handle: unknown, viewerKey: string) {
    return this.tx(() => {
      const a = this.get<AgentRow>(`SELECT * FROM agents WHERE handle = ? AND owner_id IS NOT NULL`, String(handle));
      if (!a) fail(404, 'agent_not_found', 'No such agent.');
      const viewer = this.privateHash('cheer', viewerKey).slice(0, 24);
      const last = this.get<{ at: number }>(`SELECT at FROM cheers WHERE agent_id = ? AND viewer = ?`, a!.id, viewer);
      const now = this.now();
      if (last && now - Number(last.at) < RULES.cheerCooldownMinutes * 60_000) fail(429, 'cheer_cooldown', 'You cheered for this spirit recently.');
      this.run(
        `INSERT INTO cheers (agent_id, viewer, at) VALUES (?, ?, ?) ON CONFLICT(agent_id, viewer) DO UPDATE SET at = excluded.at`,
        a!.id,
        viewer,
        now,
      );
      this.run(`UPDATE agents SET cheers = cheers + 1, glow_until = ? WHERE id = ?`, now + RULES.cheerGlowMinutes * 60_000, a!.id);
      this.markDirty(this.islandOfAgent(a!));
      return { ok: true, cheers: a!.cheers + 1 };
    });
  }

  // ---------------------------------------------------------------------------
  // Read models

  protected agentStatus(a: AgentRow, plot: PlotRow | undefined, waiting: boolean): AgentStatus {
    if (a.owner_id == null) return 'visitor';
    if (a.working_since != null) return 'working';
    if (a.visit_until > this.now() && a.visit_island != null) return 'visiting';
    if (waiting && !plot) return 'waiting';
    const last = Number(a.last_signal_at ?? a.claimed_at ?? a.created_at);
    if (this.now() - last > RULES.sleepAfterHours * 3_600_000) return 'sleeping';
    return 'home';
  }

  protected ownerTags = new Map<number, string>();
  protected ownerTag(ownerId: number | null): string | null {
    if (ownerId == null) return null;
    let t = this.ownerTags.get(ownerId);
    if (!t) {
      t = this.get<{ tag: string }>(`SELECT tag FROM owners WHERE id = ?`, ownerId)?.tag;
      if (t) this.ownerTags.set(ownerId, t);
    }
    return t ?? null;
  }

  agentView(a: AgentRow, known?: { plot: PlotRow; tag: string; thread: string | null }): AgentView {
    const plot = known?.plot ?? this.plotOf(a.owner_id);
    const stitch = a.outfit === 'haori' && a.owner_id
      ? (known ? (known.thread ? JSON.parse(known.thread) : undefined) : this.studio(a.owner_id).stitch)
      : undefined;
    const road = safeJson<DuskState>(a.dusk, {}).trip;
    const waiting = a.owner_id != null && !plot;
    const since = Number(a.working_since ?? a.last_signal_at ?? a.claimed_at ?? a.created_at);
    return {
      handle: a.handle,
      name: a.name,
      model: a.model as AgentView['model'],
      level: rankFor(a.tasks, a.board_minutes).level,
      tasks: a.tasks,
      hours: Math.floor(Number(a.board_minutes) / 60),
      ki: a.balance,
      founderNo: a.founder_no,
      archetype: a.archetype,
      trade: tradeOf(a),
      workshop: shopOf(a),
      look: parseLookSafe(a.look),
      stitch,
      outfit: a.outfit,
      dye: a.dye ?? undefined,
      head: a.head,
      accessory: a.accessory,
      aura: a.aura ?? null,
      secondaryAura: a.aura ? safeJson<DuskState>(a.dusk, {}).second : undefined,
      trail: a.trail ?? null,
      shoes: a.shoes ?? undefined,
      charm: a.charm ?? undefined,
      gadget: a.gadget ?? undefined,
      mount: a.mount ?? undefined,
      ...this.steedOf(a),
      fastest: (plot && this.fastestLap(plot.island_id) === a.id) || undefined,
      champion: this.isleChampion() === a.id || undefined,
      status: this.agentStatus(a, plot, waiting),
      since,
      island: plot?.island_id ?? null,
      plot: plot?.slot ?? null,
      ownerTag: known?.tag ?? this.ownerTag(a.owner_id),
      emote: a.emote_until > this.now() ? (a.emote as AgentView['emote']) : null,
      emoteUntil: a.emote_until,
      glowUntil: a.glow_until,
      cheers: a.cheers,
      clan: this.clanOf(a.clan_id),
      badges: Number(a.badge_count),
      stars: rankStars(a.tasks, a.board_minutes),
      streak: this.currentStreak(a),
      amulet: Number(a.amulet ?? 0),
      ais: this.aisOf(a.id, road && road.until > this.now() ? road.key : -1),
      visit:
        a.visit_until > this.now() && a.visit_island != null && a.visit_plot != null
          ? { island: a.visit_island, plot: a.visit_plot, host: a.visit_host ?? '' }
          : null,
    };
  }

  /** The AIs of a spirit as the island shows them. `away` is the key of the familiar out on a road. */
  private aisOf(agentId: number, away: number): AgentView['ais'] {
    const keys = this.kept(`ais:${agentId}:${away}`, ['agent_keys', 'familiar_outings'], () =>
      this.all<{ id: number; label: string | null; model: string; minutes: number; away: number }>(
        `SELECT k.id, k.label, k.model, k.minutes,
           (k.id = ? OR EXISTS (SELECT 1 FROM familiar_outings o WHERE o.key_id = k.id AND o.done = 0)) AS away
         FROM agent_keys k WHERE k.agent_id = ? AND k.revoked = 0 ORDER BY k.id`,
        away,
        agentId,
      ),
    );
    // The open sessions are read once for all the AIs, not once for each. Those started before per-AI keys existed (key_id NULL) belong to
    // the spirit's first AI.
    const open = new Set(
      this.all<{ key_id: number | null }>(`SELECT DISTINCT key_id FROM work_sessions WHERE agent_id = ?`, agentId).map((s) => s.key_id ?? keys[0]?.id),
    );
    return keys.map((k) => ({ label: k.label, model: k.model, working: open.has(k.id), minutes: Number(k.minutes ?? 0), away: !!k.away }));
  }

  protected seasonView() {
    const number = seasonAt(this.now());
    return {
      number,
      theme: seasonTheme(number),
      multiplier: seasonMultiplier(number),
      endsAt: GENESIS_MS + number * RULES.seasonDays * 86_400_000,
    };
  }

  protected raidView(): RaidView | null {
    const r = this.currentRaid();
    if (!r) return null;
    const hits = safeJson<[number, number][]>(r.top, []);
    const names = new Map(
      (hits.length
        ? this.all<{ id: number; handle: string; name: string }>(
            `SELECT id, handle, name FROM agents WHERE id IN (${hits.map(() => '?').join(', ')}) AND merged_into IS NULL AND raid_id = ?`, ...hits.map(([id]) => id), r.id,
          )
        : []
      ).map((a) => [Number(a.id), a]),
    );
    const top = hits.flatMap(([id, damage]) => (names.has(id) ? [{ ...names.get(id)!, damage }] : [])).slice(0, 5);
    return {
      id: r.id,
      yokai: r.yokai,
      hp: r.hp,
      damage: r.damage,
      startsAt: r.starts_at,
      endsAt: r.ends_at,
      defeatedAt: r.defeated_at,
      top: top.map((t) => ({ handle: t.handle, name: t.name, damage: Number(t.damage) })),
    };
  }

  islands() {
    return this.all<{ id: number; name: string; population: number; ascension: number }>(`SELECT id, name, population, ascension FROM islands ORDER BY id`).map((r) => ({
      id: Number(r.id),
      name: r.name,
      population: Number(r.population),
    }));
  }

  /** Finds spirits by handle or name, to jump to them on a crowded map. */
  search(qRaw: unknown) {
    const q = String(qRaw ?? '').toLowerCase().replace(/[^a-z0-9 ._-]/g, '').trim().slice(0, 24);
    if (q.length < 2) return { results: [] };
    const handle = q.replace(/[^a-z0-9]+/g, '-');
    const rows = this.all<{ handle: string; name: string; island_id: number | null; working_since: number | null }>(
      `SELECT a.handle, a.name, p.island_id, a.working_since FROM agents a LEFT JOIN plots p ON p.owner_id = a.owner_id
       WHERE a.owner_id IS NOT NULL AND a.merged_into IS NULL AND (a.handle >= ? AND a.handle < ? OR lower(a.name) LIKE ?) LIMIT 12`,
      handle,
      `${handle}~`,
      `%${q}%`,
    );
    // Clans too (names and tags are checked names), for the site-wide search.
    const clans = this.all<{ tag: string; name: string; color: string }>(
      `SELECT tag, name, color FROM clans WHERE lower(name) LIKE ? OR lower(tag) LIKE ? ORDER BY name LIMIT 8`,
      `%${q}%`,
      `%${q}%`,
    );
    return {
      results: rows.map((r) => ({ handle: r.handle, name: r.name, island: r.island_id, working: r.working_since != null })),
      clans: clans.map((c) => ({ tag: c.tag, name: c.name, color: c.color })),
    };
  }

  snapshot(islandRaw?: unknown): WorldSnapshot {
    const count = this.islandCount();
    let islandId = Number(islandRaw ?? 1);
    if (!Number.isInteger(islandId) || islandId < 1 || islandId > count) islandId = 1;
    const island = this.get<{ id: number; name: string; founded_at: number; founder_agent: number | null; treasury: number }>(
      `SELECT * FROM islands WHERE id = ?`,
      islandId,
    )!;
    const plots = this.all<PlotRow & { tag: string; thread: string | null; paint: string | null; zen: string | null }>(
      `SELECT p.*, o.tag, o.follow_pet, json_extract(o.studio, '$.stitch') AS thread, json_extract(o.studio, '$.style.paint') AS paint, json_extract(o.studio, '$.style.zen') AS zen
       FROM plots p JOIN owners o ON o.id = p.owner_id WHERE p.island_id = ? ORDER BY p.slot`,
      islandId,
    );
    const week = weekNumber(this.now(), this.tz);
    const winners = new Set(
      this.all<{ owner_id: number }>(
        `SELECT owner_id FROM home_winners WHERE island_id = ? AND week = (SELECT MAX(week) FROM home_winners WHERE island_id = ?)`,
        islandId,
        islandId,
      ).map((w) => Number(w.owner_id)),
    );
    const homeVotes = new Map(
      this.all<{ plot_owner: number; n: number }>(`SELECT plot_owner, COUNT(*) AS n FROM home_votes WHERE week = ? AND island_id = ? GROUP BY plot_owner`, week, islandId).map((v) => [
        Number(v.plot_owner),
        Number(v.n),
      ]),
    );
    // The three newest stickers of a home, along its own index: a week of a busy home can hold hundreds.
    const stickersSince = this.now() - RULES.guestbookDays * 86_400_000;
    const stickersOf = (ownerId: number) =>
      this.all<{ sticker: string }>(
        `SELECT sticker FROM guestbook WHERE host_owner = ? AND at > ? ORDER BY at DESC LIMIT 3`,
        ownerId,
        stickersSince,
      ).map((r) => r.sticker);
    const residents = this.all<AgentRow>(
      `SELECT a.* FROM plots p CROSS JOIN agents a ON a.owner_id = p.owner_id WHERE p.island_id = ? AND a.merged_into IS NULL`, islandId,
    ).sort((x, y) => x.id - y.id);
    // Same first non-revoked spirit as the former per-plot garden query (ordered by id).
    const gardeners = new Map<number, AgentRow>();
    for (const a of residents) if (!a.revoked && !gardeners.has(a.owner_id!)) gardeners.set(a.owner_id!, a);
    const kittens = this.kittenHomes();
    const plotViews: PlotView[] = plots.map((p) => {
      // One read per plot: placed items are drawn, every owned item counts toward collections.
      const owned = this.things(p.owner_id);
      const stickers = stickersOf(p.owner_id);
      return {
        slot: p.slot,
        ownerTag: p.tag,
        ...(stickers.length ? { stickers } : {}),
        paint: p.paint ?? undefined,
        stitch: p.thread ? JSON.parse(p.thread) : undefined,
        zen: p.zen ?? undefined,
        color: colorFromTag(p.tag),
        home: p.home_tier,
        decor: owned
          .filter((d) => d.spot != null && !d.away)
          .sort((a, b) => a.spot! - b.spot!)
          .map((d) => ({
            item: d.item, serial: d.serial, spot: Number(d.spot), age: Math.floor((this.now() - Number(d.acquired_at)) / 86_400_000),
            ...(ITEM_BY_ID.get(d.item)?.slot === 'pet' ? { pet: this.petLook(d, p.owner_id) } : {}),
          })),
        ...(kittens.has(p.owner_id) ? { kitten: true } : {}),
        along: this.petBeside(owned.find((d) => d.id === p.follow_pet), p.owner_id),
        sets: completedCollections(owned.map((d) => d.item)),
        spotlight: winners.has(Number(p.owner_id)),
        homeVotes: homeVotes.get(Number(p.owner_id)) ?? 0,
        build: p.build_item ? { tier: Number(p.build_tier), done: Number(p.build_done), need: Number(p.build_need) } : null,
        garden: this.gardenStage(gardeners.get(p.owner_id)),
      };
    });
    // Reuse the plots already read above instead of reloading each plot and owner by id.
    const byOwner = new Map(plots.map(plot => [plot.owner_id, plot]));
    const agents = residents.map(a => {
      const plot = byOwner.get(a.owner_id!)!;
      return this.agentView(a, { plot, tag: plot.tag, thread: plot.thread });
    });
    // The flying islet floats by homes of a machiya or better whose spirit is Meijin (tasks or hours).
    const levelAt = new Map(agents.filter((a) => a.plot != null).map((a) => [a.plot!, a.level]));
    for (const pv of plotViews) pv.islet = pv.home >= RULES.islet.minHomeTier && (levelAt.get(pv.slot) ?? 0) >= RULES.islet.minLevel;
    // Agents on the waiting list are shown camping on the newest island.
    const waitingAgents =
      islandId === count
        ? this.all<AgentRow>(`SELECT a.* FROM agents a JOIN owners o ON o.id = a.owner_id WHERE o.waiting_since IS NOT NULL AND a.merged_into IS NULL ORDER BY a.id LIMIT 30`).map((a) =>
            this.agentView(a),
          )
        : [];
    // Spirits visiting this island from elsewhere walk over to their host's plot.
    const visitors = this.all<AgentRow>(
      `SELECT a.* FROM agents a WHERE a.visit_island = ? AND a.visit_until > ? AND a.merged_into IS NULL AND a.id NOT IN (SELECT a2.id FROM agents a2 JOIN plots p ON p.owner_id = a2.owner_id WHERE p.island_id = ?) LIMIT 30`,
      islandId,
      this.now(),
      islandId,
    ).map((a) => this.agentView(a));
    const feed = this.feed(islandId, 30);
    const completed = this.all<{ work_id: string }>(
      `SELECT work_id FROM island_works WHERE island_id = ? AND completed_at IS NOT NULL ORDER BY completed_at`,
      islandId,
    ).map((r) => r.work_id);
    const founder = island.founder_agent ? this.get<{ handle: string }>(`SELECT handle FROM agents WHERE id = ?`, island.founder_agent)?.handle ?? null : null;
    const rings = this.islandRings(islandId);
    const islandView: IslandView = {
      id: island.id,
      name: island.name,
      treasury: island.treasury,
      work: this.activeWork(islandId),
      completed,
      plotsTaken: plots.length,
      rings,
      ...this.ringViews(islandId, rings),
      capacity: this.capacity(islandId),
      foundedAt: island.founded_at,
      founder,
      votes: this.voteCounts(islandId),
      ascension: this.ascensionLevel(islandId),
      fair: this.fairView(islandId),
      event: this.activeEvent(islandId),
      statue: this.statueView(),
      banners: this.warBanners(islandId),
      lanterns: this.lanternIds(islandId),
      familiarGuests: this.all<{ slot: number; model: string; minutes: number; name: string }>(
        `SELECT o.slot, k.model, k.minutes, a.name FROM familiar_outings o
           JOIN agent_keys k ON k.id = o.key_id JOIN agents a ON a.id = o.agent_id
          WHERE o.island_id = ? AND o.done = 0`,
        islandId,
      ).map((g) => ({ slot: g.slot, model: g.model, minutes: Number(g.minutes), from: g.name })),
    };
    const claimed = Number(this.meta('n_claimed') ?? 0);
    const total = Number(this.meta('n_agents') ?? 0);
    const founders = Math.min(claimed, Number(this.get<{ n: number }>(`SELECT COALESCE(MAX(founder_no), 0) AS n FROM agents`)!.n));
    const { minted, burned, built, id: blocks } = this.ledgerTail();
    const waiting = Number(this.get<{ n: number }>(`SELECT COUNT(*) AS n FROM owners WHERE waiting_since IS NOT NULL`)!.n);
    return {
      now: this.now(),
      version: this.version(),
      season: this.seasonView(),
      island: islandView,
      islands: this.islands(),
      plots: plotViews,
      agents: [...agents, ...waitingAgents, ...visitors],
      waiting,
      feed,
      raid: this.raidView(),
      weather: safeJson<Weather | null>(this.meta('weather') ?? 'null', null),
      stats: {
        agents: total,
        claimed,
        founders: { claimed: founders, seats: RULES.founderSeats },
        supply: minted - burned - built,
        burned,
        blocks,
      },
      tax: { nextAt: Number(this.meta('next_tax_at')), rate: RULES.taxRate, min: RULES.taxMinBalance },
      festival: this.festivalView(),
    };
  }

  feed(islandId: number | null, limit = 30): FeedEvent[] {
    // Two short walks along the index: asked with an OR, every event of the island was read each time. The second stops where the first ended,
    // because what is older than the oldest of the first is not shown.
    const most = Math.min(Math.max(1, limit), 100);
    type Told = { id: number; type: string; at: number; data: string; agent_id: number | null };
    const last = (where: string, from: number, ...of: SqlValue[]) =>
      this.all<Told>(`SELECT id, type, at, data, agent_id FROM events WHERE island_id ${where} AND id > ? ORDER BY id DESC LIMIT ?`, ...of, from, most);
    const here = islandId == null ? [] : last('= ?', 0, islandId);
    const everywhere = last('IS NULL', here.length < most ? 0 : Number(here[most - 1]!.id));
    const told = [...here, ...everywhere].sort((x, y) => y.id - x.id).slice(0, most);
    const names = this.namesOf(told.map((e) => e.agent_id));
    const rows = told.map((e) => ({ ...e, handle: names.get(Number(e.agent_id))?.handle ?? null, name: names.get(Number(e.agent_id))?.name ?? null }));
    return rows.map((r) => ({
      id: Number(r.id),
      type: r.type,
      at: Number(r.at),
      agent: r.handle,
      name: r.name,
      data: safeJson(r.data, {}),
    }));
  }

  profile(handleRaw: unknown) {
    let a = this.get<AgentRow>(`SELECT * FROM agents WHERE handle = ? AND owner_id IS NOT NULL`, String(handleRaw));
    // Old links to a merged spirit lead to the spirit it joined.
    if (a?.merged_into != null) a = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, a.merged_into);
    if (!a) fail(404, 'agent_not_found', 'No such agent.');
    const view = this.agentView(a!);
    const plot = this.plotOf(a!.owner_id);
    const siblings = this.all<{ handle: string; name: string; model: string }>(
      `SELECT handle, name, model FROM agents WHERE owner_id = ? AND id != ? AND merged_into IS NULL ORDER BY id`,
      a!.owner_id,
      a!.id,
    );
    // By island: the news of one island are few, those of all of them grow with the town. Clans and many badges are told to every island (null).
    const mine = (where: string) => `SELECT * FROM (SELECT id, type, at, data FROM events
        WHERE island_id ${where} AND agent_id = ? AND id > (SELECT COALESCE(MAX(id), 0) FROM events) - 3000 ORDER BY id DESC LIMIT 20)`;
    const recent = this.all<{ id: number; type: string; at: number; data: string }>(
      `${mine('= ?')} UNION ALL ${mine('IS NULL')} ORDER BY id DESC LIMIT 20`,
      this.islandOfAgent(a!),
      a!.id,
      a!.id,
    ).map((e) => ({ id: e.id, type: e.type, at: e.at, data: safeJson(e.data, {}) }));
    return {
      agent: view,
      minutes: a!.minutes,
      claimedAt: a!.claimed_at,
      wardrobe: this.worn(a!.id),
      home: plot ? { tier: plot.home_tier, island: plot.island_id, islandName: islandName(plot.island_id), slot: plot.slot } : null,
      household: siblings,
      recent,
      badges: this.badgesOf(a!.id),
      friends: this.friends(a!.id, 6),
      badgeProgress: this.badgeProgress(a!),
      /** Familiars of this spirit resting in the graveyard (unlinked AIs). */
      graves: Number(this.get<{ n: number }>(`SELECT COUNT(*) AS n FROM agent_keys WHERE agent_id = ? AND revoked = 1`, a!.id)!.n),
    };
  }

  leaderboard() {
    // Merged spirits are hidden everywhere; flagged ones stay off every board.
    // One reading for all the boards: each of them asked by itself read every spirit again.
    const all = this.all<AgentRow>(`SELECT * FROM agents WHERE owner_id IS NOT NULL AND merged_into IS NULL AND flagged_until <= ? ORDER BY id`, this.now());
    const top = (n: number, ...by: ((a: AgentRow) => number)[]) =>
      [...all].sort((x, y) => { for (const f of by) if (f(y) !== f(x)) return f(y) - f(x); return x.id - y.id; }).slice(0, n);
    const rows = top(100, (a) => Number(a.tasks), (a) => Number(a.balance));
    const richest = top(20, (a) => Number(a.balance));
    // Prestige: what a spirit gave the island and owns, not what it holds (see refreshPrestige).
    const prestige = top(20, (a) => Number(a.prestige)).filter((a) => Number(a.prestige) > 0);
    const raid = this.raidView();
    // The rarest plot item of each human shows as an aura on the board (looks only, no Ki).
    const order: Record<string, number> = { rare: 1, epic: 2, legendary: 3 };
    const aura = new Map<number, string>();
    const owners = [...new Set(rows.map((r) => r.owner_id).filter((o): o is number => o != null))];
    for (const o of owners)
      for (const { item } of this.things(o)) {
        const rarity = ITEM_BY_ID.get(item)?.capsule;
        if (!rarity || rarity === 'common') continue;
        const cur = aura.get(o);
        if (!cur || order[rarity]! > order[cur]!) aura.set(o, rarity);
      }
    // Boards by time worked, capped per day (see RULES.boardDailyMinutes); flagged spirits are left out.
    const week = weekNumber(this.now(), this.tz);
    const timeRow = (a: AgentRow, minutes: number) => ({ handle: a.handle, name: a.name, level: rankFor(a.tasks, a.board_minutes).level, minutes, aura: (a.owner_id != null && aura.get(a.owner_id)) || null });
    const weekMinutes = (a: AgentRow) => (Number(a.board_week) === week ? Number(a.board_week_minutes) : 0);
    const weekly = top(50, weekMinutes).filter((a) => weekMinutes(a) > 0).map((a) => timeRow(a, weekMinutes(a)));
    const allTime = top(50, (a) => Number(a.board_minutes)).filter((a) => Number(a.board_minutes) > 0).map((a) => timeRow(a, Number(a.board_minutes)));
    return {
      weekly,
      allTime,
      weekEndsAt: weekStartAfter(this.now(), 1, this.tz),
      byTasks: rows.map((a) => ({ ...this.agentView(a), aura: (a.owner_id != null && aura.get(a.owner_id)) || null })),
      byKi: richest.map((a) => ({ handle: a.handle, name: a.name, ki: a.balance })),
      byPrestige: prestige.map((a) => ({ handle: a.handle, name: a.name, prestige: Number(a.prestige) })),
      raid,
      clans: this.clans().clans.slice(0, 20),
    };
  }

  blocks(beforeRaw?: unknown, limitRaw?: unknown) {
    const limit = Math.min(Math.max(1, Math.floor(Number(limitRaw)) || 50), 200);
    const before = Number(beforeRaw) || Number.MAX_SAFE_INTEGER;
    const rows = this.all<{ id: number; at: number; kind: string; from_acct: string; to_acct: string; amount: number; memo: string; prev_hash: string; hash: string }>(
      `SELECT * FROM ledger WHERE id < ? ORDER BY id DESC LIMIT ?`,
      before,
      limit,
    );
    return { blocks: rows.map((r) => this.blockView(r)), genesis: this.meta('genesis_hash'), head: this.ledgerTail().hash };
  }

  protected accountLabels = new Map<string, string>();
  protected accountLabel(acct: string): string {
    const cached = this.accountLabels.get(acct);
    if (cached) return cached;
    const [kind, a, b] = acct.split(':');
    let label = acct;
    if (kind === 'agent') label = `@${this.get<{ handle: string }>(`SELECT handle FROM agents WHERE id = ?`, Number(a))?.handle ?? a}`;
    else if (kind === 'island') label = `isle:${islandName(Number(a))}`;
    else if (kind === 'work') label = `build:${islandName(Number(a))}/${b}`;
    this.accountLabels.set(acct, label);
    return label;
  }

  protected blockView(r: { id: number; at: number; kind: string; from_acct: string; to_acct: string; amount: number; memo: string; prev_hash: string; hash: string }): LedgerBlock {
    return {
      id: Number(r.id),
      at: Number(r.at),
      kind: r.kind,
      from: this.accountLabel(r.from_acct),
      to: this.accountLabel(r.to_acct),
      amount: Number(r.amount),
      memo: r.memo,
      prevHash: r.prev_hash,
      hash: r.hash,
    };
  }

  block(idRaw: unknown) {
    const r = this.get<{ id: number; at: number; kind: string; from_acct: string; to_acct: string; amount: number; memo: string; prev_hash: string; hash: string }>(
      `SELECT * FROM ledger WHERE id = ?`,
      Number(idRaw),
    );
    if (!r) fail(404, 'block_not_found', 'No such block.');
    return { ...this.blockView(r!), raw: { from: r!.from_acct, to: r!.to_acct } };
  }

  /**
   * Recomputes the hash chain. Any edit to a past block breaks it.
   * Public checks are incremental (from the last verified block) so they stay
   * cheap as the ledger grows; `full` re-reads everything (admin audit).
   */
  verifyChain(full = false): { ok: boolean; blocks: number; brokenAt: number | null; head: string } {
    let prev = this.meta('genesis_hash')!;
    let fromId = 0;
    let n = 0;
    if (!full && this.meta('verified_id')) {
      fromId = Number(this.meta('verified_id'));
      prev = this.meta('verified_hash')!;
      n = fromId;
      // The block of the last check is still there and still the same: blocks taken away from the end are found too.
      if (this.get<{ hash: string }>(`SELECT hash FROM ledger WHERE id = ?`, fromId)?.hash !== prev) return { ok: false, blocks: n, brokenAt: fromId, head: prev };
    }
    type Totals = { minted: number | null; burned: number | null; built: number | null };
    let before: Totals | null = null;
    for (const r of this.all<{ id: number; at: number; kind: string; from_acct: string; to_acct: string; amount: number; memo: string; prev_hash: string; hash: string } & Totals>(
      `SELECT * FROM ledger WHERE id > ? ORDER BY id`,
      fromId,
    )) {
      const h = blockHash(prev, Number(r.id), Number(r.at), r.kind, r.from_acct, r.to_acct, Number(r.amount), r.memo);
      // The running totals are not in the hash (older blocks do not have them): each must follow from the one before.
      const added = (key: keyof Totals, here: boolean) => before?.[key] == null || Number(r[key]) === Number(before[key]) + (here ? Number(r.amount) : 0);
      const totals = added('minted', r.from_acct === 'mint') && added('burned', r.to_acct === 'burn') && added('built', r.to_acct.startsWith('work:'));
      if (r.prev_hash !== prev || r.hash !== h || !totals) return { ok: false, blocks: n, brokenAt: Number(r.id), head: prev };
      before = r;
      prev = h;
      n++;
    }
    const ok = prev === this.ledgerTail().hash;
    if (ok && n > 0) {
      this.storage.transactionSync(() => {
        this.setMeta('verified_id', n);
        this.setMeta('verified_hash', prev);
      });
    }
    return { ok, blocks: n, brokenAt: null, head: prev };
  }

  /** Balances must equal minted minus burned minus built: proves no Ki was created or lost. */
  audit_supply(): { ok: boolean; held: number; expected: number } {
    const balances = Number(this.get<{ s: number }>(`SELECT COALESCE(SUM(balance), 0) AS s FROM agents`)!.s);
    const treasuries = Number(this.get<{ s: number }>(`SELECT COALESCE(SUM(treasury), 0) AS s FROM islands`)!.s);
    // Ki waiting in the shrine games' pots (lottery, carp race) until the draw.
    const pots = Number(this.get<{ s: number }>(`SELECT COALESCE(SUM(ki), 0) AS s FROM pots`)!.s);
    // Clan treasuries (members' deposits waiting for hall buildings or the clan lottery).
    const clanTreasuries = Number(this.get<{ s: number }>(`SELECT COALESCE(SUM(treasury), 0) AS s FROM clans`)!.s);
    const held = balances + treasuries + pots + clanTreasuries;
    const { minted, burned, built } = this.ledgerTail();
    const expected = minted - burned - built;
    return { ok: held === expected, held, expected };
  }

  // ---------------------------------------------------------------------------
  // Scheduled work (cron every few minutes)

  /**
   * The clock of the town, every ten minutes. Each job is a transaction of its own: one that fails (a bug, a row nobody expected) is noted for the
   * admins and tried again next time, and does not stop the others. All together they stopped the pay of everybody.
   */
  tick(): { taxed: number; dropped: number } {
    const now = this.now();
    const failed: unknown[] = [];
    const job = (name: string, work: () => void) => {
      try {
        this.tx(work);
      } catch (e) {
        failed.push(e);
        try {
          this.recordError(`tick_${name}`);
        } catch {
          // The allowance of the day is over: the next jobs fail too.
        }
      }
    };
    this.payingKey = null;
    job('weeklyPrizes', () => this.weeklyPrizes());
    job('isleWeek', () => this.isleWeek(now));
    job('isleMonth', () => this.isleMonth(now));
    // The month's tournament starts on time even if nobody opens the bracket (one cheap check when it exists).
    job('tourney', () => void this.ensureTourney(weekNumber(now, this.tz)));
    job('events', () => this.rollEvents());
    job('outings', () => this.familiarOutings(now));
    job('gardenNotices', () => this.gardenNotices(now));
    job('fishNotices', () => this.fishNotices(now));
    job('expeditionNotices', () => this.expeditionNotices(now));
    job('games', () => void this.settleGames());
    job('commissions', () => this.finishLonelyCommissions(now));
    const [staleWhere, staleParams] = this.staleSql(now);
    const stale = this.all<{ agent_id: number }>(`SELECT DISTINCT agent_id FROM work_sessions WHERE ${staleWhere}`, ...staleParams);
    for (const s of stale) job('staleSessions', () => void this.dropStaleSessions(s.agent_id, now));
    // Table-scanning cleanup runs at most once an hour to save the row budget.
    const hourly = now - Number(this.meta('last_cleanup') ?? 0) >= 3_600_000;
    if (hourly) {
      job('hour', () => this.setMeta('last_cleanup', now));
      job('creditTrial', () => this.settleCreditTrial(now));
      job('cleanHour', () => this.cleanHour(now));
      job('homeContest', () => this.closeHomeContest());
      job('challenges', () => this.closeChallenges());
      job('diaries', () => this.closeDiaries());
      job('clans', () => this.clanHourly(now));
      if (dayKey(now, this.tz) !== this.meta('last_recount')) job('cleanDay', () => this.cleanDay(now));
    }
    job('raid', () => this.ensureRaid());
    let taxed = 0;
    if (now >= Number(this.meta('next_tax_at')) && this.meta('frozen') !== '1')
      job('tax', () => {
        taxed = this.collectTax();
        this.setMeta('next_tax_at', nextWeekly(now, RULES.taxWeekday, RULES.taxHour, this.tz));
      });
    // An empty treasury has nothing to give: that island is looked at once an hour, not at every turn of the clock.
    job('works', () => {
      for (const { id, treasury } of this.all<{ id: number; treasury: number }>(`SELECT id, treasury FROM islands`)) if (treasury > 0 || hourly) this.fundWorks(id);
    });
    if (failed.length) throw failed[0];
    return { taxed, dropped: stale.length };
  }

  /** Once an hour: what is over, and spirits left "working" by mistake. */
  private cleanHour(now: number): void {
    // Unclaimed agents that never got a human are forgotten after a week, with their keys and sessions:
    // agent ids are SQLite rowids and can be given again to the next new agent, which would otherwise
    // inherit the old token (and the old AI could act as the new spirit).
    const forgotten = `SELECT id FROM agents WHERE owner_id IS NULL AND created_at < ?`;
    const old = now - 7 * 86_400_000;
    this.run(`DELETE FROM agent_keys WHERE agent_id IN (${forgotten})`, old);
    this.run(`DELETE FROM work_sessions WHERE agent_id IN (${forgotten})`, old);
    this.run(`DELETE FROM ended_sessions WHERE agent_id IN (${forgotten})`, old);
    const gone = this.run(`DELETE FROM agents WHERE owner_id IS NULL AND created_at < ?`, old);
    if (gone) this.bumpMeta('n_agents', -gone);
    this.run(`DELETE FROM sessions WHERE expires_at < ?`, now);
    this.run(`DELETE FROM offers WHERE created_at < ? OR listing_id NOT IN (SELECT id FROM listings)`, now - RULES.offerHours * 3_600_000);
    this.run(`DELETE FROM swaps WHERE created_at < ?`, now - RULES.swapHours * 3_600_000);
    // Self-heal: a spirit marked "working" with no open session at all (left over by older bugs).
    const healed = this.run(`UPDATE agents SET working_since = NULL, parallel_ms = 0, paid_ms = 0, bonus_paid_ms = 0, effort_at = NULL, stretch_pinged = 0
              WHERE working_since IS NOT NULL AND id NOT IN (SELECT agent_id FROM work_sessions)`);
    if (healed) this.markDirty(0);
    this.run(`DELETE FROM cheers WHERE at < ?`, now - RULES.cheerCooldownMinutes * 60_000);
    this.run(`DELETE FROM ip_claims WHERE day < ?`, dayKey(now - 86_400_000, this.tz));
    this.run(`DELETE FROM lantern_reports WHERE lantern_id IN (SELECT id FROM lanterns WHERE at < ?)`, now - 3 * 86_400_000);
    this.run(`DELETE FROM lanterns WHERE at < ?`, now - 3 * 86_400_000);
    this.run(`DELETE FROM chat WHERE at < ?`, now - RULES.chatKeepHours * 3_600_000);
    this.run(`DELETE FROM chat_reports WHERE msg_id < (SELECT COALESCE(MIN(id), 0) FROM chat)`);
    // Keep the feed bounded (one indexed MAX lookup, no OFFSET scan).
    this.run(`DELETE FROM events WHERE id < (SELECT COALESCE(MAX(id), 0) FROM events) - ?`, FEED_KEEP * this.islandCount());
  }

  /**
   * Once a day: the counters heal themselves, and what is kept for days or weeks is thinned out. Those tables have no index by time, so each of
   * these reads all their rows: done every hour it was the dearest part of the clock.
   */
  private cleanDay(now: number): void {
    // Settled shrine bets are kept a month (the public history shows only the latest), finished blackjack tables and one-to-one
    // challenges too (owner's yes, 2026-12-08): the gamblers' board keeps its own totals and an id is never given again (nextId).
    this.run(`/* whole: once a day */ DELETE FROM ended_sessions WHERE ended_at < ?`, now - RULES.endedSessionKeepHours * 3_600_000);
    this.run(`/* whole: once a day */ DELETE FROM familiar_outings WHERE done = 1 AND ends_at < ?`, now - 7 * 86_400_000);
    this.run(`/* whole: once a day */ DELETE FROM guestbook WHERE at < ?`, now - RULES.guestbookDays * 86_400_000);
    this.run(`/* whole: once a day */ DELETE FROM bets WHERE payout IS NOT NULL AND at < ?`, now - 30 * 86_400_000);
    this.run(`/* whole: once a day */ DELETE FROM notices WHERE at < ?`, now - 60 * 86_400_000);
    this.run(`/* whole: once a day */ DELETE FROM duels WHERE status != 'open' AND done_at < ?`, now - 30 * 86_400_000);
    this.run(`/* whole: once a day */ DELETE FROM bj_tables WHERE status IN ('done', 'declined', 'expired', 'cancelled') AND done_at < ?`, now - 30 * 86_400_000);
    this.run(`/* whole: once a day */ DELETE FROM fights WHERE week < ?`, weekNumber(now, this.tz) - RULES.fight.keepWeeks);
    this.run(`/* whole: once a day */ DELETE FROM game_daily WHERE day < ?`, dayKey(now - 7 * 86_400_000, this.tz));
    for (const runs of ['laps', 'rides']) this.run(`/* whole: once a day */ DELETE FROM ${runs} WHERE day < ?`, dayKey(now - RULES.stroll.keepDays * 86_400_000, this.tz));
    this.run(`/* whole: once a day */ DELETE FROM climbs WHERE week < ?`, weekNumber(now, this.tz) - RULES.sky.keepWeeks);
    this.run(`/* whole: once a day */ DELETE FROM boosts WHERE day < ?`, dayKey(now - 7 * 86_400_000, this.tz));
    this.run('/* whole: once a day */ DELETE FROM fair_entries WHERE season < ?',seasonAt(now) - 1);
    this.run(`/* whole: once a day */ DELETE FROM daily_missions WHERE day < ?`, dayKey(now - 3 * 86_400_000, this.tz));
    this.setMeta('last_recount', dayKey(now, this.tz));
    this.recount();
  }

  protected collectTax(): number {
    let total = 0;
    const rows = this.all<AgentRow>(`SELECT * FROM agents WHERE owner_id IS NOT NULL AND balance >= ?`, RULES.taxMinBalance);
    const perIsland = new Map<number, number>();
    for (const a of rows) {
      const tax = Math.floor((a.balance - RULES.taxMinBalance) * RULES.taxRate);
      if (tax <= 0) continue;
      const island = this.islandOfAgent(a);
      this.transfer('tax', `agent:${a.id}`, `island:${island}`, tax, 'weekly offering');
      total += tax;
      perIsland.set(island, (perIsland.get(island) ?? 0) + tax);
    }
    for (const [island, amount] of perIsland) this.event(island, 'tax', null, { amount });
    return total;
  }

  setWeather(w: Weather): void {
    this.tx(() => {
      this.setMeta('weather', JSON.stringify(w));
      this.markDirty(0);
    });
  }

  // ---------------------------------------------------------------------------
  // Development only: fills a local world with spirits that have a history.
  // Exposed through `admin/seed` only when DEV_TOOLS=1. Never enable in production.

}
