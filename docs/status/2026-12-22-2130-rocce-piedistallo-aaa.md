# Rock, hanging grass, pedestal and flowers in triple A (sixth group of the 350 minutes graphics pass)

Closed at about minute 190 of the pass (which began at 16:20 UTC).

- **Boulders** of the island (`three/cliffs.ts`) and of islets and rings (`cliff()` in `scripts/scenery/land.py`): a ball cut by planes with worn edges, instead of a hull of flat faces. Their back, inside the island, is not drawn. `stone()` in `three/lawn.ts` now reads chips and cracks from one small picture made at start-up (`rockTexture()`), also as relief for the light. No more dark blue gaps: earth behind the stones. In winter snow lies on them.
- **Grass over the edge** ends in blades of different length.
- **Pedestal of the champion**: a lotus of stone, and a silk cushion for the crown (`plinth`, `cushion` in `scripts/places/play.mjs`). Crystals of the great tree cut again.
- **Flowers, tufts, butterflies** (`three/gardenShapes.ts`) have round petals, bent blades and drawn wings.
- `isleMaterial()` takes the light of the lamps like everything else.
- The cube drafts of a slow model wait 12 seconds, not 5: an empty place for a moment is better than cubes.
- First page: new picture of the island (`isola-paesaggio-v3`).
- Weight: phone 342 draw calls (355 before) and 1.70 M triangles (1.56), computer 554 (557) and 3.47 M (3.22).
- No migration, no rules.
