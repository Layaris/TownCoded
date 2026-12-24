import { ISLE_GAMES, ITEM_BY_ID, ITEMS, RULES, isWearSlot, type GameResult, type IsleBoardView, type IsleGameKind, type IsleRow, type StatueView } from '@towncoded/shared';
import { EngineFights } from './fights.js';
import { fail, parseLookSafe, safeJson, type AgentRow } from './types.js';
import { dayKey, randomInt, weekNumber, weekStartAfter, zonedParts, zonedToUtc } from './util.js';

/** The secret times of a town day, kept in `meta` (never sent to pages before they come). */
interface IsleDay {
  day: string;
  /** When the game night starts, and whether players were told and which islands have had their game. */
  night: number;
  told: boolean;
  done: number[];
  /** When the ghosts come. One that found nobody waits for the first player. */
  ghosts: number[];
}
export interface IsleDue {
  /** The game night is on: islands that still wait for their surprise game. */
  night: boolean;
  done: number[];
  ghost: boolean;
  /** When to look again, or null until the next day. */
  next: number | null;
}
type Row = { [K in keyof IsleRow]: IsleRow[K] } & { id: number };
type Sum = { agent_id: number; points: number; wins: number; played: number; at: number };

/** Games on foot: tokens and their shop, the ranking and the crown of the week, the secret times of the day. The games run in `Playground`, in memory. */
export abstract class EngineIsle extends EngineFights {
  protected abstract storageFull(ownerId: number, extra?: number): boolean;
  protected abstract freeSpot(ownerId: number): number | null;

  // -------------------------------------------------------------------------
  // Tokens

  /** The night window touches this moment. */
  isleNight(now = this.now()): number | null {
    const d = this.isleDay(now);
    return now >= d.night && now < d.night + RULES.isle.night.ms ? d.night + RULES.isle.night.ms : null;
  }

  protected everPlayed(agentId: number): boolean {
    return !!this.get(`SELECT 1 FROM isle_scores WHERE agent_id = ? LIMIT 1`, agentId);
  }

  protected tokensOf(ownerId: number) {
    const r = this.get<{ tokens: number; d: string | null; n: number }>(`SELECT tokens, tokens_day AS d, tokens_today AS n FROM owners WHERE id = ?`, ownerId);
    const today = dayKey(this.now(), this.tz);
    return { have: Number(r?.tokens ?? 0), today: r?.d === today ? Number(r.n) : 0, cap: this.isleNight() ? RULES.isle.nightCap : RULES.isle.dayCap };
  }

  /** Up to the cap of the day. Returns how many it really gave. */
  protected giveTokens(ownerId: number, tokens: number): number {
    const t = this.tokensOf(ownerId);
    const got = Math.max(0, Math.min(tokens, t.cap - t.today));
    if (got) this.run(`UPDATE owners SET tokens = tokens + ?, tokens_day = ?, tokens_today = ? WHERE id = ?`, got, dayKey(this.now(), this.tz), t.today + got, ownerId);
    return got;
  }

  /** Writes down a finished game. Returns the tokens each player really got, after the cap of the day. */
  isleDone(kind: IsleGameKind, players: (GameResult & { ownerId: number })[]): Map<string, number> {
    const out = new Map<string, number>();
    const now = this.now();
    const week = weekNumber(now, this.tz);
    this.tx(() => {
      for (const p of players) {
        const a = this.mainSpirit(p.ownerId);
        if (!a) continue;
        out.set(p.handle, this.giveTokens(p.ownerId, p.tokens));
        this.run(
          `INSERT INTO isle_scores (week, agent_id, game, played, wins, points, at) VALUES (?, ?, ?, 1, ?, ?, ?)
           ON CONFLICT (week, agent_id, game) DO UPDATE SET played = played + 1, wins = wins + excluded.wins, points = points + excluded.points, at = excluded.at`,
          week, a.id, kind, p.won ? 1 : 0, p.points, now,
        );
        this.run(
          `INSERT INTO isle_months (month, agent_id, points, wins, at) VALUES (?, ?, ?, ?, ?)
           ON CONFLICT (month, agent_id) DO UPDATE SET points = points + excluded.points, wins = wins + excluded.wins, at = excluded.at`,
          this.isleMonthKey(now), a.id, p.points, p.won ? 1 : 0, now,
        );
      }
    });
    return out;
  }

  private tokenShop(a: AgentRow): IsleBoardView['shop'] {
    const mine = this.itemsOf(a);
    return ITEMS.filter((i) => i.tokens).map((i) => ({ id: i.id, tokens: i.tokens!, owned: mine.has(i.id) }));
  }

