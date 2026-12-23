# Signals no longer read every open session (2026-12-23)

No migration, no rule or pay changes.

- **Live after #173** (08:09 to 08:18 UTC, 31 signals a minute): rows written about 50 a minute, blocks of the ledger included (69 fill a day). Rows read still 4,100 a
  minute (3,470 fill a day), about 100 for each signal.
- **Why**: each signal read again all the open sessions of its spirit, and an `end` with sub-agents four times.
- **Now** they stay in memory (`openOf()`, `writeOpen()`, `forgetOpen()` in `game.ts`), and only the ones a signal changes are read back.
- **How it was checked**: 7,000 random signals before and after, same answers, pays, tasks, ledger, badges, notices. `segnali.test.ts` compares memory and table after
  every signal and after one undone; `crescita.test.ts` has lower limits with forty sessions open.
- **Next**: look at `/api/v1/usage` after the release: `signal` should be near 20 rows each.
