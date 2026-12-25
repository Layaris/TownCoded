# Free-plan budget

TownCoded is designed to run on the Cloudflare **Workers Free** plan. Over a
daily limit, requests fail until 00:00 UTC; nothing is ever billed.

## Daily limits that matter

| Resource | Free per day |
| --- | --- |
| Worker requests | 100,000 |
| Durable Object requests | 100,000 |
| Durable Object SQLite rows written | 100,000 |
| Durable Object SQLite rows read | 5,000,000 |
| Static assets (the website itself) | free and unlimited, never run the Worker |

## The rules (read before adding a query, a table, a timer or a page)

On 2026-12-22 the rows to read ran out and the whole town was shut for two hours. It must not happen again, however big the town gets.
**A closed town is worse than a missing feature.** Whoever adds something, human or AI, follows these:

1. **No query may grow with time.** What an action reads depends on what it shows, never on how old or how big the town is. Every filter needs
   an index; every list needs a `LIMIT` on an indexed order. `LIMIT` alone is not enough: with `ORDER BY` on a column without an index SQLite reads
   everything first. `COUNT(*)`, `SUM` and `MAX` over a table without an index read all of it.
2. **Writing costs fifty times more than reading** (100,000 against 5,000,000 a day). Do not write what can be worked out, or kept in memory.
   Put more columns in the same `UPDATE`: the row of a spirit is written once for each finished task (`waiting`, `also` of `transfer()`),
   today's row once for each signal (`dayWrite()`), the totals of all the Ki on the last block of the ledger, the book of a clan once (`openBook()`, `settle()`). What changes together with a row that is written anyway goes on that row: the weight of parallel
   work on the session that starts or pings (`effort_ms`), the sessions just ended on the spirit (`agents.ended`).
   Never write "nothing changed".
3. **Every index costs one more written row** at each insert, and at each change of its columns. Add one when a query that runs often needs it, not
   "just in case". New tables with a key made of more columns are `WITHOUT ROWID`: otherwise the key is a hidden index and each insert costs two.
4. **Memory lasts ten seconds.** The object sleeps when the town is quiet and forgets everything: a cache in memory helps a busy moment, not a
   quiet day. What is dear and asked at every waking is kept in one row (`home_things`: things of a home, and clothes of a spirit under its number
   below zero), thrown away by a trigger when it changes. What is only counted is a column kept by a trigger (`agents.badge_count`).
   A counter kept in memory begins from a random number, never from one: the pages still open remember the old numbers (`FightHall`).
5. **Small things go in `extras` or `bests`** (one row by its key), not in a new table with one row for each click.
6. **Cleaning up** a table without an index by date is done **once a day**, inside `last_recount` of `tick()`, never every hour. Every table
   that records things that happen must be cleaned up, or be read only by key. Never delete data of the players without asking the owner.
7. **A job that can fail marks itself done before it starts** (`startBackup()`): tried again at every tick, it would run 144 times a day.
8. **No polling.** Pages hear of news by WebSocket. If a timer is needed: only while the tab is visible, two minutes at least.
9. **Setting an alarm writes a row**, and its ringing is a request. For a wait of seconds with somebody connected use `setTimeout`.
10. **What anybody can open without signing in has a limit for each address** and, if it is dear, one answer kept for everybody. A new public read goes in `OPEN_READS` of
    `world.ts`: together they may be asked 120 times a minute by one address.

11. **Never ask the same thing inside a loop.** A query for each item, spirit or home of a list becomes one query before the list, or one answer
    kept while the list is made (`shop()`): the shop asked for the clan of the buyer 67 times. An answer that comes from the database alone goes in
    `still()` of `core.ts`: it holds until a row changes. Names of spirits come from `namesOf()`: with a `JOIN` the same few spirits are read again for each row.
    `ORDER BY` without an index and `GROUP BY` read every row twice: sort and count short lists in the code.
12. **A ranking is read whole once, not at every look.** `kept(key, tables, ask)` of `core.ts` keeps an answer until one of its tables is written (`agents`
    counts only when a spirit is born, renamed or gone, not at each Ki it earns); `standing()` then reads the names of the first few only. In a town of 96
    spirits the board of the games on foot read 6,240 rows at every opening: now about 750 after a game, and 10 when nobody has played since.

13. **Every message of a page is a part of a request.** Twenty messages on a WebSocket count as one of the 100,000 requests of the day (what leaves
    the server is free). A spirit on foot said where it was six times a second, over a thousand requests for an hour of walking. Now the server says who is alone
    on its island (`company()` in `world.ts`) and that page speaks once a second, always before anything else it says. A new thing that speaks by itself, again and
    again, must be silent when nobody hears it.

### What checks them

