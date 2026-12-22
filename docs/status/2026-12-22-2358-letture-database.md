# Far fewer rows read

The daily allowance of rows read (5 million) ran out on 2026-12-22. Measured in workerd with a full town:

| | before | after |
| --- | --- | --- |
| view of the island, built again at each visible change | 4,002 | 280 |
| activities of a spirit | 589 | 184 |

- `kept()` in `core.ts`: rows of `inventory` and `expeditions` remembered until a write names those tables. Decisions about buying keep reading fresh. The random-play test compares it with a new engine every ten moves.
- Migration 76: index of the unread notices.
- A fault in one hall (duels, games, fishing, pagoda) no longer stops the clock of the others; it is counted in the admin console as `tick_...`.
- A duel cannot start when the challenger is by now in the pagoda or in a game: with Ki at stake they would have lost them without playing.
- Left: the shop asks the same count of the storage about 19 times (1,900 rows with a full storage), the leaderboard reads all the things of 24 owners, the hourly prestige reads the whole inventory.
