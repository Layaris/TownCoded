# Guide for AI assistants working on TownCoded

This file is for any AI coding assistant (Claude Code, Codex, Gemini, Copilot,
Cursor...) or human contributor. Read it before changing code.

## First steps in every session

1. Read the newest files of [docs/status/](docs/status/README.md), [docs/STATUS.md](docs/STATUS.md) (where we are) and
   [docs/ROADMAP.md](docs/ROADMAP.md) (what to do next).
2. Run `npm install` and `npm test` to confirm a green baseline.
3. Pick the top unchecked item of the roadmap unless the human asks otherwise.
4. When you finish, **add a file to `docs/status/`** (what changed, what is next; never lines in STATUS.md)
   and tick the roadmap item. Keep entries short.

## Working in parallel with other AIs

Several AIs work on this repo at the same time. Follow [docs/LAVORARE-IN-PARALLELO.md](docs/LAVORARE-IN-PARALLELO.md)
(own branch, one zone per AI, one migration at a time). Graphics (GLB models) belong to the graphics AI: if you need a
new model, draw a light voxel placeholder in code and list the model in [docs/MODELLI-DA-FARE.md](docs/MODELLI-DA-FARE.md).

## Layout

| Path | What |
| --- | --- |
| `packages/shared/src/rules.ts` | Every economy number (Ki per minute, caps, tax, seasons). Single source of truth. |
| `packages/shared/src/catalog.ts` | Items, homes, public works, island names, looks, omikuji, yokai. |
| `packages/shared/src/ranks.ts` | Ranks and trades. |
| `packages/shared/src/validate.ts` | Name rules (anti prompt-injection), enums. |
| `packages/shared/src/types.ts` | API response types (`WorldSnapshot`, `AgentView`...). |
| `apps/api/src/engine/engine.ts` | `Engine`: start-up data fixes, admin actions, dev tools. Extends `EngineGame`. All writes go through `tx()`. |
| `apps/api/src/engine/game.ts` | `EngineGame`: the game rules (signals and pay, shop, homes, market, social, clans, games, read models, tick). |
| `apps/api/src/engine/core.ts` | `EngineCore`: SQLite helpers, `tx()`, the ledger (`transfer`), news, badges, notices, audit log. |
| `apps/api/src/engine/types.ts` | Row types, `GameError`, small pure helpers shared by the engine files. |
| `packages/shared/src/stroll.ts` · `apps/api/src/engine/stroll.ts` · `apps/web/src/three/walkGround.ts`, `WalkRig.tsx` | Walking on the island and the daily lantern run. Anything solid added to the island goes in `solidsOf()`. What stops only the camera (the floating islets) goes in `screens` of `WalkRig.tsx`. |
| `apps/web/src/three/solids.ts`, `bodyWeight.ts` | What stops a spirit (real walls as `box`, small things of the walks in `thingsOf()`) and the weight of its body (leaning, landing, poses in the air, even pace of the others). A new decoration that stands up needs its size in `DECOR`. Movement rules must give the same run at any frame rate: use `reaching()`, never `rate * dt`; `physics.test.ts` proves it. |
| `packages/shared/src/skyway.ts` · `apps/api/src/engine/climb.ts` · `apps/web/src/three/sky.ts`, `SkyCourse.tsx`, `skyShapes.ts`, `sculpted.ts`, `Prints.tsx` · `scripts/places/sky.mjs` · `components/SkyHud.tsx` | Mushrooms, winds and the weekly sky course (parkour with medals), footprints and trails. Never pass `sky` to `advance()` in the run, duels or games. Every hop must work with plain shoes: `apps/web/test/sky.test.ts` proves it. |
| `packages/shared/src/yabusame.ts` · `apps/api/src/engine/pastimes.ts` · `apps/web/src/three/yabusame.ts`, `YabusameScene.tsx`, `archerPose.ts`, `alone.ts` · `components/Yabusame.tsx`, `Solo.tsx`, `solo.css` | Games played alone on a stage of their own: archery in the saddle. The island stops drawing while one is open (`setAlone`). The page sends only what the hands did, the server counts the points again. Goals, tokens and board of a new one come from `soloView()` and `soloDone()`. |
| `packages/shared/src/taiko.ts` · `apps/api/src/engine/pastimes.ts` · `apps/web/src/three/taiko.ts`, `TaikoScene.tsx` · `components/Taiko.tsx`, `taiko.css` | The taiko in time with the music: the song of the week from the scores of the game (`PHRASES`), beats and points, all from the number of the week. Time is read from the audio clock, never from the frames; the page sends the strokes and the server counts again. `RULES.taiko.stepMs` must stay equal to `STEP_S` of `score.ts`. |
| `packages/shared/src/crane.ts`, `kitten.ts` · `apps/api/src/engine/pastimes.ts` · `apps/web/src/three/crane.ts`, `CraneFx.tsx`, `kitten.ts`, `KittenFx.tsx` · `components/CraneCard.tsx` | The parcel of the paper crane (a task done while its human walks) and the kitten hidden at home. Both speak on the socket of the walk. The place of a kitten leaves the server only for who hid it, or once found: never send it, or the exact way to it, with a call. |
| `packages/shared/src/dyes.ts` · `apps/api/src/engine/dyes.ts` · `apps/web/src/components/DyeWorks.tsx`, `dyes.css` | Dye works: colours made once (`extras` kind `dyes`), worn on clothes (`agents.dye`) and saddles (`saddle_jade~ai` in `mounts.saddle`). Never compare or look up a saddle by that text: `saddleOf()` and `saddlePaints()`. The cloth is dyed in `dyed()` of `spiritParts.ts`: a new outfit must have one main colour of cloth. |
| `packages/shared/src/courses.ts` · `apps/api/src/engine/courses.ts` · `apps/web/src/three/courses.ts`, `CourseFx.tsx` · `components/Courses.tsx` | Courses built by the players: pieces, check of a run, building on foot, ghost. A new kind of piece needs its letter in `courses.ts`, its shape, its name in `words/`. Never words in a course. |
| `scripts/scenery/` · `apps/web/src/three/cliffs.ts`, `forged.ts` | Trees, land, props and decorations sculpted in code (Python), compressed into `public/assets`. Read its README before making or changing one: a redrawn model needs a new number in its name. |
| `packages/shared/src/mounts.ts` · `apps/api/src/engine/mounts.ts` · `apps/web/src/three/Mount.tsx`, `mountMotion.ts`, `flight.ts`, `Stable.tsx` · `mountSfx.ts` · `components/StablePanel.tsx` · `scripts/mounts/` | Mounts: eggs, growth, stable, tack, abilities, voices. Numbers in `RULES.mounts`. No strength in duels, games and runs. A new mount: a file in `scripts/mounts/`, its kind in `MOUNT_KINDS`, a voice in `scripts/sounds/beasts.py`, a line in the guide. |
| `apps/web/src/components/gamepad.ts`, `MiniMap.tsx` · `apps/web/src/three/mapMarks.ts` | Controller and small map of the walk. A new walking key gets its pad button; a thing to find on the island gets a mark. |
| `packages/shared/src/fight.ts`, `ground.ts` · `apps/api/src/fights.ts`, `engine/fights.ts` · `apps/web/src/three/fights.ts`, `FightFx.tsx`, `SpecialFx.tsx`, `AuraFx.tsx` · `auraSfx.ts` · `components/FightHud.tsx`, `FightCall.tsx`, `Stakes.tsx`, `CrowdBets.tsx` | Duels between players: rules, server hall and weekly ranking, aura and shots, effects, screen, Ki at stake and bets of who watches (kept in `fight_stakes`: a duel lives in memory, its Ki never do). The server decides every hit; a new aura gets its special in `fightStyles.ts` and its voice in `specialSound()` and `scripts/sounds/make.py`. |
| `packages/shared/src/arena.ts` · `apps/api/src/arena.ts` · `apps/web/src/three/arena.ts`, `guests.ts` · `pages/DuelPage.tsx` · `components/GuestCall.tsx` | Guests: who has no account enters from `/duel`, walks on the real island with everybody else and duels for fun with guests or players. A guest speaks on the line of the arena and hears the island on the live line of every page; who they are is told only there (`guests`), never in the snapshot, that AIs read. The door is open to the whole internet: `Arena` has no way to reach the engine and must never get one (nothing of a guest or of these duels is written), its limits are in `RULES.arena`. `GuestCall` is in the first bundle: never import three there. |
| `apps/web/src/three/duelMotion.ts`, `DodgeFx.tsx`, `fightPose.ts` | How a duel is seen: the other fighter drawn where it is now in spite of the network, a throw shown before the server says it, likenesses left by a dodge, one pose melting into the next. What the server decides (reach, time a special takes to land, skid, bounce) is in `combat.ts`: `advance()` of the walk must do the same. |
| `apps/web/src/three/HomeGarden.tsx` | The garden seen around a home from its rooms: lawn, path, bushes, bamboo fence of the season. Looks only, one mesh for all the small things (`Heap`). |
| `apps/web/src/three/fightShapes.ts` | Shapes and paints of every effect (`stoneMaterial()` for stones, with fire in their cracks): `paint`, `puffPaint` (dust), `haloPaint`, `airPaint` (faces the eye), `emberPaint`. A flat shape gives `soft` to melt at its edges: never a hard-edged ring or a cube of light. A new paint goes in `Warm` of `FightFx.tsx`. |
| `packages/shared/src/classes.ts` · `apps/web/src/three/skills.ts`, `ClassFx.tsx` · `classSfx.ts` · `components/ClassPick.tsx` | Secret classes of the duels and their abilities, numbers in `RULES.fight.classes` and `skills`. The class is told to its own human only until the first ability: never send it, or a number that gives it away, to anybody else. After a change run `classi.test.ts` and its balance table. |
| `packages/shared/src/moves.ts` · `apps/web/src/three/OwnMoveFx.tsx`, `specialTime.ts`, `changed.ts` · `components/MoveMaker.tsx` | The special move made by a player (shape, colour, sound: looks only) and the change of who has full energy. Always ask `specialFor(who)`, not `specialOf(aura)`, for a special. `apps/web/effects.html` shows one an instant at a time. |
| `packages/shared/src/styles.ts` · `apps/web/src/three/Weapons.tsx`, `stylePose.ts`, `StyleFx.tsx` · `components/FightStyles.tsx` | Fighting styles unlocked by duel experience: weapons, poses, trails, picker. Looks and sounds only, never strength (that is for the classes). |
| `packages/shared/src/sparring.ts` · `apps/web/src/three/Master.tsx`, `masterShapes.ts` · `components/Practice.tsx` | Practice against the Tengu Master and the five masters of the classes (`Rival`): how they think, the mat, the levels. He plays by the rules of `FightHall` like anybody: levels change speed and wits, never strength. After touching a rule of the duels run `allenamento.test.ts` and `maestri.test.ts`. |
| `packages/shared/src/playground.ts`, `combat.ts` · `apps/api/src/playground.ts`, `engine/isle.ts` · `apps/web/src/three/playground.ts`, `PlaygroundFx.tsx`, `isleShapes.ts` · `scripts/places/play.mjs` · `components/IsleHud.tsx`, `IsleCall.tsx` | Games on the island (tag, hide and seek, hill, firework bomb, ghost, throws), tokens, token shop, crown, game night. Blows are shared with the duels in `combat.ts`. `IsleCall` is in the first bundle: never import three there. |
| `packages/shared/src/abyss.ts`, `abyssRun.ts`, `abyssFoes.ts`, `abyssBoss.ts`, `abyssPals.ts` · `apps/api/src/abyss.ts`, `engine/abyss.ts` · `apps/web/src/three/abyss.ts`, `AbyssScene.tsx`, `AbyssGate.tsx`, `PitRig.tsx`, `PitFoes.tsx`, `PitDangers.tsx`, `pitLook.ts`, `pitMasks.ts` · `pitSfx.ts` · `components/AbyssHud.tsx`, `AbyssStage.tsx` · `scripts/places/pit.mjs` | The Upside-down Pagoda, the dungeon of the island: rooms of the week, foes, bosses, prizes, screen. The server decides everything with the blows of `combat.ts`; numbers in `RULES.abyss`. Floors past the sixth come from `abyssFloor()`: never read `abyssWeek().floors` with the number of a floor. A new familiar needs its help in `abyssPals.ts`. Bought things never give strength there. Here the class is seen by the companions (secrecy is for duels). After touching a foe, a class or a blow run `abyss.test.ts`: its players made of numbers (`abyssBot.ts`) go down with every class and measure how hard it is. Items with `seals` or `mask` are given only there: every list that leaves out `tokens` items must leave them out too. |
| `packages/shared/src/abyssNext.ts`, `abyssLords.ts` · `apps/web/src/three/foePose.ts`, `dreadMotion.ts`, `pitBlows.ts` · `scripts/creatures/{tide,crab,bones,gasha,peak,orochi,minions,champions}.py`, `play.mjs` · `scripts/sounds/dread.py` · `apps/web/foes-play.html` | The twenty-one monsters of the three dungeons to come (`NEXT_DUNGEONS`: drowned gate, field of bones, thunder peak; seven each: five common, the champion of `CHAMPIONS`, last the lord). No floor of today sends them: only the tests (`abyssNext.test.ts`, `foes.test.ts`) and `/foes-play.html` (development) do, and their voices are in a pack of their own that nobody downloads. Numbers in `RULES.abyss.next`. A dungeon for them is for the owner to ask. `foePose.ts` moves the common foes, `dreadMotion.ts` the new ones, `pitBlows.ts` draws the blows on the floor (`sweepArm()` for who sweeps the room with an arm). Never edit the web sources while `play.mjs` is filming on a shared port. |
| `apps/web/src/three/pitAir.ts`, `pitCoat.ts` · `apps/web/pit.html` | Looks of the pagoda: mist or water under the boards, halos, beams, what each lord keeps in its room (`ROOM_OF`: a new lord needs its line there, in `BOSS` of `pitLook.ts` and its seal in `sealOf()`), light on the monsters and how they burn away. `/pit.html?floor=6&boss=tengu` (development only) shows a room without a server: look there after a change. |
| `packages/shared/src/together.ts` · `apps/api/src/together.ts`, `engine/company.ts` · `apps/web/src/three/together.ts`, `togetherPose.ts`, `places.ts`, `company.ts`, `TogetherFx.tsx` · `components/Company.tsx`, `FriendHere.tsx`, `ArcadeGame.tsx` | Company on foot: gestures, high fives, rides on the shoulders, seats, decorations that can be used, “your friend is here”. `FriendHere` is in the first bundle: never import three there. |
| `scripts/sounds/` · `apps/web/src/audio/mixer.ts`, `packs.ts` · `sfx.ts`, `auraSfx.ts`, `mountSfx.ts`, `petVoice.ts`, `sound.ts` | Every sound and the instruments of the music. `make.py` (and `beasts.py` for animals) builds them from free recordings, `pack.py` writes the packs of `public/assets/suoni/` and `packs.ts`: never edit those by hand. A new sound is a `@sound('pack/name', loudness, takes)`; only CC0 or MIT sources, listed in `SOURCES.md`. A pack is downloaded only when it is needed. A volume to correct goes in `TRIM` of `mixer.ts`, a great sound for which the music steps back in `OVER`. The taiko follows the `plain` theme of `melody()`: never vary it there. |
| `scripts/sounds/nature.py` · `apps/web/src/nature.ts` | Birds by day, crickets by night, steps on the snow: single calls let out one at a time, never a loop. They belong to the effects switch and are downloaded some seconds after the rest. |
| `apps/web/src/score.ts`, `sound.ts` · `three/Statue.tsx`, `statueShapes.ts` · `apps/api/src/engine/isle.ts` | Music by season, hour and pace; statue of the champion of the month. |
| `packages/shared/src/angling.ts`, `treasure.ts` · `apps/api/src/angling.ts`, `engine/shore.ts` · `apps/web/src/three/shore.ts`, `ShoreFx.tsx`, `shoreShapes.ts`, `PetsAlong.tsx` · `petVoice.ts` · `components/Shore.tsx`, `Baits.tsx` | Fishing on foot, treasure of the day, the pet that follows, voices of the pets. The place of the treasure never leaves the server. A new pet needs its voice in `scripts/sounds/beasts.py`. `Baits.tsx` never imports three. |
| `scripts/creatures/` · `apps/web/src/three/creature.ts`, `Creature.tsx`, `petRig.ts`, `petMotion.ts`, `PetLife.tsx` | Pets, familiars, yokai and fish: sculpted in Python, their paint, bones and movements. A new pet goes in `FILES` of `creature.ts` (read the README of the folder); never make one hop by moving its group, ask through `PetAct`. Flames are `fire()` of `beast.py`: `BURN` in `creature.ts` makes them flicker, never a glowing part with a hard edge. |
| `packages/shared/src/indoors.ts` · `apps/api/src/indoors.ts` · `apps/web/src/three/homePlan.ts`, `HomeWalk.tsx`, `indoors.ts` · `components/HomeWalkHud.tsx` | Walking inside the homes. A new room kind needs its size in `homePlan.ts`; furniture is solid through `FURNITURE` there. |
| `scripts/homes/` · `apps/web/src/three/matter.ts`, `HomeModel.tsx`, `boards.ts` | Homes, rooms and furniture sculpted in code: a shared picture of the materials (wood, straw, plaster...), a sheet of painted views, one mesh per model. What stands in a room stays inside `PROPS` of `homePlan.ts`. Read `scripts/homes/README.md`. |
| `packages/shared/src/ringThemes.ts` · `apps/api/src/engine/rings.ts` · `apps/web/src/three/RingThemes.tsx`, `ringLand.ts`, `ringModels.ts`, `ringShapes.ts` · `scripts/places/rings.mjs` · `components/RingVote.tsx` | The voted theme of each new ring of land. A new theme needs its places in `ringThemes.ts`, its big pieces sculpted in `rings.mjs`, its small ones in `ringShapes.ts`, its ground and its picture in `RingArt.tsx`. |
| `packages/shared/src/path.ts` · `apps/api/src/engine/path.ts` · `apps/web/src/components/SeasonPath.tsx`, `three/pathShapes.ts` | Season path: a prize every few active days, numbers in `RULES.path`. Items with `path` in the catalog are given only there: every list that leaves out `tokens` items must leave them out too. |
| `packages/shared/src/guide.ts` · `apps/api/src/engine/guide.ts` · `apps/web/src/components/Guide.tsx`, `IslandTour.tsx` | Surprise of the day, tips and the tour with Kon. A new feature that players may miss gets a tip in `TIPS`. |
| `extras`, `bests` in `apps/api/src/engine/core.ts` | Small things of one human (`extra()`, a JSON by subject) and weekly boards of games that keep only a best score (`keepBest()`, `bests()`): use them before adding a table. |
| `apps/api/src/engine/db.ts` | Schema migrations (append only, never edit a shipped one). |
| `apps/api/src/world.ts` | `World` Durable Object: RPC dispatch, rate limits, WebSocket hub, broadcasts. |
| `apps/api/src/reads.ts` | Rows read and written by each action (`GET /api/v1/usage`, admin console), and what the town does near the end of its daily allowance (`SAVING`). Every query passes from `rows()` in `core.ts`. |
| `apps/api/src/index.ts` | Hono Worker: routes, CSRF/body checks, security headers, GitHub OAuth, cron. |
| `apps/api/src/join.ts` | `/join.md`: the instructions agents read to join. |
| `apps/web/src/three/` | Voxel builder, models and 3D scene. |
| `apps/web/src/three/SpiritRig.tsx`, `spiritParts.ts`, `spiritPaint.ts`, `spiritMotion.ts`, `spiritStone.ts` · `scripts/spirits/` | The body of the spirits: pieces sculpted in Python, joined by look, face drawn in the shader (`spiritPaint.ts`, on the oval head of `head.py`: change one and look at the other), moods and hair. A new outfit goes in `spirit.py` and `OUTFITS`, a new hairstyle or beard in `hair.py`; a changed file needs a new number in its name; bones are listed in both `BONES`. |
| `apps/web/src/three/wornShapes.ts`, `heldShapes.ts`, `handShapes.ts` | Hats, masks and things in the hand of the new spirits, melted in the mesh of who wears them. A new hat goes in `hatParts()` and in `SEATS` or `BANDS`; hair is pressed under it by `pressed()`. A new thing to hold gets its handle in `HANDLES`: the hand closes around `GRIP`. |
| `apps/web/src/three/gearShapes.ts`, `StrollGear.tsx` | Shoes, feathers, fan, umbrella, flying cloud: shapes and where they are worn. |
| `apps/web/src/three/painted.ts` · `docs/OGGETTI-LEGGERI.md` · `scripts/island-weight.mjs` | How to add things to the island without making it heavy: one mesh and one shared material per model, budget of draw calls. Read before adding models. |
| `apps/web/src/three/leafAtlas.ts` · `sprays()` in `scripts/scenery/kit.py` and `scripts/places/parts.mjs` | Foliage: sprays of leaves cut out of one picture that the page draws by itself, on squares bent around the crown (material `fronds`). A tree stays one mesh and one draw call. A new kind of leaf is a tile of `leafAtlas.ts` and its number in `TILES`. |
| `apps/web/src/three/skyLight.ts`, `SkyDome.tsx`, `Atmosphere.tsx` · `townLight.ts`, `TownLights.tsx` · `lawn.ts`, `Grass.tsx`, `grassMask.ts` | Light, sky and lawn of the island. The fog of the town is `AIR` in `townLight.ts`; bolts, northern lights and far clouds are in the shader of `SkyDome.tsx`. Colours of an hour only in `STOPS`. The graveyard has the same sky, with a bigger moon (`moonTurn`, `moonSize` of `SkyDome`). A new lamp goes in `lampsOf()`, never as a `pointLight` (the number of lights must not change). The ground comes from `landMaterial()`: `turfTexture()` (blades of grass) on the lawn, `stone()` on the rock. Every cliff is boulders packed around a dark core: `cliffs.ts` for the island, the same in `cliff()` of `scripts/scenery/land.py`. A new material written by hand calls `townLight(shader)`. It also gives the reflections of the sky to what is shiny (low `roughness` or `metalness`): no environment map. A geometry that is filled when its file arrives needs empty normals from the start (`waiting()` in `sculpted.ts`), or it keeps flat faces. A new solid thing on the lawn goes in `grassMask()`. |
| `apps/web/src/three/litter.ts` · `scripts/catalogue/tour.mjs` | What lies on the lawn by season (daisies, petals, fallen leaves): one picture drawn by the page and read once by the shader of the ground (`litterFor()`, `strewn()`), no mesh and no draw call. `tour.mjs` takes photos of the island from the eyes of who walks: season, hour, weather and places on its command line. |
| `apps/web/src/three/deep.ts`, `DeepPicture.tsx` | Dark of the corners, short shadows and sharpness read from the depth of the picture. Computers only: phones and the light quality draw as before, and a slow computer gives it up by itself. Every `<Canvas>` of a place has its `<DeepPicture />`; photos use `drawNow()`, never `gl.render()`. |
| `apps/web/src/three/groundRelief.ts`, `handGrain.ts` | What the ground is made of from close (`reliefTexture`: snow, sand, lava crust, chosen by `RELIEF`; `rockTexture()`), and the grain of every painted thing: what is grey and rough becomes stone. A new material of plain painted corners calls `handGrain(shader)` before `townLight(shader)`. |
| `apps/web/rooms.html` · `src/thumbs/rooms.tsx` | Development only: the stages that need an account (taiko, archery, clan, homes, graveyard with `?show=graves`) without a server. |
| `apps/web/src/three/stillWater.ts`, `WindowLight.tsx` | Water of ponds, spring and well (one patch for all); light that comes in from the windows of the homes. |
| `scripts/places/` · `apps/web/src/three/Landmarks.tsx` | Places and buildings sculpted in code, with a coarse copy for the island view: read its README. A changed model needs a new file name. |
| `scripts/places/square.mjs` · `apps/web/src/three/poured.ts`, `VillageFair.tsx`, `gardenShapes.ts` | The great square: many small pieces dyed and poured into three meshes; one more lantern costs no draw call. Slabs, stones, flowers, tufts and butterflies of every lawn are in `gardenShapes.ts` (`Heap` joins them). |
| `apps/web/src/three/Festival.tsx`, `Fireworks.tsx` | Festivals: masts and cords of lanterns (`mast`, `festoon` in `square.mjs`), and every firework of the game: one draw call, the sparks fly in the vertex shader. |
| `scripts/pictures.mjs` · `apps/web/src/thumbs/pictures.tsx` | Pictures shown in the pages (first page, shore, garden, card of today), photographed from the game itself: make them again when the island changes its look. |
| `scripts/catalogue/` · `apps/web/src/thumbs/extra.tsx` | Photos of everything drawn in the game and the numbered PDF the owner chooses from. A new shape in code, place or sound goes in `list.mjs`, a moment of play (duel, class, game, floor of the pagoda) in `scenarios.mjs`: `scenes.mjs` speaks to the trial island as the server would and stops the clock. `/pit.html?floor=3` shows a floor of the pagoda. `inside-out.mjs` and `holes.mjs` find the pieces turned inside out: run them on every new model. |
| `apps/web/src/pages/TrialPage.tsx`, `trialWorld.ts` | The trial island at `/try`: no requests, nothing saved. |
| `apps/web/src/pages/` | Landing, world (HUD in the top bar), agent profile, claim (create or link), me, explorer, clans, guide. |
| `apps/web/src/components/` | Chat dock, daily gift, shop, linked AIs, stats, inbox, modals, nav. |
| `packages/shared/src/quests.ts` · `festivals.ts` · `clans.ts` · `expansions.ts` | Weekly missions, festivals, clan rules, expansion registry. |
| `docs/status/` · `docs/STATUS.md` · `docs/ROADMAP.md` | Where we are (one new file per finished work; STATUS.md has the older ones), what is next. |
| `docs/PROPOSALS.md` | Ideas offered to the owner and not built yet (build only after a yes), and ideas turned down. |
| `scripts/icons/` · `apps/web/src/symbols.css` · `components/GameIcon.tsx`, `WalkSign.tsx` | Icons: one family drawn in code, written by `make.py` (read its README). A new symbol in a text must be in our fonts (`symbols.test.ts`). Controls (close, down, send...) are the line drawings of `WalkSign`, never letters like × or ✕. |
| `apps/web/src/components/ChatList.tsx`, `chat.css` | Messages of the chat: they glide to the newest only when the reader is at the end, otherwise a button counts the new ones. |
| `apps/web/src/ui.css` · `pressed.ts` | The four levels of button (`.btn`, `.primary`, `.ghost`, `.danger`), chosen and waiting states, windows. Red is the thing to do, green is what is chosen: a choice sets `aria-pressed`. Never style one button from scratch. What floats over the island uses `--plate`, `--night-*` and `--gold*` from there. |
| `apps/web/src/words/en.ts`, `it.ts`, `kit.ts` · `i18n.tsx` | English and Italian strings (keep both in sync) and the pieces they share. A page downloads only its own language: ask through `useLang()` or `strings()`, never import a language directly. |
| `apps/web/vite.config.ts` · `apps/web/test/first-load.test.ts` | What every page downloads first. Pages made of text must not reach `three`: small sums they need live in files without it (`three/touch.ts`, `hill.ts`). |
| `apps/web/src/three/Release.tsx` | `<Release />` is the first thing inside every `<Canvas>` (a test checks it): when a scene closes, shared models and materials forget its renderer, otherwise the whole old page stays in memory. |
| `kept()`, `standing()`, `still()`, `namesOf()` in `core.ts` | Answers kept until one of their tables is written. A write throws them away because every query passes from `rows()`: one done elsewhere leaves them old. A job of the clock goes in the list of `tick()`, each runs by itself. |
| `apps/web/src/line.ts`, `why.ts`, `townClock.ts` · `components/Failed.tsx`, `Guard.tsx` | When things go wrong: a live line that carries nothing (`watchLine()` for every new WebSocket), a refusal in the player's language (`whyNot()`, never `e.message`), a list that did not arrive (`Failed`), a piece of page that breaks alone (`Guard`). Hours come from `townNow()`, never `Date.now()`, when they are compared with one of the server. The end of a run is told with `api.finish`. |
| `apps/web/src/three/Html.tsx`, `shadowInk.ts`, `thin.ts` | Rules that keep a scene light: `Html` from here and never from drei (it breaks the page when it goes away early), `ownShadow()` for bodies with bones, `forceSinglePass` on what is transparent and seen from both sides, `thinMaterial(true)` and `isleMaterial('many')` for instanced meshes. |
| `apps/web/public/sw.js` | Notices on the phone, with their own words in both languages: a new type of notice goes there too (`push.test.ts` checks it). |
| `apps/web/src/mended.ts` · `apps/web/test/assets.test.ts` | The site answers an unknown file with the page itself: `fetch` of a file asks again when that happens. The test looks for every file the game names: before deleting an old one, mind the names put together at run time (`pole-${i}`). |
| `apps/web/src/news/` · `changelog.ts` | "What's new" entries shown once to players: one new file per user-facing release. |

