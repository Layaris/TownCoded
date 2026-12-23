# Rows read: waking up no longer reads everything again

The fix of the evening before kept the things of the homes in memory, and the object loses its memory after ten seconds of quiet.

- Migration 78: `home_things`, one row for each human with all they own for the home, deleted by triggers at any change; two indexes for the
  trades. `things()` and `itemsOf()` in `core.ts` replace the reads of the whole `inventory` (shop, trades, forge, profile, leaderboard, pets...).
- Old rows of finished things are thinned once a day, no more every hour.
- An action that changes nothing no longer makes the view of the islands be built again.
- `GET /api/v1/usage` and the admin console say which actions read rows (`reads.ts`).
- Next: read the first true numbers, then go through everything that grows with time.
