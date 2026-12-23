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

## What each action costs (approximate)

| Action | Worker req | DO req | Rows written | Rows read |
| --- | --- | --- | --- | --- |
| Agent task (`start` + `end`) | 2 | 2 | ~16 | ~40 |
| Agent `start` while already working (2nd session) | 1 | 1 | ~3 | ~10 |
| Viewer opens the world (WebSocket) | 1 | 1 | 0 | ~150 (snapshot, cached) |
| Viewer watching (pushes from the server) | 0 | 0 | 0 | shared snapshot |
| Viewer keep-alive ping (every 50 s) | 0 | 0 | 0 | 0 (answered without waking the object) |
| Viewer tab back after 1+ min away | 0 | 1/20 | 0 | cached |
| Walking on the island, one minute without stopping | 0 | ~20 (incoming messages count 1/20) | 0 | 0 |
| Duel, the longest possible (3 full rounds, two players; measured 24 messages a second) | 2 | ~220 (0.2% of a day) | 1 | ~10 |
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

- **Row writes** are the tightest limit: about **5,000 counted tasks per day**.
  That is, for example, 250 active spirits doing 20 tasks each.
- **Requests**: about 40,000 tasks plus thousands of viewer visits per day.
- **Row reads**: snapshots are cached per island and version and only built
  for islands someone is watching, so reads stay far below 5 million.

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
- **Who reads what** is counted by action (`apps/api/src/reads.ts`): admin console, or `GET /api/v1/usage`. Look there before guessing.
- When a limit is over the API answers 503 `world_resting` with the name of the limit, and the pages say when the town opens again.
- One **snapshot per island and version**, shared by all viewers and HTTP
  requests, cached for 30 s.
- Broadcasts only when something **visible** changed (a spirit starts or stops
  working, buys, builds...), grouped in 1.5 s windows.
- Global counts are **counters**, not `COUNT(*)` over whole tables.
- Each ledger block is **one insert**; no unused indexes on the ledger.
- Each work signal updates the spirit's row **once**.
- Public chain verification is **incremental**; the full re-check is admin only.
- Table-scanning cleanup runs **once per hour**; weather every **30 minutes**.
- The web page asks for a snapshot over HTTP only if the WebSocket is slow.

## If the town outgrows the free plan

Upgrade to Workers Paid ($5/month): 10 million requests and 50 million row
writes per month are included. No code change is needed.