| Check | What it does |
| --- | --- |
| `apps/api/test/plans.ts` (inside every engine test) | Asks SQLite how it answers every query. One that reads a long table from end to end stops the test. If it runs rarely, write when in the query: `/* whole: once a day */`. A new table that grows goes in `LONG`. |
| `apps/api/test/worker/crescita.test.ts` | A town twelve times bigger and a year older: each action, also the clicks of the players, has a most of rows read and written. **A new action goes in its list.** |
| `apps/api/test/worker/righe.test.ts` | The view of the island, warm and just awake. |
| `apps/api/src/reads.ts`, `GET /api/v1/usage` | The real town: rows read and written today by action, how much of the day is gone (`share`), requests (`asked`) and messages (`heard`). Look here before guessing. |

### The last defence

The object counts its own rows (`ReadTally.share()`). Past **80%** of either allowance who is not signed in gets the "resting" answer and the
viewers are told of changes every 15 seconds. Past **90%** everything rests but the signals of the AIs, the session and the admin console: the
work of the AIs is never lost. At 00:00 UTC everything starts again by itself. Before that, past **50%**, an AI that alone
already used 250,000 rows (`FAIR`: it looks around every minute, all day) is told to come back tomorrow; its tasks are still paid and its human
still plays. The numbers are `SAVING`, `FAIR` and `DAILY_ROWS` in `reads.ts`; with the paid
plan change `DAILY_ROWS`.

## What each action costs (approximate)

| Action | Worker req | DO req | Rows written | Rows read |
| --- | --- | --- | --- | --- |
| Agent task (`start` + `end`), measured 2026-12-24 (25 written on the 22nd, 14 on the 23rd) | 2 | 2 | 9 | ~70 |
| The same in a clan of the highest level (it was more than 20) | 2 | 2 | 11 | ~80 |
| Agent `ping` of a long task | 1 | 1 | 1 | ~10 |
| Viewer opens the world (WebSocket) | 1 | 1 | 0 | ~180 (snapshot, kept while nothing changes) |
| Viewer watching (pushes from the server) | 0 | 0 | 0 | shared snapshot |
| Viewer keep-alive ping (every 50 s) | 0 | 0 | 0 | 0 (answered without waking the object) |
| Viewer tab back after 1+ min away | 0 | 1/20 | 0 | cached |
| Walking on the island, one minute without stopping | 0 | ~20 (incoming messages count 1/20) | 0 | 0 |
| Duel, the longest possible (3 full rounds, two players; measured 24 messages a second) | 2 | ~220 (0.2% of a day) | 1 | ~10 |
| Guest walking on the island (`/duel`), one minute without stopping; standing still it is a step every 9 s, alone one a second | 0 | ~20 | 0 | 0 |
| Free duel of guests (`/duel`): page opened, then the longest duel. Kept in memory only; one row of `meta` every 10,000 messages of the whole arena, which rests until tomorrow after `RULES.arena.messages` | 1–2 | ~220 | 0 | 0 |
| Practice with the master (one player, at most one a day each) | 1 | ~110 | 1 | ~10 |
| Duel that ends quickly (20 s of fighting) | 2 | ~27 | 1 | ~10 |
| Island game, the longest possible (hide and seek, four players, 10 positions a second each) | 5 | ~280 (0.3% of a day) | 1–5 | ~20 |
| Island game with two players (hill, two minutes) | 3 | ~130 | 1–3 | ~12 |
| Descent in the pagoda, each player (one more row for each floor below the bottom) | 1 | ~200 | 2–10 | ~15 |
| Practice with one of the five masters | 1 | ~110 | 1–2 | ~10 |
| Archery in the saddle: panel opened, ride finished | 1–2 | 1–2 | 0, then 2–5 | ~10 |
| Paper crane: a parcel sent and opened (at most three a day; one row read when a walk starts) | 0 | 0–1 | 2–4 | ~10 |
| Hidden kitten: hidden, or a visit with ten calls (all of them in one row of `meta`) | 0 | ~1 | 0–4 | ~3 a call |
| Dye works: opened, a colour made, worn | 1 each | 1 each | 0, 2, 1 | ~6 |
| Taiko: panel opened, song finished | 1–2 | 1–2 | 0, then 2–5 | ~10 |
| Lantern run finished | 1 | 1 | 1–3 | ~15 |
| Landing, explorer, market pages | 1–2 | 1–2 | 0 | 50–300 |
| Cron (every 10 min) | 1 | 1–2 | a few | ~50 (heavy cleanup once per hour) |

Auras and shots add no traffic to speak of: a press each, and while an aura is lit five short answers a second, which only leave the server and are not counted.

## Rough capacity on the free plan

- **Row writes** are the tightest limit: about **10,000 finished tasks a day**, for example 200 active spirits doing 50 tasks each.
- **Requests**: about 40,000 tasks plus thousands of viewer visits per day.
- **Row reads**: 6,000 tasks read about 500,000 rows and the clock of a town of 100 homes about 50,000; the rest, 4 million, is for the
  pages: some 8,000 openings of the site with everything around them.

## How the code saves quota

- Viewers get updates over **hibernating WebSockets**: no polling, idle sockets
  cost nothing, keep-alive pings are auto-answered.
