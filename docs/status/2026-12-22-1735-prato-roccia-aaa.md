# Lawn, rock, islets and gulls in triple A (second group of the 350 minutes graphics pass)

Started 17:15 UTC, closed at minute 75 of the pass (which began at 16:20 UTC).

- **Lawn**: `turfTexture()` in `three/lawn.ts` draws blades of grass and clover once, in the page; the ground reads it at two sizes. The grass (`Grass.tsx`) has six thin bent blades per tuft. The black smears under empty lots are gone (`FieldPaint.ts`).
- **Rock**: `three/cliffs.ts` packs convex boulders around a dark core, brown under the lawn and bluer below, with crags; the lawn folds over a rounded coast and hangs. `cliff()` in `scripts/scenery/land.py` does the same for home islets, the sky islet and the two rings of land. `stone()` gives the grain.
- **Gulls** (`CoastalFlock.tsx`): they were white boxes; now a body, a beak and two wings that beat in the shader, still one draw call.
- **Rings of land**: bushes cut out of the leaf picture (`bushShape()`, `leafMaterial()`), hanging grass takes the season.
- **Wind lines** of the sky course are thinner and fade near the camera.
- **Weight** of the full island: computer 553 draw calls and 3.27M triangles (3.19M before), phone 352 and 1.55M (1.51M before).
- No migration, no rules. Never tried on a real phone. Old files of the land are still in `public/assets`, for the audit to remove.
- Next: glass objects, props, places and rooms that look worse than the rest; themed rings still have spiky foliage.