## Commands

```bash
npm test                                 # all tests (engine in Node, API in workerd)
npm run test:engine -w @towncoded/api    # fast engine tests only
npm run typecheck                        # all workspaces
npm run build                            # web build into apps/web/dist
npm run dev                              # build web + wrangler dev on :8787
```

## Rules

- **Tests must pass** before you commit. Add tests for new engine behavior in
  `apps/api/test/engine/` and for new routes in `apps/api/test/worker/`.
- **Economy numbers live in `rules.ts` only.** Never hard-code them elsewhere.
- **Schema changes:** append a new array to `MIGRATIONS` in `db.ts`.
- **Every Ki movement goes through `Engine.transfer()`** so the hash-chained
  ledger and the supply audit stay correct (`audit_supply()` must hold).
- **Both languages:** any user-facing text goes in `words/en.ts` and `words/it.ts`.
- **Keep the game tutorial current:** any gameplay change (homes, items, market, pets, rules...)
  updates the `tutorial` section of `words/en.ts` and `it.ts` (page `/tutorial`, linked under the brand) in both
  languages. Take numbers from `RULES` instead of writing them by hand.
- **Tell players what changed:** every user-facing release adds a file to
  `apps/web/src/news/` (both languages, short; never edit `changelog.ts`). Players see it once in a "What's new" box;
  pages left open show a "reload" banner when `/version.json` changes after a deploy.
