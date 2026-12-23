# What reads the database, counted by action

After the closure of 2026-12-22 nobody could say which action had read the five million rows: the causes were deduced from local measures.

- `apps/api/src/reads.ts` (`ReadTally`): rows read by each action, by UTC day (like the allowance), 7 days, in the `meta` row `reads`. No migration.
  Every query of the engine passes from `rows()` in `core.ts`: a new way to read must pass there too.
- Names: the operation (`sessionAct:buy`), `view` (the snapshot, apart from whoever asked for it), `start` (a new start of the object), `open`, `walk`,
  `leave`, `games`, `alarm`, `tick`, `backup`, `audit`, `tick_after`.
- Seen in the admin console and at `GET /api/v1/usage` (names and numbers only, nothing about people).
- The little not saved when the object falls asleep (under 200 rows) is lost: totals are a bit lower than those of Cloudflare.
- Measured in the test: a start of the object, as after a deploy, reads 18 rows; what costs after it is the first view of the island.

Next: read the first real days after the release and look at the first names of the list.
