import { dayLimit } from '../limits.js';
import {
  sumPerks,
  type Perk,
  QUEST_BY_ID,
  DAILY_MISSION_BY_ID,
  dailyMissionsFor,
  type Quest,
  FISH,
  CROPS,
  ALBUM_PAGES,
  fishBiting,
  EXPEDITION_DESTS,
  levelFor,
  friendLevel,
  questsFor,
  isReleased,
  ASCENSION_WORK,
  ascensionCost,
  floorPrice,
  rankStars,
  ACHIEVEMENT_BY_ID,
  CAPSULE_ODDS,
  CLAN_COLORS,
  CLAN_EMBLEMS,
  festivalAt,
  isClanTag,
  CLAN_BUILDINGS,
  CLAN_ROLES,
  type ClanBuilding,
  type ClanMission,
  clanLevelFor,
  clanDailyMission,
  clanWeeklyMissions,
  type Rarity,
  ARCHETYPES,
  ARCHETYPE_IDS,
  BRIDGE_WORK,
  CLAUDE_HOOK_REQUIRED,
  RING_WORKS,
  type PublicWork,
  CATEGORIES,
  DEFAULT_LOOK,
  EMOTES,
  EYE_COLORS,
  HAIR_COLORS,
  HAIR_STYLES,
  homeName,
  ITEMS,
  type Item,
  ITEM_BY_ID,
  isWearSlot,
  WEARABLE_SLOTS,
  HOME_FLOORS,
  HOME_ROOMS,
  HOME_PART_BY_ID,
  type HomeRoom,
  handValue,
  compareHands,
  isWishable,
  OMIKUJI,
  PUBLIC_WORKS,
  RANKS,
  RULES,
  SKIN_TONES,
  TOWN_TIMEZONE,
  TRADES,
  WORK_BY_ID,
  YOKAI,
  checkName,
  islandName,
  isCategory,
  isEmote,
  isModel,
  nextRank,
  rankFor,
  seasonAt,
  seasonMultiplier,
  seasonTheme,
  GENESIS_MS,
  toHandle,
  type AgentStatus,
  type AgentView,
  type FeedEvent,
  type IslandView,
  type LedgerBlock,
  type Look,
  type PlotView,
  type RaidView,
  type Weather,
  type WorldSnapshot,
  type IslandEvent,
  dailyEarn,
  creditsOf,
  NOTICE_DEFAULTS,
  NOTICE_PREFS,
  type NoticePref,
  creditBucket,
  creditPercentile,
  workWeight,
  BEARDS,
  checkChat,
  checkLantern,
  LANTERN_MAX,
  CHAT_MAX,
  STICKER_BY_ID,
  STARTER_STEPS,
  isStarterStep,
  type StarterStep,
  weeklyDeals,
  dealCandidates,
  dealPrice,
  completedCollections,
  workshopOf,
  isTrade,
  WORKSHOP_MAX,
  forgeTier,
  COLLECTION_BY_ID,
  type GraveyardView,
  isFullMoon,
} from '@towncoded/shared';
import { migrate, type Row, type SqlValue, type Storage } from './db.js';
import { isPushEndpoint } from '../push.js';
import {
  colorFromTag,
  dayKey,
  newRecoveryCode,
  newSecret,
  nextWeekly,
  normalizeRecoveryCode,
  randomBytes,
  randomInt,
  sha256Hex,
  nextDayStart,
  weekNumber,
  weekStart,
  weekStartAfter,
  zonedParts,
  zonedToUtc,
} from './util.js';

import {
  EMOTE_SECONDS,
  FEED_KEEP,
  GameError,
  RPS_BEATS,
  RPS_PICKS,
  SESSION_DAYS,
  base64url6,
  blockHash,
  bracketOrder,
  fail,
  hexBytes,
  iso,
  nameMessage,
  parseLook,
  parseLookSafe,
  rollRarity,
  safeJson,
  shopOf,
  tradeOf,
  trimCounts,
  type Account,
  type AgentRow,
  type BjRow,
  type ClanRow,
  type DuelRow,
  type EngineOptions,
  type PlotRow,
  type PurchaseResult,
} from './types.js';
import { EngineGuide } from './guide.js';
// Public API kept stable for the rest of the code and the tests.
export { GameError, rollRarity, blockHash, bracketOrder, trimCounts } from './types.js';
export type { EngineOptions, PurchaseResult } from './types.js';

/**
 * The engine used by the World object and the tests: the game (EngineGame, game.ts) and the player guide (guide.ts), plus what runs around it, the
 * schema migrations and one-time data fixes at start-up, the admin actions and the development tools.
 */
