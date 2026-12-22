import { ITEMS, ITEM_BY_ID, RULES, abyssWeek, deepScore, familiarStage, isMountKind, isWearSlot, readDeep, type AbyssBoss, type AbyssCard, type AbyssPrize, type AbyssRow, type Pal } from '@towncoded/shared';
import { EnginePath } from './path.js';
import { fail, type AgentRow } from './types.js';
import { dayKey, weekNumber, weekStartAfter } from './util.js';

const R = RULES.abyss;
/** Prizes given once and for all are kept under this week. */
const EVER = 0;
const R_FLOORS = R.prize.ki.length;

/** The upside-down pagoda: who may go down today, what each floor pays, the seals and what they buy, the best of the week. The descent itself lives in `Abyss`, in memory. */
export abstract class EngineAbyss extends EnginePath {
  abyssWeekNow(): number {
    return weekNumber(this.now(), this.tz);
  }

  /** Descents still open today: one is free, then one for each task finished by the AI, up to `more`. */
  private abyssLeft(ownerId: number) {
    const day = dayKey(this.now(), this.tz);
    const used = this.get<{ n: number }>(`SELECT COUNT(*) AS n FROM abyss_runs WHERE owner_id = ? AND day = ? AND done = 1`, ownerId, day)!.n;
    const tasks = this.get<{ n: number | null }>(`SELECT SUM(d.tasks) AS n FROM agents a JOIN daily d ON d.agent_id = a.id WHERE a.owner_id = ? AND d.day = ?`, ownerId, day)!.n ?? 0;
    const open = R.free + Math.min(R.more, Number(tasks));
    return { left: Math.max(0, open - used), more: R.free + R.more - open };
  }
  private abyssGot(ownerId: number, week: number): Set<string> {
    return new Set(this.all<{ key: string }>(`SELECT key FROM abyss_prizes WHERE owner_id = ? AND week = ?`, ownerId, week).map((r) => r.key));
  }
  private sealsOf(ownerId: number): number {
    return Number(this.get<{ seals: number }>(`SELECT seals FROM owners WHERE id = ?`, ownerId)?.seals ?? 0);
  }
  /** Beat a master once: the nightmare is open. */
  abyssHard(ownerId: number): boolean {
    return [...this.abyssGot(ownerId, EVER)].some((k) => k.startsWith('mask:'));
  }
  protected everDescended(ownerId: number): boolean {
    return !!this.get(`SELECT 1 FROM abyss_runs WHERE owner_id = ? LIMIT 1`, ownerId);
  }

  /** The familiar that goes down with this human: the one whose AI has worked the most. */
  abyssPal(ownerId: number): Pal | null {
    const a = this.mainSpirit(ownerId);
    const k = a && this.get<{ model: string; minutes: number }>(`SELECT model, minutes FROM agent_keys WHERE agent_id = ? AND revoked = 0 ORDER BY minutes DESC, id LIMIT 1`, a.id);
    return k ? { model: k.model, stage: familiarStage(Number(k.minutes)) } : null;
  }

  /** May this human go down now? Throws when not. */
  abyssAllowed(ownerId: number, hard: boolean): void {
    if (this.abyssLeft(ownerId).left <= 0) fail(409, 'abyss_spent', 'No descents left today: the next one opens when your AI finishes a task, or tomorrow.');
    if (hard && !this.abyssHard(ownerId)) fail(409, 'abyss_locked', 'The nightmare opens after the first victory.');
  }

  /** Writes down who goes in. A descent cut by a restart of the world is never `done`, so it is not counted. */
  abyssStart(owners: readonly number[], hard: boolean): Map<number, number> {
    const now = this.now(), week = this.abyssWeekNow(), day = dayKey(now, this.tz);
    return this.tx(() => {
      const team = this.get<{ n: number | null }>(`SELECT MAX(team) AS n FROM abyss_runs`)!.n ?? 0;
      const ids = new Map<number, number>();
      for (const o of owners) ids.set(o, this.get<{ id: number }>(`INSERT INTO abyss_runs (team, owner_id, week, day, party, hard, at) VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id`, Number(team) + 1, o, week, day, owners.length, hard ? 1 : 0, now)!.id);
      return ids;
    });
  }
  /** It is over for this player. */
  abyssEnd(run: number, floor: number, won: boolean, ms: number): boolean {
    return this.tx(() => {
      const r = this.get<{ owner_id: number; week: number; party: number; done: number }>(`SELECT owner_id, week, party, done FROM abyss_runs WHERE id = ?`, run);
      if (!r || r.done) return false;
      const fair = won && ms >= R.minMs;
      const before = this.get<{ ms: number | null }>(`SELECT MIN(ms) AS ms FROM abyss_runs WHERE owner_id = ? AND week = ? AND won = 1 AND (party > 1) = ?`, r.owner_id, r.week, r.party > 1 ? 1 : 0)!.ms;
      this.run(`UPDATE abyss_runs SET floor = ?, won = ?, ms = ?, done = 1 WHERE id = ?`, floor, fair ? 1 : 0, Math.round(ms), run);
      if (!won) return false;
      const a = this.mainSpirit(r.owner_id);
      if (a) this.event(this.islandOfAgent(a), 'abyss_won', a.id, { boss: abyssWeek(r.week).boss, party: r.party });
      return fair && (before == null || ms < before);
    });
  }

