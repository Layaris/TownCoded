import {
  CROPS,
  GENESIS_MS,
  HOSTS,
  LIGHTS,
  PHASES,
  PRINTS,
  RULES,
  festivalHost,
  raidHelp,
  raidPhase,
  rankFor,
  seasonAt,
  seasonTheme,
  voteWinner,
  type FairView,
  type FestivalTable,
  type Light,
  type Passport,
  type Standing,
} from '@towncoded/shared';
import { EngineCompany } from './company.js';
import { fail, safeJson, type AgentRow, type ClanRow, type PlotRow } from './types.js';
import { dayKey, nextDayStart, weekNumber, weekStartAfter } from './util.js';

type Entry = { days: number; marks: number; band: number; last_day: string; tag: string | null };
type Contribution = { step?: unknown; day?: unknown; island?: unknown; value?: unknown };
type Raid = { id: number; hp: number; dmg: number; started_at: number };

export abstract class EngineVillage extends EngineCompany {
  protected abstract plotOf(owner: number | null): PlotRow | undefined;
  protected abstract clanRow(id: number | null | undefined): ClanRow | undefined;

  protected fairView(island: number): FairView {
    const now = this.now();
    const day = dayKey(now, this.tz);
    const season = seasonAt(now);
    const votes = { peach: 0, lagoon: 0, iris: 0 };
    for (const row of this.all<{ choice: Light; n: number }>(
      'SELECT choice, COUNT(*) AS n FROM fair_ballots WHERE island = ? AND week = ? GROUP BY choice',
      island,
      weekNumber(now, this.tz),
    ))
      votes[row.choice] = Number(row.n);
    const points = this.get<{ n: number }>(
      'SELECT COALESCE(SUM(days),0) AS n FROM fair_entries WHERE island = ? AND season = ?',
      island,
      season,
    )!.n;
    return {
      island,
      season,
      day,
      host: festivalHost(day, island),
      theme: seasonTheme(season),
      endsAt: GENESIS_MS + season * RULES.seasonDays * 86400000,
      nextHost: nextDayStart(now, this.tz),
      nextVote: weekStartAfter(now, 1, this.tz),
      votes,
      palette: voteWinner(votes, island),
      points: Number(points),
    };
  }

  private band(a: AgentRow): number {
    const level = rankFor(a.tasks, a.board_minutes).level;
    return RULES.fairRankBands.filter((min) => level >= min).length - 1;
  }

  // Seasons use fixed 24-hour periods. In summer the boundary is at 01:00 in Rome.
  // A contribution after midnight must count towards the daily cap on both sides.
  private helpedBeforeReset(owner: number, season: number, day: string) {
    const boundary = GENESIS_MS + (season - 1) * RULES.seasonDays * 86400000;
    return season > 1 && dayKey(boundary - 1, this.tz) === day && !!this.get(
      'SELECT 1 FROM fair_entries WHERE season=? AND owner_id=? AND last_day=?', season - 1, owner, day,
    );
  }

  protected passport(a: AgentRow): Passport | undefined {
    const plot = this.plotOf(a.owner_id);
    if (!plot) return;
    const fair = this.fairView(plot.island_id);
    const row = this.get<Entry>(
      `SELECT e.days,e.marks,e.band,e.last_day,c.tag FROM fair_entries e LEFT JOIN clans c ON c.id=e.clan_id
       WHERE season=? AND owner_id=?`,
      fair.season,
      a.owner_id,
    );
    const ballot = this.get<{ choice: Light }>(
      'SELECT choice FROM fair_ballots WHERE owner_id=? AND island=? AND week=?',
      a.owner_id,
      plot.island_id,
      weekNumber(this.now(), this.tz),
    );
    return {
      ...fair,
      choice: ballot?.choice ?? null,
      helped: row?.last_day === fair.day || this.helpedBeforeReset(a.owner_id!, fair.season, fair.day),
      days: row?.days ?? 0,
      band: row?.band ?? this.band(a),
      team: row ? row.tag : (this.clanRow(a.clan_id)?.tag ?? null),
      marks: HOSTS.filter((_, i) => (row?.marks ?? 0) & (1 << i)),
    };
  }

  fairAction(agent: AgentRow, action: Contribution) {
    return this.tx(() => {
      const a = this.claimedAgent(agent);
      const plot = this.plotOf(a.owner_id);
      const now = this.now();
      const day = dayKey(now, this.tz);
      if (!plot || action.island !== plot.island_id || action.day !== day) fail(409, 'fair_changed', 'Refresh the square.');
      const island = plot.island_id;
      const owner = a.owner_id!;
      const { step, value } = action;
      if (step === 'vote') {
        if (!LIGHTS.includes(value as Light)) fail(400, 'fair_choice', 'Choose one of the three displays.');
        this.run(
          `INSERT INTO fair_ballots(owner_id,island,week,choice) VALUES(?,?,?,?)
          ON CONFLICT(owner_id) DO UPDATE SET week=excluded.week,island=excluded.island,choice=excluded.choice`,
          owner,
          island,
          weekNumber(now, this.tz),
          value as string,
        );
      } else if (step === 'help') {
        if (this.meta('frozen') === '1') fail(503, 'economy_frozen', 'The economy is paused for maintenance.');
        // Lock the team and rank bracket on the first donation. Changing clan mid-season cannot move points.
        if (this.helpedBeforeReset(owner, seasonAt(now), day)) fail(409, 'fair_used', 'You already helped today.');
        const mark = 1 << HOSTS.indexOf(festivalHost(day, island));
        const counted = this.run(
          `INSERT INTO fair_entries(season,owner_id,island,clan_id,band,days,last_day,marks)
          VALUES(?,?,?,?,?,1,?,?) ON CONFLICT(season,owner_id) DO UPDATE SET
          days=days+1,last_day=excluded.last_day,marks=marks | excluded.marks WHERE last_day<>excluded.last_day`,
          seasonAt(now),
          owner,
          island,
          a.clan_id ?? null,
          this.band(a),
          day,
          mark,
        );
        if (!counted) fail(409, 'fair_used', 'You already helped today.');
        const state = this.larder(owner);
        if (value === 'fish') {
          if (!state.fish) fail(409, 'need_fish', 'Catch a fish first.');
          state.fish--;
        } else {
          const pantry = safeJson<Record<string, number>>(a.pantry, {});
          if (typeof value !== 'string' || !CROPS.some((c) => c.id === value) || !pantry[value])
            fail(409, 'fair_item', 'Choose an ingredient.');
          if (--pantry[value]! === 0) delete pantry[value];
          this.run('UPDATE agents SET pantry=? WHERE id=?', JSON.stringify(pantry), a.id);
        }
        state.portions += RULES.fairRation;
        this.saveLarder(owner, state);
      } else fail(400, 'bad_step', 'Choose vote or help.');
      this.markDirty(island);
      return { ok: true };
    });
  }

