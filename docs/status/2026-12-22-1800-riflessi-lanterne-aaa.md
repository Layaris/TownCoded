# Reflections, stone lanterns, glass and hosts in triple A (third group of the 350 minutes graphics pass)

Closed at about minute 100 of the pass (which began at 16:20 UTC).

- **Reflections**: `townLight(shader)` gives every shiny material (gold, brass, lacquer, glaze) the sky of the hour with its clouds and the glow of the sun. Colours come from `STOPS` through `TownLights.tsx`. No environment map, no more draw calls.
- **Flat faces found and fixed**: models read by `sculpted()` (steps of the sky, courses, games, crown, bomb, bell) were empty when first drawn, and three writes a flat shader for a geometry without normals and keeps it. Now they have empty normals from the start (`waiting()`, test in `sculpted.test.ts`). Any geometry filled later must do the same.
- **Stone lantern** (`toro()` in `scripts/places/parts.mjs`): lotus petals, curved roof with curls, windows. Every model that uses it was made again.
- **Glass** (`heldShapes.ts`): goldfish bag and spirit orb with a bright rim and the window on them.
- **Square**: hosts of the stalls with fur, eyes and crests; wish crystals cut like stones. **Games**: bush with round leaves, bonsai and sea pine with fine needles.
- New files have a new number; the first ones stay in `public/assets` for the audit to remove (`AGAIN` in `scripts/places/models.mjs` lists them). Six models of `eventi/` (wish_rack, capsule_kiosk, festival_garland, rain_cloud, shooting_star, sky_rainbow) are never drawn by the game: also for the audit.
- Weight of the full island: computer 553 draw calls and 3.22M triangles, phone 352 and 1.57M: as before.
- No migration, no rules. Never tried on a real phone.
- Next: steam of the baths, how models appear while they load, pages and interiors seen in the game.
