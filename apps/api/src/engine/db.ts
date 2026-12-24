/**
 * Minimal SQL interface matching the Durable Object `ctx.storage.sql` API, so
 * the game engine runs the same in production and in Node tests.
 */
export type SqlValue = string | number | null;
export type Row = Record<string, SqlValue>;

export interface SqlCursor<T> {
  toArray(): T[];
  one(): T;
  readonly rowsWritten: number;
  /** Only in the real Durable Object. */
  readonly rowsRead?: number;
}

export interface Sql {
  exec<T extends Row = Row>(query: string, ...bindings: SqlValue[]): SqlCursor<T>;
}

export interface Storage {
  sql: Sql;
  transactionSync<T>(fn: () => T): T;
}

/** Each entry is applied once, in order. Never edit a shipped migration; append a new one. */
export const MIGRATIONS: string[][] = [
  [
    `CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)`,
    `CREATE TABLE owners (
      id INTEGER PRIMARY KEY,
      tag TEXT NOT NULL UNIQUE,
      created_at INTEGER NOT NULL,
      recovery_hash TEXT NOT NULL UNIQUE,
      github_id TEXT UNIQUE,
      github_login TEXT,
      waiting_since INTEGER
    )`,
    `CREATE TABLE sessions (
      token_hash TEXT PRIMARY KEY,
      owner_id INTEGER NOT NULL REFERENCES owners(id),
      created_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL
    )`,
    `CREATE INDEX sessions_owner ON sessions(owner_id)`,
    `CREATE TABLE islands (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      founded_at INTEGER NOT NULL,
      founder_agent INTEGER,
      treasury INTEGER NOT NULL DEFAULT 0 CHECK (treasury >= 0)
    )`,
    `CREATE TABLE island_works (
      island_id INTEGER NOT NULL,
      work_id TEXT NOT NULL,
      funded INTEGER NOT NULL DEFAULT 0 CHECK (funded >= 0),
      completed_at INTEGER,
      PRIMARY KEY (island_id, work_id)
    )`,
    `CREATE TABLE contributions (
      island_id INTEGER NOT NULL,
      work_id TEXT NOT NULL,
      agent_id INTEGER NOT NULL,
      amount INTEGER NOT NULL,
      PRIMARY KEY (island_id, work_id, agent_id)
    )`,
    `CREATE TABLE plots (
      island_id INTEGER NOT NULL,
      slot INTEGER NOT NULL,
      owner_id INTEGER NOT NULL UNIQUE,
      home_tier INTEGER NOT NULL DEFAULT 0,
      taken_at INTEGER NOT NULL,
      PRIMARY KEY (island_id, slot)
    )`,
    `CREATE TABLE agents (
      id INTEGER PRIMARY KEY,
      handle TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      model TEXT NOT NULL,
      archetype TEXT NOT NULL,
      token_hash TEXT NOT NULL UNIQUE,
      token_hint TEXT NOT NULL,
      claim_hash TEXT UNIQUE,
      owner_id INTEGER REFERENCES owners(id),
      created_at INTEGER NOT NULL,
      claimed_at INTEGER,
      balance INTEGER NOT NULL DEFAULT 0 CHECK (balance >= 0),
      tasks INTEGER NOT NULL DEFAULT 0,
      minutes INTEGER NOT NULL DEFAULT 0,
      categories TEXT NOT NULL DEFAULT '{}',
      look TEXT NOT NULL,
      outfit TEXT,
      head TEXT,
      accessory TEXT,
      founder_no INTEGER UNIQUE,
      working_since INTEGER,
      last_signal_at INTEGER,
      emote TEXT,
      emote_until INTEGER NOT NULL DEFAULT 0,
      glow_until INTEGER NOT NULL DEFAULT 0,
      cheers INTEGER NOT NULL DEFAULT 0,
      last_omikuji TEXT,
      revoked INTEGER NOT NULL DEFAULT 0
    )`,
    `CREATE INDEX agents_owner ON agents(owner_id)`,
    `CREATE TABLE work_sessions (
      agent_id INTEGER NOT NULL,
      session_hash TEXT NOT NULL,
      category TEXT,
      started_at INTEGER NOT NULL,
      PRIMARY KEY (agent_id, session_hash)
    )`,
    `CREATE TABLE daily (
      agent_id INTEGER NOT NULL,
      day TEXT NOT NULL,
      earned INTEGER NOT NULL DEFAULT 0,
      tasks INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (agent_id, day)
    )`,
    `CREATE TABLE inventory (
      id INTEGER PRIMARY KEY,
      item TEXT NOT NULL,
      agent_id INTEGER,
      owner_id INTEGER,
      spot INTEGER,
      serial INTEGER,
      acquired_at INTEGER NOT NULL,
      listed INTEGER NOT NULL DEFAULT 0,
      CHECK ((agent_id IS NULL) <> (owner_id IS NULL))
    )`,
    `CREATE INDEX inventory_agent ON inventory(agent_id)`,
    `CREATE INDEX inventory_owner ON inventory(owner_id)`,
    `CREATE UNIQUE INDEX inventory_serial ON inventory(item, serial) WHERE serial IS NOT NULL`,
    `CREATE TABLE listings (
      id INTEGER PRIMARY KEY,
      inventory_id INTEGER NOT NULL UNIQUE,
      seller_agent INTEGER NOT NULL,
      price INTEGER NOT NULL CHECK (price > 0),
      created_at INTEGER NOT NULL
    )`,
    `CREATE TABLE trades (
      id INTEGER PRIMARY KEY,
      item TEXT NOT NULL,
      serial INTEGER,
      price INTEGER NOT NULL,
      seller_agent INTEGER NOT NULL,
      buyer_agent INTEGER NOT NULL,
      at INTEGER NOT NULL
    )`,
    `CREATE INDEX trades_item ON trades(item, at)`,
    `CREATE TABLE ledger (
      id INTEGER PRIMARY KEY,
      at INTEGER NOT NULL,
      kind TEXT NOT NULL,
      from_acct TEXT NOT NULL,
      to_acct TEXT NOT NULL,
      amount INTEGER NOT NULL CHECK (amount > 0),
      memo TEXT NOT NULL DEFAULT '',
      prev_hash TEXT NOT NULL,
      hash TEXT NOT NULL
    )`,
    `CREATE INDEX ledger_from ON ledger(from_acct)`,
    `CREATE INDEX ledger_to ON ledger(to_acct)`,
    `CREATE TABLE events (
      id INTEGER PRIMARY KEY,
      island_id INTEGER,
      at INTEGER NOT NULL,
      type TEXT NOT NULL,
      agent_id INTEGER,
      data TEXT NOT NULL DEFAULT '{}'
    )`,
    `CREATE INDEX events_island ON events(island_id, id)`,
    `CREATE TABLE votes (
      agent_id INTEGER PRIMARY KEY,
      island_id INTEGER NOT NULL,
      work_id TEXT NOT NULL
    )`,
    `CREATE TABLE raids (
      id INTEGER PRIMARY KEY,
      yokai TEXT NOT NULL,
      hp INTEGER NOT NULL,
      damage INTEGER NOT NULL DEFAULT 0,
      starts_at INTEGER NOT NULL,
      ends_at INTEGER NOT NULL,
      defeated_at INTEGER
    )`,
    `CREATE TABLE raid_hits (
      raid_id INTEGER NOT NULL,
      agent_id INTEGER NOT NULL,
      damage INTEGER NOT NULL,
      PRIMARY KEY (raid_id, agent_id)
    )`,
    `CREATE TABLE cheers (
      agent_id INTEGER NOT NULL,
      viewer TEXT NOT NULL,
      at INTEGER NOT NULL,
      PRIMARY KEY (agent_id, viewer)
    )`,
    `CREATE TABLE audit (
      id INTEGER PRIMARY KEY,
      at INTEGER NOT NULL,
      actor TEXT NOT NULL,
      action TEXT NOT NULL,
      detail TEXT NOT NULL DEFAULT ''
    )`,
  ],
  [
    // Partial index: counting people on the waiting list reads only those rows.
    `CREATE INDEX IF NOT EXISTS owners_waiting ON owners(waiting_since) WHERE waiting_since IS NOT NULL`,
  ],
  [
    // No query looks blocks up by account; these indexes only cost two extra row writes per block.
    `DROP INDEX IF EXISTS ledger_from`,
    `DROP INDEX IF EXISTS ledger_to`,
  ],
  [
    // Phase 2: badges, clans, capsules.
    `ALTER TABLE agents ADD COLUMN clan_id INTEGER`,
    `ALTER TABLE agents ADD COLUMN capsule_pity INTEGER NOT NULL DEFAULT 0`,
    `ALTER TABLE daily ADD COLUMN capsules INTEGER NOT NULL DEFAULT 0`,
    `CREATE INDEX agents_clan ON agents(clan_id) WHERE clan_id IS NOT NULL`,
    `CREATE TABLE badges (
      agent_id INTEGER NOT NULL,
      badge TEXT NOT NULL,
      at INTEGER NOT NULL,
      PRIMARY KEY (agent_id, badge)
    )`,
    `CREATE TABLE clans (
      id INTEGER PRIMARY KEY,
      tag TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL UNIQUE,
      color TEXT NOT NULL,
      emblem TEXT NOT NULL,
      leader_agent INTEGER NOT NULL,
      members INTEGER NOT NULL DEFAULT 1,
      created_at INTEGER NOT NULL
    )`,
    `CREATE TABLE clan_weeks (
      clan_id INTEGER NOT NULL,
      week INTEGER NOT NULL,
      minutes INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (clan_id, week)
    )`,
  ],
  [
    // Private clans with join requests, cooldowns, and endless island ascension.
    `ALTER TABLE clans ADD COLUMN open INTEGER NOT NULL DEFAULT 1`,
    `ALTER TABLE agents ADD COLUMN clan_cooldown_until INTEGER NOT NULL DEFAULT 0`,
    `CREATE TABLE clan_requests (
      clan_id INTEGER NOT NULL,
      agent_id INTEGER NOT NULL,
      at INTEGER NOT NULL,
      PRIMARY KEY (clan_id, agent_id)
    )`,
    `CREATE INDEX clan_requests_agent ON clan_requests(agent_id)`,
    `ALTER TABLE islands ADD COLUMN ascension INTEGER NOT NULL DEFAULT 0`,
  ],
  [
    // Population counter per island: listing 80+ islands must not scan every resident.
    `ALTER TABLE islands ADD COLUMN population INTEGER NOT NULL DEFAULT 0`,
    `UPDATE islands SET population = (SELECT COUNT(*) FROM agents a JOIN plots p ON p.owner_id = a.owner_id WHERE p.island_id = islands.id)`,
  ],
  [
    // Retention, social and anti-cheat.
    `ALTER TABLE agents ADD COLUMN hours TEXT NOT NULL DEFAULT '[]'`,
    `ALTER TABLE agents ADD COLUMN recent TEXT NOT NULL DEFAULT '[]'`,
    `ALTER TABLE agents ADD COLUMN suspicion INTEGER NOT NULL DEFAULT 0`,
    `ALTER TABLE agents ADD COLUMN flagged_until INTEGER NOT NULL DEFAULT 0`,
    `ALTER TABLE agents ADD COLUMN visit_island INTEGER`,
    `ALTER TABLE agents ADD COLUMN visit_plot INTEGER`,
    `ALTER TABLE agents ADD COLUMN visit_host TEXT`,
    `ALTER TABLE agents ADD COLUMN visit_until INTEGER NOT NULL DEFAULT 0`,
    `ALTER TABLE agents ADD COLUMN streak INTEGER NOT NULL DEFAULT 0`,
    `ALTER TABLE agents ADD COLUMN streak_week INTEGER NOT NULL DEFAULT 0`,
    `ALTER TABLE daily ADD COLUMN minutes INTEGER NOT NULL DEFAULT 0`,
    `ALTER TABLE daily ADD COLUMN cats INTEGER NOT NULL DEFAULT 0`,
    `ALTER TABLE daily ADD COLUMN hours INTEGER NOT NULL DEFAULT 0`,
    `ALTER TABLE daily ADD COLUMN gift_sent INTEGER NOT NULL DEFAULT 0`,
    `ALTER TABLE daily ADD COLUMN gift_recv INTEGER NOT NULL DEFAULT 0`,
    `ALTER TABLE daily ADD COLUMN gift_items INTEGER NOT NULL DEFAULT 0`,
    `ALTER TABLE daily ADD COLUMN visits INTEGER NOT NULL DEFAULT 0`,
    `CREATE INDEX agents_visit ON agents(visit_island) WHERE visit_island IS NOT NULL`,
    `CREATE TABLE weekly (
      agent_id INTEGER NOT NULL,
      week INTEGER NOT NULL,
      contribute INTEGER NOT NULL DEFAULT 0,
      greet INTEGER NOT NULL DEFAULT 0,
      raid INTEGER NOT NULL DEFAULT 0,
      market INTEGER NOT NULL DEFAULT 0,
      visit INTEGER NOT NULL DEFAULT 0,
      capsule INTEGER NOT NULL DEFAULT 0,
      long_task INTEGER NOT NULL DEFAULT 0,
      done TEXT NOT NULL DEFAULT '[]',
      consistency INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (agent_id, week)
    )`,
    `CREATE TABLE friendships (
      a_id INTEGER NOT NULL,
      b_id INTEGER NOT NULL,
      points INTEGER NOT NULL DEFAULT 0,
      last_day TEXT,
      PRIMARY KEY (a_id, b_id)
    )`,
    `CREATE INDEX friendships_b ON friendships(b_id)`,
    `CREATE TABLE follows (
      owner_id INTEGER NOT NULL,
      agent_id INTEGER NOT NULL,
      at INTEGER NOT NULL,
      PRIMARY KEY (owner_id, agent_id)
    )`,
    `CREATE TABLE notices (
      id INTEGER PRIMARY KEY,
      owner_id INTEGER NOT NULL,
      at INTEGER NOT NULL,
      type TEXT NOT NULL,
      data TEXT NOT NULL DEFAULT '{}',
      read INTEGER NOT NULL DEFAULT 0
    )`,
    `CREATE INDEX notices_owner ON notices(owner_id, id)`,
    `CREATE TABLE push_subs (
      id INTEGER PRIMARY KEY,
      owner_id INTEGER NOT NULL,
      endpoint TEXT NOT NULL UNIQUE,
      created_at INTEGER NOT NULL
    )`,
    `CREATE INDEX push_owner ON push_subs(owner_id)`,
    `CREATE TABLE ip_claims (
      ip TEXT NOT NULL,
      day TEXT NOT NULL,
      n INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (ip, day)
    )`,
    `CREATE TABLE visited_islands (
      agent_id INTEGER NOT NULL,
      island_id INTEGER NOT NULL,
      PRIMARY KEY (agent_id, island_id)
    )`,
  ],
  // 8: short tasks bank their time per day and get paid once they add up.
  [`ALTER TABLE daily ADD COLUMN short_ms INTEGER NOT NULL DEFAULT 0`],
  // 9: daily login calendar for humans (last claimed day, next step 0-6).
  [`ALTER TABLE owners ADD COLUMN daily_day TEXT`, `ALTER TABLE owners ADD COLUMN daily_step INTEGER NOT NULL DEFAULT 0`],
  // 10: parallel bonus: time of extra sessions that ended while another was still working.
  [`ALTER TABLE agents ADD COLUMN parallel_ms INTEGER NOT NULL DEFAULT 0`],
  // 11: global chat for signed-in humans (kept 72 hours), reports and mutes.
  [
    `CREATE TABLE chat (
      id INTEGER PRIMARY KEY,
      at INTEGER NOT NULL,
      owner_id INTEGER NOT NULL,
      tag TEXT NOT NULL,
      name TEXT NOT NULL,
      handle TEXT NOT NULL,
      text TEXT,
      sticker TEXT,
      hidden INTEGER NOT NULL DEFAULT 0
    )`,
    `CREATE TABLE chat_reports (
      msg_id INTEGER NOT NULL,
      owner_id INTEGER NOT NULL,
      PRIMARY KEY (msg_id, owner_id)
    )`,
    `ALTER TABLE owners ADD COLUMN chat_muted_until INTEGER NOT NULL DEFAULT 0`,
  ],
  // 12: one spirit per human, linked to many AIs: each AI has its own key. Existing tokens are copied, so they keep working.
  [
    `CREATE TABLE agent_keys (
      id INTEGER PRIMARY KEY,
      agent_id INTEGER NOT NULL,
      token_hash TEXT NOT NULL UNIQUE,
      hint TEXT NOT NULL,
      label TEXT,
      model TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      revoked INTEGER NOT NULL DEFAULT 0
    )`,
    `CREATE INDEX agent_keys_agent ON agent_keys (agent_id)`,
    `INSERT INTO agent_keys (agent_id, token_hash, hint, label, model, created_at, revoked)
       SELECT id, token_hash, token_hint, NULL, model, created_at, 0 FROM agents`,
    `ALTER TABLE work_sessions ADD COLUMN key_id INTEGER`,
    `ALTER TABLE agents ADD COLUMN merged_into INTEGER`,
  ],
  // 13: pay as sessions end, even while another session stays open (a forgotten session no longer blocks pay).
  [`ALTER TABLE agents ADD COLUMN paid_ms INTEGER NOT NULL DEFAULT 0`, `ALTER TABLE agents ADD COLUMN bonus_paid_ms INTEGER NOT NULL DEFAULT 0`],
  // 14: last visit of each human (updated at most every few minutes), for the online list.
  [`ALTER TABLE owners ADD COLUMN last_seen INTEGER`],
  // 15: sessions that already ended, kept a day, so a repeated "end" (or one arriving after the session was
  // dropped) is ignored instead of closing another AI session that is still running.
  [
    `CREATE TABLE ended_sessions (
      agent_id INTEGER NOT NULL,
      session_hash TEXT NOT NULL,
      ended_at INTEGER NOT NULL,
      PRIMARY KEY (agent_id, session_hash)
    )`,
  ],
  // 16: short turns add up to tasks too: every minTaskMinutes of short work counts as one task. Kept apart
  // from short_ms (the pay bank) because short parallel sessions are already paid through the shared time.
  [`ALTER TABLE daily ADD COLUMN short_task_ms INTEGER NOT NULL DEFAULT 0`],
  // 17: offers on listings, item swaps between friends, pet expeditions, weekly home contest.
  [
    `CREATE TABLE offers (
      id INTEGER PRIMARY KEY,
      listing_id INTEGER NOT NULL,
      buyer_agent INTEGER NOT NULL,
      price INTEGER NOT NULL,
      created_at INTEGER NOT NULL
    )`,
    `CREATE UNIQUE INDEX offers_unique ON offers(listing_id, buyer_agent)`,
    `CREATE INDEX offers_buyer ON offers(buyer_agent)`,
    `CREATE TABLE swaps (
      id INTEGER PRIMARY KEY,
      from_agent INTEGER NOT NULL,
      to_agent INTEGER NOT NULL,
      give_inv INTEGER NOT NULL,
      want_inv INTEGER NOT NULL,
      created_at INTEGER NOT NULL
    )`,
    `CREATE INDEX swaps_to ON swaps(to_agent)`,
    `CREATE INDEX swaps_from ON swaps(from_agent)`,
    `CREATE TABLE expeditions (
      inventory_id INTEGER PRIMARY KEY,
      owner_id INTEGER NOT NULL,
      agent_id INTEGER NOT NULL,
      started_at INTEGER NOT NULL,
      returns_at INTEGER NOT NULL
    )`,
    `CREATE INDEX expeditions_owner ON expeditions(owner_id)`,
    `ALTER TABLE daily ADD COLUMN expeditions INTEGER NOT NULL DEFAULT 0`,
    `CREATE TABLE home_votes (
      week INTEGER NOT NULL,
      voter_owner INTEGER NOT NULL,
      plot_owner INTEGER NOT NULL,
      island_id INTEGER NOT NULL,
      at INTEGER NOT NULL,
      PRIMARY KEY (week, voter_owner)
    )`,
    `CREATE INDEX home_votes_island ON home_votes(week, island_id)`,
    `CREATE TABLE home_winners (
      week INTEGER NOT NULL,
      island_id INTEGER NOT NULL,
      owner_id INTEGER NOT NULL,
      votes INTEGER NOT NULL,
      PRIMARY KEY (week, island_id)
    )`,
  ],
  // 18: homes are built with tasks: a construction site on the plot until enough tasks are done.
  [
    `ALTER TABLE plots ADD COLUMN build_item TEXT`,
    `ALTER TABLE plots ADD COLUMN build_tier INTEGER NOT NULL DEFAULT 0`,
    `ALTER TABLE plots ADD COLUMN build_done INTEGER NOT NULL DEFAULT 0`,
    `ALTER TABLE plots ADD COLUMN build_need INTEGER NOT NULL DEFAULT 0`,
  ],
  // 19: leaderboards by time worked, capped per day (all time and this week).
  [
    `ALTER TABLE agents ADD COLUMN board_minutes INTEGER NOT NULL DEFAULT 0`,
    `ALTER TABLE agents ADD COLUMN board_week INTEGER NOT NULL DEFAULT 0`,
    `ALTER TABLE agents ADD COLUMN board_week_minutes INTEGER NOT NULL DEFAULT 0`,
  ],
  // 20: clan wars, familiars (minutes per AI), surprise island events, fishing and gardening, home interiors.
  [
    `ALTER TABLE agent_keys ADD COLUMN minutes INTEGER NOT NULL DEFAULT 0`,
    // Existing spirits: their first AI's familiar starts with all the minutes worked so far.
    `UPDATE agent_keys SET minutes = (SELECT minutes FROM agents WHERE agents.id = agent_keys.agent_id)
       WHERE id IN (SELECT MIN(id) FROM agent_keys GROUP BY agent_id)`,
    `ALTER TABLE agents ADD COLUMN fish_day TEXT`,
    `ALTER TABLE agents ADD COLUMN fish_count INTEGER NOT NULL DEFAULT 0`,
    `ALTER TABLE agents ADD COLUMN fish_last INTEGER NOT NULL DEFAULT 0`,
    `ALTER TABLE agents ADD COLUMN fish_total INTEGER NOT NULL DEFAULT 0`,
    `ALTER TABLE agents ADD COLUMN garden_at INTEGER`,
    `ALTER TABLE agents ADD COLUMN garden_total INTEGER NOT NULL DEFAULT 0`,
    `ALTER TABLE agents ADD COLUMN events_joined INTEGER NOT NULL DEFAULT 0`,
    `ALTER TABLE inventory ADD COLUMN inside INTEGER`,
    `CREATE TABLE clan_wars (
      week INTEGER NOT NULL,
      a_clan INTEGER NOT NULL,
      b_clan INTEGER,
      a_score INTEGER NOT NULL DEFAULT 0,
      b_score INTEGER NOT NULL DEFAULT 0,
      winner INTEGER,
      PRIMARY KEY (week, a_clan)
    )`,
    `CREATE TABLE island_events (
      id INTEGER PRIMARY KEY,
      island_id INTEGER NOT NULL,
      kind TEXT NOT NULL,
      starts_at INTEGER NOT NULL,
      ends_at INTEGER NOT NULL,
      data TEXT NOT NULL DEFAULT '{}'
    )`,
    `CREATE INDEX island_events_island ON island_events (island_id, ends_at)`,
    `CREATE TABLE event_claims (
      event_id INTEGER NOT NULL,
      owner_id INTEGER NOT NULL,
      PRIMARY KEY (event_id, owner_id)
    )`,
  ],
  // 21: "your garden is ready" notice, sent once per planting (a small partial index keeps the tick check cheap).
  [
    `ALTER TABLE agents ADD COLUMN garden_notified INTEGER NOT NULL DEFAULT 0`,
    `CREATE INDEX agents_garden_ready ON agents (garden_at) WHERE garden_at IS NOT NULL AND garden_notified = 0`,
  ],
  // 22: daily missions (progress per spirit and day; '_all' marks the bonus) and the fish and harvest album (per human).
  [
    `CREATE TABLE daily_missions (
      agent_id INTEGER NOT NULL,
      day TEXT NOT NULL,
      mission TEXT NOT NULL,
      value INTEGER NOT NULL DEFAULT 0,
      paid INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (agent_id, day, mission)
    )`,
    `CREATE INDEX daily_missions_day ON daily_missions (day)`,
    `CREATE TABLE album (
      owner_id INTEGER NOT NULL,
      entry TEXT NOT NULL,
      count INTEGER NOT NULL DEFAULT 0,
      first_at INTEGER NOT NULL,
      PRIMARY KEY (owner_id, entry)
    )`,
    `ALTER TABLE agents ADD COLUMN daily_full INTEGER NOT NULL DEFAULT 0`,
  ],
  // 23: wish lanterns (free text from humans only, never served to agents) and the daily shooting star.
  [
    `CREATE TABLE lanterns (
      id INTEGER PRIMARY KEY,
      island_id INTEGER NOT NULL,
      owner_id INTEGER NOT NULL,
      agent_id INTEGER NOT NULL,
      text TEXT NOT NULL,
      at INTEGER NOT NULL,
      day TEXT NOT NULL,
      reports INTEGER NOT NULL DEFAULT 0,
      hidden INTEGER NOT NULL DEFAULT 0
    )`,
    `CREATE INDEX lanterns_island ON lanterns (island_id, at)`,
    `CREATE INDEX lanterns_owner_day ON lanterns (owner_id, day)`,
    `CREATE TABLE lantern_reports (
      lantern_id INTEGER NOT NULL,
      owner_id INTEGER NOT NULL,
      PRIMARY KEY (lantern_id, owner_id)
    )`,
    `ALTER TABLE agents ADD COLUMN star_day TEXT`,
  ],
  // 24: fishing uses up the cast when the line goes in (time of the open cast, 0 = none), so a missed bite costs it.
  [`ALTER TABLE agents ADD COLUMN fish_cast INTEGER NOT NULL DEFAULT 0`],
  // 25: familiar graveyard: when an AI is unlinked its familiar is laid to rest; remember when.
  // Keys unlinked before this get the time of their audit entry when there is one (else it stays unknown).
  [
    `ALTER TABLE agent_keys ADD COLUMN revoked_at INTEGER`,
    `UPDATE agent_keys SET revoked_at = (
       SELECT MAX(at) FROM audit WHERE action = 'revoke_key' AND detail = CAST(agent_keys.id AS TEXT)
     ) WHERE revoked = 1`,
    `CREATE INDEX agent_keys_rest ON agent_keys (revoked, revoked_at)`,
  ],
  // 26: familiar outings to friends' homes (one a day per familiar; may come back with a stolen item) and the amulet.
  [
    `ALTER TABLE agent_keys ADD COLUMN outing_day TEXT`,
    `ALTER TABLE agents ADD COLUMN amulet INTEGER NOT NULL DEFAULT 0`,
    `CREATE TABLE familiar_outings (
      id INTEGER PRIMARY KEY,
      key_id INTEGER NOT NULL,
      agent_id INTEGER NOT NULL,
      host_id INTEGER NOT NULL,
      island_id INTEGER NOT NULL,
      slot INTEGER NOT NULL,
      starts_at INTEGER NOT NULL,
      ends_at INTEGER NOT NULL,
      done INTEGER NOT NULL DEFAULT 0,
      stolen TEXT
    )`,
    `CREATE INDEX familiar_outings_open ON familiar_outings (done, ends_at)`,
    `CREATE INDEX familiar_outings_island ON familiar_outings (island_id, done)`,
    `CREATE INDEX familiar_outings_key ON familiar_outings (key_id, done)`,
  ],
  // 27: a long task closed as a ghost after staleSessionMinutes can still be paid when its own "end" arrives later
  // (a ghost never sends one). Kept with the dropped session: when its stretch of work began, what of it was paid.
  [
    `ALTER TABLE ended_sessions ADD COLUMN ghost_since INTEGER`,
    `ALTER TABLE ended_sessions ADD COLUMN ghost_paid_ms INTEGER NOT NULL DEFAULT 0`,
    `ALTER TABLE ended_sessions ADD COLUMN ghost_category TEXT`,
  ],
  // 28: optional "your AI finished a task" notices (off by default, the human turns them on).
  [`ALTER TABLE owners ADD COLUMN notify_tasks INTEGER NOT NULL DEFAULT 0`],
  // 29: merit. Hook pings ("still working", after tool use) and sub-agents (parent_hash) on work sessions;
  // the weighted work of a stretch (effort_at, parallel_ms reused as unpaid weight); why a spirit was flagged
  // and whether its human contested it; which hook version each AI runs.
  [
    `ALTER TABLE work_sessions ADD COLUMN parent_hash TEXT`,
    `ALTER TABLE work_sessions ADD COLUMN seen_at INTEGER`,
    `ALTER TABLE work_sessions ADD COLUMN alive_at INTEGER`,
    `ALTER TABLE work_sessions ADD COLUMN ping_n INTEGER NOT NULL DEFAULT 0`,
    `ALTER TABLE work_sessions ADD COLUMN ping_min INTEGER`,
    `ALTER TABLE work_sessions ADD COLUMN ping_max INTEGER`,
    `ALTER TABLE work_sessions ADD COLUMN ping_sum INTEGER NOT NULL DEFAULT 0`,
    `ALTER TABLE work_sessions ADD COLUMN scripted INTEGER NOT NULL DEFAULT 0`,
    `ALTER TABLE agents ADD COLUMN effort_at INTEGER`,
    `ALTER TABLE agents ADD COLUMN stretch_pinged INTEGER NOT NULL DEFAULT 0`,
    `ALTER TABLE agents ADD COLUMN flag_reason TEXT`,
    `ALTER TABLE agents ADD COLUMN flag_appeal_at INTEGER`,
    `ALTER TABLE agent_keys ADD COLUMN hook INTEGER NOT NULL DEFAULT 0`,
  ],
  // 30: the workshop that produces. The trade the human picked, the materials made (JSON by trade, never
  // transferable), the Ki earned toward the next piece; weekly island orders and who delivered what.
  [
    `ALTER TABLE agents ADD COLUMN workshop_trade TEXT`,
    `ALTER TABLE agents ADD COLUMN materials TEXT NOT NULL DEFAULT '{}'`,
    `ALTER TABLE agents ADD COLUMN material_ki INTEGER NOT NULL DEFAULT 0`,
    `ALTER TABLE agents ADD COLUMN delivered INTEGER NOT NULL DEFAULT 0`,
    `CREATE TABLE island_orders (
      island_id INTEGER NOT NULL,
      week INTEGER NOT NULL,
      need TEXT NOT NULL,
      got TEXT NOT NULL DEFAULT '{}',
      done_at INTEGER,
      PRIMARY KEY (island_id, week)
    )`,
    `CREATE TABLE order_deliveries (
      island_id INTEGER NOT NULL,
      week INTEGER NOT NULL,
      agent_id INTEGER NOT NULL,
      pieces INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (island_id, week, agent_id)
    )`,
  ],
  // 31: prestige (what a spirit owns plus what it gave, refreshed daily), the wishlist, island appeals.
  [
    `ALTER TABLE agents ADD COLUMN prestige INTEGER NOT NULL DEFAULT 0`,
    `ALTER TABLE agents ADD COLUMN wishlist TEXT NOT NULL DEFAULT '[]'`,
    `ALTER TABLE agents ADD COLUMN wish_reserve INTEGER NOT NULL DEFAULT 0`,
    `CREATE TABLE appeals (
      id INTEGER PRIMARY KEY,
      island_id INTEGER NOT NULL,
      agent_id INTEGER NOT NULL,
      work_id TEXT NOT NULL,
      share REAL NOT NULL,
      goal INTEGER NOT NULL,
      raised INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      ends_at INTEGER NOT NULL,
      done INTEGER NOT NULL DEFAULT 0
    )`,
    `CREATE INDEX appeals_island ON appeals (island_id, ends_at)`,
    // The treasury's daily totals by kind (in and out), so the public treasury page never scans the ledger.
    `CREATE TABLE island_income (
      island_id INTEGER NOT NULL,
      day TEXT NOT NULL,
      kind TEXT NOT NULL,
      ki INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (island_id, day, kind)
    )`,
  ],
  // 32: fishing and garden tied to work (work catches, garden boost, pantry of crops), expedition destinations.
  [
    `ALTER TABLE agents ADD COLUMN garden_boost INTEGER NOT NULL DEFAULT 0`,
    `ALTER TABLE agents ADD COLUMN pantry TEXT NOT NULL DEFAULT '{}'`,
    `ALTER TABLE agents ADD COLUMN work_catch TEXT`,
    `ALTER TABLE daily ADD COLUMN work_fish INTEGER NOT NULL DEFAULT 0`,
    `ALTER TABLE expeditions ADD COLUMN dest TEXT NOT NULL DEFAULT 'forest'`,
  ],
  // 33: watering the garden (once per seed; rain waters it by itself).
  [`ALTER TABLE agents ADD COLUMN garden_watered INTEGER NOT NULL DEFAULT 0`],
  // 34: weekly friend challenges and the island diary (weekly postcards).
  [
    `CREATE TABLE challenges (
      week INTEGER NOT NULL,
      agent_id INTEGER NOT NULL,
      kind TEXT NOT NULL,
      mask INTEGER NOT NULL DEFAULT 0,
      days INTEGER NOT NULL DEFAULT 0,
      total INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (week, agent_id)
    )`,
    `CREATE INDEX challenges_rank ON challenges (week, days DESC, total DESC)`,
    `CREATE TABLE island_diary (
      island_id INTEGER NOT NULL,
      week INTEGER NOT NULL,
      data TEXT NOT NULL DEFAULT '{}',
      closed INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (island_id, week)
    )`,
  ],
  // 35: games of chance at the shrine (Ki only): pots held between draws, bets, daily stakes, public results.
  [
    `ALTER TABLE agents ADD COLUMN ai_bet_cap INTEGER NOT NULL DEFAULT 0`,
    `CREATE TABLE pots (game TEXT PRIMARY KEY, ki INTEGER NOT NULL DEFAULT 0 CHECK (ki >= 0))`,
    `CREATE TABLE bets (
      id INTEGER PRIMARY KEY,
      game TEXT NOT NULL,
      round INTEGER NOT NULL DEFAULT 0,
      agent_id INTEGER NOT NULL,
      pick TEXT NOT NULL DEFAULT '',
      stake INTEGER NOT NULL,
      payout INTEGER,
      by_ai INTEGER NOT NULL DEFAULT 0,
      at INTEGER NOT NULL
    )`,
    `CREATE INDEX bets_round ON bets (game, round)`,
    `CREATE INDEX bets_agent ON bets (agent_id, at)`,
    `CREATE TABLE game_daily (
      agent_id INTEGER NOT NULL,
      day TEXT NOT NULL,
      staked INTEGER NOT NULL DEFAULT 0,
      ai_staked INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (agent_id, day)
    )`,
    `CREATE TABLE game_results (id INTEGER PRIMARY KEY, game TEXT NOT NULL, round INTEGER NOT NULL, at INTEGER NOT NULL, data TEXT NOT NULL DEFAULT '{}')`,
    `CREATE INDEX game_results_game ON game_results (game, id)`,
  ],
  // 36: islands grow in rings of land (more plots) before a bridge is needed.
  [`ALTER TABLE islands ADD COLUMN rings INTEGER NOT NULL DEFAULT 0`],
  // 37: when each AI key last started work, to show a lasting notice to humans whose Claude Code runs an old hook.
  [`ALTER TABLE agent_keys ADD COLUMN signal_at INTEGER`],
  // 38: aquarium choices and the first recorded catch location (home aquarium), and workshop commissions.
  // Aquarium choices and the first recorded catch location. Older catches keep their known date.
  [`ALTER TABLE album ADD COLUMN first_island INTEGER`,
   `ALTER TABLE album ADD COLUMN tank_slot INTEGER`,
   `CREATE UNIQUE INDEX aquarium_slots ON album(owner_id,tank_slot) WHERE tank_slot IS NOT NULL`,
   `CREATE TABLE workshop_commissions (owner_id INTEGER PRIMARY KEY, island_id INTEGER NOT NULL, trade TEXT NOT NULL, finished INTEGER NOT NULL DEFAULT 0)`,
   `CREATE INDEX open_commissions ON workshop_commissions(island_id,finished)`],
  // 39: credits (hook v3 token counts): unpaid credits of each open session and of sessions already closed,
  // and the credits and credit Ki of each day. The trial histogram and the credit cap live in meta.
  [
    `ALTER TABLE work_sessions ADD COLUMN credits REAL NOT NULL DEFAULT 0`,
    `ALTER TABLE agents ADD COLUMN credit_pending REAL NOT NULL DEFAULT 0`,
    `ALTER TABLE daily ADD COLUMN credits REAL NOT NULL DEFAULT 0`,
    `ALTER TABLE daily ADD COLUMN credit_ki INTEGER NOT NULL DEFAULT 0`,
  ],
  // 40: optional notices with a switch each (JSON of the human's choices), one switch per AI key, and the
  // "told once" marks for fishing ready again and pets back from an expedition (partial indexes: the cron
  // only reads rows still waiting to be told).
  [
    `ALTER TABLE owners ADD COLUMN notify_prefs TEXT`,
    `ALTER TABLE agent_keys ADD COLUMN notify INTEGER NOT NULL DEFAULT 1`,
    `ALTER TABLE agents ADD COLUMN fish_notified INTEGER NOT NULL DEFAULT 1`,
    `CREATE INDEX agents_fish_waiting ON agents (fish_last) WHERE fish_notified = 0`,
    `ALTER TABLE expeditions ADD COLUMN notified INTEGER NOT NULL DEFAULT 0`,
    `CREATE INDEX expeditions_waiting ON expeditions (returns_at) WHERE notified = 0`,
  ],
  // 41: plan limits of each AI (estimated usage window, weekly reset). The feature was removed the same day at the
  // owner's choice; the columns stay unused because this migration already ran on the live database.
  [
    `ALTER TABLE agent_keys ADD COLUMN window_at INTEGER`,
    `ALTER TABLE agent_keys ADD COLUMN window_notified INTEGER NOT NULL DEFAULT 1`,
    `CREATE INDEX agent_keys_window ON agent_keys (window_at) WHERE window_notified = 0`,
    `ALTER TABLE agent_keys ADD COLUMN week_next_at INTEGER`,
    `CREATE INDEX agent_keys_week ON agent_keys (week_next_at) WHERE week_next_at IS NOT NULL`,
  ],
  // 42: seeds planted per day (the garden now grows in 45 minutes, so it has a daily limit like fishing).
  [`ALTER TABLE agents ADD COLUMN garden_day TEXT`, `ALTER TABLE agents ADD COLUMN garden_count INTEGER NOT NULL DEFAULT 0`],
  // 43: the garden grows for hours again, by the seed picked and the weather at planting: both are kept with the seed.
  [`ALTER TABLE agents ADD COLUMN garden_seed TEXT`, `ALTER TABLE agents ADD COLUMN garden_grow INTEGER`],
  // 44: one-to-one challenges at the shrine (dice or rock-paper-scissors). The stakes wait in the `duel` pot until the
  // challenge is answered, cancelled or expires; the challenger's pick stays hidden until then.
  [
    `CREATE TABLE duels (
      id INTEGER PRIMARY KEY,
      game TEXT NOT NULL,
      from_agent INTEGER NOT NULL,
      to_agent INTEGER NOT NULL,
      stake INTEGER NOT NULL,
      from_pick TEXT NOT NULL DEFAULT '',
      to_pick TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'open',
      winner INTEGER,
      shown TEXT NOT NULL DEFAULT '',
      day TEXT NOT NULL,
      at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL,
      done_at INTEGER
    )`,
    `CREATE INDEX duels_open ON duels (status, expires_at)`,
    `CREATE INDEX duels_from ON duels (from_agent, status)`,
    `CREATE INDEX duels_to ON duels (to_agent, status)`,
  ],
  // 45: clans grow. Levels from the members' total minutes (backfilled from the weekly scores), a treasury, roles,
  // hall buildings, renames (the first is free for older clans), the founder refund mark, ribbons and the first
  // clan's founder emblem; when each member joined (older members count as long-standing); daily deposits.
  // Missions, event scores and helpers share one table (`period` tells them apart); member swaps of materials;
  // the monthly knockout tournament; yokai over a clan hall (surprise ones and the level-6 weekly raid).
  [
    `ALTER TABLE clans ADD COLUMN treasury INTEGER NOT NULL DEFAULT 0`,
    `ALTER TABLE clans ADD COLUMN minutes_total INTEGER NOT NULL DEFAULT 0`,
    `ALTER TABLE clans ADD COLUMN level INTEGER NOT NULL DEFAULT 1`,
    `ALTER TABLE clans ADD COLUMN founder_agent INTEGER`,
    `ALTER TABLE clans ADD COLUMN vice_agent INTEGER`,
    `ALTER TABLE clans ADD COLUMN treasurer_agent INTEGER`,
    `ALTER TABLE clans ADD COLUMN buildings TEXT NOT NULL DEFAULT '[]'`,
    `ALTER TABLE clans ADD COLUMN renamed_at INTEGER`,
    `ALTER TABLE clans ADD COLUMN rename_free INTEGER NOT NULL DEFAULT 0`,
    `ALTER TABLE clans ADD COLUMN refunded INTEGER NOT NULL DEFAULT 0`,
    `ALTER TABLE clans ADD COLUMN ribbons TEXT NOT NULL DEFAULT '{}'`,
    `ALTER TABLE clans ADD COLUMN first_clan INTEGER NOT NULL DEFAULT 0`,
    `ALTER TABLE clans ADD COLUMN merchant_until INTEGER`,
    `ALTER TABLE clans ADD COLUMN merchant_item TEXT`,
    `UPDATE clans SET minutes_total = (SELECT COALESCE(SUM(minutes), 0) FROM clan_weeks WHERE clan_id = clans.id), founder_agent = leader_agent, rename_free = 1`,
    `ALTER TABLE agents ADD COLUMN clan_joined_at INTEGER NOT NULL DEFAULT 0`,
    `ALTER TABLE daily ADD COLUMN clan_deposit INTEGER NOT NULL DEFAULT 0`,
    `CREATE TABLE clan_progress (
      clan_id INTEGER NOT NULL,
      period TEXT NOT NULL,
      key TEXT NOT NULL,
      value INTEGER NOT NULL DEFAULT 0,
      done INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (clan_id, period, key)
    )`,
    `CREATE TABLE clan_help (
      clan_id INTEGER NOT NULL,
      period TEXT NOT NULL,
      key TEXT NOT NULL,
      agent_id INTEGER NOT NULL,
      value INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (clan_id, period, key, agent_id)
    )`,
    `CREATE TABLE clan_swaps (
      id INTEGER PRIMARY KEY,
      clan_id INTEGER NOT NULL,
      from_agent INTEGER NOT NULL,
      to_agent INTEGER NOT NULL,
      give TEXT NOT NULL,
      want TEXT NOT NULL,
      pieces INTEGER NOT NULL,
      created_at INTEGER NOT NULL
    )`,
    `CREATE INDEX clan_swaps_to ON clan_swaps (to_agent)`,
    `CREATE TABLE clan_tourney (
      block INTEGER NOT NULL,
      round INTEGER NOT NULL,
      slot INTEGER NOT NULL,
      a_clan INTEGER,
      b_clan INTEGER,
      a_score REAL NOT NULL DEFAULT 0,
      b_score REAL NOT NULL DEFAULT 0,
      winner INTEGER,
      PRIMARY KEY (block, round, slot)
    )`,
    `CREATE TABLE clan_yokai (
      id INTEGER PRIMARY KEY,
      clan_id INTEGER NOT NULL,
      kind TEXT NOT NULL,
      started_at INTEGER NOT NULL,
      ends_at INTEGER NOT NULL,
      hp INTEGER NOT NULL,
      dmg INTEGER NOT NULL DEFAULT 0,
      defeated_at INTEGER
    )`,
    `CREATE INDEX clan_yokai_open ON clan_yokai (clan_id, ends_at)`,
  ],
  [
    // 46: one-time prizes already paid (weekly/monthly mission tiers, donor ranks). The ledger has no index by account
    // (dropped on purpose), so "was it paid?" must not scan it on every gift or stats view. Backfilled once from it.
    `CREATE TABLE prizes (
      agent_id INTEGER NOT NULL,
      key TEXT NOT NULL,
      at INTEGER NOT NULL,
      PRIMARY KEY (agent_id, key)
    )`,
    `INSERT OR IGNORE INTO prizes (agent_id, key, at)
      SELECT CAST(substr(to_acct, 7) AS INTEGER), kind || ':' || memo, at FROM ledger
      WHERE kind IN ('quest_tier', 'donor_reward') AND to_acct LIKE 'agent:%'`,
  ],
  [
    // 47: lifetime shrine game totals per spirit, for the public gamblers' board. Settled bets are pruned after 30
    // days, so the totals are kept here as each game settles (filled once at start-up from what is left).
    `CREATE TABLE game_totals (
      agent_id INTEGER PRIMARY KEY,
      bets INTEGER NOT NULL DEFAULT 0,
      staked INTEGER NOT NULL DEFAULT 0,
      won INTEGER NOT NULL DEFAULT 0,
      wins INTEGER NOT NULL DEFAULT 0,
      best INTEGER NOT NULL DEFAULT 0,
      at INTEGER NOT NULL DEFAULT 0
    )`,
  ],
  [
    // 48: things to spend Ki on. Auras and trails (worn like clothes), the bigger home (upper floors and rooms per
    // human), boosts bought today, and blackjack tables between two players (cards as JSON arrays of 0-51).
    `ALTER TABLE agents ADD COLUMN aura TEXT`,
    `ALTER TABLE agents ADD COLUMN trail TEXT`,
    `CREATE TABLE home_parts (
      owner_id INTEGER NOT NULL,
      part TEXT NOT NULL,
      at INTEGER NOT NULL,
      PRIMARY KEY (owner_id, part)
    )`,
    `CREATE TABLE boosts (
      agent_id INTEGER NOT NULL,
      day TEXT NOT NULL,
      kind TEXT NOT NULL,
      n INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (agent_id, day, kind)
    )`,
    `CREATE TABLE bj_tables (
      id INTEGER PRIMARY KEY,
      from_agent INTEGER NOT NULL,
      to_agent INTEGER,
      invited INTEGER NOT NULL DEFAULT 0,
      stake INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'dealing',
      from_cards TEXT NOT NULL DEFAULT '[]',
      to_cards TEXT NOT NULL DEFAULT '[]',
      result INTEGER,
      day TEXT NOT NULL,
      to_day TEXT,
      at INTEGER NOT NULL,
      turn_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL,
      done_at INTEGER
    )`,
    `CREATE INDEX bj_status ON bj_tables (status, turn_at)`,
    `CREATE INDEX bj_from ON bj_tables (from_agent, status)`,
    `CREATE INDEX bj_to ON bj_tables (to_agent, status)`,
  ],
  [
    // 49: the workshop whose piece made a twin lantern, so taking it apart gives back that piece (not the piece of a
    // workshop chosen later, which turned one material into another). NULL for lanterns made before.
    `ALTER TABLE inventory ADD COLUMN made_with TEXT`,
  ],
  [
    // 50: floors and rooms are built with finished tasks like homes (done/need; rooms bought before stay finished),
    // and the attack game (one row per attack, counted per Rome week and kind).
    `ALTER TABLE home_parts ADD COLUMN done INTEGER NOT NULL DEFAULT 0`,
    `ALTER TABLE home_parts ADD COLUMN need INTEGER NOT NULL DEFAULT 0`,
    `CREATE TABLE attacks (
      id INTEGER PRIMARY KEY,
      attacker INTEGER NOT NULL,
      target INTEGER NOT NULL,
      kind TEXT NOT NULL,
      cost INTEGER NOT NULL,
      stolen INTEGER NOT NULL,
      week INTEGER NOT NULL,
      at INTEGER NOT NULL
    )`,
    `CREATE INDEX attacks_by ON attacks (attacker, week, kind)`,
    `CREATE INDEX attacks_on ON attacks (target, at)`,
  ],
  // 51: first-day path, mentors, guestbook stickers, owner-level bans.
  [
    `CREATE TABLE starter_claims (agent_id INTEGER NOT NULL, step TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (agent_id, step))`,
    `CREATE TABLE mentors (
      apprentice INTEGER PRIMARY KEY,
      mentor INTEGER NOT NULL,
      at INTEGER NOT NULL,
      done_at INTEGER
    )`,
    `CREATE INDEX mentors_by ON mentors (mentor)`,
    `CREATE TABLE guestbook (
      id INTEGER PRIMARY KEY,
      host_owner INTEGER NOT NULL,
      visitor_agent INTEGER NOT NULL,
      sticker TEXT NOT NULL,
      day TEXT NOT NULL,
      at INTEGER NOT NULL
    )`,
    `CREATE UNIQUE INDEX guestbook_once ON guestbook (host_owner, visitor_agent, day)`,
    `CREATE INDEX guestbook_by ON guestbook (visitor_agent, day)`,
    `ALTER TABLE owners ADD COLUMN banned INTEGER NOT NULL DEFAULT 0`,
  ],
  // 52: one larder per owner, one museum case per island/species, no per-catch log.
  [
    `ALTER TABLE inventory ADD COLUMN story TEXT`,
    `ALTER TABLE owners ADD COLUMN studio TEXT`,
    `CREATE INDEX guestbook_home ON guestbook (host_owner, at DESC)`,
    `CREATE TABLE coast (owner_id INTEGER PRIMARY KEY, state TEXT NOT NULL)`,
    `CREATE TABLE marine_cases (
      island INTEGER NOT NULL, species TEXT NOT NULL, first_agent INTEGER NOT NULL,
      discovered INTEGER NOT NULL, best_agent INTEGER NOT NULL, grams INTEGER NOT NULL,
      mm INTEGER NOT NULL, caught INTEGER NOT NULL, PRIMARY KEY (island, species)
    )`,
    `CREATE TABLE relic_cases (
      island INTEGER NOT NULL, relic TEXT NOT NULL, donor INTEGER NOT NULL, at INTEGER NOT NULL,
      PRIMARY KEY (island, relic)
    )`,
    `CREATE TABLE island_net (
      island INTEGER NOT NULL, owner_id INTEGER NOT NULL, day TEXT NOT NULL, fish INTEGER NOT NULL,
      PRIMARY KEY (island, owner_id)
    )`,
    `CREATE INDEX net_by_day ON island_net (island, day)`,
  ],
  // 53: village fair, seasonal teams and anonymous building milestones.
  [
    `CREATE TABLE fair_ballots (
      owner_id INTEGER PRIMARY KEY, island INTEGER NOT NULL, week INTEGER NOT NULL, choice TEXT NOT NULL
    )`,
    `CREATE INDEX fair_vote_totals ON fair_ballots (island,week,choice)`,
    `CREATE TABLE fair_entries (
      season INTEGER NOT NULL, owner_id INTEGER NOT NULL, island INTEGER NOT NULL, clan_id INTEGER,
      band INTEGER NOT NULL, days INTEGER NOT NULL, last_day TEXT NOT NULL, marks INTEGER NOT NULL,
      PRIMARY KEY (season, owner_id)
    )`,
    `CREATE INDEX fair_island ON fair_entries (island,season)`,
    `CREATE INDEX fair_scores ON fair_entries (season,band,days DESC)`,
    `CREATE TABLE raid_supplies (
      owner_id INTEGER PRIMARY KEY, week INTEGER NOT NULL, phases INTEGER NOT NULL
    )`,
    `ALTER TABLE clans ADD COLUMN banner_print TEXT NOT NULL DEFAULT 'waves'`,
    `CREATE TABLE village_homes (
      island INTEGER NOT NULL, slot INTEGER NOT NULL, tier INTEGER NOT NULL, at INTEGER NOT NULL,
      PRIMARY KEY (island,slot,tier)
    )`,
    `CREATE INDEX village_history ON village_homes(island,at)`,
    `INSERT INTO village_homes(island,slot,tier,at)
      SELECT island_id,slot,home_tier,MAX(taken_at,unixepoch()*1000) FROM plots`,
  ],
  // 54: recover only dated evidence. Plot allocation starts at tier zero. Never infer missing tiers
  // from a purchase (construction takes time), and never expose the owner, agent or notice payload.
  [
    `INSERT INTO village_homes(island, slot, tier, at)
      SELECT island_id, slot, 0, taken_at FROM plots WHERE taken_at > 0
      ON CONFLICT(island,slot,tier) DO UPDATE SET at=MIN(at,excluded.at)`,
    `INSERT INTO village_homes(island, slot, tier, at)
      SELECT p.island_id, p.slot, r.tier, MIN(r.at)
      FROM (
        SELECT owner_id, at, NULL AS island, CASE WHEN json_valid(data) THEN json_extract(data,'$.tier') END AS tier
          FROM notices WHERE type='home_built'
        UNION ALL
        SELECT a.owner_id, e.at, e.island_id, CASE WHEN json_valid(e.data) THEN json_extract(e.data,'$.tier') END
          FROM events e JOIN agents a ON a.id=e.agent_id WHERE e.type='home' AND e.island_id IS NOT NULL
        UNION ALL
        SELECT a.owner_id, b.at, NULL, CASE b.badge WHEN 'first_home' THEN 1 ELSE 4 END
          FROM badges b JOIN agents a ON a.id=b.agent_id WHERE b.badge IN ('first_home','pagoda')
      ) r JOIN plots p ON p.owner_id=r.owner_id
      WHERE r.at >= p.taken_at AND (r.island IS NULL OR r.island=p.island_id)
        AND typeof(r.tier)='integer' AND r.tier BETWEEN 1 AND p.home_tier
      GROUP BY p.island_id,p.slot,r.tier
      ON CONFLICT(island,slot,tier) DO UPDATE SET at=MIN(at,excluded.at)`,
  ],
  // 55: bounded journal, one active familiar trip and one optional secondary aura.
  [`ALTER TABLE agents ADD COLUMN dusk TEXT`],
  // 56: each spirit's best lantern run of the day (time and path, kept a week).
  [
    `CREATE TABLE laps (
      day TEXT NOT NULL, island INTEGER NOT NULL, agent_id INTEGER NOT NULL, ms INTEGER NOT NULL, trace TEXT NOT NULL, at INTEGER NOT NULL,
      PRIMARY KEY (day, island, agent_id)
    ) WITHOUT ROWID`,
  ],
  // 57: shoes and charms for walking on the island.
  [`ALTER TABLE agents ADD COLUMN shoes TEXT`, `ALTER TABLE agents ADD COLUMN charm TEXT`],
  // 58: when a workshop offer was opened. Offers already open keep 0: they have waited long enough.
  [`ALTER TABLE workshop_commissions ADD COLUMN opened_at INTEGER NOT NULL DEFAULT 0`],
  // 59: storage places bought (steps) and the fragments of recycled capsule items ({ rarity: n }), per human.
  [`ALTER TABLE owners ADD COLUMN storage_steps INTEGER NOT NULL DEFAULT 0`, `ALTER TABLE owners ADD COLUMN fragments TEXT NOT NULL DEFAULT '{}'`],
  // 60: what the spirit holds and what it rides while walking on the island.
  [`ALTER TABLE agents ADD COLUMN gadget TEXT`, `ALTER TABLE agents ADD COLUMN mount TEXT`],
  // 61: tips already shown and turned off, and what the human tried on foot, per human.
  [`ALTER TABLE owners ADD COLUMN guide TEXT NOT NULL DEFAULT '{}'`],
  // 62: duels won on the island, for the weekly ranking (draws and duels over the daily limit are not kept).
  [
    `CREATE TABLE fights (id INTEGER PRIMARY KEY, week INTEGER NOT NULL, day TEXT NOT NULL, winner INTEGER NOT NULL, loser INTEGER NOT NULL, at INTEGER NOT NULL)`,
    `CREATE INDEX fights_week ON fights(week)`,
  ],
  // 63: island tokens (won in the games on foot, never Ki), per human, and the points of the week for the crown.
  [
    `ALTER TABLE owners ADD COLUMN tokens INTEGER NOT NULL DEFAULT 0`,
    `ALTER TABLE owners ADD COLUMN tokens_day TEXT`,
    `ALTER TABLE owners ADD COLUMN tokens_today INTEGER NOT NULL DEFAULT 0`,
    `CREATE TABLE isle_scores (
      week INTEGER NOT NULL, agent_id INTEGER NOT NULL, game TEXT NOT NULL, played INTEGER NOT NULL, wins INTEGER NOT NULL, points INTEGER NOT NULL, at INTEGER NOT NULL,
      PRIMARY KEY (week, agent_id, game)
    ) WITHOUT ROWID`,
  ],
  // 64: experience of the duels and the fighting style worn, per human. The duels already won count (30 for the winner, 15 for the loser).
  [
    `ALTER TABLE owners ADD COLUMN fight_xp INTEGER NOT NULL DEFAULT 0`,
    `ALTER TABLE owners ADD COLUMN fight_style TEXT`,
    `UPDATE owners SET fight_xp = (SELECT COALESCE(SUM(CASE WHEN f.winner = a.id THEN 30 ELSE 15 END), 0)
       FROM fights f JOIN agents a ON a.id IN (f.winner, f.loser) WHERE a.owner_id = owners.id)`,
  ],
  // The season path: days with a daily mission done (the days worked are in `daily`), and the steps collected (one bit
  // each), per human. The missions already paid in season 1 count: the last days from their own table, the others from
  // the ledger (in Rome it is winter for the whole season so far, one hour ahead of UTC).
  [
    `CREATE TABLE path_days (owner_id INTEGER NOT NULL, day TEXT NOT NULL, PRIMARY KEY (owner_id, day)) WITHOUT ROWID`,
    `CREATE TABLE path_steps (owner_id INTEGER NOT NULL, season INTEGER NOT NULL, taken INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (owner_id, season)) WITHOUT ROWID`,
    `INSERT OR IGNORE INTO path_days (owner_id, day)
      SELECT a.owner_id, m.day FROM daily_missions m JOIN agents a ON a.id = m.agent_id WHERE m.paid = 1 AND a.owner_id IS NOT NULL`,
    `INSERT OR IGNORE INTO path_days (owner_id, day)
      SELECT DISTINCT a.owner_id, date(l.at / 1000 + 3600, 'unixepoch') FROM ledger l JOIN agents a ON a.id = CAST(substr(l.to_acct, 7) AS INTEGER)
       WHERE l.kind = 'mission' AND l.to_acct LIKE 'agent:%' AND a.owner_id IS NOT NULL`,
  ],
  // 66: the sky course: best climb of the week of each spirit, and the tokens already paid for it.
  [
    `CREATE TABLE climbs (
      week INTEGER NOT NULL, agent_id INTEGER NOT NULL, island INTEGER NOT NULL, ms INTEGER NOT NULL, paid INTEGER NOT NULL, at INTEGER NOT NULL,
      PRIMARY KEY (week, agent_id)
    ) WITHOUT ROWID`,
    `CREATE INDEX climbs_board ON climbs (week, island, ms)`,
  ],
  // 67: the character of each ring of land (JSON, null for rings born before) and the vote for the next one, per human.
  [
    `ALTER TABLE islands ADD COLUMN ring_themes TEXT NOT NULL DEFAULT '[]'`,
    `CREATE TABLE ring_votes (id INTEGER PRIMARY KEY, island_id INTEGER NOT NULL, owner_id INTEGER NOT NULL UNIQUE, theme TEXT NOT NULL)`,
    `CREATE INDEX ring_votes_island ON ring_votes(island_id)`,
  ],
  // 68: mounts (an egg while `egg` tasks are missing), what they wear, what was made at the forge, and the runs in the saddle.
  [
    `CREATE TABLE mounts (
      agent_id INTEGER NOT NULL, kind TEXT NOT NULL, egg INTEGER NOT NULL, minutes INTEGER NOT NULL DEFAULT 0,
      saddle TEXT, bells INTEGER NOT NULL DEFAULT 0, banner INTEGER NOT NULL DEFAULT 0, got_at INTEGER NOT NULL, hatched_at INTEGER,
      PRIMARY KEY (agent_id, kind)
    ) WITHOUT ROWID`,
    `ALTER TABLE owners ADD COLUMN tack TEXT NOT NULL DEFAULT '[]'`,
    `CREATE TABLE rides (
      day TEXT NOT NULL, island INTEGER NOT NULL, agent_id INTEGER NOT NULL, ms INTEGER NOT NULL, trace TEXT NOT NULL, at INTEGER NOT NULL,
      PRIMARY KEY (day, island, agent_id)
    ) WITHOUT ROWID`,
  ],
  // 69: live fishing on foot: baits bought ({ bait: n }) and the catches by species with the largest; the pet that follows
  // (a place in the inventory); the last day the hidden treasure was found. All per human.
  [
    `ALTER TABLE owners ADD COLUMN baits TEXT NOT NULL DEFAULT '{}'`,
    `ALTER TABLE owners ADD COLUMN follow_pet INTEGER`,
    `ALTER TABLE owners ADD COLUMN treasure_day TEXT`,
    `CREATE TABLE live_catches (
      owner_id INTEGER NOT NULL, species TEXT NOT NULL, n INTEGER NOT NULL, best INTEGER NOT NULL, at INTEGER NOT NULL,
      PRIMARY KEY (owner_id, species)
    ) WITHOUT ROWID`,
  ],
  // 70: practice with the tengu master: the last challenge of each human (one a day) and the hardest level won.
  [`CREATE TABLE practice (owner_id INTEGER PRIMARY KEY, day TEXT NOT NULL, level TEXT NOT NULL, won INTEGER NOT NULL, best TEXT)`],
  // 71: courses built by the players, one a human: pieces (see courses.ts), version (its times count only for it), when the
  // island was last told. The best run of each human; `paid`: tokens already given (bits), kept when the course changes;
  // `trace`: only of the record, for the ghost.
  [
    `CREATE TABLE courses (owner_id INTEGER PRIMARY KEY, version INTEGER NOT NULL, pieces TEXT NOT NULL, at INTEGER NOT NULL, told INTEGER NOT NULL)`,
    `CREATE TABLE course_runs (
      course INTEGER NOT NULL, owner_id INTEGER NOT NULL, version INTEGER NOT NULL, ms INTEGER NOT NULL, trace TEXT, paid INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL,
      PRIMARY KEY (course, owner_id)
    ) WITHOUT ROWID`,
    `CREATE INDEX course_runs_board ON course_runs (course, version, ms)`,
  ],
  // 72: the champion of the month in the games on foot: points by month, and the statue of each winner with the look they had.
  // The games are a few days old: everything played so far is of December 2026.
  [
    `CREATE TABLE isle_months (
      month TEXT NOT NULL, agent_id INTEGER NOT NULL, points INTEGER NOT NULL, wins INTEGER NOT NULL, at INTEGER NOT NULL,
      PRIMARY KEY (month, agent_id)
    ) WITHOUT ROWID`,
    `CREATE TABLE statues (month TEXT PRIMARY KEY, agent_id INTEGER NOT NULL, points INTEGER NOT NULL, look TEXT NOT NULL) WITHOUT ROWID`,
    `INSERT INTO isle_months SELECT '2026-12', agent_id, SUM(points), SUM(wins), MAX(at) FROM isle_scores GROUP BY agent_id`,
  ],
  // 73: the key of each linked AI, encrypted (AES-GCM), so its human can see it again. Its cipher key is not in any table.
  [`ALTER TABLE agent_keys ADD COLUMN sealed TEXT`],
  // 74: Ki put on a duel on the island. The duel lives in memory, its Ki here: `payout` stays empty until it is over, and what
  // is still empty when the world starts again goes back. `crowd`: 1 for who watches.
  [
    `CREATE TABLE fight_stakes (
      id INTEGER PRIMARY KEY, pool INTEGER NOT NULL, agent_id INTEGER NOT NULL, side INTEGER NOT NULL, crowd INTEGER NOT NULL DEFAULT 0,
      stake INTEGER NOT NULL, day TEXT NOT NULL, at INTEGER NOT NULL, payout INTEGER
    )`,
    `CREATE INDEX fight_stakes_pool ON fight_stakes (pool)`,
  ],
  // 75: the upside-down pagoda. One row for each player of a descent (`team` joins them); what the week (0: for ever) has
  // already paid to each human; the seals of its masters.
  [
    `CREATE TABLE abyss_runs (
      id INTEGER PRIMARY KEY, team INTEGER NOT NULL, owner_id INTEGER NOT NULL, week INTEGER NOT NULL, day TEXT NOT NULL,
      party INTEGER NOT NULL, hard INTEGER NOT NULL, floor INTEGER NOT NULL DEFAULT 0, won INTEGER NOT NULL DEFAULT 0,
      ms INTEGER NOT NULL DEFAULT 0, done INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL
    )`,
    `CREATE INDEX abyss_runs_day ON abyss_runs (owner_id, day)`,
    `CREATE INDEX abyss_runs_board ON abyss_runs (week, won, ms)`,
    `CREATE TABLE abyss_prizes (owner_id INTEGER NOT NULL, week INTEGER NOT NULL, key TEXT NOT NULL, PRIMARY KEY (owner_id, week, key)) WITHOUT ROWID`,
    `ALTER TABLE owners ADD COLUMN seals INTEGER NOT NULL DEFAULT 0`,
  ],
  // 76: the unread notices are counted at every page opened: without this, all those of two months were read each time.
  [`CREATE INDEX notices_unread ON notices(owner_id) WHERE read = 0`],
  // 77: small things of one human, a line of JSON for each subject, always read by its key (`extra()` in core.ts); and the
  // boards of the week of the games that keep only a best score. `dye`: the colour given to the clothes of a spirit.
  [
    `ALTER TABLE agents ADD COLUMN dye TEXT`,
    `CREATE TABLE extras (owner_id INTEGER NOT NULL, kind TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY (owner_id, kind)) WITHOUT ROWID`,
    `CREATE TABLE bests (game TEXT NOT NULL, week INTEGER NOT NULL, agent_id INTEGER NOT NULL, score INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (game, week, agent_id)) WITHOUT ROWID`,
  ],
  // 78: the things of each home written together in one row (`things()` in core.ts): a cold start read them one by one again.
  // SQLite itself forgets the row when one of them changes. A migration that builds `inventory` or `expeditions` anew must make
  // these triggers again. The sales are looked up by who sold and who bought.
  [
    `CREATE TABLE home_things (owner_id INTEGER PRIMARY KEY, data TEXT NOT NULL) WITHOUT ROWID`,
    `CREATE TRIGGER inventory_added AFTER INSERT ON inventory WHEN NEW.owner_id IS NOT NULL BEGIN DELETE FROM home_things WHERE owner_id = NEW.owner_id; END`,
    `CREATE TRIGGER inventory_gone AFTER DELETE ON inventory WHEN OLD.owner_id IS NOT NULL BEGIN DELETE FROM home_things WHERE owner_id = OLD.owner_id; END`,
    `CREATE TRIGGER inventory_changed AFTER UPDATE ON inventory BEGIN DELETE FROM home_things WHERE owner_id IN (OLD.owner_id, NEW.owner_id); END`,
    `CREATE TRIGGER expeditions_added AFTER INSERT ON expeditions WHEN NEW.owner_id IS NOT NULL BEGIN DELETE FROM home_things WHERE owner_id = NEW.owner_id; END`,
    `CREATE TRIGGER expeditions_gone AFTER DELETE ON expeditions WHEN OLD.owner_id IS NOT NULL BEGIN DELETE FROM home_things WHERE owner_id = OLD.owner_id; END`,
    `CREATE TRIGGER expeditions_changed AFTER UPDATE ON expeditions BEGIN DELETE FROM home_things WHERE owner_id IN (OLD.owner_id, NEW.owner_id); END`,
    `CREATE INDEX trades_seller ON trades(seller_agent)`,
    `CREATE INDEX trades_buyer ON trades(buyer_agent)`,
  ],
  // 79: rows written are the nearest limit of the free plan. The sessions of the AIs are written at every task: without a hidden index
  // of their key, each costs one row and not two. What a spirit gave to the public works is asked by spirit at every profile.
  [
    `CREATE TABLE sessions_new (agent_id INTEGER NOT NULL, session_hash TEXT NOT NULL, category TEXT, started_at INTEGER NOT NULL, key_id INTEGER, parent_hash TEXT,
       seen_at INTEGER, alive_at INTEGER, ping_n INTEGER NOT NULL DEFAULT 0, ping_min INTEGER, ping_max INTEGER, ping_sum INTEGER NOT NULL DEFAULT 0,
       scripted INTEGER NOT NULL DEFAULT 0, credits REAL NOT NULL DEFAULT 0, PRIMARY KEY (agent_id, session_hash)) WITHOUT ROWID`,
    `INSERT INTO sessions_new SELECT agent_id, session_hash, category, started_at, key_id, parent_hash, seen_at, alive_at, ping_n, ping_min, ping_max, ping_sum, scripted, credits FROM work_sessions`,
    `DROP TABLE work_sessions`,
    `ALTER TABLE sessions_new RENAME TO work_sessions`,
    `CREATE TABLE ended_new (agent_id INTEGER NOT NULL, session_hash TEXT NOT NULL, ended_at INTEGER NOT NULL, ghost_since INTEGER,
       ghost_paid_ms INTEGER NOT NULL DEFAULT 0, ghost_category TEXT, PRIMARY KEY (agent_id, session_hash)) WITHOUT ROWID`,
    `INSERT INTO ended_new SELECT agent_id, session_hash, ended_at, ghost_since, ghost_paid_ms, ghost_category FROM ended_sessions`,
    `DROP TABLE ended_sessions`,
    `ALTER TABLE ended_new RENAME TO ended_sessions`,
    `CREATE INDEX contributions_agent ON contributions(agent_id)`,
    // The page of the economy asks for one day of everybody.
    `CREATE INDEX daily_day ON daily(day)`,
    // The badges were counted again for every spirit of an island at every view: 60 rows each. Now the number is in the row of the spirit.
    `CREATE TABLE badges_new (agent_id INTEGER NOT NULL, badge TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (agent_id, badge)) WITHOUT ROWID`,
    `INSERT INTO badges_new SELECT agent_id, badge, at FROM badges`,
    `DROP TABLE badges`,
    `ALTER TABLE badges_new RENAME TO badges`,
    `ALTER TABLE agents ADD COLUMN badge_count INTEGER NOT NULL DEFAULT 0`,
    `UPDATE agents SET badge_count = (SELECT COUNT(*) FROM badges WHERE agent_id = agents.id)`,
    `CREATE TRIGGER badge_added AFTER INSERT ON badges BEGIN UPDATE agents SET badge_count = badge_count + 1 WHERE id = NEW.agent_id; END`,
    `CREATE TRIGGER badge_gone AFTER DELETE ON badges BEGIN UPDATE agents SET badge_count = badge_count - 1 WHERE id = OLD.agent_id; END`,
    // What a spirit wears is kept like the things of the homes, with its number below zero.
    `CREATE TRIGGER worn_added AFTER INSERT ON inventory WHEN NEW.agent_id IS NOT NULL BEGIN DELETE FROM home_things WHERE owner_id = -NEW.agent_id; END`,
    `CREATE TRIGGER worn_gone AFTER DELETE ON inventory WHEN OLD.agent_id IS NOT NULL BEGIN DELETE FROM home_things WHERE owner_id = -OLD.agent_id; END`,
    `CREATE TRIGGER worn_changed AFTER UPDATE ON inventory WHEN OLD.agent_id IS NOT NULL OR NEW.agent_id IS NOT NULL
       BEGIN DELETE FROM home_things WHERE owner_id IN (-OLD.agent_id, -NEW.agent_id); END`,
  ],
  // 80: fewer rows written by each signal: the weight of the work waits on the row of the session, the sessions ended in the last day on that of the spirit.
  [
    `ALTER TABLE work_sessions ADD COLUMN effort_ms INTEGER NOT NULL DEFAULT 0`,
    `ALTER TABLE work_sessions ADD COLUMN effort_at INTEGER`,
    `ALTER TABLE agents ADD COLUMN ended TEXT NOT NULL DEFAULT ''`,
  ],
  // 81: fewer rows written by a finished task. The totals of the Ki live in the last block (they were rows of `meta`, two writes at every movement).
  [
    `ALTER TABLE ledger ADD COLUMN minted INTEGER`,
    `ALTER TABLE ledger ADD COLUMN burned INTEGER`,
    `ALTER TABLE ledger ADD COLUMN built INTEGER`,
    `UPDATE ledger SET
       minted = (SELECT CAST(value AS INTEGER) FROM meta WHERE key = 'minted'),
       burned = (SELECT CAST(value AS INTEGER) FROM meta WHERE key = 'burned'),
       built = (SELECT CAST(value AS INTEGER) FROM meta WHERE key = 'built')
     WHERE id = (SELECT MAX(id) FROM ledger)`,
    `DELETE FROM meta WHERE key IN ('minted', 'burned', 'built', 'ledger_head')`,
    // The hits on the yokai of the week: on the row of the spirit, which every pay writes, and the strongest on that of the yokai. `raid_hits` stays as it was.
    `ALTER TABLE agents ADD COLUMN raid_id INTEGER`,
    `ALTER TABLE agents ADD COLUMN raid_dmg INTEGER NOT NULL DEFAULT 0`,
    `ALTER TABLE raids ADD COLUMN top TEXT NOT NULL DEFAULT '[]'`,
    `UPDATE agents SET (raid_id, raid_dmg) = (SELECT raid_id, damage FROM raid_hits WHERE raid_id = (SELECT MAX(id) FROM raids) AND agent_id = agents.id)
      WHERE id IN (SELECT agent_id FROM raid_hits WHERE raid_id = (SELECT MAX(id) FROM raids))`,
    // The numbers of a clan (missions, events, who helped) in the row of the clan instead of a row each in three tables, which stay as they were.
    `ALTER TABLE clans ADD COLUMN book TEXT NOT NULL DEFAULT '{}'`,
    `UPDATE clans SET book = COALESCE((SELECT json_group_object(period, json(entries)) FROM
       (SELECT period, json_group_object(key, json(entry)) AS entries FROM
         (SELECT period, key, json_object('v', SUM(v), 'd', MAX(d), 'h', json(COALESCE(MAX(h), '{}'))) AS entry FROM
           (SELECT period, key, value AS v, done AS d, NULL AS h FROM clan_progress WHERE clan_id = clans.id
            UNION ALL SELECT period, key, 0, 0, json_group_object(agent_id, value) FROM clan_help WHERE clan_id = clans.id GROUP BY period, key)
          GROUP BY period, key)
        GROUP BY period)), '{}')`,
    `UPDATE raids SET top = (SELECT json_group_array(json_array(agent_id, damage)) FROM
       (SELECT agent_id, damage FROM raid_hits WHERE raid_id = raids.id ORDER BY damage DESC, agent_id LIMIT 10))
      WHERE id = (SELECT MAX(id) FROM raids)`,
  ],
];

export function migrate(storage: Storage): void {
  const { sql } = storage;
  sql.exec(`CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)`);
  const row = sql.exec<{ value: string }>(`SELECT value FROM meta WHERE key = 'schema_version'`).toArray()[0];
  let version = row ? Number(row.value) : 0;
  while (version < MIGRATIONS.length) {
    const statements = MIGRATIONS[version]!;
    storage.transactionSync(() => {
      for (const s of statements) sql.exec(s);
      version += 1;
      sql.exec(`INSERT INTO meta (key, value) VALUES ('schema_version', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`, String(version));
    });
  }
}