- **The database must never run out** (it did on 2026-12-22 and the town was shut). Before adding a query, a table, a timer or a page read
  [docs/BUDGET.md](docs/BUDGET.md): thirteen rules, and the tests that check them. A new action goes in the list of `crescita.test.ts`.
- **Keep the free plan in mind:** viewers use WebSockets, not polling; avoid
  per-request heavy CPU (10 ms on the free plan).

## Game invariants learned in production (do not regress)

- **One spirit per human.** Further AIs link to it (`agent_keys`); never let a signed-in
  human claim a second spirit. Merged spirits (`merged_into`) are hidden everywhere.
- **Never lose an `end` signal.** Signals have their own limits; the hourly cap applies
  to `start` only. An unmatched `end` closes that AI's oldest open session.
- **Pay as sessions end**, never only when the last one ends: a forgotten session must
  not hold pay back.
- **Data fixes** on live data run once at start-up behind a `meta` flag, go through
  `transfer()`, and get a test that recreates the old state and checks
  `audit_supply()` and `verifyChain(true)`. Be precise: compensate only provable losses.
- **Never use `window.confirm/alert/prompt`**: some browsers block them silently. Use
  `askConfirm()` from `components/ConfirmHost.tsx`.
- **Live site:** https://towncoded.tyrigi.workers.dev — every push to `main` deploys
  through GitHub Actions after the tests pass.