  /** One of each, paid in tokens: hats are worn at once, trophies go on the plot (or in storage). */
  tokenBuy(agent: AgentRow, itemId: unknown) {
    return this.tx(() => {
      const a = this.mainSpirit(agent.owner_id!)!;
      const item = ITEM_BY_ID.get(String(itemId));
      if (!item?.tokens) return fail(404, 'unknown_item', 'Not in the token shop.');
      if (this.tokenShop(a).find((i) => i.id === item.id)!.owned) fail(409, 'already_owned', 'You have it already.');
      if (this.tokensOf(a.owner_id!).have < item.tokens) fail(402, 'few_tokens', `It costs ${item.tokens} tokens.`);
      const wear = isWearSlot(item.slot);
      if (!wear && this.storageFull(a.owner_id!)) fail(409, 'storage_full', 'Your storage is full.');
      this.run(`UPDATE owners SET tokens = tokens - ? WHERE id = ?`, item.tokens, a.owner_id);
      if (wear) {
        this.run(`INSERT INTO inventory (item, agent_id, acquired_at) VALUES (?, ?, ?)`, item.id, a.id, this.now());
        this.run(`UPDATE agents SET ${item.slot} = ? WHERE id = ?`, item.id, a.id);
      } else this.run(`INSERT INTO inventory (item, owner_id, spot, acquired_at) VALUES (?, ?, ?, ?)`, item.id, a.owner_id, this.freeSpot(a.owner_id!), this.now());
      this.event(this.islandOfAgent(a), 'token_buy', a.id, { item: item.id });
      return this.isleView(a);
    });
  }

  // -------------------------------------------------------------------------
  // The ranking and the crown

  /** Everybody's points of a week: the ranking of all the games and the best of each. The week is read once. */
  private isleRanks(week: number): { sums: Map<number, Sum>; all: Row[]; games: Map<IsleGameKind, Row[]> } {
    return this.kept(`isle:${week}`, ['isle_scores', 'agents'], () => {
      const sums = new Map<number, Sum>(), games = new Map<IsleGameKind, Sum[]>();
      for (const { game, ...s } of this.all<Sum & { game: IsleGameKind }>(`SELECT agent_id, game, points, wins, played, at FROM isle_scores WHERE week = ?`, week)) {
        if (!games.get(game)?.push(s)) games.set(game, [s]);
        const t = sums.get(s.agent_id);
        sums.set(s.agent_id, t ? { ...t, points: t.points + s.points, wins: t.wins + s.wins, played: t.played + s.played, at: Math.max(t.at, s.at) } : s);
      }
      // With the same points who won more, then who got there first.
      const rank = (rows: Iterable<Sum>) =>
        this.standing([...rows].sort((a, b) => b.points - a.points || b.wins - a.wins || a.at - b.at || a.agent_id - b.agent_id), RULES.isle.board).map(({ agent_id, ...r }) => ({ ...r, id: agent_id }));
      return { sums, all: rank(sums.values()), games: new Map([...games].map(([g, rows]) => [g, rank(rows)])) };
    });
  }

  /** Asked for every spirit of every view. Who has the crown is written once a week (`isleWeek`), so nobody adds up the points of a week again. */
  protected isleChampion(): number | null {
    const week = weekNumber(this.now(), this.tz);
    return this.kept(`crown:${week}`, ['isle_scores', 'agents'], () => {
      const [of, id] = (this.meta('isle_crown') ?? '').split('|');
      if (Number(of) === week && (!id || this.standing([{ agent_id: Number(id) }]).length)) return id ? Number(id) : null;
      return this.isleRanks(week - 1).all[0]?.id ?? null;
    });
  }

