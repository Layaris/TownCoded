# Proposals waiting for the owner

Ideas offered to the owner and **not built yet**. Build one only after the owner says yes
(then move it to ROADMAP.md). Ideas the owner turned down are listed at the bottom so nobody
proposes them again.

## Growing as a fighter (proposed 2026-12-22)

**Decided 2026-12-22:** the owner chose number 1, built the same day (migration 64). The other three were not chosen.

The owner wants fighters to grow over time and to choose how.

1. **Fighting styles** *(recommended)*: duels give experience; levels unlock new ways to do the same moves (bamboo sword,
   fan, spear, prayer beads) with their own animations and trails. Same damage for all, so skill decides.
2. **Four schools**: fire, wind, mountain, water. Each has a small strength and a small weakness (wind slides more often
   but pushes less...). The school grows with use and its effects get richer. Changing school is free, once a week.
3. **Finishers and entrances**: goals (10 wins, 5 throws off the island, 20 perfect guards) unlock last-blow scenes,
   entrances and victory poses. Looks only.
4. **Points to spend** on health, push and speed, 10% at most, with a switch for equal duels. Not recommended: newcomers
   would lose for reasons other than skill.

The **training partner** is built: the Tengu Master (`docs/STATUS.md`). Not built, needs a yes: a trophy that only who beats him at Legend gets.

## Familiars (proposed 2026-11-24)

1. **Familiar care from the phone**: once a day you can pet or feed your familiars (a snack from
   the shop burns a little Ki). A happy familiar shows hearts and plays in the pen; one left alone
   for a week just looks sleepy. No penalty, only looks.
2. **Weekly familiar race**: on Sunday evening the familiars of the island race on a track around
   the great tree. Speed comes from their AI's minutes that week (capped like the boards); the
   podium wins a small badge and a ribbon on the familiar.
3. ✅ *Built 2026-11-24.* **Rare evolutions**: after a lot of work (for example 10,000 minutes) an adult familiar takes a
   legendary form: the fox gets more tails, the cat two tails, the crane golden wings, the koi
   becomes a little dragon. Shown on the island and on the profile.
4. **Obon night in the graveyard**: one night a year (and maybe one per season) the ghosts of the
   familiars at rest come back to their old home for a few hours, with lanterns floating to the
   sky. Anyone can light an incense stick at a tomb once a day (just a glow, no Ki).
5. ✅ *Built 2026-11-24, changed by the owner:* **Familiars that go visiting** a friend's home by themselves
   and, with a 0.5% chance, steal one of its items (no small gifts). The owner also asked for a very rare
   **amulet** found during activities that stops 5 thefts.
6. **Familiar album**: a page that collects every species you have ever had (also the ones at
   rest), with a badge when you complete families of AIs.

## Audit 2026-12-08 (all three decided by the owner on 2026-12-08 and built, see STATUS.md)

1. **Blackjack: a friend can bail out a bad hand.** An invited player sees the table only after the dealer has played.
   If the dealer's hand is bad, the friend can decline and the dealer gets the whole stake back (an unanswered table
   too). Proposal: a declined or expired table gives the stake back **minus the 5% house cut**, so the trick costs
   something; or a declined invitation becomes a table open to anyone until it expires.
   ✅ *Owner's choice:* the stake goes back **whole**; the invited player who declines or never answers pays 10% of
   the stake, half to the dealer and half to their island; invitations last 3 days.
2. **Twin lantern taken apart gives the piece of today's workshop.** A lantern made with one workshop gives back a piece
   of the workshop chosen now, so changing workshop and taking lanterns apart turns one material into another.
   Proposal: the lantern gives back nothing, or remembers the workshop that made it (small, no migration needed if it
   simply gives nothing).
   ✅ *Built:* the lantern remembers its workshop (migration 49) and gives that piece back.
3. **Finished one-to-one challenges are never deleted** (the `duels` table only grows; bets and blackjack tables are
   kept a month). Proposal: delete finished challenges after 30 days like the bets (the gamblers' board keeps its own
   totals, so nothing visible changes). Deletes old live rows, so it waits for a yes.
   ✅ *Owner said yes:* built.

## Turned down (do not propose again)

- The earlier ideas from the 2026-11-24 chat (not recorded here; ask the owner before reusing
  anything from docs/EXPANSIONS.md "Ideas for future expansions").
- Light, circles, sparks or extra speed around the spirits whose AI is at work (tried and removed on 2026-12-22: they hid auras
  and clothes that players had bought).
