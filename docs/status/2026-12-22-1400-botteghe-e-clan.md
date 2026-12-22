**Workshops and clan courtyard in triple A** (second part, after the places). `scripts/places/workshops.mjs` and `clan.mjs` make the seven
`botteghe/*-v2` and the clan pieces `*/clan_*-v2` (now with the bell, before drawn in `ClanCourtyard.tsx`). Same plan, heights and views. The
workshops carry a coarse copy for the island view; the clan pieces do not, only the clan page and the trophy at home draw them. The cloth of the
clan banner is added in code (`ClanCourtyardModel.tsx`), because these files have no textures. Where a workshop has no eaves a small gate holds
sign and lanterns, which used to float. No migration. Tests: `apps/web/test/places.test.ts`. Never tried on a real phone.
Next: tombs and pen, rings, courses, objects of the island games.