  /** Read only on explicit request. Ties get the same place, handles break display ties only. */
  fairTable(agent: AgentRow, previous: boolean): FestivalTable {
    this.claimedAgent(agent);
    const season = seasonAt(this.now()) - Number(previous);
    const teams = this.all<Standing>(
      `WITH scores AS (
      SELECT clan_id, SUM(days) AS points FROM fair_entries WHERE season=? AND clan_id IS NOT NULL GROUP BY clan_id
    ) SELECT c.tag AS name, points, DENSE_RANK() OVER(ORDER BY points DESC) AS place
      FROM scores s JOIN clans c ON c.id=s.clan_id ORDER BY points DESC,name LIMIT 10`,
      season,
    );
    const bands = RULES.fairRankBands.map((_, band) =>
      this.all<Standing>(
        `SELECT (SELECT handle FROM agents a WHERE a.owner_id=e.owner_id AND revoked=0 AND merged_into IS NULL ORDER BY a.id LIMIT 1) AS name,
       days AS points,DENSE_RANK() OVER(ORDER BY days DESC) AS place
       FROM fair_entries e WHERE season=? AND band=? AND name IS NOT NULL ORDER BY days DESC,name LIMIT 10`,
        season,
        band,
      ),
    );
    return { season, teams, bands };
  }

  setClanPrint(agent: AgentRow, value: unknown) {
    return this.tx(() => {
      const a = this.claimedAgent(agent);
      const clan = this.clanRow(a.clan_id);
      if (!clan || clan.leader_agent !== a.id) fail(403, 'fair_leader', 'Only the leader can change the banner.');
      if (!PRINTS.includes(value as (typeof PRINTS)[number])) fail(400, 'fair_choice', 'Choose a banner pattern.');
      this.run('UPDATE clans SET banner_print=? WHERE id=?', value as string, clan.id);
      this.markDirty(0);
      return { ok: true };
    });
  }

  protected supplied(owner: number) {
    const used =
      this.get<{ phases: number }>(
        'SELECT phases FROM raid_supplies WHERE owner_id=? AND week=?',
        owner,
        weekNumber(this.now(), this.tz),
      )?.phases ?? 0;
    return PHASES.filter((_, i) => used & (1 << i));
  }

  /** Support weakens the weekly yokai, never finishes it or qualifies the supporter for a Ki payout. */
  raidSupply(agent: AgentRow, id: unknown, phase: unknown) {
    if (this.meta('frozen') === '1') fail(503, 'economy_frozen', 'The economy is paused for maintenance.');
    return this.tx(() => {
      const a = this.claimedAgent(agent);
      if (!a.clan_id || !Number.isSafeInteger(id)) fail(409, 'fair_changed', 'Check the current raid.');
      const now = this.now();
      const y = this.get<Raid>(
        `SELECT id,hp,dmg,started_at FROM clan_yokai WHERE clan_id=? AND id=?
        AND kind='raid' AND started_at<=? AND ends_at>? AND defeated_at IS NULL`,
        a.clan_id,
        id as number,
        now,
        now,
      );
      if (!y || phase !== raidPhase(y.dmg, y.hp) || y.hp - y.dmg <= 1) fail(409, 'fair_changed', 'Check the current phase.');
      const owner = a.owner_id!;
      const week = weekNumber(now, this.tz);
      const current = raidPhase(y.dmg, y.hp);
      if (this.supplied(owner).includes(current)) fail(409, 'raid_used', 'Already supplied in this phase.');
      if (!this.useRation(owner)) fail(409, 'raid_food', 'Cook a ration first.');
      const amount = Math.min(y.hp - y.dmg - 1, raidHelp(current));
      this.run('UPDATE clan_yokai SET dmg=dmg+? WHERE id=?', amount, y.id);
      this.run(
        `INSERT INTO raid_supplies(owner_id,week,phases) VALUES(?,?,?) ON CONFLICT(owner_id) DO UPDATE SET
        phases=CASE WHEN week=excluded.week THEN phases | excluded.phases ELSE excluded.phases END,week=excluded.week`,
        owner,
        week,
        1 << PHASES.indexOf(current),
      );
      return { ok: true, amount };
    });
  }
}