  /**
   * A floor below the bottom is won. Tokens and seals once a week each, down to `paid`; how deep one has got is kept for the
   * board of the week, one row each.
   */
  abyssDeeper(owners: readonly number[], week: number, floor: number, ms: number): Map<number, AbyssPrize> {
    const out = new Map<number, AbyssPrize>(), d = R.deep;
    this.tx(() => {
      for (const o of owners) {
        const a = this.mainSpirit(o);
        if (!a) continue;
        const got: AbyssPrize = { ki: 0, tokens: 0, seals: 0 };
        if (floor <= d.paid && this.run(`INSERT OR IGNORE INTO abyss_prizes (owner_id, week, key) VALUES (?, ?, ?)`, o, week, `f${floor}`) > 0) {
          got.tokens = d.tokens;
          if (floor % R_FLOORS === 0) got.seals = d.seals;
          this.run(`UPDATE owners SET tokens = tokens + ?, seals = seals + ? WHERE id = ?`, got.tokens, got.seals, o);
        }
        if (this.keepBest('pit', week, a.id, deepScore(floor, ms))) got.deepest = true;
        out.set(o, got);
      }
    });
    return out;
  }
  /** Back from below the bottom: the island hears how far they got. */
  abyssBack(owners: readonly number[], floor: number): void {
    const a = owners.length ? this.mainSpirit(owners[0]!) : null;
    if (a) this.tx(() => this.event(this.islandOfAgent(a), 'abyss_deep', a.id, { floor, party: owners.length }));
  }

  /** A floor is won: everybody gets its prize, once a week each. `week` is the one the descent began in. */
  abyssCleared(owners: readonly number[], week: number, floor: number, hard: boolean): Map<number, AbyssPrize> {
    const out = new Map<number, AbyssPrize>();
    const p = R.prize, boss = abyssWeek(week).boss, day = dayKey(this.now(), this.tz);
    this.tx(() => {
      const fresh = new Set<number>();
      const once = (o: number, w: number, key: string) => this.run(`INSERT OR IGNORE INTO abyss_prizes (owner_id, week, key) VALUES (?, ?, ?)`, o, w, key) > 0;
      for (const o of owners) {
        const a = this.mainSpirit(o);
        if (!a) continue;
        const got: AbyssPrize = { ki: 0, tokens: 0, seals: 0 };
        if (once(o, week, `f${floor}`)) {
          got.ki += p.ki[floor - 1]!;
          if (floor === 6) {
            fresh.add(o);
            got.tokens += p.tokens;
            got.seals += p.seals;
          }
        }
        if (floor === 6 && hard && once(o, week, 'hard')) {
          got.ki += p.hardKi;
          got.tokens += p.hardTokens;
          got.seals += p.hardSeals;
        }
        if (floor === 6 && once(o, EVER, `mask:${boss}`)) {
          got.item = `abyss_mask_${boss}`;
          this.abyssItem(a, got.item);
        }
        out.set(o, got);
      }
      // Whoever had already won and helped a friend win for the first time this week.
      if (fresh.size) for (const [o, got] of out) if (!fresh.has(o) && once(o, week, `help:${day}`)) Object.assign(got, { tokens: got.tokens + p.help, help: true });
      for (const [o, got] of out) {
        const a = this.mainSpirit(o)!;
        if (got.ki && this.meta('frozen') !== '1') this.transfer('abyss', 'mint', `agent:${a.id}`, got.ki, `week ${week} floor ${floor}${hard ? ' hard' : ''}`);
        // Outside the cap of the day, like the season path.
        if (got.tokens || got.seals) this.run(`UPDATE owners SET tokens = tokens + ?, seals = seals + ? WHERE id = ?`, got.tokens, got.seals, o);
      }
    });
    return out;
  }

  /** One of each: clothes are worn at once, a mount comes as an egg, a decoration finds its place. */
  private abyssItem(a: AgentRow, id: string): void {
    const { slot } = ITEM_BY_ID.get(id)!;
    this.markDirty(this.islandOfAgent(a));
    if (isWearSlot(slot)) {
      if (this.get(`SELECT 1 FROM inventory WHERE item = ? AND agent_id = ?`, id, a.id)) return;
      this.run(`INSERT INTO inventory (item, agent_id, acquired_at) VALUES (?, ?, ?)`, id, a.id, this.now());
      if (isMountKind(id)) return void this.layEgg(a.id, id);
      this.run(`UPDATE agents SET ${slot} = ? WHERE id = ?${slot === 'head' ? ' AND head IS NULL' : ''}`, id, a.id);
    } else this.run(`INSERT INTO inventory (item, owner_id, spot, acquired_at) VALUES (?, ?, ?, ?)`, id, a.owner_id, this.freeSpot(a.owner_id!), this.now());
  }

