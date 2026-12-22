**Five masters, special move of one's own, change of the full energy** (first three of the ten ideas approved by the owner, listed in ROADMAP).
`sparring.ts`: a `Rival` is a level of the tengu or one of the five (`MASTERS`), numbers in `RULES.fight.masters`; their handle is `~tengu-<class>-<id>`
and their class is public from the start (`FighterInfo.cls`). They open after the tengu is beaten at any level, the prize is given once each (`extras`, kind `masters`), outside the challenge of the day.
`moves.ts`: the special made by the player as `ray.3.sun` (`extras`, kind `move`), sent in `who[].move`; `OwnMoveFx.tsx` draws it, `specialFor()` gives name, colours and sound. The aura keeps its own flame.
`changed.ts` with `AuraFx` and `spiritPaint` (`uBlaze`, `uTime`): the look of a full energy, from `RULES.fight.changed`.
Migration 77: `extras` (JSON of one human by subject), `bests` (weekly boards of small games), `agents.dye`: they serve the next ideas too.
Tests: `maestri.test.ts` (with `SHOW=1 ... --silent=false` it prints how often each master beats an easy and a hard tengu). Pictures of the effects one instant at a time: `apps/web/effects.html`, development only.
Never tried by two real people. Next: endless pagoda and the familiar that helps, mounted archery, the crane's parcel, the hidden kitten, the dye works, the taiko.
