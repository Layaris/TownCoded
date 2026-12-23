# Nature, props and decorations, sculpted in code

Every file here holds a table `MODELS`: the name of the asset and the function that sculpts it. All the shapes, the paints and the
shade in the folds come from `kit.py`. There are no textures: the art is in the colours of the vertices, so a model is one draw call.

```bash
python scripts/scenery/make.py out/ plot_ garden     # sculpts the models whose name holds one of the words (all without words)
node scripts/scenery/pack.mjs out/ plot_ garden      # compresses them into apps/web/public/assets/towncoded-3d-v1/
```

Needs Python with `numpy scipy scikit-image xatlas fast-simplification pillow numba mapbox_earcut`; the game needs none of it.

- `trees.py`: trees and the great cherry of the square, one file for each crown (`plaza_sakura`, `plaza_leaves` dyed by the game in summer and autumn, `plaza_winter`).
- Foliage: `sprays()` puts bent squares on the skin of a crown; each shows a spray of `apps/web/src/three/leafAtlas.ts` (`TILES` are its places), material `fronds`. `timber()` melts trunk and boughs into one skin with bark.
- `land.py`: floating islets, rings of land, crystals. `props.py`: fence, sign, banner, parcel, terminal, stairs, bench, vegetable bed.
- `garden.py`, `festival.py`, `charms.py`: decorations of the plots. `bits.py`: pieces they share (blossoms, canes, paper lanterns, ropes, snow, roofs).
- `trophies.py`, `season.py`, `album.py`: trophies of the island games, prizes of the season path, prizes of the albums.
- `treasure.py`: chest, lid (hinged at its origin), hole and spade of the treasure of the day.
- `harvest.py`: the vegetables, only photographed. After `make.py out/ ortaggi/` run `node scripts/scenery/pictures.mjs out/` (never pack them into the game).
- `pen.py`, `tomb.py`: pen of the familiars, tomb of the graveyard. `tackle.py`: bait stall, float, rod, tackle box, bucket.
- `forge.py`: the two plinths of the forged decorations. The shiny and the mythic versions are not sculpted: `three/forged.ts` paints the plain model again.
- `Model.joint()` and `m.swing` make a piece swing for ever (the `Idle` clip): wind chime, carp streamers, kite. A joint is one more draw call.

## What the game expects

- Something heavy on the island (over about 5000 triangles) goes in the `AFAR` list of `pack.mjs`: its file gets a second node, `from-afar`, with
  the same corners and far fewer triangles. `painted()` keeps it apart and `FarDetail` shows it when the lost details are under a pixel.
- +z towards who looks, +y up, base on y = 0, sizes in tiles. `FittedGraphic` scales a model into the box of its old voxel shape:
  keep the same proportions. The islets and the rings are placed as they are, with the lawn at y = 0.
- Some materials have a name the code looks for: `#cb8a8a` (sign) and `#8e829c` (banner) take the colour of the owner, `koi-pond-water`,
  `stone-lantern-flame`, `twin-lantern-paper`, `album-vetro`. Every other material melts into one mesh.
- Glass, or a leaf with two faces, is one more draw call: give a thin thing a thickness, or both faces by hand.
- In `lathe` the profile starts from the bottom, outside. A shape that looks black is inside out.

`/assets` is cached for a year. A model that is already online and is made again needs a new number in its name: here, in `revisedGraphics`
(`apps/web/src/three/graphics.ts`), in `scripts/catalogue/list.mjs`, and in `apps/web/src/shopThumbs.ts` when the shop sells it
(then `node scripts/shop-thumbs.mjs <item>`).

## Pieces turned inside out

The game does not draw the side of a triangle that looks away: a piece whose triangles look inwards shows its far wall, or a hole. After making a model:

```bash
node scripts/catalogue/inside-out.mjs bait_stall        # reads the files: which pieces look inwards (WHERE=1 says where)
node scripts/catalogue/holes.mjs out/ bait_stall        # photographs three sides with the insides in magenta
```

What is open on purpose (a hat seen from below, cloth made of two sheets) is not a defect. `apps/web/test/inside-out.test.ts` checks the shapes made in code.