  abyssShop(a: AgentRow) {
    const mine = new Set(this.all<{ item: string }>(`SELECT DISTINCT item FROM inventory WHERE agent_id = ? OR owner_id = ?`, a.id, a.owner_id).map((r) => r.item));
    return ITEMS.filter((i) => i.seals).map((i) => ({ id: i.id, seals: i.seals!, owned: mine.has(i.id) }));
  }
  abyssBuy(agent: AgentRow, itemId: unknown) {
    return this.tx(() => {
      const a = this.mainSpirit(agent.owner_id!)!;
      const item = ITEM_BY_ID.get(String(itemId));
      if (!item?.seals) return fail(404, 'unknown_item', 'The gate does not have that.');
      if (this.abyssShop(a).find((i) => i.id === item.id)!.owned) fail(409, 'already_owned', 'You have it already.');
      if (this.sealsOf(a.owner_id!) < item.seals) fail(402, 'few_seals', `It costs ${item.seals} seals.`);
      if (!isWearSlot(item.slot) && this.storageFull(a.owner_id!)) fail(409, 'storage_full', 'Your storage is full.');
      this.run(`UPDATE owners SET seals = seals - ? WHERE id = ?`, item.seals, a.owner_id);
      this.abyssItem(a, item.id);
      this.event(this.islandOfAgent(a), 'abyss_buy', a.id, { item: item.id });
      return this.abyssCard(a);
    });
  }

  private abyssRows(week: number, team: boolean): AbyssRow[] {
    // The best descent of each spirit alone, or of each group.
    const rows = this.all<{ team: number; ms: number; hard: number; handles: string; names: string; who: string }>(
      `SELECT r.team, MIN(r.ms) AS ms, r.hard, GROUP_CONCAT(a.handle, '|') AS handles, GROUP_CONCAT(a.name, '|') AS names, GROUP_CONCAT(r.owner_id) AS who
         FROM (SELECT * FROM abyss_runs WHERE week = ? AND won = 1 AND party ${team ? '> 1' : '= 1'} ORDER BY team, owner_id) r
         JOIN agents a ON a.id = (SELECT id FROM agents WHERE owner_id = r.owner_id AND revoked = 0 AND merged_into IS NULL ORDER BY id LIMIT 1)
        GROUP BY r.team ORDER BY ms LIMIT 200`,
      week,
    );
    const seen = new Set<string>();
    return rows.filter((r) => !seen.has(r.who) && seen.add(r.who)).slice(0, R.board).map((r) => ({ names: r.names.split('|'), handles: r.handles.split('|'), ms: r.ms, hard: !!r.hard }));
  }

  abyssCard(agent: AgentRow): AbyssCard & { endsAt: number; shop: ReturnType<EngineAbyss['abyssShop']> } {
    const a = this.mainSpirit(agent.owner_id!)!, o = a.owner_id!, week = this.abyssWeekNow();
    const got = this.abyssGot(o, week), ever = this.abyssGot(o, EVER), { boss, curse } = abyssWeek(week);
    const best = (team: boolean) => this.get<{ ms: number | null }>(`SELECT MIN(ms) AS ms FROM abyss_runs WHERE owner_id = ? AND week = ? AND won = 1 AND party ${team ? '> 1' : '= 1'}`, o, week)!.ms ?? null;
    const masks = [...ever].filter((k) => k.startsWith('mask:')).map((k) => k.slice(5) as AbyssBoss);
    return {
      week, boss, curse, endsAt: weekStartAfter(this.now(), 1, this.tz), ...this.abyssLeft(o), seals: this.sealsOf(o), paid: [1, 2, 3, 4, 5, 6].filter((n) => got.has(`f${n}`)), hardPaid: got.has('hard'), hard: masks.length > 0, masks,
      best: { solo: best(false), team: best(true) }, solo: this.abyssRows(week, false), team: this.abyssRows(week, true), deep: this.bests('pit', week, R.board).map(({ score, ...r }) => ({ ...r, ...readDeep(score) })), shop: this.abyssShop(a),
    };
  }

  override tick(): ReturnType<EnginePath['tick']> {
    const r = super.tick();
    const week = this.abyssWeekNow();
    if (Number(this.meta('abyss_week')) !== week) {
      this.setMeta('abyss_week', week);
      this.run(`DELETE FROM abyss_runs WHERE week < ?`, week - R.keepWeeks);
      this.run(`DELETE FROM abyss_prizes WHERE week > 0 AND week < ?`, week - R.keepWeeks);
    }
    return r;
  }
}