export class Engine extends EngineGuide {
  constructor(storage: Storage, opts: EngineOptions = {}) {
    super(storage, opts);
    this.begin('schema', () => migrate(storage));
    this.begin('bootstrap', () => this.bootstrap());
    this.begin('counters', () => this.ensureCounters());
    // Fixes of old data. Each is all or nothing, so one that fails waits for the next start instead of keeping the town shut.
    const fixes: [string, () => void][] = [
      ['one_spirit', () => this.oneSpiritPerHuman()],
      ['lost_pay', () => this.makeGoodLostPay()],
      ['old_flags', () => this.clearOldRuleFlags()],
      ['merit_flags', () => this.clearFlagsForMerit()],
      ['short_flags', () => this.clearShortFarmingFlags()],
      ['album', () => this.albumPrizesForOldPages()],
      ['prestige', () => this.firstPrestige()],
      ['task_budget', () => this.capTasksToTimeWorked()],
      ['trades', () => this.trimTradesToTasks()],
      ['boards', () => this.backfillBoards()],
      ['orphan_keys', () => this.dropOrphanKeys()],
      ['clan_growth', () => this.clanGrowthFix()],
      ['merged', () => this.mergedLeftoversFix()],
      ['game_totals', () => this.gameTotalsBackfill()],
      ['bj_invites', () => this.bjLongerInvites()],
      ['stakes', () => this.returnStakes()],
    ];
    for (const [name, fix] of fixes) {
      try {
        fix();
      } catch (e) {
        // The allowance of the day is over: nothing can work, and whoever calls must hear why.
        if (dayLimit(e)) throw e;
        console.error('start', name, e);
        try {
          this.recordError(`start_${name}`);
        } catch {
          // the counter is only a help
        }
      }
    }
  }
  /** Without this step there is no town: says which one failed. */
  private begin(name: string, step: () => void): void {
    try {
      step();
    } catch (e) {
      throw new Error(`start:${name} ${String((e as Error)?.message ?? e)}`, { cause: e });
    }
  }
  private firstPrestige(): void {
    if (this.meta('prestige_v1') === '1') return;
    this.tx(() => {
      this.refreshPrestige();
      this.setMeta('prestige_v1', '1');
    });
  }

  /**
   * One-time (meta `bj_72h_v1`): tables dealt before invitations went from 24 to `bjHours` (72) hours get the new
   * time too, as the owner asked (2026-12-08). Only the deadline moves: no Ki. A table already waiting for the other
   * player (`open`) waits until its new expiry, like a new one.
   */
  private bjLongerInvites(): void {
    if (this.meta('bj_72h_v1') === '1') return;
    this.tx(() => {
      const hours = RULES.games.bjHours * 3_600_000;
      this.run(`UPDATE bj_tables SET expires_at = at + ? WHERE status IN ('dealing', 'open', 'playing') AND expires_at < at + ?`, hours, hours);
      this.run(`UPDATE bj_tables SET turn_at = expires_at WHERE status = 'open'`);
      this.setMeta('bj_72h_v1', '1');
    });
  }

  /**
   * One-time fill of the gamblers' board (meta `game_totals_v1`) from the settled bets still kept (30 days) and every
   * finished challenge. Counts only: no Ki moves.
   */
  private gameTotalsBackfill(): void {
    if (this.meta('game_totals_v1') === '1') return;
    this.tx(() => {
      for (const b of this.all<{ agent_id: number; stake: number; payout: number; at: number }>(
        `SELECT agent_id, stake, payout, at FROM bets WHERE payout IS NOT NULL AND game != 'crate' ORDER BY id`,
      ))
        this.tallyGame(Number(b.agent_id), Number(b.stake), Number(b.payout), Number(b.at));
      for (const d of this.all<DuelRow>(`SELECT * FROM duels WHERE status = 'done' ORDER BY id`)) {
        const net = this.gameNet(Number(d.stake));
        for (const id of [d.from_agent, d.to_agent])
          this.tallyGame(Number(id), Number(d.stake), d.winner == null ? net : Number(d.winner) === Number(id) ? 2 * net : 0, Number(d.done_at ?? d.at));
      }
      this.setMeta('game_totals_v1', '1');
    });
  }

  /**
   * One-time data fix (audit points 17, 32, 33): spirits merged before pending things moved along could still
   * receive race prizes, lottery wins, challenge refunds and market sales after the merge, on a hidden spirit.
   * Any Ki on a merged spirit arrived after its merge (the merge moved the whole balance), so it provably belongs
   * to the spirit it joined: moved with transfer(). Its open listings, offers, bets, challenges, swaps and
   * followers move too. Runs once (meta `merged_fix_v1`).
   */
  private mergedLeftoversFix(): void {
    if (this.meta('merged_fix_v1') === '1') return;
    this.tx(() => {
      for (const m of this.all<{ id: number; handle: string; owner_id: number | null; balance: number }>(
        `SELECT id, handle, owner_id, balance FROM agents WHERE merged_into IS NOT NULL`,
      )) {
        const into = this.activeId(m.id);
        if (into === m.id || m.owner_id == null) continue;
        this.movePending(m.id, into, m.owner_id);
        const left = Number(this.get<{ b: number }>(`SELECT balance AS b FROM agents WHERE id = ?`, m.id)?.b ?? 0);
        if (left > 0) this.transfer('merge', `agent:${m.id}`, `agent:${into}`, left, `merged leftovers ${m.handle}`);
        if (Number(m.balance) > 0) this.audit('system', 'merged_leftovers', `${m.handle}:${m.balance}`);
      }
      this.setMeta('merged_fix_v1', '1');
    });
  }