  /** Once a week: the crown changes head, and the island hears about it. */
  protected isleWeek(now: number): void {
    const week = weekNumber(now, this.tz);
    const known = this.meta('isle_week');
    if (Number(known) === week) return;
    this.setMeta('isle_week', week);
    this.run(`DELETE FROM isle_scores WHERE week < ?`, week - RULES.isle.keepWeeks);
    const id = this.isleRanks(week - 1).all[0]?.id ?? null;
    this.setMeta('isle_crown', `${week}|${id ?? ''}`);
    if (known == null || id == null) return;
    const a = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, id)!;
    this.event(this.islandOfAgent(a), 'isle_champion', id, {});
    this.notifyAgentOwner(a.id, 'isle_champion', {});
    this.markDirty(0);
  }

  private isleMonthKey(now: number): string {
    return dayKey(now, this.tz).slice(0, 7);
  }
  /** Who has the most points in a month: with the same points who won more, then who got there first. */
  private monthLead(month: string): { agent_id: number; handle: string; name: string; points: number } | null {
    return this.kept(`month:${month}`, ['isle_months', 'agents'], () =>
      this.standing(
        this.all<{ agent_id: number; points: number; wins: number; at: number }>(`SELECT agent_id, points, wins, at FROM isle_months WHERE month = ? AND points > 0`, month)
          .sort((a, b) => b.points - a.points || b.wins - a.wins || a.at - b.at),
        1,
      )[0] ?? null,
    );
  }
  /** Once a month: the winner of the games gets the statue of the square, in the clothes of that day. */
  protected isleMonth(now: number): void {
    const month = this.isleMonthKey(now), known = this.meta('isle_month');
    if (known === month) return;
    this.setMeta('isle_month', month);
    if (known == null) return;
    const lead = this.monthLead(known);
    this.run(`DELETE FROM isle_months WHERE month < ?`, month);
    // A month without games: the last champion stays.
    if (!lead) return;
    const a = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, lead.agent_id)!;
    this.run(`INSERT OR IGNORE INTO statues (month, agent_id, points, look) VALUES (?, ?, ?, ?)`,
      known, a.id, lead.points, JSON.stringify({ look: parseLookSafe(a.look), outfit: a.outfit, head: a.head }));
    this.event(this.islandOfAgent(a), 'isle_statue', a.id, { month: known });
    this.notifyAgentOwner(a.id, 'isle_statue', { month: known });
    this.markDirty(0);
  }
  /** The statue every island shows, and who leads this month. */
  protected statueView(): StatueView {
    const month = this.isleMonthKey(this.now());
    const lead = this.monthLead(month);
    const won = this.kept('statue', ['statues', 'agents'], () =>
      this.get<{ month: string; handle: string; name: string; points: number; look: string }>(
        `SELECT s.month, a.handle, a.name, s.points, s.look FROM statues s JOIN agents a ON a.id = s.agent_id
          WHERE a.revoked = 0 AND a.merged_into IS NULL ORDER BY s.month DESC LIMIT 1`,
      ),
    );
    const seen = safeJson<Partial<Pick<NonNullable<StatueView['champion']>, 'look' | 'outfit' | 'head'>>>(won?.look, {});
    return {
      month,
      lead: lead && { handle: lead.handle, name: lead.name, points: lead.points },
      champion: won ? { month: won.month, handle: won.handle, name: won.name, points: won.points, look: seen.look ?? parseLookSafe(''), outfit: seen.outfit ?? null, head: seen.head ?? null } : null,
    };
  }

  isleView(agent: AgentRow): Omit<IsleBoardView, 'here' | 'treasure'> {
    const now = this.now();
    const week = weekNumber(now, this.tz);
    const row = ({ handle, name, points, wins, played }: Row): IsleRow => ({ handle, name, points, wins, played });
    const { sums, all, games } = this.isleRanks(week);
    const mine = sums.get(agent.id);
    const top = this.isleChampion();
    const who = top == null ? undefined : this.get<{ handle: string; name: string }>(`SELECT handle, name FROM agents WHERE id = ?`, top);
    return {
      tokens: this.tokensOf(agent.owner_id!),
      board: all.map(row),
      games: Object.fromEntries(ISLE_GAMES.map((g) => [g, (games.get(g) ?? []).map(row)])) as IsleBoardView['games'],
      me: mine ? row({ ...mine, id: agent.id, handle: agent.handle, name: agent.name }) : null,
      endsAt: weekStartAfter(now, 1, this.tz),
      champion: who ? { handle: who.handle, name: who.name } : null,
      shop: this.tokenShop(agent),
      nightUntil: this.isleNight(now),
    };
  }

  // -------------------------------------------------------------------------
  // The secret times

  private isleDay(now: number): IsleDay {
    const day = dayKey(now, this.tz);
    const old = safeJson<IsleDay | null>(this.meta('isle_day'), null);
    if (old?.day === day) return old;
    const { night, ghosts } = RULES.isle;
    const p = zonedParts(now, this.tz);
    const midnight = zonedToUtc(p.year, p.month, p.day, 0, this.tz);
    // Wall-clock hours, so a day with a clock change keeps the same evening.
    const at = (from: number, to: number) => {
      const minutes = from * 60 + randomInt(Math.round((to - from) * 60) + 1);
      return zonedToUtc(p.year, p.month, p.day, Math.floor(minutes / 60), this.tz) + (minutes % 60) * 60_000;
    };
    const clock = (t: number) => { const z = zonedParts(t, this.tz); return z.hour * 60 + z.minute; };
    let when = at(night.from, night.to);
    // Never about the same hour two days in a row.
    for (let i = 0; old && i < 50 && Math.abs(clock(when) - clock(old.night)) < night.apart; i++) when = at(night.from, night.to);
    const comes: number[] = [];
    for (let i = 0; comes.length < ghosts.perDay && i < 200; i++) {
      const t = at(ghosts.from, ghosts.to);
      const clear = [when, ...comes].every((x) => Math.abs(x - t) >= ghosts.apart * 60_000);
      if (clear && t > midnight) comes.push(t);
    }
    // A world that starts in the middle of a day does not make up for the hours already gone.
    const fresh: IsleDay = { day, night: when, told: when - now < night.noticeMs / 2, done: [], ghosts: comes.filter((t) => t > now).sort((a, b) => a - b) };
    // A world just born has nobody to play with yet: its first surprises come tomorrow.
    if (now - Number(this.get<{ t: number | null }>(`SELECT MIN(founded_at) AS t FROM islands`)?.t ?? now) < 86_400_000 / 2) Object.assign(fresh, { night: midnight - 86_400_000, told: true, ghosts: [] });
    this.setMeta('isle_day', JSON.stringify(fresh));
    return fresh;
  }
  private keepDay(d: IsleDay) {
    this.setMeta('isle_day', JSON.stringify(d));
  }

  /** Looks at the clock: sends the notice of the game night, and says what should start now and when to look again. */
  isleDue(): IsleDue {
    return this.tx(() => {
      const now = this.now();
      const r = RULES.isle.night;
      const d = this.isleDay(now);
      if (!d.told && now >= d.night - r.noticeMs && now < d.night) {
        d.told = true;
        this.keepDay(d);
        const minutes = Math.max(1, Math.round((d.night - now) / 60_000));
        for (const { id } of this.all<{ id: number }>(`SELECT id FROM owners WHERE id IN (SELECT owner_id FROM plots)`))
          if (this.notifyPrefs(id).game_night) this.notify(id, 'game_night', { minutes });
      }
      const night = now >= d.night && now < d.night + r.ms;
      const ghost = d.ghosts.some((t) => t <= now);
      const later = [d.told ? 0 : d.night - r.noticeMs, d.night, ...d.ghosts].filter((t) => t > now);
      return { night, done: d.done, ghost, next: later.length ? Math.min(...later) : null };
    });
  }
  /** The surprise game of this island has started. */
  isleNightDone(island: number): void {
    this.tx(() => {
      const d = this.isleDay(this.now());
      if (!d.done.includes(island)) this.keepDay({ ...d, done: [...d.done, island] });
    });
  }
  /** The ghost came (null), or there was nobody or no room: it comes back at this time. */
  isleGhost(again: number | null): void {
    this.tx(() => {
      const now = this.now();
      const d = this.isleDay(now);
      const [first, ...rest] = d.ghosts;
      if (first == null || first > now) return;
      this.keepDay({ ...d, ghosts: again == null ? rest : [...rest, again].sort((a, b) => a - b) });
    });
  }
  /** Tests only: moves the secret times. */
  isleSet(change: Partial<IsleDay>): void {
    this.tx(() => this.keepDay({ ...this.isleDay(this.now()), ...change }));
  }
  /** Local trials (DEV_TOOLS): calls a ghost or the game night now, or crowns this week's leader at once. */
  isleTrial(what: unknown): void {
    const now = this.now();
    if (what === 'ghost') this.isleSet({ ghosts: [now] });
    if (what === 'night') this.isleSet({ night: now, told: true, done: [] });
    if (what === 'notice') this.isleSet({ night: now + RULES.isle.night.noticeMs - 1000, told: false, done: [] });
    if (what === 'crown') {
      this.tx(() => this.run(`UPDATE isle_scores SET week = week - 1`));
      this.setMeta('isle_crown', '');
      this.markDirty(0);
    }
    if (what === 'statue') {
      this.setMeta('isle_month', '2000-01');
      this.tx(() => {
        this.run(`UPDATE isle_months SET month = '2000-01'`);
        this.run(`DELETE FROM statues`);
        this.isleMonth(now);
      });
    }
    if (what === 'tokens') this.tx(() => this.run(`UPDATE owners SET tokens = 999`));
  }
}
