# Things to spend Ki on (2026-12-01)

Five features approved by the owner on 2026-12-01 ("più senso ai soldi"): blackjack between players, monthly limited
editions, a bigger home, boosts, auras and trails. Migration 48. Numbers live in `RULES` (`games.bj*`, `boosts`,
`aquariumFish*`, `homeOnsenMinutes`) and in `catalog.ts` (items, `HOME_FLOORS`, `HOME_ROOMS`).

## Why these numbers

The live game is small (7 players, about 8,750 Ki in supply in late November 2026), so everything is tuned to give
Ki a use without draining a player in a day.

- **Boosts never pay for themselves.** The garden boost costs `gardenKiPerHour` per hour left, more than a ripe crop
  is worth per hour; the expedition boost is priced per hour left; the extra fishing casts go 15, 25, 40 Ki. All Ki
  are burnt. Daily limits per kind (`boosts` table, one row per spirit, day and kind). The client sends the price it
  showed, and the engine refuses with `price_changed` if the real one is higher.
- **Limited editions are scarce on purpose**: three pieces a month with 12, 6 and 3 copies (`Item.drop = 'YYYY-MM'`,
  `supply`). The shop shows only the current month's drop (`shop().drop`); after the month the item is `drop_over` and
  only the market sells it. Copies keep the serial number of the existing limited-item code. Add next months'
  drops to `catalog.ts` before each month starts (the list runs to 2027-04).
- **Rooms and floors** burn Ki and add their price to prestige. Floors need a home tier (`minHome`, the index of
  `HOMES`), each room needs its floor. Rooms add interior slots (`firstSlot` + `slots`, ids from 100 up so the home's
  own slots never collide); `slotFits()` checks a slot belongs to the home or an owned room. Perks: `room_aquarium`
  (aquarium shows `aquariumFishBig` fish), `room_onsen` (expeditions `homeOnsenMinutes` shorter).
- **Auras and trails** are two new wearable slots (`agents.aura`, `agents.trail`), sold in the shop with a level
  gate. Until the graphics AI draws them, `three/AuraTrail.tsx` shows particles in the item's colour.
- **Blackjack** pays like the 1 vs 1 challenges: each stake loses `houseCut` to its own island treasury, the winner
  takes `2 × net`, a tie gives `net` back to each. Humans only (`/session/act` action `bj`), with the same safety
  locks and daily cap as the other shrine games (`countStake`).

## Blackjack flow

1. `create` (stake, optional `to`): the stake goes to `pot:bj`, the creator (dealer) gets two cards. Status `dealing`.
2. The dealer hits or stands (21 or a bust stands by itself). Status `open`; an invited player gets a `bj_invite`
   notice. A turn left alone for `bjTurnMinutes` stands by itself (`settleBj`, run by `settleGames`).
3. `join` (the invited player, or anyone at a table with no invite): their stake goes in, two cards. Status `playing`.
   They see only the dealer's first card (`bjView` hides the rest until `done`).
4. Their hit/stand ends with `bjResolve`: `compareHands` (a two-card 21 beats any 21, two busts tie), cut to each
   island, payout, `tallyGame` for the gamblers' board, a `game_results` row (`bj`), a `bj_done` notice.
5. `decline` / no one joins in `bjHours` (72 h since 2026-12-08): `bjRefund` gives the whole stake back and removes
   it from the daily count. At an invitation the invited player pays `bjSnubFee` (10%, at most their balance): half to
   the dealer, who kept the Ki waiting, half to their own island treasury (owner's choice, 2026-12-08). Not answering
   costs it only the first `bjSnubUnansweredMax` (3) times per dealer since the invited player last accepted one of
   that dealer's invitations; declining always.
6. `cancel` (the dealer closes their own `dealing`/`open` table): the stake is **lost** (`bj_forfeit` to the dealer's
   island treasury, or burnt without a plot), stays in the daily count and is tallied as a lost bet. Changed on
   2026-12-02: a refund let the dealer look at their hand and walk away from every bust or weak total, keeping only
   the good tables (a free option, a sure edge over the other players).

Deck: cards 0-51 (`shared/blackjack.ts`), drawn without replacement from what is still in the two hands, through
`pick(n, 'bj')` so tests can fix the cards.

## Open tables on every page

`gameAlerts().bjOpen` lists tables open to anyone (not the human's own, and only when one of their spirits is past the
game locks). `GameAlerts` shows them in the floating button on every page, island view included. Each create, move,
join or cancel sends `{"type":"games"}` to the signed-in sockets, and the page reloads its alerts (`tc-games`).

## Perks, construction and the attack (2026-12-08)

- **Perks** (`RULES.perks`, `sumPerks`): every limited edition gives one while the human owns a copy (any copy, any
  place), every room once built. Kinds: extra fishing casts or garden seeds a day, garden or workshop speed, shorter
  expeditions, omamori luck. Different items add up to `perkCaps`; copies of one item count once. When adding a new
  month's drop, give each piece a perk in `RULES.perks`.
- **Rooms and floors are built** like homes: after paying, `RULES.homePartTasks[id]` finished tasks, one site at a time.
- **Attack** (`RULES.games.attack`): aimed 500 Ki / 1.5% / 5,000; random 300 Ki / 2.1% / up to 1,000; 2 a week each.
  Expected return is far below the cost on purpose (owner's numbers): it is a Ki sink that feeds the lottery pot.
- **Energy auras** (`three/EnergyAura.tsx`): golden, crimson, azure, thunder, sovereign.

## Graphics still to do

See `MODELLI-DA-FARE.md` (limited items, auras, trails, rooms and floors, playing cards). The prompt for ChatGPT is in
the project files (`towncoded/spendere-ki/prompt-chatgpt-grafica.md`).
