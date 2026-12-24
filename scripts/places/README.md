# Places and buildings, sculpted in code

`node scripts/places/build.mjs [name ...]` writes the GLB files of the places (2 seconds for three models; `OUT=folder` writes them elsewhere).

- `kit.mjs`: the tools. Bevelled beams, tiles, stones, ropes, cloth, blended volumes (`sculpt`), and `Model`, which paints the corners and bakes the soft
  dark where two things touch (`occlusion`). Places, workshops and clan buildings (`fine: true` in
  `models.mjs`) also say what every piece is made of: `matterOf()` guesses it from material and colour, `tex: 'cloth'` in `put` says it by hand. It is a place on the
  picture of the materials shared with the homes (`matter.ts`), so a building stays one mesh. Not for creatures: fur would look like wood.
- `parts.mjs`: the carpentry shared by everything: tiled roofs (`gable`, `hip`), walls, paper windows, lanterns, noren, sacred ropes, pines, jars, crates.
- `landmarks.mjs`: one function per place of the island; `workshops.mjs`: the workshop of each trade; `clan.mjs`: the courtyard of a clan; `rings.mjs`: what stands on the voted rings of land (files in `anelli/`); `sky.mjs`: the steps of the courses (files in `percorsi/`); `play.mjs`: what the games on the island need (files in `giochi/`); `pit.mjs`: the six floors and the gate of the Upside-down Pagoda. `models.mjs`: the list, with the names the game gives to materials (lamps, snowy roofs, water).
- `glb.mjs`: fewer triangles where nobody sees them, and the file. Models above 1500 triangles carry a second node, `from-afar`, with about a
  third of the triangles: `painted()` keeps it apart and `FarDetail` draws it when its missing details are smaller than a pixel.

Rules: same feet, height, seats, water and lamps as before (people walk and sit there: `walkGround.ts`, `places.ts`, `TownLights.tsx`). Files in
`assets/` are cached for a year, so a changed model needs a new file name (`-v3` → `-v4`) here, in `Landmarks.tsx` and in `scripts/catalogue/list.mjs`.

## The rings of land

A whole ring is poured into a few meshes with one material (`ringClay()`), so these files are only read as numbers by `three/ringModels.ts`:

- the alpha of the colours is the glow: up to 1 it is lit at night, from 1 to 2 it always burns (`put(..., { glow })`, a number or a function of the place);
- the name of the material is what the wind does: `still`, or `sway-N` with N thousandths of a tile;
- every piece is made twice, near and `m.afar` (`twice` in `models.mjs`): in the second the tools of `rings.mjs` turn with fewer sides and leaves are few and large;
- leaves are squares cut out of `leafAtlas.ts` (material `fronds`, `cloud()` and `canopy()` in `rings.mjs`): `cutOut()` of `ringLand.ts` gives them their gaps.
  At most 14,000 triangles near and 2,000 far for each piece (`places.test.ts`);
- the fire of a brazier is not in its file: the page draws it (`FLAME` in `RingThemes.tsx`, `ringDrift()`);
- a file made again takes a new number in `models.mjs` and in `AGAIN` of `ringModels.ts` (`ringFile()`).

## The courses

Read as numbers too, by `three/sculpted.ts`, and drawn with `isleMaterial()`: one material, the glow in the alpha of the colours, near and `m.afar` as for
the rings. A step is one tile in radius with its top at y = 0; the cap of the mushroom tops out at `CAP` (0.588); the first rock is 1.35 wide and 0.92 tall;
the summit is 2.5 wide. The players jump on these measures: `apps/web/test/sculpted.test.ts` checks them.

The things of the games (`play.mjs`) are read the same way. The hill follows `hillRise()` of `isleShapes.ts` (0.72 high, flat to 0.62 of its radius): the
spirits are lifted by that curve, so its ground may not be higher or lower. The fuse of the bomb ends at (0.17, 0.63), where the game draws the sparks. A
thing to hide as and a false one are the same model: never tell them apart by drawing.

## The square

`square.mjs` (files in `piazza/`) is read by `three/poured.ts`: every piece placed in the square ends in one of three meshes. The name of a material is the
dye it takes (`dye-a`, `dye-b`, `dye-c`: the lights voted for the fair; `accent`: the colour of the island; `spark`: the same, paler, and it shines as cut glass), so what is dyed is
painted white here. Who sells there is an animal (`scripts/creatures/hosts.py`), not a piece
of this file. Spirits sit at 0.484 on the bench (`places.ts`): keep it.
