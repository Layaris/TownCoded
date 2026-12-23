# Homes, rooms and furniture

Sculpted in Python, everything from numbers: run a script again and the same model comes out. No picture belongs to one model:

- `matter.py` paints `interni/materie-v1.webp`, nine squares (wood, straw, tatami, plaster, cloth, stone, glaze, washi, plain) used by all. Each corner of a model says where it lies on them (`_GRAIN`), so a whole room is one mesh and one draw call. Read in the game by `matter.ts`.
- `views.py` paints `interni/viste-v1.webp`: views from the windows by day and night, the wall of the bath, the scroll, the moon.
- `kit.py` has the tools: boards with soft edges, turned and bent things, stones, leaves, cloth; at the end `shade()` bakes the shade of the corners in the colours.
- `furniture.py` the twelve pieces of furniture, `rooms.py` the six added rooms and the main room (`washitsu-2` ... `-5` by width, `f` with the shelf of the fish tank). Rooms use the furniture too. What hangs on the left wall goes in `left_wall()`, less than a hand from it; rugs are flat (`rug()`): neither is solid.
- `homes.py` the five homes seen from the island and the pictures of the added floors. `fit()` stretches each into the box the game knows.
- `tower_*` in `homes.py`: base, floor and top of the pagodas of four floors and more, piled up by `Tower.tsx` for any height (`towerPlan.ts`).
- `under_eave()` in `homes.py`: what is seen from below a roof (red rafters, beam, brackets, golden corner). Walkers look up: a new roof needs it.
- `pack.mjs` compresses and puts the files in place.

```bash
python3 -m venv /tmp/v && /tmp/v/bin/pip install numpy numba pillow scikit-image fast_simplification xatlas
cd scripts/homes
/tmp/v/bin/python rooms.py /tmp/out room_tea washitsu-3        # no names: all of them
node pack.mjs /tmp/out/room_tea.glb=interni/room_tea-v4        # files are cached for a year: a new version is a new name, then graphics.ts
```

Names of the materials the game knows: `dye` takes the owner's colour (author it white), `glow` and `flame` are lamps, `window-N` are panes that light at dusk (N: which first), `roof` and `thatch` take the snow, `day` and `night` are the two faces of a window, `moon` and `picture` the other painted pieces.

Sizes are fixed: walls, alcove, entrance and `PROPS` in `homePlan.ts` say where a spirit bumps. What stands in a room must stay inside them.
