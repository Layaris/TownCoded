**Endless pagoda and the familiar that helps** (ideas 4 and 5 of the ten in ROADMAP).
`abyssFloor(week, n)` gives any floor: the six of the week, then the same six kinds again with other rooms and another boss each time. After the boss the run stays in `over` (won):
whoever says `deep` goes on, the others go home (`below()`). Each floor adds pace, health and damage (`RULES.abyss.deep`). A floor below pays tokens once a week down to the 12th;
the board is `bests('pit')`, one row a week each, floor and time packed by `deepScore()`. No descent of the day is spent for it.
`abyssPals.ts`: one help each stretch of six floors, by species of the familiar whose AI has worked the most (one read of `agent_keys` at the start), strength by its stage. Key T, pad R3, button under the health.
`PitPals.tsx` draws it. Measured with players made of numbers: a legendary familiar does not make the descent easy (`abyss.test.ts`). Never tried by several real people.