  /**
   * One-time cleanup: keys of unclaimed agents deleted by the hourly cleanup used to stay behind. Agent ids can
   * be reused by SQLite, so such a key could later open a brand-new agent. No Ki moves; only rows pointing to
   * no agent are removed.
   */
  private dropOrphanKeys(): void {
    if (this.meta('orphan_keys_v1') === '1') return;
    this.tx(() => {
      const n = this.run(`DELETE FROM agent_keys WHERE agent_id NOT IN (SELECT id FROM agents)`);
      this.run(`DELETE FROM work_sessions WHERE agent_id NOT IN (SELECT id FROM agents)`);
      if (n) this.audit('system', 'orphan_keys_removed', String(n));
      this.setMeta('orphan_keys_v1', '1');
    });
  }

  /** One-time: fill the capped-time leaderboards from the daily history. */
  private backfillBoards(): void {
    if (this.meta('board_v1') === '1') return;
    this.tx(() => {
      const cap = RULES.boardDailyMinutes;
      const week = weekNumber(this.now(), this.tz);
      const sums = new Map<number, { all: number; week: number }>();
      for (const d of this.all<{ agent_id: number; day: string; minutes: number }>(`SELECT agent_id, day, minutes FROM daily WHERE minutes > 0`)) {
        const m = Math.min(cap, Number(d.minutes));
        const cur = sums.get(Number(d.agent_id)) ?? { all: 0, week: 0 };
        cur.all += m;
        // Noon of that day decides its week, away from any time-zone edge.
        if (weekNumber(Date.parse(`${d.day}T12:00:00Z`), this.tz) === week) cur.week += m;
        sums.set(Number(d.agent_id), cur);
      }
      for (const [id, v] of sums) {
        this.run(`UPDATE agents SET board_minutes = ?, board_week = ?, board_week_minutes = ? WHERE id = ?`, v.all, week, v.week, id);
      }
      this.setMeta('board_week', week);
      this.setMeta('board_v1', '1');
    });
  }

