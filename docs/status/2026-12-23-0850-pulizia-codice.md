# Code clean-up: fewer rows read, same game (2026-12-23)

No rule, screen or number of the game changes, and there is no migration.

**Fewer rows read** (measured in workerd on the big town of `crescita.test.ts`)
- Signals of the AIs, the dearest action of the town: the open sessions of a spirit are read once (`pulseOf()` in `game.ts`) and not up to six
  times. An `end` with 8 sessions open: 141 rows, now about 90. An `end` heard twice: 34, now 17. A `start`: 27, now 17, and one row less written.
- View of the island: open sessions read once for each spirit and not for each of its AIs, stickers of a home along their index (three rows, not a
  week of them), public works in one query.
- Activities: the album is read once. Badges are put in order by the code: SQLite counted them twice.
- Clock (every ten minutes): islands with an empty treasury are looked at once an hour.

**Fixed**: `crescita.test.ts` failed from 8 to 22 (Rome), when the familiars go out and the clock reads more: the night audits never saw it.

**Removed**: a string and three styles that nothing used. Little else is dead: `tsc --noUnusedLocals` and knip find next to nothing in server and pages.

**How it was checked**: the same random actions (signals, sub-agents, credits, clock, purchases, stickers, views) on the engine of `main` and on this one,
with the same dice: same answers and same rows in every table. New tests: `segnali.test.ts`, forty sessions in `crescita.test.ts`.

**Next**: rows written are still the nearest limit when many AIs work together (about 76 a minute seen at 07:30 UTC, 69 would fill a day).
