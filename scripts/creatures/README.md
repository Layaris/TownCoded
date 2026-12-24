# Animals of the town, sculpted in code

Pets, familiars (with their legendary forms), yokai, the ghost of the island and the fish, made with the tools of `../mounts/sculpt.py`. One skin with bones, one material, one
picture, one draw call each; the last fifth of the triangles list (`far`) is what is drawn when they are small on the screen.

```bash
pip install numpy scipy numba scikit-image fast-simplification xatlas pillow
python scripts/creatures/paws.py out/ neko fast     # a quick look (half the detail); without names: all of the file
python scripts/creatures/paws.py out/ neko          # the real one, about 20 seconds
node scripts/creatures/pack.mjs out/*.glb           # compressed into apps/web/public/assets/towncoded-3d-v1/creature/
```

| File | What |
| --- | --- |
| `beast.py` | `Beast`: skeleton, eyes laid on the skin, small parts in plain colours, the picture, the file. |
| `paws.py` | On four legs: cats, foxes, shiba, deer. |
| `folk.py` | On two: tanuki, red panda, rabbits. |
| `sky.py` | Birds, baby dragon, koi and little sky dragon, lights. |
| `lords.py` | The six yokai of the week, which are also the lords of the pagoda (`BOSS` in `pitLook.ts`; how they lean and rear is in `foeMotion.ts`). Who walks comes over the island on a cloud: `ON_FOOT`. |
| `hosts.py` | The four who sell in the square and the traveller. `keeper` stands behind a counter (no legs to see), `guest` walks. |
| `yokai.py` | The ghost of the island. |
| `pit.py` | The eight foes of the Upside-down Pagoda (`foe:` in `creature.ts`, moved by `PitFoes.tsx`). |
| `tide.py`, `crab.py` | The drowned gate: bell jellyfish, drowned sailor, anchor shark, turban shell ogre; their lord, the samurai crab Heike. |
| `bones.py`, `gasha.py` | The field of bones: skeleton warrior, sickle weasel, haunted cloth, tree of heads; their lord, the giant skeleton Gashadokuro. |
| `peak.py`, `orochi.py` | The thunder peak: burning wheel, moving guardian, thunder beast, iron rat; their lord, the serpent Orochi. |
| `minions.py`, `champions.py` | One more common and a champion for each place: puffer fish and great octopus, maid of the well and headless horseman, living drum and Fujin. |
| `dread.py` | Tools shared by these: blades, horns, ropes, chains, vases, cracks. |
| `fish.py` | The 16 fish of the album and the 10 of the waterfall: one tile long, nose at +z, centred on 0. |

- **In the game**: `creature.ts` (which file for which model, the paint, the wings), `Creature.tsx`, `petMotion.ts` (how they move).
- **Changed one already online?** Raise its number in `VERSION` of `creature.ts`: files stay in the browsers for a year. For a pet of the
  shop also redraw its picture: `node scripts/shop-thumbs.mjs <id>` with a new number in `shopThumbs.ts`.
- **A new animal**: its function in one of the files, its line in `FILES`, its voice in `petVoice.ts`. `apps/web/test/pets.test.ts` checks it.
- **Colour of the AI**: what the paint marks as "own" is white here and takes the colour in the game. What shines cannot also take it in
  the picture: for both use a plain part (`own=`, `glow=`) or `save(glow=...)`.
- **Look at one while it moves**: the page of the thumbnails takes `?item=life:pet:neko|walk 1.2|3` (what it does, for how many seconds;
  also `sit`, `asleep`, `joy`, `fly 2`).
- Left and right: sculpted at +x with names ending in `L`; the file swaps them, because in the game L is -x.
- Wings are sculpted wide open: `foldWings()` closes them.
- **A fish of the album changed?** Its drawing `immagini-album/<id>-v2.webp` is a photo of the model (600 x 460, side view, nose on the left):
  take it again from the page of the thumbnails (`life:fish:<id>`, `from=1,.14,.45`) with a new number in `albumArt.ts`.
- **Graveyard**: the same files with `finish` `stone` or `ghost` (`familiar:fox:#a7abb4::stone`), no models of their own.
- `smile` of `Beast` lifts the corners of the mouth: every pet and familiar has one.
- Never cut a groove thinner than the detail of the sculpture (it breaks into teeth): paint and emboss it, as `gill()` of `fish.py`.
- **Monsters of the dungeons to come** (`dread.py` and the files above): `node scripts/creatures/shoot.mjs` takes them one pose at a time,
  `node scripts/creatures/play.mjs out.mp4 foes=orochi seconds=10` films them while they fight against players made of numbers.
- **Fire**: `fire(points, radii, colors, bone)` of `beast.py`. It keeps in the picture how far each point is from the root, and the game
  makes it flicker, whiten and fray (`BURN` in `creature.ts`). Keep the colours dark: the heat is added by the game.
