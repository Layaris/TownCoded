# 500 minutes of bugs and lighter code (2026-12-24)

Asked by the owner, database and Cloudflare first. Branch `claude/project-thread-j0txq9` only: **not to be published until he says so**. Migration **81**
(check the number against main when merging). The branch already contains `abzlei` (aura and keys 1-4) and `v9wrwn` (faces and graphics).

**Database and Cloudflare** (measured on the local test town, limits in `crescita.test.ts` and `consumi.test.ts`)
- Rows written by a finished task: from 12 to 7. Totals of the Ki in the last block, hits on the yokai on the row of the spirit, book of the clan in one row.
  The old tables of the yokai and of the clans stay as they were, nothing of the players is deleted.
- Rows read by the island view: from 425 to 114; rankings from 6,240 to 10, read again only when they change (`kept`, `standing`, `still`).
- `GET /api/v1/usage` also counts requests and messages of the day. Who walks alone tells where it is once a second. Rule 13 in `docs/BUDGET.md`.
- First visit to the island: from 10.9 to 8.3 MB (packed models `glbz`, WebP pictures).

**Serious faults fixed**
- After about ten turns on itself (or around a rival) a spirit stood still for the others, and in a duel its steps no longer counted (`around()`).
- After a minute without network who walked stayed invisible for good. After an update the page stayed for ever in a duel or a descent already over (`StillOn`).
- Pagoda in company: the page broke when a companion fell, and the names were never seen (`Html.tsx`).
- Every visit to the island kept the old one in memory. A write refused by the database stopped a game; a bug in one job of the clock stopped the pay of all.
- A double click could pay twice. Phones with the wrong hour waited for nothing. A run ended while the line was down was lost.
- Notices on the phone came in English with names of the code for 86 types out of 95. The champion of the week was "undefined" in the inbox.
- Errors and page titles are in the player's language, a broken scene or window no longer closes the page.

**Tried**: all the tests; migration 81 on a made-up town with 400,000 blocks and 40 clans (0.1 s); 120,000 random moves compared between the old and the new game; two years simulated; 102 descents down to floor 90; pages with
several browsers, network cut, server stopped, wrong clock, touch on six sizes. A trial merge with `cekvs9` (new monsters) and `jpfqrz` (blue lion) had
no conflict and its tests passed. `bydn7y` (catalogue) has one conflict in `scripts/catalogue/list.mjs`.
**Never tried**: real people together, a real phone, migration 81 on a copy of the real database (only on made-up towns).

**Small things left**: `away` reads up to 4,388 rows the one time it is asked; the weekly backup needs a setting of the owner; the treasure of the day may
move if a home is built and the server restarts.