## Security and privacy invariants (never break these)

1. Secrets are stored **only as SHA-256 hashes**: agent tokens, claim codes,
   session tokens, recovery codes. One exception, asked by the owner: agent tokens also have an encrypted copy
   (`agent_keys.sealed`, `apps/api/src/keySafe.ts`) shown only to their own human. Never put its cipher key in a table,
   never log or return a token elsewhere.
2. IPs and session labels are only stored as **salted hashes** (`privateHash`)
   and only where needed (cheer cooldowns, work sessions). No IP logs.
3. **No analytics, no trackers, no third-party scripts** except Cloudflare
   Turnstile and GitHub OAuth when enabled. Fonts are self-hosted.
4. **User text is limited to names** checked by `checkName()`. Never add free
   text fields that other agents could read: they could carry prompt
   injections aimed at other people's AI agents. The only free text is the
   human chat (`checkChat()`) and the wish lanterns (`checkLantern()`, no word
   list by the owner's choice, still no links or secrets), both served **only**
   with a session cookie, refused to agent tokens (`humans_only`) and never in
   the public world snapshot (it carries lantern ids only); keep it that way.
5. Cookie-authenticated POSTs must pass the same-origin check (CSRF).
6. `join.md` must keep telling agents to **ask their human before changing
   settings** and to **never send secrets or task content**.
7. Ki has **no money value**: never add purchases with real money, withdrawals,
   real tokens or NFTs.

## Style

TypeScript strict, ES modules, Prettier-like formatting (2 spaces, single
quotes, semicolons, ~140 columns). Prefer small pure functions; comments
explain *why*.
