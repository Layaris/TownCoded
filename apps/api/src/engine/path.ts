import { PATH_STEPS, RULES, isWearSlot, pathPrizes, pathStepDays, seasonAt, seasonSpan, seasonTheme, ITEM_BY_ID, type PathPrize, type PathView } from '@towncoded/shared';
import { EngineGame } from './game.js';
import { GameError, fail, type AgentRow } from './types.js';
import { dayKey } from './util.js';

/** What came out of one or more steps. */
export interface PathGot {
  ki: number;
  tokens: number;
  capsules: { item: string; rarity: string }[];
  items: { item: string; worn: boolean; stored: boolean }[];
}

/**
 * The season path: a prize every few active days, per human. An active day is one with work of the AI (`daily`) or with
 * a daily mission done (`path_days`); it is counted when read, so there is nothing to keep up to date.
 */
export abstract class EnginePath extends EngineGame {
  /** Days, steps collected and items of the season already owned, in one query of a few dozen rows. */
  private pathState(ownerId: number, season: number) {
    const { from, to } = seasonSpan(season);
    const first = dayKey(from, this.tz), end = dayKey(to, this.tz);
    const r = this.get<{ days: number; today: number | null; taken: number | null; own: string | null }>(
      `SELECT COUNT(*) AS days, MAX(day = ?) AS today,
              (SELECT taken FROM path_steps WHERE owner_id = ? AND season = ?) AS taken,
              (SELECT GROUP_CONCAT(DISTINCT item) FROM inventory
                WHERE item LIKE 'path_%' AND agent_id IN (SELECT id FROM agents WHERE owner_id = ?)) AS own
         FROM (SELECT d.day FROM agents a JOIN daily d ON d.agent_id = a.id
                WHERE a.owner_id = ? AND d.day >= ? AND d.day < ? AND (d.minutes > 0 OR d.tasks > 0)
               UNION SELECT day FROM path_days WHERE owner_id = ? AND day >= ? AND day < ?)`,
      dayKey(this.now(), this.tz), ownerId, season, ownerId, ownerId, first, end, ownerId, first, end,
    )!;
    return { days: Number(r.days), today: Number(r.today ?? 0) === 1, taken: Number(r.taken ?? 0), own: new Set([...(r.own?.split(',') ?? []), ...this.things(ownerId).map((i) => i.item)]) };
  }

  pathView(ownerId: number, season = seasonAt(this.now())): PathView {
    const s = this.pathState(ownerId, season);
    const theme = seasonTheme(season);
    return {
      season,
      theme,
      endsAt: seasonSpan(season).to,
      days: s.days,
      today: s.today,
      steps: pathPrizes(theme).map((prize, i) => {
        const taken = (s.taken & (1 << i)) !== 0;
        const at = pathStepDays(i + 1);
        return {
          step: i + 1,
          at,
          // An item kept from another year is not given twice: tokens come in its place.
          prize: !taken && prize.item && s.own.has(prize.item) ? { tokens: RULES.path.again } : prize,
          state: taken ? 'taken' : s.days >= at ? 'ready' : 'ahead',
        };
      }),
    };
  }

  /** The human collects one step. `season` is the one the page shows: a page left open over the change is refused. */
  pathCollect(agent: AgentRow, season: unknown, step: unknown): { ok: true; got: PathGot; path: PathView } {
    if (this.meta('frozen') === '1') fail(503, 'economy_frozen', 'The economy is paused for maintenance.');
    const now = seasonAt(this.now());
    if (!Number.isInteger(step) || Number(step) < 1 || Number(step) > PATH_STEPS) fail(400, 'bad_step', `step must be 1-${PATH_STEPS}.`);
    if (season !== now) fail(409, 'path_season', 'That season is over: its prizes come by themselves.');
    const a = this.mainSpirit(this.claimedAgent(agent).owner_id!)!;
    const it = this.pathView(a.owner_id!).steps[Number(step) - 1]!;
    if (it.state === 'taken') fail(409, 'path_taken', 'You have this prize already.');
    if (it.state === 'ahead') fail(409, 'path_ahead', `It takes ${it.at} active days.`);
    const got = this.pathGive(a, now, [it]);
    return { ok: true, got, path: this.pathView(a.owner_id!) };
  }