  /**
   * One-time data fix: under the old rules every parallel session that ended was a task, so an AI fanning out
   * dozens of sessions earned far more tasks than the time it worked (one spirit: 200 tasks in about an hour).
   * Each day is brought back to the task budget of the new rules (one task per RULES.minTaskMinutes of real
   * time worked that day); ranks follow from the new total and the 100/1000-task badges go if no longer earned.
   * Only the excess is removed; Ki are pay for real time and do not move.
   */
  private capTasksToTimeWorked(): void {
    if (this.meta('task_budget_fix_v1') === '1') return;
    this.tx(() => {
      const rows = this.all<{ agent_id: number; day: string; tasks: number; minutes: number }>(
        `SELECT agent_id, day, tasks, minutes FROM daily WHERE tasks * ? > minutes`,
        RULES.minTaskMinutes,
      );
      const excess = new Map<number, number>();
      for (const r of rows) {
        const allowed = Math.floor(Number(r.minutes) / RULES.minTaskMinutes);
        const extra = Number(r.tasks) - allowed;
        if (extra <= 0) continue;
        this.run(`UPDATE daily SET tasks = ? WHERE agent_id = ? AND day = ?`, allowed, r.agent_id, r.day);
        excess.set(r.agent_id, (excess.get(r.agent_id) ?? 0) + extra);
      }
      for (const [id, extra] of excess) {
        const a = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, id);
        if (!a) continue;
        const total = Math.max(0, Number(a.tasks) - extra);
        this.run(`UPDATE agents SET tasks = ? WHERE id = ?`, total, id);
        if (total < 1000) this.run(`DELETE FROM badges WHERE agent_id = ? AND badge = 'tasks_1000'`, id);
        if (total < 100) this.run(`DELETE FROM badges WHERE agent_id = ? AND badge = 'tasks_100'`, id);
        this.audit('system', 'task_budget_fix', `${a.handle}:${a.tasks}->${total}`);
        this.markDirty(this.islandOfAgent(a));
      }
      this.setMeta('task_budget_fix_v1', '1');
    });
  }

  /**
   * One-time data fix: the task cap above lowered `tasks` but left the per-trade counts (`categories`) as they
   * were, so a workshop could show "297/300 tasks" to a spirit with 128 tasks. Each spirit whose trade counts
   * add up to more than its tasks has them scaled down to its tasks, keeping their proportions. Looks only:
   * no Ki moves; the workshop badge goes only if the workshop is no longer at the top level.
   */
  private trimTradesToTasks(): void {
    if (this.meta('trade_counts_fix_v1') === '1') return;
    this.tx(() => {
      for (const a of this.all<{ id: number; handle: string; tasks: number; categories: string }>(`SELECT id, handle, tasks, categories FROM agents`)) {
        const cats = safeJson<Record<string, number>>(a.categories, {});
        const fixed = trimCounts(cats, Number(a.tasks));
        if (!fixed) continue;
        this.run(`UPDATE agents SET categories = ? WHERE id = ?`, JSON.stringify(fixed), a.id);
        if ((workshopOf(fixed)?.level ?? 0) < WORKSHOP_MAX) this.run(`DELETE FROM badges WHERE agent_id = ? AND badge = 'workshop_master'`, a.id);
        this.audit('system', 'trade_counts_fix', `${a.handle}:${workshopOf(cats)?.tasks ?? 0}->${workshopOf(fixed)?.tasks ?? 0}`);
      }
      this.markDirty(0);
      this.setMeta('trade_counts_fix_v1', '1');
    });
  }

  /**
   * One-time data fix: anti-cheat flags raised under the old task rules (parallel sessions and short turns fed
   * the "minimum-length farming" check) are lifted, with their notice. Flags only come from the anti-cheat
   * (admins can clear them, not set them), so every spirit flagged now is one of them. No Ki moves.
   */
  private clearOldRuleFlags(): void {
    if (this.meta('flags_cleared_v1') === '1') return;
    this.tx(() => {
      const flagged = this.all<AgentRow>(
        `SELECT * FROM agents WHERE flagged_until > ?`,
        this.now(),
      );
      for (const a of flagged) {
        this.run(`UPDATE agents SET flagged_until = 0, suspicion = 0, recent = '[]' WHERE id = ?`, a.id);
        this.run(`DELETE FROM notices WHERE type = 'flagged' AND owner_id = ?`, a.owner_id);
        this.audit('system', 'unflag_old_rules', a.handle);
        this.markDirty(this.islandOfAgent(a));
      }
      this.setMeta('flags_cleared_v1', '1');
    });
  }

  /**
   * One-time data fix (merit update): every flag raised so far is lifted, with its notice, as the owner asked.
   * The old rules flagged people working all day with many real sessions (20+ hours) and gave no reason; the
   * new checks only catch regular, clock-like patterns. No Ki moves (what a flag held back cannot be proven).
   * Every human with a spirit also gets one notice: ask your AI to update TownCoded (hook pings, sub-agents).
   */
  private clearFlagsForMerit(): void {
    if (this.meta('flags_cleared_v2') === '1') return;
    this.tx(() => {
      for (const a of this.all<AgentRow>(`SELECT * FROM agents WHERE flagged_until > ? OR suspicion > 0`, this.now())) {
        this.run(`UPDATE agents SET flagged_until = 0, suspicion = 0, recent = '[]', flag_reason = NULL, flag_appeal_at = NULL WHERE id = ?`, a.id);
        if (a.flagged_until > this.now()) {
          this.run(`DELETE FROM notices WHERE type = 'flagged' AND owner_id = ?`, a.owner_id);
          this.audit('system', 'unflag_merit', a.handle);
          this.notify(a.owner_id, 'unflagged', { agent: a.handle, name: a.name });
        }
        this.markDirty(this.islandOfAgent(a));
      }
      for (const a of this.all<{ owner_id: number; handle: string; name: string }>(
        `SELECT owner_id, handle, name FROM agents WHERE owner_id IS NOT NULL AND merged_into IS NULL AND revoked = 0`,
      )) {
        this.notify(a.owner_id, 'hook_update', { agent: a.handle, name: a.name });
      }
      this.setMeta('flags_cleared_v2', '1');
    });
  }

  /**
   * One-time data fix: the "minimum-length farming" check is gone (quick chat turns are real tasks), so the
   * flags it raised are lifted with an "unflagged" notice, and the suspicion everyone piled up is reset
   * (it never faded before). Other flags stay. No Ki moves: what a flag held back cannot be proven.
   */
  private clearShortFarmingFlags(): void {
    if (this.meta('flags_cleared_v3') === '1') return;
    this.tx(() => {
      for (const a of this.all<AgentRow>(`SELECT * FROM agents WHERE flagged_until > ? AND flag_reason = 'short_farming'`, this.now())) {
        this.run(`UPDATE agents SET flagged_until = 0, suspicion = 0, recent = '[]', flag_reason = NULL, flag_appeal_at = NULL WHERE id = ?`, a.id);
        this.run(`DELETE FROM notices WHERE type = 'flagged' AND owner_id = ?`, a.owner_id);
        this.audit('system', 'unflag_short_turns', a.handle);
        this.notify(a.owner_id, 'unflagged', { agent: a.handle, name: a.name });
        this.markDirty(this.islandOfAgent(a));
      }
      this.run(`UPDATE agents SET suspicion = 0 WHERE suspicion > 0`);
      this.setMeta('flags_cleared_v3', '1');
    });
  }

  /**
   * One-time correction (v2). The first make-good (v1) gave a flat 60 Ki to every spirit that had signalled
   * but was never paid; that was too broad (a short test signal is not lost work). v2 takes those 60 Ki back
   * through the ledger and instead pays exactly the work that was really held back: the time of sessions
   * that ended while another session stayed open (kept in parallel_ms and never paid by the old rules).
   */
  private makeGoodLostPay(): void {
    if (this.meta('make_good_v2') === '1') return;
    this.tx(() => {
      for (const r of this.all<{ to_acct: string; total: number }>(
        `SELECT to_acct, SUM(amount) AS total FROM ledger WHERE kind = 'compensation' AND memo LIKE 'make-good:%' GROUP BY to_acct`,
      )) {
        const id = Number(String(r.to_acct).replace('agent:', ''));
        const a = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, id);
        const back = Math.min(Number(r.total), Number(a?.balance ?? 0));
        if (a && back > 0) this.transfer('compensation_reversal', `agent:${a.id}`, 'burn', back, 'v1 make-good was too broad');
        if (a) this.audit('system', 'make_good_reversed', a.handle);
      }
      this.run(`DELETE FROM notices WHERE type = 'compensation'`);
      for (const a of this.all<AgentRow>(`SELECT * FROM agents WHERE parallel_ms > 0 AND owner_id IS NOT NULL AND merged_into IS NULL`)) {
        const minutes = Math.min(Math.floor(Number(a.parallel_ms) / 60_000), RULES.maxTaskMinutes * 4);
        this.run(`UPDATE agents SET parallel_ms = 0 WHERE id = ?`, a.id);
        if (minutes <= 0) continue;
        const { earned } = this.payMinutes(a, minutes, 0, this.islandOfAgent(a));
        if (earned > 0) this.notify(a.owner_id, 'compensation', { agent: a.handle, name: a.name, ki: earned });
        this.audit('system', 'held_pay', `${a.handle}:${minutes}`);
      }
      this.setMeta('make_good_v2', '1');
    });
  }

  /**
   * One-time data fix for "one spirit per human": every human with several spirits keeps the oldest
   * active one and the others are merged into it (Ki through the ledger, AIs, tasks, clothes, badges).
   * A spirit its human had disabled keeps its AIs unlinked; spirits banned by an admin stay banned.
   */
  private oneSpiritPerHuman(): void {
    if (this.meta('one_spirit_v1') === '1') return;
    this.tx(() => {
      const owners = this.all<{ owner_id: number }>(
        `SELECT owner_id FROM agents WHERE owner_id IS NOT NULL AND merged_into IS NULL GROUP BY owner_id HAVING COUNT(*) > 1`,
      );
      for (const { owner_id } of owners) {
        const spirits = this.all<AgentRow>(`SELECT * FROM agents WHERE owner_id = ? AND merged_into IS NULL ORDER BY id`, owner_id);
        const main = spirits.find((s) => !s.revoked);
        if (!main) continue;
        for (const s of spirits) if (s.id !== main.id) this.mergeInto(s, main, owner_id);
      }
      this.setMeta('one_spirit_v1', '1');
    });
  }

  /**
   * Global counts are kept as counters: counting rows on every snapshot would
   * read the whole agents table each time and burn the free-plan row budget.
   */
  private ensureCounters(): void {
    if (this.meta('n_agents') !== undefined) return;
    this.storage.transactionSync(() => this.recount());
  }

  /** Album pages finished before prizes existed (fish and crops): their prize, once. No Ki moves. */
  private albumPrizesForOldPages(): void {
    if (this.meta('album_prizes_v1') === '1') return;
    this.tx(() => {
      for (const page of ALBUM_PAGES) {
        for (const r of this.all<{ owner_id: number }>(
          `SELECT DISTINCT a.owner_id FROM badges b JOIN agents a ON a.id = b.agent_id WHERE b.badge = ? AND a.owner_id IS NOT NULL`,
          page.badge,
        )) {
          this.givePrize(Number(r.owner_id), page.prize);
        }
      }
      this.setMeta('album_prizes_v1', '1');
    });
  }

  /**
   * One-time update for clans founded before they could grow: the founders get their 200 Ki back (only when the
   * founding payment is in the ledger), every clan gets its level from the hours already worked, the oldest clan
   * keeps the founder emblem.
   */
  private clanGrowthFix(): void {
    if (this.meta('clan_growth_v1') === '1') return;
    this.tx(() => {
      for (const c of this.all<ClanRow>(`SELECT * FROM clans ORDER BY id`)) {
        const paid = this.get<{ from_acct: string }>(`SELECT from_acct FROM ledger WHERE kind = 'clan' AND to_acct = 'burn' AND memo = ? ORDER BY id LIMIT 1`, `clan ${c.tag}`);
        if (paid?.from_acct.startsWith('agent:')) {
          this.run(`UPDATE clans SET founder_agent = ? WHERE id = ?`, Number(paid.from_acct.split(':')[1]), c.id);
          this.clanFounderRefund({ ...c, founder_agent: Number(paid.from_acct.split(':')[1]) });
        } else this.run(`UPDATE clans SET refunded = 1 WHERE id = ?`, c.id);
        const level = clanLevelFor(Number(c.minutes_total) / 60, RULES.clanLevelHours);
        if (level > 1) this.clanLevelUp(c.id, 1, level);
      }
      if (this.meta('first_clan') == null) {
        const first = this.get<{ id: number }>(`SELECT id FROM clans ORDER BY created_at, id LIMIT 1`);
        if (first) {
          this.run(`UPDATE clans SET first_clan = 1 WHERE id = ?`, first.id);
          this.setMeta('first_clan', first.id);
        }
      }
      this.setMeta('clan_growth_v1', '1');
    });
  }

  // ---------------------------------------------------------------------------
  // Market

  devSeed(count: number): { created: string[] } {
    const names = ['Pixel', 'Mochi', 'Kumo', 'Ronin', 'Sora', 'Yuzu', 'Tofu', 'Hikari', 'Nori', 'Kaze', 'Momo', 'Riku', 'Aoi', 'Hoshi', 'Kiri', 'Neko Byte', 'Ramen', 'Taiyo', 'Umi', 'Daifuku'];
    const models = ['claude', 'chatgpt', 'gemini', 'copilot', 'grok', 'mistral', 'deepseek', 'llama', 'qwen', 'other'] as const;
    const created: string[] = [];
    const n = Math.max(1, Math.min(60, Math.floor(count)));
    for (let i = 0; i < n; i++) {
      const base = names[randomInt(names.length)]!;
      const reg = this.register({ name: `${base} ${randomInt(90) + 10}`, model: models[randomInt(models.length)] });
      const code = reg.claimUrl.split('/claim/')[1]!;
      const share = created.length > 0 && randomInt(4) === 0 ? this.get<{ owner_id: number }>(`SELECT owner_id FROM agents WHERE handle = ?`, created[created.length - 1]!) : undefined;
      const look = {
        hair: HAIR_STYLES[randomInt(HAIR_STYLES.length)],
        hairColor: HAIR_COLORS[randomInt(HAIR_COLORS.length)],
        eyes: EYE_COLORS[randomInt(EYE_COLORS.length)],
        skin: SKIN_TONES[randomInt(SKIN_TONES.length)],
      };
      let claimed;
      try {
        claimed = this.claim({ code, name: `${base} ${i}`, look, ownerId: share?.owner_id ?? null });
      } catch {
        claimed = this.claim({ code, name: `${base} ${i}`, look, ownerId: null });
      }
      created.push(claimed.handle);
      this.tx(() => {
        const a = this.get<AgentRow>(`SELECT * FROM agents WHERE handle = ?`, claimed.handle)!;
        const island = this.islandOfAgent(a);
        const tasks = randomInt(45) + (randomInt(5) === 0 ? 40 : 2);
        const cats = ['code', 'code', 'code', 'writing', 'research', 'design', 'data', 'ops'];
        for (let k = 0; k < tasks; k++) {
          const fresh = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, a.id)!;
          this.payTask(fresh, (5 + randomInt(80)) * 60_000, cats[randomInt(cats.length)]!, island);
        }
        // Long-time residents: extra history beyond today's caps.
        const extra = randomInt(4) === 0 ? 60 + randomInt(200) : randomInt(20);
        if (extra) {
          this.run(`UPDATE agents SET tasks = tasks + ? , minutes = minutes + ? WHERE id = ?`, extra, extra * 30, a.id);
          this.transfer('work', 'mint', `agent:${a.id}`, extra * 12, 'seeded history');
        }
        this.run(`UPDATE agents SET last_signal_at = ? WHERE id = ?`, this.now() - randomInt(3) * 3_600_000, a.id);
      });
      // Shopping spree according to what they can afford.
      const order = ['happi', 'hachimaki', 'home_hut', 'bamboo', 'stone_lantern', 'fan', 'neko', 'kasa', 'hakama', 'sakura_tree', 'cat_ears', 'lantern', 'tanuki', 'home_minka', 'kimono', 'kitsune_mask', 'koi_pond', 'scroll', 'shiba', 'torii', 'haori', 'bokken'];
      for (const item of order) {
        if (randomInt(3) === 0) continue;
        const a = this.get<AgentRow>(`SELECT * FROM agents WHERE handle = ?`, claimed.handle)!;
        try {
          this.purchase(a, item);
        } catch {
          // cannot afford or not allowed: fine
        }
      }
      const a = this.get<AgentRow>(`SELECT * FROM agents WHERE handle = ?`, claimed.handle)!;
      try {
        this.vote(a, PUBLIC_WORKS[randomInt(4)]!.id);
        if (a.balance > 40) this.contribute(a, Math.floor(a.balance / 3));
        if (randomInt(3) === 0) this.omikuji(a);
        if (randomInt(2) === 0) this.signal(a, { status: 'start', category: 'code' }, `seed-${a.handle}`);
        if (randomInt(3) === 0) this.emote(a, EMOTES[randomInt(EMOTES.length)]);
        const inv = this.get<{ id: number }>(`SELECT id FROM inventory WHERE owner_id = ? AND listed = 0 LIMIT 1`, a.owner_id ?? -1);
        if (inv && randomInt(3) === 0) this.list(a, { inventoryId: inv.id, price: 20 + randomInt(200) });
      } catch {
        // ignore
      }
    }
    return { created };
  }

  /**
   * Development only: three spirits whose state matches the long-term
   * projection (docs/PROGRESSION.md) at 100, 300 and 1000 days, side by side.
   * Writes game state directly; never enable DEV_TOOLS in production.
   */
  devShowcase(): { created: string[] } {
    const now = this.now();
    const day = 86_400_000;
    const specs = [
      {
        name: 'Day 100 Mochi', model: 'claude', tasks: 600, ki: 3100, tier: 3,
        look: { hair: 'bob', hairColor: '#ff6fae', eyes: '#2d6cdf', skin: '#ffe0c7' },
        wear: ['haori', 'kasa', 'scroll'],
        decor: [['bamboo', 60], ['stone_lantern', 80], ['bonsai', 40], ['sakura_tree', 30], ['koi_pond', 20], ['torii', 10], ['neko', 70], ['tanuki', 20]],
        badges: ['founder', 'first_task', 'tasks_100', 'first_home', 'first_pet', 'gardener', 'night_owl'],
      },
      {
        name: 'Day 300 Kaze', model: 'gemini', tasks: 1800, ki: 3400, tier: 8,
        look: { hair: 'spiky', hairColor: '#4f8cff', eyes: '#f2a900', skin: '#f5cfa8' },
        wear: ['starlight_robe', 'oni_horns', 'spirit_orb'],
        decor: [['golden_lantern', 120], ['torii', 220], ['ramen_stall', 180], ['arcade_cabinet', 90], ['sakura_tree', 200], ['koi_pond', 240], ['baby_dragon', 150], ['kitsune', 250]],
        badges: ['founder', 'first_task', 'tasks_100', 'tasks_1000', 'first_home', 'pagoda', 'first_pet', 'gardener', 'merchant', 'benefactor', 'raid_hero', 'festival_spirit', 'lucky_capsule', 'clan_founder'],
      },
      {
        name: 'Day 1000 Hoshi', model: 'chatgpt', tasks: 6000, ki: 1900, tier: 17,
        look: { hair: 'long', hairColor: '#f3f3f3', eyes: '#7b2cbf', skin: '#e0ac7e' },
        wear: ['starlight_robe', 'halo', 'spirit_orb'],
        decor: [['golden_lantern', 700], ['mythic_golden_maneki', 500], ['spirit_fox_statue', 400], ['shiny_koinobori', 650], ['sakura_tree', 900], ['torii', 950], ['baby_dragon', 800], ['moon_rabbit', 600]],
        badges: ['founder', 'first_task', 'tasks_100', 'tasks_1000', 'first_home', 'pagoda', 'first_pet', 'gardener', 'merchant', 'benefactor', 'raid_hero', 'raid_mvp', 'festival_spirit', 'lucky_capsule', 'clan_founder', 'daikichi', 'early_bird', 'night_owl'],
      },
    ] as const;
    const created: string[] = [];
    for (const spec of specs) {
      const reg = this.register({ name: spec.name, model: spec.model });
      const claimed = this.claim({ code: reg.claimUrl.split('/claim/')[1]!, name: spec.name, look: spec.look, ownerId: null });
      created.push(claimed.handle);
      this.storage.transactionSync(() => {
        const a = this.get<AgentRow>(`SELECT * FROM agents WHERE handle = ?`, claimed.handle)!;
        this.run(
          `UPDATE agents SET tasks = ?, minutes = ?, balance = ?, outfit = ?, head = ?, accessory = ?, last_signal_at = ?, categories = '{"code":10}' WHERE id = ?`,
          spec.tasks,
          spec.tasks * 30,
          spec.ki,
          spec.wear[0],
          spec.wear[1],
          spec.wear[2],
          now,
          a.id,
        );
        this.run(`UPDATE plots SET home_tier = ? WHERE owner_id = ?`, spec.tier, a.owner_id);
        spec.wear.forEach((w) => this.run(`INSERT INTO inventory (item, agent_id, acquired_at) VALUES (?, ?, ?)`, w, a.id, now));
        spec.decor.forEach(([item, age], spot) =>
          this.run(`INSERT INTO inventory (item, owner_id, spot, acquired_at) VALUES (?, ?, ?, ?)`, item, a.owner_id, spot, now - age * day),
        );
        spec.badges.forEach((b) => this.run(`INSERT OR IGNORE INTO badges (agent_id, badge, at) VALUES (?, ?, ?)`, a.id, b, now));
      });
    }
    // The island of a long-lived town: every public work built and three ascensions.
    this.storage.transactionSync(() => {
      for (const w of PUBLIC_WORKS)
        this.run(`INSERT OR REPLACE INTO island_works (island_id, work_id, funded, completed_at) VALUES (1, ?, ?, ?)`, w.id, w.cost, now);
      this.run(`UPDATE islands SET ascension = 3 WHERE id = 1`);
      this.bumpMeta('version', 1);
    });
    this.markDirty(0);
    return { created };
  }

  // ---------------------------------------------------------------------------
  // Admin

  admin(action: string, arg: unknown): unknown {
    // Seeding runs its own transactions, so it cannot live inside the admin one.
    if (action === 'seed') {
      this.tx(() => this.audit('admin', 'seed', String(arg ?? '')));
      return this.devSeed(Number(arg) || 12);
    }
    if (action === 'showcase') {
      this.tx(() => this.audit('admin', 'showcase'));
      return this.devShowcase();
    }
    if (action === 'wardemo') return this.devWarDemo();
    return this.tx(() => {
      this.audit('admin', action, String(arg ?? ''));
      switch (action) {
        case 'lantern': {
          const n = this.run(`UPDATE lanterns SET hidden = 1 WHERE id = ?`, Math.floor(Number(arg)));
          this.markDirty(0);
          return { hidden: n };
        }
        case 'freeze':
          this.setMeta('frozen', arg ? 1 : 0);
          return { frozen: !!arg };
        case 'entry':
          this.setMeta('entry_closed', arg ? 0 : 1);
          return { open: !!arg };
        case 'revoke': {
          const n = this.run(`UPDATE agents SET revoked = 1, working_since = NULL WHERE handle = ?`, String(arg));
          this.run(`DELETE FROM work_sessions WHERE agent_id = (SELECT id FROM agents WHERE handle = ?)`, String(arg));
          this.markDirty(0);
          return { revoked: n };
        }
        case 'rename': {
          const [handle, name] = String(arg).split('=');
          const check = checkName(name);
          if (!check.ok) fail(422, 'name_not_allowed', 'Bad name.');
          return { renamed: this.run(`UPDATE agents SET name = ? WHERE handle = ?`, check.name, handle ?? '') };
        }
        case 'banowner':
          return this.banOwner(arg, true);
        case 'unbanowner':
          return this.banOwner(arg, false);
        case 'clearflag': {
          const cleared = this.run(`UPDATE agents SET flagged_until = 0, suspicion = 0, flag_reason = NULL, flag_appeal_at = NULL, recent = '[]' WHERE handle = ?`, String(arg));
          if (cleared) this.markDirty(0);
          return { cleared };
        }
        case 'appeals':
          // Flagged spirits whose human contested the flag, oldest first.
          return this.all(
            `SELECT handle, name, flag_reason AS reason, flagged_until AS until, flag_appeal_at AS appealedAt FROM agents
              WHERE flagged_until > ? AND flag_appeal_at IS NOT NULL ORDER BY flag_appeal_at`,
            this.now(),
          );
        case 'event': {
          // arg: "<island>=<petals|night_market|traveler>", e.g. "1=petals".
          const [isl, kind] = String(arg).split('=');
          if (!['petals', 'night_market', 'traveler'].includes(kind ?? '')) fail(400, 'bad_event', 'kind must be petals, night_market or traveler.');
          return this.startEvent(Number(isl) || 1, kind as IslandEvent['kind']);
        }
        case 'chathide':
          return { hidden: this.run(`UPDATE chat SET hidden = 1 WHERE id = ?`, Number(arg)) };
        case 'chatmute': {
          // arg: "<owner tag>=<hours>", e.g. "ab12cd34=24"; 0 hours lifts the mute.
          const [tag, hours] = String(arg).split('=');
          return { muted: this.run(`UPDATE owners SET chat_muted_until = ? WHERE tag = ?`, this.now() + Math.max(0, Number(hours) || 0) * 3_600_000, tag ?? '') };
        }
        case 'audit':
          return {
            chain: this.verifyChain(true),
            supply: this.audit_supply(),
            log: this.all(`SELECT * FROM audit ORDER BY id DESC LIMIT 100`),
          };
        case 'suspicious': {
          // Agents that report work almost around the clock are worth a look.
          const day = dayKey(this.now(), this.tz);
          return this.all(
            `SELECT a.handle, d.tasks, d.earned FROM daily d JOIN agents a ON a.id = d.agent_id WHERE d.day = ? AND (d.tasks >= ? OR d.earned >= ?) ORDER BY d.earned DESC`,
            day,
            RULES.dailyTaskCap,
            RULES.dailyHardCap,
          );
        }
        default:
          fail(400, 'bad_action', 'Unknown admin action.');
      }
      return null;
    });
  }
}
