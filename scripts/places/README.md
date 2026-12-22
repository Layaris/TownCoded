# Places and buildings, sculpted in code

`node scripts/places/build.mjs [name ...]` writes the GLB files of the places (2 seconds for three models; `OUT=folder` writes them elsewhere).

- `kit.mjs`: the tools. Bevelled beams, tiles, stones, ropes, cloth, blended volumes (`sculpt`), and `Model`, which paints the corners and bakes the soft
  dark where two things touch (`occlusion`). No textures.
- `parts.mjs`: the carpentry shared by everything: tiled roofs (`gable`, `hip`), walls, paper windows, lanterns, noren, sacred ropes, pines, jars, crates.
- `landmarks.mjs`: one function per place of the island; `workshops.mjs`: the workshop of each trade; `clan.mjs`: the courtyard of a clan. `models.mjs`: the list, with the names the game gives to materials (lamps, snowy roofs, water).
- `glb.mjs`: fewer triangles where nobody sees them, and the file. Models above 1500 triangles carry a second node, `from-afar`, with about a
  third of the triangles: `painted()` keeps it apart and `FarDetail` draws it when its missing details are smaller than a pixel.

Rules: same feet, height, seats, water and lamps as before (people walk and sit there: `walkGround.ts`, `places.ts`, `TownLights.tsx`). Files in
`assets/` are cached for a year, so a changed model needs a new file name (`-v3` → `-v4`) here, in `Landmarks.tsx` and in `scripts/catalogue/list.mjs`.