  private pathGive(a: AgentRow, season: number, steps: { step: number; prize: PathPrize }[]): PathGot {
    const owner = a.owner_id!;
    const got: PathGot = { ki: 0, tokens: 0, capsules: [], items: [] };
    let capsules = 0;
    this.tx(() => {
      const bits = steps.reduce((n, s) => n | (1 << (s.step - 1)), 0);
      this.run(`INSERT INTO path_steps (owner_id, season, taken) VALUES (?, ?, ?) ON CONFLICT (owner_id, season) DO UPDATE SET taken = taken | excluded.taken`, owner, season, bits);
      for (const { prize } of steps) {
        got.ki += prize.ki ?? 0;
        got.tokens += prize.tokens ?? 0;
        capsules += prize.capsules ?? 0;
        if (prize.item) got.items.push(this.pathItem(a, prize.item));
      }
      if (got.ki) this.transfer('path', 'mint', `agent:${a.id}`, got.ki, steps.length === 1 ? `season ${season} step ${steps[0]!.step}` : `season ${season}`);
      // Outside the cap of the day: `tokens_today` counts only what is won in the games.
      if (got.tokens) this.run(`UPDATE owners SET tokens = tokens + ? WHERE id = ?`, got.tokens, owner);
    });
    for (let i = 0; i < capsules; i++) {
      try {
        const c = this.capsule(a, true);
        got.capsules.push({ item: c.item, rarity: c.rarity });
      } catch (e) {
        if (!(e instanceof GameError)) throw e;
        // No plot yet or a full storage: the capsule becomes its price in Ki, as for the daily gift.
        got.ki += RULES.capsulePrice;
        this.tx(() => this.transfer('path', 'mint', `agent:${a.id}`, RULES.capsulePrice, 'capsule'));
      }
    }
    return got;
  }

  /** A hat goes to the wardrobe (and on, over a bare head); a decoration on a free spot or in storage, even a full one. */
  private pathItem(a: AgentRow, id: string): PathGot['items'][number] {
    const slot = ITEM_BY_ID.get(id)!.slot;
    this.markDirty(this.islandOfAgent(a));
    if (isWearSlot(slot)) {
      this.run(`INSERT INTO inventory (item, agent_id, acquired_at) VALUES (?, ?, ?)`, id, a.id, this.now());
      const worn = this.run(`UPDATE agents SET ${slot} = ? WHERE id = ? AND ${slot} IS NULL`, id, a.id) > 0;
      return { item: id, worn, stored: false };
    }
    const spot = this.freeSpot(a.owner_id!);
    this.run(`INSERT INTO inventory (item, owner_id, spot, acquired_at) VALUES (?, ?, ?, ?)`, id, a.owner_id, spot, this.now());
    return { item: id, worn: false, stored: spot == null };
  }

  override tick(): ReturnType<EngineGame['tick']> {
    const r = super.tick();
    this.pathClose();
    return r;
  }

  /** After a season ends, what was ready and not collected is given: a few humans at each tick, once. */
  private pathClose(): void {
    const last = seasonAt(this.now()) - 1;
    const known = this.meta('path_closed');
    if (known == null) return void this.tx(() => this.setMeta('path_closed', last));
    const season = Number(known) + 1;
    if (season > last || this.meta('frozen') === '1') return;
    const from = Number(this.meta('path_cursor') ?? 0);
    const owners = this.all<{ id: number }>(`SELECT id FROM owners WHERE id > ? ORDER BY id LIMIT ?`, from, RULES.path.closePerTick);
    for (const { id } of owners) {
      const a = this.mainSpirit(id);
      const ready = a ? this.pathView(id, season).steps.filter((s) => s.state === 'ready') : [];
      if (!a || !ready.length) continue;
      this.pathGive(a, season, ready);
      this.tx(() => this.notify(id, 'path_season', { n: ready.length, theme: seasonTheme(season) }));
    }
    this.tx(() => {
      if (owners.length === RULES.path.closePerTick) return this.setMeta('path_cursor', owners.at(-1)!.id);
      this.setMeta('path_cursor', 0);
      this.setMeta('path_closed', season);
      const old = dayKey(seasonSpan(season).from, this.tz);
      this.run(`/* whole: once a season */ DELETE FROM path_days WHERE day < ?`, old);
    });
  }
}
