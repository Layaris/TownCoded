# Hats, masks and things in the hand drawn again (2026-12-22, owner's request, AAA round)

No migration, no files to download, no rule or price changed.

- `three/wornShapes.ts`: `hatParts(id)` for the 15 hats and masks, in the space of the new body (`SEATS`: height, width and lean of a hat's rim; `BANDS`: height of what is tied round
  the head). `pressed(agent)` moves the points of the hair inside the hat or under the band.
- `three/heldShapes.ts`: `heldParts(id)` for the 6 things in the hand, on the bone `foreR` at `PALM`. Parts with `glass` keep their own see-through mesh, all the rest is melted in the
  mesh of the spirit: a hat costs no draw call.
- `COVER`, `FIT` and the hat files are gone from `spiritParts.ts`. The GLBs in `copricapi/` and `accessori/` serve only the old body (`?spirits=old`): to be removed with it.
- A new hat: its shape in `hatParts()`, a line in `SEATS` or `BANDS`, then `node scripts/shop-thumbs.mjs <id>`. `apps/web/test/worn.test.ts` checks points, weight and free eyes.
- Not tried on a real phone.