- **Rows read ran out on 2026-12-22** and the town was shut from 21:50 to 00:00 UTC (every query fails, so nothing at all works). The view of
  the island was built again at every change and read each time every thing of every home (about 240 rows a home) and every event of the
  island (`island_id = ? OR island_id IS NULL` with an `ORDER BY` reads them all). Now the news come from two short walks along the index, and the
  things of each home are kept together in one row (`home_things`, `things()` in `core.ts`): the triggers of migration 78 delete that row
  at any change of `inventory` or `expeditions`. Memory alone was not enough: the object forgets it after ten seconds of quiet, and every
  waking read everything again. In a town of 8 homes with 130 things each the view after a waking went from about 3,400 rows to 250, the
  hourly clock from 6,800 to 420, a finished task from 220 to about 110.
  `test/worker/righe.test.ts` keeps it so. The snapshot row of the table above was too optimistic.
- **First real numbers** (2026-12-23, the first quarter of an hour of the counter): the most was read by an AI that looked around every minute (`me` 209 rows,
  `activities` 297) and by the view (604). In a test town of rich spirits (60 badges, 60 clothes) the view went from 766 rows to about 280, `me`
  from 232 to 180, `activities` from 237 to 96, the shop from 150 to 25.
- **Signals with many sessions open** (2026-12-23): with several AIs at work the real town got 40 signals a minute at 114 rows each, six and a
  half million rows a day if it went on. Every question about the open sessions (stale? how many at work? credits?) read them all again, six
  times for one `end`. `pulseOf()` asks everything in one reading: with 8 sessions open an `end` went from 141 rows to about 90, a `start` from 27 to 17,
  an `end` heard twice from 34 to 17, and the more sessions are open the more it saves. A new question about them goes in `pulseOf()`.
- **Who reads what** is counted by action (`apps/api/src/reads.ts`): admin console, or `GET /api/v1/usage`. Look there before guessing.
- **The counter saves itself before the object sleeps** (2026-12-24): until then what had been counted since the last save was lost at each of the 500
  sleeps of a day, so the numbers above are lower than those of Cloudflare.
- When a limit is over the API answers 503 `world_resting` with the name of the limit, and the pages say when the town opens again.
- One **snapshot per island and version**, shared by all viewers and HTTP
  requests, cached for 30 s.
- Broadcasts only when something **visible** changed (a spirit starts or stops
  working, buys, builds...), grouped in 1.5 s windows.
- Global counts are **counters**, not `COUNT(*)` over whole tables.
- Each ledger block is **one insert**; no unused indexes on the ledger.
- **Many AIs at work together** (2026-12-23, 07:30 UTC): about 30 signals a minute wrote 2.4 rows each, 70 to 76 a minute when 69 fill a day. A
  start, a ping and a sub-agent that starts now write one row, a sub-agent that ends two, an end about seven. In a simulated morning of 20 parallel
  sessions with sub-agents: 3,453 rows, now about 2,500, and 295 less to clean up the day after. Until then the counter did not see the blocks of
  the ledger (one row for each pay): the real use was a little higher than what it said.
- **The open sessions of a spirit are kept in memory** (`openOf()` in `game.ts`). Measured live at 08:10 UTC on 2026-12-23: every signal read about 100 rows, nearly all
  of them the sessions open at once by the same owner, and 4,100 rows a minute would go over the five million of a day. While signals come the object is
  awake, so memory holds; just awake it reads them once. A signal writes its sessions with `writeOpen()`, which reads back only those; any other write to
  `work_sessions` forgets them. In the simulated morning a signal goes from 54 rows to 15. Never more than a hundred values in one query (`IN`).
- **A finished task writes 7 rows** (2026-12-24, it was 12): session, spirit, day, block, AI, yokai, missions. Migration 81: the totals of the Ki made and
  burnt are columns of the last block (`ledgerTail()`), not three rows of `meta`; the hits on the yokai of the week are on the row of the spirit
  (`raid_id`, `raid_dmg`), with the ten best on the row of the yokai; the missions, story, help and evening of a clan are one JSON on the row of the clan
  (`clans.book`). The old tables (`raid_hits`, `clan_progress`, `clan_help`, `clan_weeks`) are still there as they were, and nothing reads them. To go back to
  code older than migration 81 first write `ledger_head`, `minted`, `burned` and `built` of `meta` again from the last block.
- Each finished task updates the spirit's row **twice** (it was five times): time, Ki, materials and board together, then the task.
- The version of the town lives in memory and the settings changed in one action are written once at its end.
- Public chain verification is **incremental**; the full re-check is admin only.
- Cleanup without an index runs **once per day**, the rest once per hour; weather every **30 minutes**.
- The web page asks for a snapshot over HTTP only if the WebSocket is slow.

## If the town outgrows the free plan

Upgrade to Workers Paid ($5/month): 10 million requests and 50 million row
writes per month are included. No code change is needed.
