# The Upside-down Pagoda, the dungeon under the island

Asked and approved by the owner on 2026-12-22, all at once: every floor, every foe, every boss. Migration 75.

- **Where**: red gate at the edge of the island (`ABYSS_GATE`), panel with this week's boss and curse, descents left, prizes, seal shop, board. One to four players; who is on foot is told when a gate opens.
- **Run** (`abyssRun.ts`, 20 ticks a second in `AbyssHall`, in memory): lanterns, crumbling bridges, twin Oni, darkness with a lamp, night parade, boss of the week in three phases while the floor loses pieces. Rooms from a seed of the week, boss and curse in turn. Talisman one of three after each floor. Friends lift who is down; alone a charm gives one more life. Nightmare after the first win.
- **Prizes** once a week for each human, through `transfer('abyss', 'mint', ...)`, outside the daily caps: 300 Ki in all and 60 tokens and a seal at the bottom; masks once for ever; seals buy a lantern (2), a blade (5), an aura (8) and Nue (15). One descent a day, up to two more for the tasks of the AI.
- **How hard**, measured with players made of numbers (24 descents each, alone): the best ones win 3 to 7 times out of 24, good ones 0 to 2, new ones almost never. Floor of most defeats: 4 and 5. A won descent lasts 4 to 6 minutes for them, about 10 are expected for people. All numbers are in `RULES.abyss`.
- **Fixed on the way**: a blow that brought down several foes, or came back from a mirror to one who had gone, stopped the descent (`land1` in `combat.ts` now checks who is still there).
- **Looks**: 14 bodies sculpted in code (`scripts/creatures`), places in `scripts/places/pit.mjs`, Nue and its egg in `scripts/mounts`, 28 sounds in the pack `abyss`, downloaded only at the gate. `pack.py` can now rewrite only the packs it is given.
- **Not tried**: with real people together, on a real phone, on a slow network. A restart of the server ends the descents under way: the floors already paid stay paid, and that descent is not counted.
- Next: watch the first week (how many reach the bottom, which floor stops them) before touching the numbers.
