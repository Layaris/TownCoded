# The mounts, sculpted in code

Each file here makes one mount: `python scripts/mounts/fox.py out/` writes `out/fox_celestial.glb` (skin, bones, colour, relief,
glow, saddle, bells, banner) and `out/fox_celestial-last.webp`, the colours of the last stage of growth. Add `fast` for a quick
look with fewer triangles. Needs Python with `numpy scipy scikit-image xatlas fast-simplification pillow numba`; the game needs none of it.

- `sculpt.py`: soft shapes joined into one skin, bones and weights, painted textures, the GLB writer.
- `tack.py`: saddle, bells, banner and eyes, fitted on the body they are given.
- `fox.py` is the reference to copy.

Then `node scripts/mounts/pack.mjs out/fox_celestial.glb` compresses it into `apps/web/public/assets/towncoded-3d-v1/cavalcature/`.

## What the game expects

- +z forward, +y up, sizes in tiles, feet on y = 0 (flyers: the body rests at the height it hovers at). A spirit is 1.55 tall.
- Bones have no rest rotation: they turn around the axes of the world. Names, for four-legged ones: `root hips spine chest neck1 neck2 head jaw`,
  `earL ear_tipL`, front legs `faL fbL fcL fdL` (shoulder, elbow, wrist, paw), hind legs `haL hbL hcL hdL`, `eyeL lidL`, the same with R;
  tails `tailM0..4` (more: `tailL0..`, `tailR0..`); a mane that moves: `maneM0..`, `maneL0..`, `maneR0..` (chains, child of head or neck).
- Snakes and fish: the body is a chain `b0` (head end) to `bN` (tail end), all along -z, each the child of the one before; `head` is the child of `b0`.
- Meshes: `body` (textured), one for each other material (`eye`, `lid`...), `saddle`, `bells`, `banner`, `flag`, and for the lion `fringe` (the fur along its blanket, seen only with a saddle). Vertex colours of saddle, bells and
  banner are the paints of `tack.PAINTS`: the game swaps them for each saddle.
- The seat is printed: height and place where the rider sits, astride. A friend sits about 0.42 tiles behind.

`/assets` is cached for a year. When a mount that is already online is made again, raise its number in `REVISED` (`apps/web/src/three/Mount.tsx`) and the
version of its three pictures in `apps/web/src/shopThumbs.ts`, then run `node scripts/shop-thumbs.mjs lion_snow lion_snow-cub lion_snow-elder`.
