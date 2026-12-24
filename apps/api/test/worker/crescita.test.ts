import { env, exports } from 'cloudflare:workers';
import { runInDurableObject } from 'cloudflare:test';
import { expect, it } from 'vitest';
import { SKY_FISH } from '@towncoded/shared';

/**
 * What every action costs in a town twelve times bigger than that of December 2026 and a year older: 96 homes, 12 islands, 40,000 blocks.
 * A new action goes in the list. A cost over its limit means a query that grows with the town: give it an index or keep the answer
 * (docs/BUDGET.md). Raise a limit only knowing how many times a day the action runs: the day has 5,000,000 rows to read and 100,000 to write.
 */
const READ = 170;
const MORE: Record<string, number> = {
  // Boards with a row for each spirit: kept a minute for everybody, or opened on purpose.
  leaderboard: 1050, games: 350, sessionGames: 350, agentGames: 350, stats: 300,
  // The newest news of one island, and a hundred days of a spirit.
  profile: 620, agentStarter: 380, sessionStarter: 380, view: 160, waking: 350, away: 320, agentAway: 320,
  // Rankings of a week, added up again only after a game of somebody (`kept`): a line for each game of each spirit, a duel, a descent.
  'sessionAct:isle/view': 780, 'sessionAct:fight/view': 450, 'sessionAct:abyss/view': 450, 'sessionAct:course/list': 180,
  // Sixty badges and seven AIs to show; the clothes of a spirit, put in one row the first time.
  me: 160, sessionActivities: 240, agentActivities: 120,
  // The last sales of one thing.
  marketHistory: 1100, treasury: 300,
};
const K = 12, BASE = 'https://towncoded.test';

