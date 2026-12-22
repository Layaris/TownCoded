# Final pass on the graphics: square, great cherry, lawn, clouds, lighter far view

What still clashed with the sculpted models was made again. **Square**: stall, four hosts, garlands, hanging lanterns, benches, stele, stone lamps and
crystals of the tree come from `scripts/places/square.mjs` (files in `piazza/`) and are dyed and poured into three meshes by `three/poured.ts`
(`VillageSquare` in `VillageFair.tsx`); same places, seats and heights. **Great cherry**: one file for each crown (`plaza_sakura-v3`, `plaza_leaves`,
`plaza_winter`), only the one of the season is downloaded. **Small things**: slabs, stones, flowers, tufts, bushes and butterflies in `three/gardenShapes.ts`,
used by the lawn, the plots, the rings and the waterfalls. **Clouds**: the picture keeps a gentle slope and the shader finds the edge, so no steps on
sharp screens. **Bug fixed**: a lot whose centre was out of view turned into voxel blocks even with its walls in front of the eyes (`useSimpleDecor`).
**Weight**: `FarDetail` now makes copies coarser and coarser. Full test island, first view: 2.45M to 1.81M triangles on phone quality, 5.53M to 4.97M on
computer quality (shadows included). Close to the square there is more to draw than before (about +15-30%). No migration, no rule or price changed.

Snowy courses and the snowy hill were looked at in the running game: nothing to fix. Never tried on a real phone. Next: the audit. Old files that only
open pages still ask for: `ambiente/plaza_sakura.glb` and `-v2`.