it('no action costs more because the town is big and old', { timeout: 60_000 }, async () => {
  const post = (path: string, body: unknown, headers: Record<string, string>) =>
    exports.default.fetch(new Request(BASE + path, { method: 'POST', headers: { 'content-type': 'application/json', origin: BASE, ...headers }, body: JSON.stringify(body) }));
  let session = '', handle = '', token = '';
  for (const [i, l] of [...'abcdefgh'].entries()) {
    const headers = { 'cf-connecting-ip': `10.78.0.${i}` }, name = `Mori ${l}ko`;
    const r = (await (await post('/api/v1/agents', { name, model: 'claude' }, headers)).json()) as { claimUrl: string; token: string };
    const c = await post(`/api/v1/claim/${r.claimUrl.split('/claim/')[1]}`, { name, look: {} }, headers);
    session = /=([^;]+)/.exec(c.headers.get('set-cookie')!)![1]!;
    handle = ((await c.json()) as { handle: string }).handle;
    token = r.token;
  }
  const over: string[] = [];
  await runInDurableObject(env.WORLD.get(env.WORLD.idFromName('world')), (world, state) => {
    const w = world as unknown as { engine: any; dispatch(op: string, cx: unknown, b: unknown): unknown; snapshots: Map<number, unknown>; boardCache: unknown };
    const sql = state.storage.sql, now = Date.now(), n = 8 * (K - 1);
    const many = (times: number, q: string) => sql.exec(`WITH RECURSIVE c(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM c WHERE i < ${times}) ${q}`).toArray();
    const cols = (t: string) => sql.exec(`SELECT name FROM pragma_table_info('${t}')`).toArray().map((r) => String(r.name));
    const copy = (t: string, times: number, key: string, set: Record<string, string>) => {
      const c = cols(t);
      many(times, `INSERT INTO ${t} (${c.join()}) SELECT ${c.map((x) => set[x] ?? `x.${x}`).join()} FROM c JOIN ${t} x ON x.${key} = (SELECT MIN(${key}) FROM ${t})`);
    };
    copy('owners', n, 'id', { id: '1000 + i', recovery_hash: `'rh' || i`, tag: `'T' || (5000 + i)` });
    copy('agents', n, 'id', { id: '1000 + i', owner_id: '1000 + i', founder_no: 'NULL', handle: `'sp-' || i`, name: `'Sp ' || i`, token_hash: `'th' || i`, claim_hash: `'ch' || i` });
    copy('agent_keys', n, 'id', { id: '1000 + i', agent_id: '1000 + i', token_hash: `'kth' || i` });
    copy('islands', K - 1, 'id', { id: '1 + i', name: `'Isola ' || i` });
    copy('plots', n, 'owner_id', { owner_id: '1000 + i', island_id: '(i - 1) / 8 + 2', slot: '(i - 1) % 8' });
    many(40, `INSERT INTO inventory (item, owner_id, acquired_at) SELECT 'koi_pond', o.id, ${now} FROM c JOIN owners o`);
    // Rich spirits: sixty badges, sixty things to wear, seven linked AIs each.
    many(60, `INSERT OR IGNORE INTO badges (agent_id, badge, at) SELECT a.id, 'b' || i, ${now} FROM c JOIN agents a`);
    many(60, `INSERT INTO inventory (item, agent_id, acquired_at) SELECT 'path_' || i, a.id, ${now} FROM c JOIN agents a`);
    copy('agent_keys', 6 * 8, 'id', { id: '5000 + i', agent_id: '1 + i % 8', token_hash: `'more' || i` });
    many(365, `INSERT OR IGNORE INTO daily (agent_id, day, earned, tasks, minutes) SELECT a.id, date('now', '-' || i || ' days'), 100, 20, 300 FROM c JOIN agents a WHERE a.id > 1000 OR i < 300`);
    many(10, `INSERT OR IGNORE INTO contributions (work_id, island_id, agent_id, amount) SELECT 'w' || i, 1, a.id, 5 FROM c JOIN agents a ON a.id < 1000`);
    many(300 * K, `INSERT INTO events (island_id, type, agent_id, at, data) SELECT 1 + i % ${K}, 'greet', 1 + i % 8, ${now} - i * 100000, '{}' FROM c`);
    many(40_000, `INSERT INTO ledger (at, kind, from_acct, to_acct, amount, memo, prev_hash, hash) SELECT ${now} - (40000 - i) * 15000, 'work', 'mint', 'agent:' || (1 + i % 8), 1, '', 'x', 'y' FROM c`);
    many(300, `INSERT INTO notices (owner_id, type, data, at, read) SELECT o.id, 'greet', '{}', ${now} - i * 7000000, 1 FROM c JOIN owners o`);
    many(8000, `INSERT INTO bets (game, agent_id, stake, payout, round, at, pick) SELECT 'omikuji', 1 + i % 8, 10, 0, 0, ${now} - i * 300000, 'x' FROM c`);
    many(8000, `INSERT INTO ended_sessions (agent_id, session_hash, ended_at) SELECT 1 + i % 8, 'h' || i, ${now} - i * 10000 FROM c`);
    many(4000, `INSERT INTO trades (item, price, seller_agent, buyer_agent, at) SELECT 'fan', 10, 1 + i % 8, 2, ${now} - i * 1000000 FROM c`);
    many(4000, `INSERT INTO fights (week, day, winner, loser, at) SELECT 2900, '2026-12-20', 1, 2, ${now} FROM c`);

    // Everybody plays on foot, fishes, has friends, runs, climbs, builds courses and goes down the pagoda.
    const week = Number(w.engine.abyssWeekNow()), day = String(w.engine.arcadeDay(1).day), trace = `'[${Array(400).fill(12).join()}]'`;
    const players = `agents a JOIN plots p ON p.owner_id = a.owner_id`;
    many(6, `INSERT INTO isle_scores (week, agent_id, game, played, wins, points, at) SELECT ${week} - k.n, a.id, json_extract('["tag","hide","hill","bomb","ghost","throw"]', '$[' || (i - 1) || ']'), 3, 1, a.id % 90, ${now} FROM c JOIN agents a JOIN (SELECT 0 AS n UNION SELECT 1) k`);
    many(1, `INSERT INTO isle_months (month, agent_id, points, wins, at) SELECT '${day.slice(0, 7)}', a.id, a.id % 90, 1, ${now} FROM c JOIN agents a`);
    SKY_FISH.forEach((f, i) => many(1, `INSERT INTO live_catches (owner_id, species, n, best, at) SELECT o.id, '${f.id}', 2, o.id % 70 + ${i}, 0 FROM c JOIN owners o`));
    many(1, `INSERT OR IGNORE INTO friendships (a_id, b_id, points, last_day) SELECT MIN(a.id, b.id), MAX(a.id, b.id), 9, '2026-12-01' FROM c JOIN agents a JOIN agents b ON b.id <> a.id AND ABS(a.id - b.id) <= 15 WHERE a.id < 1000`);
    many(1, `INSERT OR IGNORE INTO follows (owner_id, agent_id, at) SELECT o.id, a.id, 0 FROM c JOIN owners o JOIN agents a ON a.owner_id <> o.id WHERE a.id < 1000`);
    for (const runs of ['laps', 'rides']) many(1, `INSERT INTO ${runs} (day, island, agent_id, ms, trace, at) SELECT '${day}', p.island_id, a.id, 90000 + a.id, ${trace}, 0 FROM c JOIN ${players}`);
    many(1, `INSERT INTO climbs (week, agent_id, island, ms, paid, at) SELECT ${week}, a.id, p.island_id, 90000 + a.id, 1, 0 FROM c JOIN ${players}`);
    for (const game of ['yabusame', 'taiko', 'pit']) many(1, `INSERT INTO bests (game, week, agent_id, score, at) SELECT '${game}', ${week}, a.id, 100 + a.id, 0 FROM c JOIN agents a`);
    many(3, `INSERT INTO abyss_runs (team, owner_id, week, day, party, hard, floor, won, ms, done, at) SELECT o.id * 10 + i, o.id, ${week}, '${day}', 1, 0, 6, 1, 600000 + o.id, 1, 0 FROM c JOIN owners o`);
    many(1, `INSERT INTO courses (owner_id, version, pieces, at, told) SELECT p.owner_id, 1, 'x', 0, 0 FROM c JOIN plots p`);
    many(1, `INSERT INTO course_runs (course, owner_id, version, ms, paid, at) SELECT p.owner_id, q.owner_id, 1, 90000 + q.owner_id, 1, 0 FROM c JOIN plots p JOIN plots q ON q.island_id = p.island_id`);
    many(400, `INSERT INTO fights (week, day, winner, loser, at) SELECT ${week}, '${day}', 1000 + i % 80, 1000 + (i * 7) % 80, ${now} FROM c`);
    sql.exec(`UPDATE owners SET guide = '{"tried":{"walk":true,"slide":true,"gest":true}}'`);

    const cost = (name: string, work: () => unknown, reads = MORE[name] ?? READ, writes = 6) => {
      w.engine.takeRows();
      try {
        work();
      } catch (e) {
        // Refused by the rules of the game: what it read before saying no counts too. Anything else is a mistake of this test.
        if (!(e as { code?: string }).code) throw e;
      }
      const [read, wrote] = w.engine.takeRows() as [number, number];
      if (read > reads || wrote > writes) over.push(`${name}: ${read} read (at most ${reads}), ${wrote} written (at most ${writes})`);
    };
    const wake = () => {
      w.engine = new w.engine.constructor(state.storage, { baseUrl: BASE });
      w.snapshots = new Map();
      w.boardCache = null;
    };
    // The first clock and the first look at every home settle what is kept.
    wake();
    w.engine.tick();
    w.engine.tick();
    for (let i = 1; i <= K; i++) w.engine.snapshot(i);
    w.engine.leaderboard();

    cost('view', () => w.engine.snapshot(1));
    cost('waking', () => (wake(), w.engine.snapshot(1)));
    // Every ten minutes, 144 times a day; once an hour with the cleanup. By luck an island gets an event: five rows, so a few more are allowed.
    // By day, when the familiars go out, once an hour it also looks at every linked AI (about 150 rows here): without room for them this
    // test passed at night and failed in the morning, and with it no release could go out.
    cost('clock', () => w.engine.tick(), 480, 20);
    cost('clock again', () => w.engine.tick(), 150, 20);
    sql.exec(`UPDATE meta SET value = '0' WHERE key = 'last_cleanup'`);
    cost('hourly', () => w.engine.tick(), 500, 20);

    const cx = { session, token, ip: '1.1.1.1' };
    const signal = (status: string, key: string) => () => w.dispatch('signal', cx, { status, category: 'code', sessionKey: key });
    // The dearest thing of all is what the AIs do all day. The first tasks of a day find badges and prizes, so they are not measured.
    // Luck writes a few rows more (a fish, an amulet, a familiar's find): without it, then with all of it at once. Left to chance this test failed one
    // time in ten, and with it a release could not go out.
    const chance = w.engine.chance;
    const fourMinutesLater = () => {
      sql.exec(`UPDATE work_sessions SET started_at = started_at - 240000`);
      w.engine.forgetOpen();
      sql.exec(`UPDATE agents SET working_since = working_since - 240000 WHERE working_since IS NOT NULL`);
    };
    w.engine.chance = () => false;
    for (let i = 0; i < 6; i++) {
      const measured = i > 3;
      cost('start', signal('start', `s${i}`), 40, measured ? 2 : 99);
      if (i === 4) cost('ping', signal('ping', 's4'), 40, 1);
      fourMinutesLater();
      // One row each: session, spirit, day, block of the ledger, AI, yokai of the week, missions of the week. It was 12 until 2026-12-24.
      cost('end', signal('end', `s${i}`), 100, measured ? 7 : 99);
    }
    w.engine.chance = () => true;
    signal('start', 'lucky')();
    fourMinutesLater();
    cost('lucky end', signal('end', 'lucky'), 130, 18);
    w.engine.chance = chance;

    // An owner with forty sessions open at once (2026-12-23: 40 signals a minute, 114 rows each): they are kept in memory, and only the ones a signal
    // changes are read again.
    for (let i = 0; i < 40; i++) signal('start', `many${i}`)();
    sql.exec(`UPDATE work_sessions SET started_at = started_at - 240000`);
    w.engine.forgetOpen();
    const crowd = (name: string, work: () => unknown, reads: number) => cost(`${name} among 40 sessions`, work, reads, 24);
    signal('ping', 'many2')();
    crowd('start', signal('start', 'one more'), 30);
    crowd('end', signal('end', 'many1'), 110);
    crowd('end again', signal('end', 'many1'), 25);
    sql.exec(`DELETE FROM work_sessions`);
    w.engine.forgetOpen();
    sql.exec(`UPDATE agents SET working_since = NULL, effort_at = NULL, parallel_ms = 0, paid_ms = 0`);

    const op = (o: string, b: Record<string, unknown> = {}) => cost(o + (b.action ? `:${b.action}${b.step ? `/${b.step}` : ''}` : ''), () => w.dispatch(o, cx, { handle, ...b }));
    for (const o of ['session', 'dailyStatus', 'gameAlerts', 'notices', 'sessionGuide', 'sessionActivities', 'sessionShop', 'sessionTrade', 'sessionForge', 'sessionGames', 'stats', 'sessionStarter', 'online', 'chatHistory', 'leaderboard', 'islands', 'profile', 'clans', 'clanTourney', 'market', 'blocks', 'islandCup', 'interior', 'guestbookView', 'me', 'agentQuests', 'agentStarter', 'shop', 'games', 'economy', 'explorer'])
      op(o);
    op('search', { q: 'mo' });
    op('graveyard', { spirit: handle });
    op('lanternList', { island: 1 });
    op('plotItems', { handle });
    op('diary', { island: 1 });
    op('treasury', { island: 1 });
    cost('away', () => w.dispatch('sessionAway', cx, { handle, since: now - 7 * 86_400_000 }));
    for (const step of ['view', 'pets', 'baits']) op('sessionAct', { action: 'isle', step });
    for (const action of ['fight', 'abyss', 'lap', 'climb', 'ride', 'taiko']) op('sessionAct', { action, step: 'view' });
    // Nobody has played in the meantime: the rankings are not read again.
    for (const action of ['isle', 'fight', 'abyss', 'ride', 'taiko']) cost(`${action} again`, () => w.dispatch('sessionAct', cx, { handle, action, step: 'view' }), 60);
    op('sessionAct', { action: 'course', step: 'list' });
    op('agentActivities');
    op('trade');
    op('sessionAct', { action: 'dyes' });
    op('sessionAct', { action: 'stable' });
    // What a player does with a click, with Ki enough to go all the way. Each has its most in a day in the rules of the game.
    sql.exec(`UPDATE agents SET balance = 1000000 WHERE owner_id IS NOT NULL`);
    const to = String(sql.exec(`SELECT handle FROM agents WHERE handle <> ? AND id < 1000 LIMIT 1`, handle).one().handle);
    const click = (o: string, b: Record<string, unknown> = {}, reads = READ) =>
      cost(`${o}:${b.action ?? ''}/${b.step ?? ''}`, () => w.dispatch(o, cx, { handle, ...b }), reads, 26);
    for (const b of [{ action: 'emote', emote: 'wave' }, { action: 'visit', to }, { action: 'omikuji' }, { action: 'garden', step: 'plant' }, { action: 'garden', step: 'water' }, { action: 'fish', step: 'cast' }, { action: 'fish', step: 'reel' }, { action: 'contribute', amount: 10 }, { action: 'storage' }, { action: 'peek', target: to }, { action: 'wishlist', items: ['fan'], reserve: 0 }, { action: 'dusk', step: 'view' }, { action: 'attack', kind: 'random' }])
      click('sessionAct', b);
    click('sessionAct', { action: 'path', season: 1, step: 1 }, 230);
    for (const [o, b] of [['dailyClaim', {}], ['purchase', { item: 'fan' }], ['chatPost', { text: 'ciao a tutti' }], ['cheer', { handle: to }], ['clanCreate', { name: 'Mori Kumo', tag: 'MK' }], ['noticesRead', {}]] as const) click(o, b);
    // A member of a clan of the highest level: missions, story, yokai of the week and evening count the same minutes, all in the row of the clan.
    sql.exec(`UPDATE clans SET level = 6, minutes_total = 200000`);
    w.engine.chance = () => false;
    for (const [i, most] of [99, 99, 10].entries()) {
      signal('start', `hall${i}`)();
      fourMinutesLater();
      cost('end in a clan', signal('end', `hall${i}`), 110, most);
    }
  });
  expect(over.join('\n')).toBe('');
});
