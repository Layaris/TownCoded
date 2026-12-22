# Status — where we are

_Last update: 2026-12-22 (releases between 12/10 and 12/21 are listed in `apps/web/src/changelog.ts`)_

The [bug audit for Claude Code](CLAUDE-BUG-AUDIT.md) records 44 findings. All 44 are fixed on branch
`claude/towncoded-audit-fixes` (waiting for the owner's review, not merged): outcome, files and proof per point in
[CLAUDE-BUG-AUDIT-ESITI.md](CLAUDE-BUG-AUDIT-ESITI.md).

New entries are files in [status/](status/README.md), one per finished work. Here are the ones up to 2026-12-22, 13:20 UTC.

## Done

- **Spirits sculpted again** (2026-12-22, owner's request and yes after the pictures before and after). No migration, looks and items unchanged. (1) Sculpture: `scripts/spirits/spirit.py`
  (body, 8 hairstyles, 4 beards, 7 outfits, one skeleton) then `pack.mjs` → `towncoded-3d-v1/spiriti/*.glb` (each under 350 KB; a changed file needs a new name). (2) Page: `spiritParts.ts` joins the pieces of a look
  into one skinned mesh and fits hats, props, rank seal and embroidery; `spiritPaint.ts` is the one material and draws the whole face in the shader; `spiritMotion.ts` has knees, elbows,
  head, hair on springs, blinking and moods; `SpiritRig.tsx` holds it, with two lighter skins by distance. One draw call per spirit: a full island went from 808 to 576 (computer) and from 499 to 369
  (phone), with fewer triangles. (3) `spiritStone.ts` carves the statue. (4) `?spirits=old` shows the first ones (`OfudaRig.tsx`), to compare; the audit may remove them. Pictures: `scripts/spirits/shoot.mjs`
  (`act=hold` with `fight` and `held` stops any pose). Hands are always open, also in duels. Never tried on a real phone.
- **Light, sky, lawn and water of the island** (2026-12-22, owner's request: the landscape part of the general graphics). No migration, no new files to
  download: everything is drawn by code. (1) `three/skyLight.ts` has the light of every hour in `STOPS` (sun, sky, clouds, air); lights, sky, clouds, water and
  air read it from there. The canvas uses the Neutral tone mapping. (2) `SkyDome.tsx`: sky, moon and one draw call of clouds. (3) `townLight.ts` is added to the
  shared materials: lanterns and windows light the ground around them (a small picture seen from above, not real lights), shadows of the clouds, dark at the feet of
  things, rim of the sky. (4) `Grass.tsx`: instanced grass in the wind that bends under who walks; `grassMask.ts` says where it grows. (5) Rings without a
  theme take the lawn of the season. Draw calls as before (788 at noon, budget 1200; phone 486, budget 600), triangles within a few percent.
  Tests: `apps/web/test/skyLight.test.ts`. Never tried on a real phone.
  (6) A glow around the lights (bloom) was tried and left out: it hid which aura a spirit wears, and the owner wants fewer effects.
- **Walking gear redrawn** (2026-12-22, owner's request, AAA round). No migration. `three/gearShapes.ts` draws shoes, feathers, fan, umbrella (open and closed) and flying
  cloud in code, one mesh each with the shared paint (`gearShape(name)`, made once and kept); `StrollGear.tsx` only places them. `paintParts()` now honours a `color` in the
  vertices. The cloud is a smooth union of balls meshed with surface nets (about 0.15 s the first time somebody rides it). Shop pictures `-v2`. `thumbs.html` takes
  `&from=x,y,z&near=n` (camera) and `&worn=1` (on the spirit).
- **Duels: aura, shots, quicker pace** (2026-12-22, owner's request). No migration (next free: take it from main). (1) Rules in `combat.ts`, numbers in
  `RULES.fight` (`aura`, `bolt`, `blast`, `lunge`, `flowMs`, `backSpeed`, `pace`): moves `aura`/`relax` (energy fills while held, a blow puts it out),
  `bolt`, `gather`/`blast`. Shots live in `Combat.fly()`: they bend a little towards the other one (`bend()`, the same sum on the page), hit, are blocked,
  sent back by a perfect guard, slid past, jumped over (`top`), burst on each other and stop at trees and at homes really built (`wallsOf()`, plots from
  `homesOn()`). Only where `CombatDoors.ranged` is set: duels yes, king of the hill no. A quick blow from a little too far runs up (`rush`), a blow that lands frees
  the hands. Each fighter starts with `aura.start` energy. (2) Page: `three/AuraFx.tsx` (flame on a sheet that faces the camera, ball in the hands, shots, burst, run-up),
  `auraSfx.ts` (all synthesised; the hum lasts as long as the aura), poses in `fightPose.ts`, keys E/U and F/I, wheel button, RB and RT on the pad, two touch
  buttons. (3) `Sparring` uses all of it by level (`shoot`). Same strength for all. The key help is shown once more (`tc_fight_keys2`). Tuned with simulated
  duels only, never tried by two real people. Tests: `pvp.test.ts`, `allenamento.test.ts`.
- **Music that changes, champion of the month** (2026-12-22, owner's request, last group of "isola viva"). **Migration 72** (next free: 73): tables
  `isle_months` (points of the games by month) and `statues` (winner of each month with the look of that day). The light of the AIs at work (circles, sparks, extra speed,
  lamps in the great tree) was removed the same day: the owner found that it hid auras and clothes. Do not draw effects around spirits that they did not buy. (1) Music: `score.ts` writes the notes (pure), `sound.ts` plays them; `setMood()` from the world page, `setPace()` from the walk.
  Checked on spectrograms, never heard by a person. (2) Statue: `isleMonth()` in `engine/isle.ts` runs once a month in the tick, `StatueView` in the snapshot,
  `Statue.tsx` + `statueShapes.ts` + `useStone()` in `OfudaRig.tsx` (the spirit merged into one mesh of stone; cubes from far away). A month without games keeps the last
  champion. Before the first one (1 January 2027) the crown waits on a cushion. Its place is `STATUE` in `ground.ts` and a circle of `ISLAND_SOLIDS`. Never tried on a real phone.
- **Numbered catalogue of the graphics** (2026-12-22, owner's request). No migration, nothing changes in the game. `node scripts/catalogue/run.mjs <folder> <folder of the
  scenes> [--draft]` photographs every model, page and hour of the day and lays out a PDF with a number on each thing, plus `elenco.json` (number → name and source).
  (1) `list.mjs` is the list: items, homes, pets, familiars and mounts come from the catalog by themselves; new shapes drawn in code, places and sounds are added there by hand
  (`shoot.mjs` tells which GLB files nobody listed). (2) `shoot.mjs` uses `thumbs.html`, which now also shows `glb:`, `shape:`, `vox:`, `familiar:`... (`thumbs/extra.tsx`).
  (3) `pages.mjs` starts its own local game in a temporary folder. (4) Duels, games and effects are photos taken by hand (`scene:` in the list): `pdf.mjs` says which ones are older
  than the code they show.
- **Buttons, windows and titles** (2026-12-22, owner's request: the site part of the general graphics). No migration. (1) `apps/web/src/ui.css`, imported first in
  `styles.css`: the four levels of `.btn` (paper, `.primary` red lacquer, `.ghost` quiet, `.danger`), plus green for what is chosen
  (`aria-pressed`, `aria-selected`: always set it on a choice). Colors are variables, so a corner with its own paper changes `--face`, `--rim`,
  `--lip`, `--ink`, not the shape. 44 px with a finger. (2) `pressed.ts` puts `aria-busy` on any button that disables itself while its POST is open: pages do nothing.
  (3) Titles: `--display` is Zen Antique Soft (16 KB, one weight: never bold); `--shout` (Dela Gothic One) is only for K.O., clocks and blows in the games.
  (4) Round buttons of the walk: drawings and the ring of the wait in `components/WalkSign.tsx` (`WalkSign`, `WalkRest`), looks in `walk.css`; those of the duels keep their own.
- **Island column on a computer** (2026-12-22, owner's screenshot). No migration. `.side` scrolls whole (its second panel had its own scroll and squeezed the
  first one out of the page), 330px wide from 1280px on; under 420px of width the ring vote shows one theme per line (`ring-vote.css`). Checked at 1440, 1000 and
  390 px, light and dark.
- **Courses built by the players** (2026-12-22, owner's request). **Migration 71** (next free: 72): `courses` (one per player, on the island where they
  live) and `course_runs` (best time of each player; only the best trace is kept, for the ghost). (1) `packages/shared/src/courses.ts`: pieces, the packed text of a
  course (kinds and places only, no words), `validRun()`, used by page and server. Numbers in `RULES.courses`. (2) `apps/api/src/engine/courses.ts`:
  `act course` `list | get | save | finish | remove`, humans only. To publish, the builder sends a run that goes through the course; publishing again
  starts the times over. Tokens inside the daily cap. (3) Web: `three/courses.ts` (store, building, running), `CourseFx.tsx`, `components/Courses.tsx`
  (tab, building bar, clock, results). While coursing the platforms are a `SkyWorld` of their own (`live.course`), so `advance()` is the same as in the
  sky course, and shoes and slides count. The others see the runner without the platforms. Tried with two test players on computer and phone layout,
  never by real people. Tests: `percorsi.test.ts`, worker `api.test.ts`, `apps/web/test/courses.test.ts`.
- **Pets and familiars with bones** (2026-12-22, owner's report: they hopped on the spot like statues). No migration, no new files to download.
  (1) `apps/web/src/three/petRig.ts` recognises the pieces of the 21 animals (by name, by node, or by where they are) and gives each a bone: legs, head,
  eyes, ears, tail in two parts, wings. One skinned mesh and one shared material each, so the draw calls do not change. (2) `petMotion.ts` moves them: the speed is
  read from the scene, so whoever moves an animal says nothing; standing it chooses what to do. The scene can only ask through `PetAct` (`mood`, `air`, `look`,
  `eager`). (3) `PetLife.tsx` runs it, less often far away, never out of sight or with reduced motion. (4) `Familiar` in `Character.tsx` comes and goes around its
  spirit. The recorded `Idle` clips of the pets are no longer used (`ClipMotion.tsx` stays for the kite). Tests: `apps/web/test/pets.test.ts` (a new pet
  without bones fails there: add it to `BUILDS`). Never tried on a real phone.
- **The snow lion, sculpted again** (2026-12-22, owner's request: as close as possible to three pictures). No migration (next free: 71).
  `scripts/mounts/lion.py`: cards of fur with every hair drawn in the lock's own measures (`hairs()`), a mask with horns laid on the skin (`WIRES`, `PLATE`),
  wide bands of gold on the plates (`band()`), and the fur along the blanket as a mesh of its own, `fringe`, seen only with a saddle. `REAR` says how
  long the back is. Files keep their
  names, so `Mount.tsx` asks for them with `?v=3` (`REVISED`) and the thumbs end in `-v3`: **bump both when a published mount is made again**.
- **Practice against the Tengu Master** (2026-12-22, owner's request). **Migration 70** (next free: 71): table `practice` (one row per human: day
  and level of the last challenge, won or not, hardest level won). (1) `packages/shared/src/sparring.ts`: `Sparring`, the mind of the master: it hears the
  events of the duel and gives back steps like a page does, so `FightHall` treats it as any fighter (same strength, same rules). The levels
  (`RULES.fight.practice.levels`) change only reaction, rest, guard, dodge, answers and pace. (2) `POST act fight` step `practice` with `level`; one a
  day, spent only once the duel begins; giving up spends it. Prize: tokens outside the daily cap and duel experience, `lose` experience if lost. Out of the weekly
  ranking. (3) `three/Master.tsx`, `masterShapes.ts` (tengu and mat in code), `components/Practice.tsx`; the master has a handle `~tengu-…` (`isMaster()`), never a
  row in the database. Not on the trial island, which has no server. (4) Tests: `allenamento.test.ts`, worker `api.test.ts`. Levels tuned with
  simulated duels only (a player who mashes keys always beats Easy, a good one wins about one in four against Legend) and never tried by real people.
- **Firework bomb** (2026-12-22, owner's request). No migration. Kind `bomb` of `IsleGame` (`light()`, `burn()`), numbers in `RULES.isle.bomb`. The fuse never
  leaves the server: pages get `heat` 0 to 3. The shell is in `isleShapes.ts`, the firework is `Bloom` in `PlaygroundFx.tsx`. Lives by number of players are our
  choice. Tried with bots, never by real people. Tests: `isle.test.ts`. The grappling hook that came with it (PR #100) was removed the same day: the
  owner did not like it. It cost nothing, so nobody lost Ki or tokens.
- **Fishing on foot, hidden treasure, the pet that follows, voices of the pets** (2026-12-22, owner's request, second group of "isola viva").
  **Migration 69** (next free: 70): `owners.baits`, `owners.follow_pet`, `owners.treasure_day`, table `live_catches`. (1) Fishing: `packages/shared/src/angling.ts`
  (ten fish of its own, where to stand, words `{"f":"cast|pull|in"}` on the walking socket), `apps/api/src/angling.ts` (the lines in the water, in
  memory: the server decides bites, tugs and mistakes), `engine/shore.ts` (baits bought with Ki through `transfer('bait')`, catches, tokens inside the
  daily cap, the trophy `gyotaku_board` for the whole table; each catch also rolls `findRoll('live')`, the only way to the flying koi). Numbers in
  `RULES.angling`. (2) Treasure: `treasure.ts`, one place a day per island from a secret kept in `meta`, never sent to anybody: a dig (`{"dig":1}`, key B)
  answers only how warm it is. (3) `act isle` steps `baits`, `bait`, `pets`, `follow`. (4) Web: `three/shore.ts` (store), `ShoreFx.tsx` (rod, line, fish held up,
  holes, chest, bait stall), `shoreShapes.ts` (models in code), `PetsAlong.tsx`, `components/Shore.tsx`, `Baits.tsx` (no three: the shop uses it), camera in
  `WalkRig.tsx` (`openSide` picks a side with nothing in the way). (5) `petVoice.ts`: the voice of each of the twelve pets, made in the browser. Tests:
  `riva.test.ts`, worker `api.test.ts`. Reaction times come from a bot and were never tried by real people or on a real phone.
- **iPhone: full screen and notifications** (2026-12-22, owner's report). No migration. (1) Safe areas were counted twice on the island: the
  borders of `.world-page` keep its children clear of the notch, so absolute children never add `--sat`/`--sab`; only `position:fixed`
  parts do. On foot, in photos and sky games (`data-quiet`) the border is 0 and those screens use `env()` themselves. (2) The installed app opens
  59 px shorter than the screen (WebKit): `html` gets the full height in `styles.css` and the color of the page. Not provable off a real iPhone.
  (3) `apps/web/src/push.ts`: `healPush()` checks the subscription once a day and makes it again when the phone dropped it; `POST
  /session/push/test` sends a real ping. The cap of five devices drops the least recently confirmed. (4) `IslandDragon` shrinks away near the camera.
- **Mounts** (2026-12-22, owner's request). **Migration 68** (next free: 69): tables `mounts` (an egg while `egg` tasks are missing, hours grown,
  what it wears), `rides` (the runs in the saddle of the day) and `owners.tack` (what the forge made). (1) `packages/shared/src/mounts.ts` (kinds, stages, tack) and `RULES.mounts`; prices in the
  catalog (`slot: 'mount'`). The snow lion is sold all year (owner's choice, 2026-12-22). The koi has `found`: only the source `live` of `findRoll()` (`game.ts`) gives it, and the
  fishing on foot calls it. (2) `engine/mounts.ts` (`EngineMounts`): eggs hatch with the tasks, one at a time; the mount in use grows with the
  hours; `act stable` `view | make | wear`, humans only. (3) Web: `three/Mount.tsx`, `mountMotion.ts` (gaits, springs, flight: all in code, no clips),
  `mountedPose.ts`, `flight.ts` (dragon and koi), `Stable.tsx`, `components/StablePanel.tsx` (`/me#stable`), `mountSfx.ts` (a voice each). In a duel and in
  the games nobody rides; in the run in the saddle all go at `RULES.stroll.ridePace`. (4) A passenger is who sits on the shoulders of the rider
  (`Pillion` in `three/together.ts`); the clan banner is hidden meanwhile. (5) Models sculpted in Python: `scripts/mounts/README.md`; films with
  `film.mjs`. Never tried by real people: prices, hours and the ways each one moves are guesses. The voices were checked by their shape only, nobody has listened yet.
- **Rings of land with a character** (2026-12-22, owner's request). **Migration 67** (next free: 68): `islands.ring_themes` (JSON, `null` for
  rings born before: they keep their look) and `ring_votes` (one row per human, removed when the ring is born). Residents vote bamboo, snow,
  volcano or sea for the next ring with `act ringTheme`, the AI too; most votes win, a tie goes to who got there first, no votes: fixed by island
  and ring. `packages/shared/src/ringThemes.ts` (rules and places of every tree, pool and rock: pure, solids go through `solidsOf()`),
  `engine/rings.ts`, web `three/RingThemes.tsx`, `ringLand.ts` (painted ground), `ringShapes.ts` (models in code), `components/RingVote.tsx`,
  `RingArt.tsx`. Six draw calls per ring. `/?rings=2&ring=snow,volcano` previews rings on that screen only. Tests: `temi-anello.test.ts`, worker
  `api.test.ts`, `apps/web/test/rings.test.ts` (every home and seat can be reached on foot). Never tried on a real phone.
- **The path in the sky, mushrooms, winds, footprints** (2026-12-22, owner's request). **Migration 66** (next free: 67): table
  `climbs` (best time of the week per spirit and tokens already paid, kept `RULES.sky.keepWeeks` weeks). (1)
  `packages/shared/src/skyway.ts`: pure places from the island and the week: `springsOf`, `windsOf`, `climbCourse` (20 platforms, 4
  lanterns, a summit), `stepAt` (the clouds that swing are the same for everybody), `validClimb`. Numbers in `RULES.sky`.
  (2) `walkGround.ts` `advance(..., gear, sky?)`: floors held from above and crossed from below, springs, winds, roofs that bounce.
  **Without `sky` nothing changes**: the run, duels and games never pass it, so there everyone is on the same ground. Coming from the sky a
  solid stops you only below its `h`. (3) `three/sky.ts` (store: floors of this moment, the climb of this page, `underfoot()` for who is
  "in the air"), `SkyCourse.tsx`, `skyShapes.ts` (models in code), `components/SkyHud.tsx`. The course is drawn only while
  somebody walks on the page or a walker is up there. (4) `engine/climb.ts`, `act climb` (humans only) `view` and `finish`: medals
  pay island tokens once a week inside the daily cap (what does not fit is paid by the next climb of the week); the first bell
  ever gives `sky_bell` (`deed` in `catalog.ts`: never sold, traded or wished for). (5) `Prints.tsx`: everything a walk leaves behind in one
  draw call; `leavePrint(kind, x, y, z, yaw)` also has `fox`, `tiger` and `lion` paws, not used yet. Tests: `cielo.test.ts`, worker
  `api.test.ts`, `apps/web/test/sky.test.ts` (a bot climbs 60 weeks with plain shoes). Never tried yet by real people: medal times
  (`silverMs`, `goldMs`) are a guess from the bot, which takes 14 seconds.
- **Homes on foot** (2026-12-22, owner's request). No migration. E at a door leads inside: `packages/shared/src/indoors.ts` (word
  `{"h":"<handle>"|null}` on the walking socket, message `indoors`), `apps/api/src/indoors.ts` (the home is kept in the socket attachment only),
  web `three/homePlan.ts` (rooms side by side on a corridor, stairs, collisions: pure and tested), `three/HomeWalk.tsx` (scene and camera, own lazy
  chunk; the island is paused meanwhile), `three/indoors.ts` (who is where: `walkers` holds only the spirits in the same place as this page),
  `components/HomeWalkHud.tsx`. Gestures work inside, rides on the shoulders do not. A duel or a game takes the spirit out. Never tried on a real phone.
- **The island in company** (2026-12-22, owner's request, first group of "isola viva"). No migration. (1) `packages/shared/src/together.ts`:
  poses, short words on the walking socket (`{"p":"bow"}`, `{"u":[slot,spot]}`, `{"c":"ask","to":"…"}`), numbers in `RULES.together`.
  (2) Server: `apps/api/src/together.ts` (hall in memory: who is on whose shoulders, raised hands, who hears that a friend walks) and
  `engine/company.ts` (high five = greeting once a day, friends of an island, arcade record of the day in `meta`). Notice `friend_here`
  is **off by default**. (3) Web: `three/together.ts` (state), `togetherPose.ts` (joints), `places.ts` (seats and usable decorations as
  doors of the walk), `company.ts` (body held while seated or carried), `TogetherFx.tsx` (effects), `components/Company.tsx`
  (wheel on G, ride on T), `FriendHere.tsx` (in the first bundle: never import three there), `ArcadeGame.tsx`. A new usable
  decoration goes in `USABLES`, with a move in `TOUCH`, an effect in `TogetherFx` and a label in `company.use`. Tests:
  `compagnia.test.ts`, worker `api.test.ts`, `walk.test.ts`. Never tried yet by two real people.

- **My spirits in five entries** (2026-12-22, the owner's choice). No migration. `/me` is a small header plus `SectionTabs`
  (`spirit`, `home`, `shop`, `today`, `ai`) and only the open section. The section is the hash (`useHash` in `router.ts`), so Back works:
  `PLACES` in `MePage.tsx` maps every hash, the old `#plot #inside #forge #play #shop` included; a new panel gets a line there.
  Sections mount when opened; Today, Spirit and AI stay mounted afterwards (typed text, a new key shown once, fewer requests). The live lines use only
  what the page already loads (`onData` of `DailyMissions`, `onReady` of `StarterPanel`): no requests of their own. Style in
  `pages/me.css`. At 720 px and below the entries are a bottom bar with the chat as sixth button.
- **Trial without signing up** (2026-12-22, idea 19 approved by the owner). `/try` and `/prova` (`pages/TrialPage.tsx`, world made in
  `pages/trialWorld.ts`): the real `WorldScene` and `WalkHud` on an island built in the page. **It makes no request to the Worker and saves
  nothing**: keep it so (free plan). `WalkHud` takes `demo` (guide card, corner buttons, run timed in the page); with it there is no socket,
  no games, no duels. A field added to `WorldSnapshot`, `AgentView` or `PlotView` needs its value in `trialWorld.ts` too (typecheck says so).
- **Lighter island, second part, and ten defects** (2026-12-22, owner's request). (1) `FarDetail.tsx`: heavy meshes get a coarser copy, used
  only where the lost relief is under about a pixel; about half of the triangles go. (2) `FramePace.tsx`: the island Canvas is
  `frameloop="never"` and `FramePace` draws; full pace while someone moves it, at rest 60 frames a second, 30 on phones; shadows 30 times a
  second, 20 on phones. "High" quality never slows down. (3) `GraphicAppear.tsx`: models grow from the ground when they arrive, no voxel
  drafts unless a model is broken or slower than 5 seconds. (4) `Ascension.tsx`: crystal clusters and a soft light instead of flat
  octahedra and a disc. (5) Graveyard: moonlit lawn, gate, trees; tomb caps were black because `shade()` takes a multiplier. The same
  slip is still in the familiars' models (`shade(color, -.35)`), left to the characters' redesign. (6) Pages: profile column no longer
  stretched, chat in the top bar off the island, games in two columns, clans and tutorial without API paths, market header translated,
  tips above the "Walk" button on phones.

- **Controller, small map, trying on** (2026-12-22, ideas 15-17 approved by the owner). No migration, web only. (1) `components/gamepad.ts`
  (`usePad`): the sticks write in `Steering`, each button sends the key it stands for (`FREE`, `HANDS`), so a new walking key only
  needs a line there and one in `walk.pad`. The cross lights the buttons on screen, A presses. `html[data-pad]` hides the thumb
  buttons until a finger, the mouse or a key is used. (2) `components/MiniMap.tsx`: canvas drawn 15 times a second from `walkers`,
  `doorsOf`, the plots; no requests. Up is where the view looks. It tells nothing during hide and seek and is hidden in duels. Features that
  want to be on it add to `mapMarks` (`three/mapMarks.ts`) and take themselves off. (3) `three/FittingDrive.tsx`: the shop preview
  walks and jumps with the real `advance()` and `strollGear()`; `Character` takes `drive`. Tests: `walk.test.ts`.
- **Lighter island, first part** (2026-12-22, owner's request). Same picture, compared pixel by pixel at noon, dusk, night and with snow.
  `three/painted.ts` moves color, roughness, metalness and glow of the plain materials into the vertices, so a model is one mesh with
  one shared material (a townhouse had 70). Full island, one frame: 3,654 → 871 draw calls on a computer, 1,755 → 507 on a phone.
  **Read [OGGETTI-LEGGERI.md](OGGETTI-LEGGERI.md) before adding anything to the island**; `scripts/island-weight.mjs` measures it.

- **Rain falls again** (2026-12-22, owner's report). React Three Fiber copies the `uniforms` prop of a `shaderMaterial` into the
  material, so changing the object given in JSX never reaches the screen: animate `material.uniforms.x.value` through a ref
  (`DioramaRain.tsx`). With "reduce motion" rain, snow and petals fall slowly instead of hanging in the air.

- **Season path** (2026-12-22, the owner's yes: a prize every so many active days, only by playing). One migration, **65**
  (next free: 66): `path_days` (days with a daily mission done; `daily_missions` keeps three days only) filled from what is left
  and from the ledger, and `path_steps` (steps collected, one bit each). (1) `RULES.path`: twelve steps, one every 5 active days
  of 91; 180 Ki, 80 tokens (outside the cap of the day), 3 capsules, 3 items of the season. An active day has work of the AI
  (`daily`) or a mission done; it is counted when read, once per human. (2) `engine/path.ts` (`EnginePath`, between `EngineGame`
  and `EngineGuide`): `act path` (humans only), and `pathClose`, which after the end of a season gives what was ready and not
  collected, a few humans at each tick, with a notice. A full storage never loses an item. (3) Items: `path: 'sakura'` in
  `catalog.ts`, twelve in all, back every year; who has one already gets `RULES.path.again` tokens. Models in
  `three/pathShapes.ts`, pictures from `node scripts/shop-thumbs.mjs path_sakura_hat ...`. (4) `SeasonPath.tsx`: card in `Today` and
  in "To do", data inside `/session/activities`, tip `path`. Tests: `percorso.test.ts`, worker `api.test.ts`.
- **Fighting styles and new sounds** (2026-12-22, the owner's choice among PROPOSALS.md). **Migration 64** (next free: 65):
  `fight_xp` and `fight_style` on `owners`, filled from the duels already kept in `fights`. (1) `packages/shared/src/styles.ts`: five
  styles (`fists`, `bokken`, `fan`, `spear`, `beads`), one per level; experience and levels in `RULES.fight.growth`. **Looks and
  sounds only: times, reach and damage are the same for all** (owner's rule), so `combat.ts` just carries the style along.
  (2) Experience only for the counted duels (three a day per pair); none for who leaves. `act fight` step `style` wears an unlocked
  one; the chat socket tells both sides `fight_xp`. (3) Web: `Weapons.tsx` (models in code), `stylePose.ts` (how each style does
  the moves), `StyleFx.tsx` (trails), `FightStyles.tsx` (picker in the Duel panel, experience on the end card). The
  weapon is in hand only during a duel or king of the hill. (4) `sfx.ts`: `specialSound` has nine voices, one per
  aura, and `weaponSound` one per weapon. A new aura needs a voice, a new style needs all of (3) and (4). Tests:
  `pvp.test.ts`, `isle.test.ts`, worker `api.test.ts`. Never tried yet by two real people.
- **Games on the island, tokens, crown** (2026-12-22, owner's request, first group of the island novelties). **Migration 63**
  (next free: 64): tokens on `owners` (not Ki, never through the ledger), table `isle_scores` (points of the week, kept
  `RULES.isle.keepWeeks` weeks). (1) `packages/shared/src/playground.ts`: `IsleGame`, a pure state machine like `Fight`, for
  tag, hide and seek, king of the hill and the ghost; two players are enough. The blows of the hill and of the duels are
  the same code, `combat.ts` (`Combat`). (2) `apps/api/src/playground.ts`: one game per island in memory, invitations over the chat
  socket, the timer runs only while a game is on. The server decides touches, hits and finds from the positions on
  `/walk/live`; pages send `{"g":"grab"}`, `{"g":"shape"}`, `{"t":angle}` there. (3) `engine/isle.ts`: tokens with a daily cap, shop,
  weekly board, crown (`champion` on the agent), secret times of ghost and game night drawn each day inside town
  hours (`RULES.isle.night`, `.ghosts`), push notice `game_night` that players turn on themselves. (4) `act isle` (humans only): `view`,
  `start`, `join`, `begin`, `buy`... (5) Web: `three/playground.ts` (store), `PlaygroundFx.tsx`, `isleShapes.ts` (hill, ghost, oni mask, crown,
  hats, trophies, all in code), `IsleHud.tsx`, `IsleCall.tsx` (first bundle: must never import three). Throws follow the season: snow,
  petals, maple leaves, water balloons. Items with `tokens` in `catalog.ts` cannot be bought with Ki, traded or gifted.
  Also fixed: mouse clicks did nothing in duels (`fightClick`), names covered tall hats. Tests: `isle.test.ts`, worker `api.test.ts`.

- **Kon in the bar, stops that must be done, honest island order** (2026-12-22, owner's reports). No migration. (1) Closing
  a tip card sends it into `.hud-kon`; a tap calls the card back (`TipCard` `call`). The tour goes on from the same stop
  (`tc_tour_<handle>` in localStorage). (2) No more skipping: a stop passes when the server says `ready`; `blocked` (no Ki for
  a seed, fish resting, frozen) or an error lets the player go on, and the stop stays for later. `TourLesson` explains inside
  the garden and fishing window, which from a place on foot shows only that part (`data-only`). (3) An empty garden was never
  drawn: `WalkRig` draws the player's own bed; `garden` is a door, and a tap on a place (`Steering.tap`) works like its button.
  (4) `surpriseNow` in `/session/guide`: whether this spirit can use the surprise now and, if not, why; the order panel says
  who makes each missing piece and when others can cover it. Order rules and prizes unchanged. Tests: `guida.test.ts`.
  The walk camera stays in front of the great tree's leaves (`clearCrown`), turns once to the place the fox leads to, and the
  fox waits aside of the bed (`lead.wait`).

- **Duels between players (PVP), first version** (2026-12-22, owner's request). **Migration 62** (next free: 63): table
  `fights`, one row per won duel, kept `RULES.fight.keepWeeks` weeks. (1) `packages/shared/src/fight.ts`: the `Fight` state
  machine (3 rounds of 60 s, first to 2), pure and fed with a clock; every number is in `RULES.fight`. Falling off, or a
  second in the void, loses the round at once. (2) `apps/api/src/fights.ts`: `FightHall` keeps challenges and duels in
  memory; only wins go to SQLite. The server decides every hit from the positions it hears on `/walk/live`; pages send
  `{"f":"fast"}` and the like on that same socket. A 50 ms timer runs only while somebody fights or is challenged.
  (3) `act fight` (humans only): `view`, `ask`, `yes`, `no`; the challenge reaches the chat socket of the other player.
  (4) Web: `three/fights.ts` (store, own moves shown at once, slow motion clock), `FightFx.tsx`, `SpecialFx.tsx` (nine
  specials, one per aura, looks only), `fightPose.ts`, duel and spectator cameras in `WalkRig.tsx`, `FightHud.tsx`,
  `FightCall.tsx`. No list of keys on screen during a duel (owner's rule): shown before the first one, then behind "?".
  (5) `ground.ts`: the shape of the island is now shared, so the server knows where the edge is. (6) Everyone is equal in
  a duel; no Ki at stake; three counted duels a day per pair. Weight on the free plan: about 24 small messages a second,
  so 0.2% of a day's requests for the longest duel (see BUDGET.md). **Not built:** bets, tournaments, teams. Tests: `pvp.test.ts`, worker `api.test.ts`, web `walk.test.ts`.
- **Clear view while walking** (2026-12-22, owner's request: "do not always show which keys to use"). The keys are a small
  card (`.walk-sheet`) shown by itself only on the first walk, then with "?" or H, closed after 8 s or at the first step. Mouse
  only: no slide, crouch and cloud buttons, chat transparent until hover or focus. Touch: buttons see-through, names only with
  the help. Keep new walking features (PVP) to this: nothing permanent that explains keys; add them to `walk.keys`.

- **Easier to understand: tips, surprise of the day, Kon, new bars** (2026-12-22, owner's request). **Migration 61** (next
  free: 62): `owners.guide` (JSON: tips seen, tour steps). `EngineGuide` (`engine/guide.ts`) sits between `EngineGame` and
  `Engine`. (1) `surpriseOf(day)`: seven little-used activities in turn, `RULES.surpriseTimes`; `surprise(what)` in `core.ts`
  gives the factor, `/me` shows it to agents. (2) `GET /session/guide` returns at most one tip from `TIPS`, computed from
  what the owner has and never did; limits in `RULES.guide`; off in the notification settings. (3) `act guide`
  (humans only) `reached` / `collect`: each tour step is paid once, after the server has seen the activity done today
  (`moves` and `home` are reported by the page). (4) `emote`, `visit`, `omikuji` now work from the site. (5) Island bars:
  labelled buttons, one ☰ menu with settings, one status line, small island bar. (6) Walking: camera from 14 tiles
  (`VIEW`), wheel and pinch zoom, stick under the thumb, labels on touch buttons, chat as a button on touch.
  Links `/world/N#fish|garden|omikuji|order|wishlist|coast|greet|walk|tour` and `/me#shop|plot|forge|play|inside` open a
  place. Tests: `guida.test.ts`, worker `api.test.ts`, web `walk.test.ts`.

- **Credit weights follow today's price list** (2026-12-22, owner's request). Checked on the official pricing page: Opus 1
  (reference), Sonnet 0.5, Haiku 0.025, Fable 2, and cache reads per family (`RULES.credits.cacheReadWeights`). The hook
  already reads Opus 5.6, Sonnet 5.6, Haiku 5.5 and Fable 5.2 (it matches the family name), so nobody updates it. A model
  family the hook does not know earns no credits, only time. No migration; the credit cap per minute stays as measured.

- **Fan, umbrella, flying cloud** (2026-12-22, chosen by the owner). **Migration 60** (next free: 61): `agents.gadget`,
  `agents.mount`, two more wearable slots (`mount` is ready for the coming mounts). `fan_tengu`: second jump
  (`gear.air`); `umbrella_paper`: glide while the jump key is held (`gear.glide`); `cloud_nimbus`: `found`, rarer than the
  feather (`findChance` is now per item, `findRoll()`), called with F or ☁, hovers `HOVER` above the ground and flies up to
  `cloudReach` tiles past the shore; it also picks up a falling spirit. None of them in the lantern run. The fifth number of
  a walking step is `STROLL_MOVE` (crouch, slide, cloud, glide, flap). Models in code in `three/StrollGear.tsx`.
  Tests: `scarpe.test.ts`, `stroll.test.ts`, web `walk.test.ts`.

- **Walking keys** (2026-12-22, owner's report). A key release lost to a menu, a shortcut, Cmd, a right click or the chat left
  the spirit walking: `WalkHud` now drops every held key in those cases. C has a button on desktop too. Ctrl crouches only
  in full screen on Chromium (`ctrlFree()`): in a window the browser keeps Ctrl+W for itself and closes the tab.

- **Storage that never blocks** (2026-12-22, from a player's proposals; the owner left the choice to us). **Migration 59**
  (next free: 60): `owners.storage_steps`, `owners.fragments`. (1) Prize box: no table, just `RULES.prizeBox` (6) items
  allowed over the cap for capsules and expeditions (`storageFull(owner, extra)`); nothing expires; shop, market, gifts
  and crafting keep the plain cap. (2) `recycle` turns a spare, stored copy of a common/rare/epic capsule item (pets too)
  into a fragment of its rarity; `forge` with `fragments: true` takes `RULES.recycle.perCopy` (2) per missing copy, plain
  tier only, one real copy at least. No Ki created. (3) `storage` buys 4 places, 500 Ki growing ×1.5, 8 times
  (`RULES.storageExtra`, burned). (4) `storageRoom()` is in `/me` (`plot.storage`) and the trade view (`room`); the shop
  says `owned` for decorations and pets; `GET /forge` has `shown` (copies on display it would melt) and the page warns;
  join.md lists what only humans can do. Tests: `magazzino.test.ts`. Other proposals of that document: not approved yet.

- **Nobody blocks a build in two** (2026-12-22, owner's request; numbers left to us, "make it balanced"). **Migration 58**
  (next free: 59): `workshop_commissions.opened_at`. (1) Twin lantern: `open` joins the oldest fitting offer of the island
  by itself (two open offers used to wait for each other for ever); an offer nobody accepts is finished by the tick after
  `RULES.commissionSoloHours` (24), notices `lantern_pair` / `lantern_solo`. (2) Island order: in the last
  `RULES.orderHelpDays` (3) days of the week `deliver` takes `with`, another material of the spirit, that covers missing
  pieces at `RULES.orderHelpPieces` (2) for 1, paid as one piece; `order.helpFrom` says from when. Tests: `bottega.test.ts`.

- **Shoes and feathers for walking, shop fixes, ranks explained** (2026-12-22, owner's requests). **Migration 57** (next
  free: 58): `agents.shoes`, `agents.charm`, two more wearable slots. Shop tab "Walking": `waraji_wind`, `geta_thunder`
  (speed), `charm_crane` (jump); `charm_tengu` is `found: true`: never sold (`found_only`), hidden until owned, rolled by
  `featherRoll()` next to the omamori (work, fishing, garden), once per spirit. Effects and odds in `RULES.stroll.gear` and
  `findChance`; `strollGear()` turns them into factors, used by `WalkRig` only outside a lantern run (coordinator's choice,
  the owner may change it). Drawn in code in `three/StrollGear.tsx`. Shop: "Bought!" now covers the item picture for 5 s
  instead of stretching the row, prices take the button's colour, actions line up at the bottom, messages follow the
  scroll. `RankNeed` explains a needed rank on hover, focus or tap, with what is still missing: use it wherever a rank is
  asked. C (or the ⤓ button; Ctrl+W would close the tab) crouches: `RULES.stroll.crouch` of the speed, silent steps, `advance()` keeps a crouched
  spirit on land; Shift (») slides: `RULES.stroll.slide`, `startSlide()`, cooldown kept by
  the page, not in a run; made with the coming PVP in mind (there the server must check the cooldown). The walk socket adds a
  fifth number: 1 crouched, 2 sliding. Tests: `scarpe.test.ts`, `stroll.test.ts`, web `walk.test.ts`.

- **Chat while walking** (2026-12-22, owner's request). `ChatDock` takes `walking`: a small chat stays over the island
  (bottom left, top left on touch), Enter focuses it, Enter sends and gives the keys back to the spirit, Esc leaves it.
  Every new chat message also floats 5-12 s over its author (`three/speech.ts`, `SpeechBubble` in `Character.tsx`), on any
  island view, walking or not. Bubbles are filled by the chat socket each signed-in human already has: no new messages,
  no server change, nothing for signed-out viewers or agents (chat stays humans only). Blocked, deleted and reported
  messages lose their bubble. Steps, jumps and landings are WebAudio (`footfall()` in `sfx.ts`), driven by the legs in
  `Character.tsx`, quieter for spirits further away. Fixed: `.walk` in `walk.css` also hit `.interior-stage.walk`, so after
  a walk the home view left its window; the HUD root is now `.walk-hud`. The owner wants to be asked before we build ideas of our own.

- **Walk on the island and the lantern run** (2026-12-22, branch `claude/project-thread-od514k`; the owner refused eight
  other ideas and then gave free hand). **Migration 56** (next free: 57): table `laps`. (1) A signed-in human presses
  "Cammina" on their own island and steers their spirit: WASD/arrows or a thumb stick, jump, drag to look, third-person
  camera. Homes, stalls, public works, trees are solid; the shore is a real edge (a fall brings the spirit back).
  Standing at a home, the shrine/arcade or the waterfall offers to open the profile, the games or the fishing. (2) The
  page sends its position over the WebSocket `/api/v1/walk/live` (session cookie only, one per human, at most
  `RULES.stroll.stepsPerSecond`); `World.walked` forwards it to the viewers of that island as `{type:"walk"}`. Positions
  are never stored; the spirit goes back to its routine when the socket closes. (3) Lantern run: ten gates (pink ones need
  a jump), a new course every Rome day from `lapCourse(day, island)`, same function in page and server. Action `lap`
  checks the trace (`validLap`: time, speed, gates in order). Best times and three ghosts per island and day, a lantern
  next to the name of the fastest, feed `lap_record` when it changes hands. **No Ki, no prizes.** Code:
  `shared/stroll.ts`, `engine/stroll.ts`, web `three/walkGround.ts` (pure physics and solids), `three/WalkRig.tsx`,
  `three/walkers.ts`, `components/WalkHud.tsx`. Tests: `stroll.test.ts`, worker "walking spirit", web `walk.test.ts`
  (walks 120 daily courses on the most crowded island). When something solid is added to the island, add it to
  `solidsOf()` and keep `SOLIDS` in `stroll.ts` clear of it. Not covered: a determined cheater can forge a plausible trace.

- **Energy auras, useful limited editions and rooms, rooms built with tasks, the attack, game popups** (owner's
  requests, 2026-12-08, branch `claude/project-thread-5yuxwh`). **Migration 50** (next free: 51): `home_parts.done/need`
  and table `attacks`. (1) Auras and trails have a 3D preview in the shop (`ShopPreview` → `AvatarStage` with
  `aura`/`trail`; previews now animate, only reduced motion keeps them still). `three/EnergyAura.tsx`: camera-facing
  flame tongues in a ring (fading in front of the spirit), halo, rising sparks, lightning lines for thunder/sovereign;
  `aura_golden` and `aura_thunder` now use it, plus three new auras `aura_crimson` (2,500 Ki, lv 5), `aura_azure`
  (6,000, lv 7), `aura_sovereign` (12,000, lv 9). Original designs, no names from any series. Shop thumbnails redone
  (`-v2` for golden/thunder). (2) `RULES.perks` + `sumPerks()` (capped by `perkCaps`): each limited edition (while the
  human owns a copy) and each built room gives fishCasts, gardenSeeds, gardenSpeed (applied at planting),
  workshopSpeed, expeditionMinutes or luck (omamori). Engine `perksOf(owner)`, used in `fishPerDay`, `gardenPerDay`,
  planting, `produce`, `expedition`, `amuletRoll`. The onsen's old fixed 30 min is now its perk. (3) Floors and rooms
  are construction sites: `RULES.homePartTasks` tasks (5-60), one at a time (`site_busy`), advanced by
  `advancePartBuild` on every finished task; rooms bought before stay built (`need` defaults to 0). Notice
  `home_part_built`, feed `home_part_site`/`home_part`. (4) Attack (`/session/act` action `attack`, humans only,
  `RULES.games.attack`): aimed 500 Ki, 1.5% to take 5,000 (or all); random 300 Ki, 2.1% to take up to 1,000 from a
  random player with Ki; each 2 a Rome week; cost goes through `countStake` (locks, daily cap), house cut to the island,
  the rest to `pot:lottery`; targets must be past the game locks; notice `attacked` to the target, feed `attack_hit`.
  Section on the games page with the rules. (5) `gameAlerts().lottery`: `GameAlerts` shows a lottery invitation once a
  Rome day (waits for other dialogs to close), and on the island page (`<GameAlerts island />`) blackjack invitations,
  open tables and challenges float around the screen (`.float-invite`) until closed (closed keys in localStorage).
  Tests: `stanze-attacco.test.ts`; `spendere.test.ts` finishes sites by hand.

- **20-minute bug hunt after PR #49** (2026-12-08): every public page loads with no console errors in both themes
  (Playwright against `wrangler dev`); new `gioco-casuale.test.ts` plays 600 random moves (blackjack, challenges,
  shrine games, shop, garden, fishing, boosts, home parts, clock jumps) with three seeds and checks only GameErrors are
  thrown, no balance goes negative, `audit_supply()` and `verifyChain(true)` hold and no table keeps a stake. One real
  bug: the CSP blocked `blob:` in `connect-src`, so GLTFLoader could not load embedded textures on the spirit profile
  page (`/a/<handle>`); `_headers` now allows `connect-src 'self' wss: blob:`. The AI bet-cap menu on the games page gains a 500 step (the cap is now 1,000). No migration (migration 50 was taken by the auras/attack release).

- **Audit of the spend-Ki releases** (PR 42-48, 2026-12-08, branch `claude/project-thread-h0x7ed`). No migration (next
  free: 49). Fixed: `bj_tables` and `boosts` had no cleanup (hourly cleanup now drops finished tables after 30 days like
  `bets`, boost days after 7 like `game_daily`); blackjack table ids came from `MAX(id)+1` and now use `nextId`, so a
  pruned id is never given again; `checkBoostPrice` let a non-number price through (`NaN < price` is false); a crafted
  twin lantern that lands on a plot spot marks the island dirty; the `games` socket word goes out only when the list of
  tables open to anyone changes (not on every hit or stand); the storage counter in `PlotPanel` shows the real room
  (`storageSlots` + free plot spots, one pool on the server); `GamesPage` reloaded on a `locked` code that never exists
  (`games_locked`); boost and blackjack errors have English and Italian texts, and `ActivitiesPanel` uses them. Cleanup:
  unused blackjack card helpers (cards are SVGs in `/assets/carte`), dead `sqlite_master` check in `refreshPrestige`,
  unused imports and variables (`tsc --noUnusedLocals --noUnusedParameters` is clean in every workspace). The worker
  test now checks every `HUMAN_ACTIONS` entry is refused to agent tokens. Tests in `audit-dicembre.test.ts`.
  The owner then decided the three balance points (2026-12-08), built in the same PR with **migration 49** (next
  free: 50): (1) blackjack invitations last `bjHours` = 72 h; the dealer still gets the whole stake back, and an
  invited player who declines or lets it expire pays `bjSnubFee` (10%, rounded up, at most their balance),
  `bjSnubDealerShare` (half) to the dealer and the rest to their own island treasury (`bjRefund`, ledger kind
  `bj_snub`, notices `bj_closed.fee` and `bj_snub`); open tables with no invite cost nobody anything. (2) Migration 49
  `inventory.made_with`: a twin lantern remembers the workshop whose piece made it, and `dismantle` gives that piece
  back (older lanterns: the commission's trade). (3) The hourly cleanup deletes finished `duels` after 30 days.
  Same day, also asked by the owner: `RULES.games.dailyCap` and `aiCapMax` 500 → 1,000; one-time `bjLongerInvites`
  (meta `bj_72h_v1`) gives tables already running the 72 h deadline (no Ki moves; the fee applies to them as they
  close, since it is charged in `bjRefund`). Against invitation spam: an unanswered invitation costs the fee only the
  first `bjSnubUnansweredMax` (3) times per dealer, counted since the invited player last accepted one of that
  dealer's invitations (owner, 2026-12-08); a decline always pays. Dark theme: the island page menu
  (`island-graphics.css`, `.diorama-look .topnav.with-hud .nav-menu a`) beat the dark rules and stayed dark on dark;
  `theme-dark.css` now has matching rules for it.

- **Daily Ki cap 900 → 2,000** (owner's request, 2026-12-05): only `RULES.dailyHardCap` changed; the curve
  (`dailyFullKi` 150, `dailyCurveFactor` 1.5) is the same. Every use reads the constant (`dailyCurve`, `dailyEarn` for
  time and credits, admin `suspicious`, join.md, tutorial). Past days are not recomputed. A day already stopped at 900
  goes on from 900: `dailyEarn` turns the Ki earned back into points (`dailyPoints`), so work done while capped is not
  paid. No migration (next free: 49). Tests in `engine.test.ts` (curve) and `crediti.test.ts` unchanged.

- **Storage full in the shop** (owner's report, 2026-12-04): the cap was `decorSpots * 3` = 24 items counting
  everything, also items inside the home (rooms bought with Ki) and on the flying islet, and twin workshop lanterns
  (`paired_lantern`: not tradable, craftable without limit, crafted with no storage check) could fill it for good. Now
  `RULES.storageSlots` (16) + `decorSpots` is one pool for plot spots and storage; items `inside` the home or on islet
  spots do not count (`Engine.storageFull()`, used by every check). Crafting checks the storage; new commission step
  `dismantle` deletes one lantern and gives the workshop piece back (button in `WorkshopPanel`). The clan merchant now
  checks storage too. Plot panel shows "Inside the home" apart, and the storage counter counts only stored items.
  No migration (next free: 49). Tests in `magazzino.test.ts`.

- **Blackjack close and daily cap** (owner's request, 2026-12-02): `bjCancel` no longer refunds. The dealer has already
  seen their cards, so a refund let them close every busted or weak table and keep only the good ones; now closing
  costs the stake (`bj_forfeit` to the dealer's island treasury, counted as a lost bet). Unanswered or declined tables
  still give the stake back. `RULES.games.dailyCap` and `aiCapMax` raised from 300 to 500. No migration (next free: 49).
  Tests in `spendere.test.ts`; UI asks for confirmation before closing (`bjCancelConfirm`).

- **Bets-against-me switch** (2026-12-01): `NOTICE_PREFS` gains `game_invites` (default on). `notifyGame` sends `duel` and
  `bj_invite` under it, the other game notices under `games`. No migration (prefs are JSON).

- **Things to spend Ki on** (owner's request, 2026-12-01; design and numbers in [SPENDERE-KI.md](SPENDERE-KI.md)):
  blackjack between players (`bj_tables`, humans only, action `bj`), monthly limited editions (`Item.drop`, 12/6/3
  copies, then only the market), a bigger home (`HOME_FLOORS`, `HOME_ROOMS`, `home_parts`, action `home`, extra
  interior slots from 100, aquarium and onsen perks), boosts for garden, expeditions and fishing (`boosts`, action
  `boost`, all Ki burnt), auras and trails (wearable slots `aura`/`trail`, placeholder particles in
  `three/AuraTrail.tsx`). Migration 48. Tests in `spendere.test.ts`. Graphics listed in MODELLI-DA-FARE.md.
  Open blackjack tables show in the floating 🃏 button on every page (`gameAlerts().bjOpen`, socket message `games`).
  Next free migration: 49. Next: add the limited drops for months after 2027-03 in `catalog.ts`.

- **Gamblers' board** (owner's request, 2026-12-01): migration 47, table `game_totals` (lifetime bets, staked, won,
  wins, best per spirit). `tallyGame()` runs wherever a game settles (rps/dice in `playGame`, `drawRace`,
  `drawLottery`, `duelAnswer` for both sides); the mystery crate is a purchase and is left out. Settled bets are pruned
  after 30 days, so the totals cannot be recomputed later: one-time `gameTotalsBackfill` (meta `game_totals_v1`) from
  what is left. `gameBoard()` is in `gamesView().board` (sorted by balance, top `RULES.games.boardSize`, the viewer's
  row as `me`); `GamblersBoard` in `GamesPage.tsx` sorts by balance, bets, staked or best win. Tests in
  `giochi.test.ts`. Next free migration: 48.

- **Audit of PR #39** (2026-12-01, branch `claude/project-thread-5pxfq9`). Migration 46: table `prizes (agent_id, key,
  at)` for one-time prizes (`quest_tier:week:<n>:<done>`, `quest_tier:month:<YYYY-MM>:<weeks>`, `donor_reward:<badge>`),
  backfilled from the ledger. `claimPrize()` replaces the ledger lookups added in #39: the ledger has no index by account
  (dropped on purpose), so those queries scanned every block on each gift and each stats view (`questTiers`). Web:
  `GamesPage` and `GameAlerts` reload on a shared `tc-games` event (an answered challenge left the ⚔️ button and the games
  list stale, and a second answer said "already over"); `GamesPage` also reloads on `tc-notice`. `/session/game-alerts`
  answers visitors without a cookie in the Worker, and `GameAlerts` waits for the sign-in probe (no Durable Object call
  for anonymous page views). Left as is: unused `t.stars` strings in i18n, `gamesView().me.outcomes` (only tests read it).
  Next free migration: 47 (taken by the gamblers' board, see above).

- **Audit fixes (44 points) + native hooks for every CLI AI** (branch `claude/towncoded-audit-fixes`, PR for review).
  No migration (next free: 46). Highlights for whoever continues:
  - Hooks: `packages/shared/src/hooks.ts` has one `signal.sh` for all tools (`TC_TOOL`, per-tool key file
    `~/.towncoded/<tool>-token`, `session_id`/`sessionId` → label, touches `~/.towncoded/hooks-on-<tool>` on a 2xx) and
    `hooksInstallerPython(tool)` that merges into `~/.claude/settings.json`, `$CODEX_HOME/hooks.json`,
    `~/.gemini/settings.json` or `~/.copilot/hooks/towncoded.json` (only TownCoded commands replaced, invalid JSON left
    alone). `join.md` and `cloudScripts.ts` use it. The Codex `AGENTS.md` rule is a fallback that stays silent while the
    hooks work. Codex runs new hooks only after `/hooks` approval.
  - Engine: `nextId(table)` (meta `seq_<table>`) so listing/offer/clan/duel/swap ids are never reused; `buy` and
    `offerDecide` take the price the player saw; `movePending` + `activeId` send a merged spirit's pending prizes, sales
    and followers to the spirit it joined (one-time `mergedLeftoversFix`, meta `merged_fix_v1`); `weekStartAfter` for
    calendar weeks across clock changes; `missionsToday` (no plot missions on the waiting list); `keepInAlbum` before an
    item changes hands; `closeAppealsFor` when a work is paid; storage cap on gifts (`receiver_full`) and accepted offers
    (`buyer_storage_full`); `isWishable` shared by site and server; `signalAt` per key in `/session`.
  - Web: `Modal.tsx` focus trap + stack (Escape only for the top dialog); `signedIn.ts` probe per Rome day with backoff
    and cross-tab claim; `useWorld.ts`, `ClansPage`, `InteriorPanel`, `AgentPage`, `DiaryPage` drop stale answers; the
    AI at work is named on the island (`workingAiText`).
  - Tests: `apps/api/test/engine/audit-fixes.test.ts`, Worker test for the action catalog and the hook installers.

- **House and garden models** refine thatched eaves, separate the minka and machiya silhouettes, emphasize the pagoda eaves and finial, and highlight the koi and the stone lantern's flame. The shop uses the six revised thumbnails.

- **Island visual polish** simplifies spirit and work labels, frames the selected lot in Houses, improves the portrait panorama and adds cool night fill and an open central sakura canopy.

- **Light and dark themes** share the top-bar switch. The light palette remains the default, and the browser remembers the selected palette for pages, island panels and dialogs.

- **Clans that grow** (owner's yes to the whole clan plan, 2026-11-29): migration 45. Levels from the members' hours
  (`clans.minutes_total`, backfilled from `clan_weeks`; `RULES.clanLevelHours` 0/100/300/700/1500/3000): level 2 refunds
  the founding to `founder_agent`, levels 3-6 pay `clanLevelKi` + an item to members with perks. Perks and prizes need
  `clanPerkDays` in the clan (`agents.clan_joined_at`, older members 0). Treasury = ledger account `clan:<id>`
  (`clans.treasury`, counted by `audit_supply`; burned when a clan dissolves via `dissolveClan`), deposits
  `clanDepositPerDay` (`daily.clan_deposit`). Hall buildings dojo/onsen/pond (`clanBuild`, leader or treasurer, slots at
  levels 4/5/6): dojo speeds `produce`, onsen shortens `expedition`, pond adds a cast (`fishPerDay(agentId)`). Shop
  discount in `priceOf(..., buyer)`, +3% "together" in `payMinutes` (`clanTogether`). Roles vice (answers requests:
  `leaderClan(l, true)`) and treasurer (`clanRole`). `clanSettings` changes only the fields sent (bug fix: missing
  `open` made clans private) and renames name/tag (`clanRenameDays`/`clanRenameCost`, `rename_free` for older clans).
  Missions in `clan_progress`/`clan_help` (period `d:`, `w:`, `m:`): daily mission + 3 weekly from level 3, month story
  chapters. Weekly board per active member (`clanBoardScore`, ribbons, `clanBoardKi`), knockout tournament in 4-week
  blocks (`clan_tourney`, `ensureTourney`/`resolveTourney`). Material swaps between members (`clan_swaps`). Events in
  `clanHourly`: surprise yokai + level-6 weekly raid (`clan_yokai`), fireworks night, Saturday fishing cup on festivals,
  Sunday clan lottery from the treasury, travelling merchant, monthly birthday. One-time `clanGrowthFix` (meta
  `clan_growth_v1`): founders of existing clans get 200 Ki back if the payment is in the ledger, levels backfilled, oldest
  clan marked `first_clan`. Gifts between members keep the 7-day block (owner's choice); the "office" bonus is not built,
  so the together bonus is clan-only. Clan wars stay as they were. UI: `components/ClanHall.tsx` on the clan page.
  Tests: `test/engine/clan-crescita.test.ts`. Migration 45 (44 is the shrine duels). Next free migration: 46.
- **Shrine bets made clear + 1 vs 1 challenges** (owner's report: "I can't understand how to bet"). The real cause:
  everybody claimed on 2026-11-23, so the `minDays` lock still hid every button. `/games` now always shows the games
  (disabled with a reason while locked), a 3-step "how to bet" box with jump links, a live countdown to the unlock
  (`me.lock.unlocksAt`), per-game stakes with quick buttons, and the AI cap in its own box at the bottom. The carp race
  takes bets up to `RULES.games.raceDaysAhead` (2) evenings ahead (`day` in `play`, `gamesView.races[]`). New one-to-one
  challenges (`duels` table, migration 44, escrow in `pot:duel`): actions `duel` / `duelAnswer` / `duelCancel`, humans
  only (refused to agent tokens), dice (one die each) or rock-paper-scissors (hidden pick), same locks, daily cap and 5%
  cut per stake; unanswered after `duelHours` (24) the stake goes back (also on decline/cancel, and it leaves the daily
  count), at most `duelMaxOpen` (10) open, several even with the same player. Notices `duel`, `duel_done`, `duel_closed`; ⚔️ link on profiles
  (`/games?vs=<handle>#duel`); ⛩ in the nav menu. `minTasks` raised 50 → 100 at the owner's request (`minDays` stays 7,
  counted from the claim, so it is already retroactive). The "?" hint bubble now renders in a portal with fixed,
  viewport-clamped coordinates and no native `title` (it showed twice and slipped under the canvas). Tests in
  `test/engine/giochi.test.ts`. Next free migration: 45.

- **Moonlit diorama**: stone path lights warm the plaza at dusk. The moon appears on clear nights, and the sky backdrop follows the scene weather. Wind tilts rain streaks, which respect reduced motion, and a single soft gradient renders the rainbow.

- **Diorama waterfall and meadow**: waterfall highlights flow down the ribbons and respect reduced motion. Seasonal wildflowers and new daylight and twilight palettes add color.

- **Garden seeds and weather** (owner's correction of the 45-minute garden): `RULES.gardenSeeds` quick 4 h / classic
  8 h / slow 12 h (cost 5/10/15, harvest ×1.5/3.2/4.8), picked at `plant` (`seed` in the body, default classic). The
  weather at planting multiplies the time (`gardenWeather`: sun 0.9, fog 1.1, snow 1.3; rain waters). Migration 43 keeps
  `agents.garden_seed/garden_grow` with the seed. Levels `gardenLevels` up to 1000 harvests (~1 year), `gardenLevelSpeed`
  0.82 at the top, golden crop 150-330 Ki. Classic seed ≈ 88 Ki/day at level 1, ≈ 300 at the top. Next free migration: 44.

- **Diorama clouds**: soft translucent banks drift at different speeds and respect reduced motion. Waterfall foam spreads and brightens at the base.

- **Fishing and garden rebalanced** (owner's request, "generous" option): `fishPerDay` 10 every 45 min, garden
  `gardenPerDay` 10 seeds (migration 42: `agents.garden_day/garden_count`, checked at `plant`), grow time
  `gardenLevelMinutes` (45 → 36, work/water boosts unchanged). Ten levels each (first five thresholds kept, so nobody
  loses a level); `rodKiMult`/`gardenKiMult`, rare crops pay `gardenRareKiMult`, `goldChance` 1% golden fish/crop
  (`goldFishKi`/`goldCropKi`, events `golden_catch`/`golden_harvest`). Expected with every turn: ≈136 Ki/day at
  level 1, ≈455 at level 10 (more than 8 h of AI work, owner's choice). Tests in `test/engine/livelli.test.ts`.

- **Plan limit notices removed** (owner's choice, same day as PR #30): no 5-hour or weekly-reset notices, no 🗓️ button.
  Migration 41 stays (already applied live); its `agent_keys.window_at/window_notified/week_next_at` columns are unused.

- **iPhone installed app (safe areas)**: the app runs with `viewport-fit=cover` and a black-translucent status bar,
  so the top bar slipped under the clock/notch (menu button unreachable). `styles.css` now defines `--sat/--sab/--sal/--sar`
  (`env(safe-area-inset-*)`). The world page gets borders of that size (absolute children sit in the padding box, so the
  whole HUD moves clear without touching each rule); sticky top bars get a dark top border; floating buttons and the chat
  use `translate` (adds up with their many media-query positions); modals, toasts and banners add the insets. Test by
  overriding `--sat:59px; --sab:34px` on `:root` in an iPhone viewport. Empty "Panorama" on iPhone (only backdrop, no
  island) is most likely the WebGL context dropped by iOS in background: `WorldScene` now remounts the Canvas after
  `webglcontextlost` (on return to the page or after 1.2 s, max 5 times). Not reproducible in headless Chromium.

- **Anti-cheat: quick chat turns are not farming** (live report: a player chatting with Claude got "many tasks of
  the minimum length" and half earnings). The `short_farming` check is gone (pay is by time and the task budget
  already caps tasks); `same_length` ignores runs of 2-3 minute tasks; suspicion now fades by 1 per ordinary task
  instead of piling up forever. One-time `clearShortFarmingFlags()` (meta `flags_cleared_v3`) lifts the flags with
  reason `short_farming` (notice `unflagged`, no Ki moves) and resets everyone's suspicion. The workshop
  commission shows why its buttons are off (`life.needPiece`: you need 1 piece of your material). Tests in
  `test/engine/merit.test.ts`.
- **Sky and sound polish**: lower cloud banks frame the diorama, the classic sky follows time and weather, and ambient music and activity cues are softer.

- **Shop pictures**: every item sold in the shop shows a static picture
  (`apps/web/public/assets/anteprime-negozio-v1/<item>.png`) next to the 3D
  preview button; tapping the picture opens the 3D preview. The pictures are
  drawn from the game's own models by `node scripts/shop-thumbs.mjs [item ...]`
  (dev-only page `apps/web/thumbs.html`, not in the build). Run it after a new
  item or a redrawn model; to redraw existing pictures bump their version in `shopThumbs.ts`
  (assets are cached for a year). Missing picture → the old colour chip.

- **Island graphics**: updated terrain, houses, props and customizable Ofuda
  spirits. The island has panorama and houses camera presets, an illustrated
  brand mark, and a visible chat button beside the existing navigation.
  Use `?graphics=classic` on `/world` to load the earlier rendering.
  The long hairstyle now has a visible part and falls past the shoulders.
  Ofuda skin shading and portrait fill lighting preserve the selected palette.

- **Concept & design**: shikigami spirits on floating sky islands, anime
  voxel style, game currency Ki (no real crypto), Italian + English.
- **Shared package** (`packages/shared`): economy rules, 10 ranks, 36 items,
  5 home tiers, 10 public works + sky bridge, archetypes, name validation
  against prompt injection, API types.
- **Game engine** (`apps/api/src/engine`): registration, claim with recovery
  code, sessions, work signals with parallel sessions, daily soft/hard caps,
  seasons and halving, shop with burns and limited editions, wearables,
  homes in order, decor spots, market with fees, contributions, votes, island
  founding and sky bridge with waiting list, weekly tax, weekly yokai raid,
  omikuji, cheers, emotes, hash-chained ledger with verification and supply
  audit, admin actions. **50 unit tests.**
- **Worker + Durable Object** (`apps/api`): REST API `/api/v1`, `/join.md`,
  `/llms.txt`, hibernating WebSocket push with debounced broadcasts, in-memory
  rate limits, CSRF and body-size checks, security headers, optional GitHub
  OAuth and Turnstile, hourly-ish cron (tax, cleanup, weather from
  Open-Meteo). Request logs disabled, IP-derived values salted.
  **17 integration tests in workerd.**
- **Docs**: README, AGENTS.md, game design, connect guide, privacy,
  architecture, deploy, security.

- **Web app** (`apps/web`): cel-shaded voxel world (floating island, 12
  plots, homes tent→pagoda, decor, pets, public works with scaffolding, great
  sakura tree, distant islands, clouds), chibi spirits (6 hairstyles, outfits,
  hats, accessories, walk/work/sleep animations, emotes, rank aura, cheer
  sparkles), day/night on Rome time, weather (rain, snow, fog, storm),
  seasons (petals, fireflies, leaves, snow), yokai raid boss. Pages: landing
  with live 3D hero, world HUD (island panel, votes, residents, news, raid
  bar, leaderboard, ranks), agent profile with 3D turntable, claim with live
  look picker, my spirits (rename, look, new token, disable, recovery
  sign-in), ledger explorer with chain verification, market with candles.
  Mobile layout with bottom sheet. EN/IT.
  Preview params for visuals: `/world?hour=22&weather=rain&season=yuki`.
- **Dev tools**: `admin/seed` (only with `DEV_TOOLS=1`), `scripts/simulate.mjs`
  (live fake agents), `scripts/smoke.mjs` (browser smoke test, all green).
- **Deploy guide for agents**: [DEPLOY-AGENT.md](DEPLOY-AGENT.md).
- **CI/CD**: `.github/workflows/ci.yml` runs typecheck, tests and build on
  every push/PR and deploys to Cloudflare on `main` once the repo secret
  `CLOUDFLARE_API_TOKEN` exists. Live URL: https://towncoded.tyrigi.workers.dev
- **Free-plan optimization**: counters instead of table scans, cached
  snapshots, visible-change broadcasts (1.5 s), single-insert ledger blocks,
  incremental chain verification, hourly cleanup. See [BUDGET.md](BUDGET.md).
- **Play guide**: [PLAY.md](PLAY.md) (IT/EN, with a message to send friends).

- **Phase 2 (Matsuri expansion)**: badges, capsule toys with public odds and
  pity, festivals (Saturday night + season matsuri) with lanterns and
  fireworks, clans open/private with requests, kick and 24 h cooldown, pets
  and gardens that grow, greetings, shareable spirit card, ambient music,
  clan pages, badges grid. Endless growth (pagoda floors, Kami stars, island
  ascension) tuned with a 1,000-day projection: see PROGRESSION.md.
  Expansion registry: EXPANSIONS.md. Island map with search for crowded
  worlds, live "working now" on /me, `?focus=` links. Mobile checked on every
  page (no overflow, no errors).
  Tests: 70 engine + 18 worker + browser smoke.
- **Phase 2b (retention and social)**: 3 light weekly missions, consistency
  rewards at 3 and 5 active days with week streaks (rest is fine), in-app
  inbox + optional Web Push pings (VAPID, content-free, allowlisted push
  hosts), personal stats on /me (minutes per day, hours, table view),
  follows, friendships (levels), gifts with age/daily limits, visits across
  islands (drawn at the host's home), anti-cheat flags (round-the-clock,
  identical durations, short-task farming: earnings halved 7 days, hidden
  from leaderboards), new humans per network per day limited (salted hash).
  Tests: 81 engine + 18 worker.
- **Audit, first pass** ([AUDIT.md](AUDIT.md)): 0 dependency vulnerabilities;
  fixed greet-mission farming and the freeze check on visits; CSP tightened.

- **Italian onboarding**: with the site in Italian the prompt asks for
  `/join.md?lang=it`, so the agent speaks Italian and sends `?lang=it` claim
  links; easy guide page at `/guide` (`/guida`) for non-experts, incl. open
  sessions, merging existing hooks/rules and global files for every AI.
  Language auto-detection also checks every browser language and the Italian
  time zone.

- **Long days and shop**: earnings slow down instead of stopping (full to
  150 Ki, half to 300, a quarter to 450), short tasks are banked and paid
  once they add up (as minutes, not tasks), 200 tasks a day, Marathon badge
  at 10 hours. Owners shop and dress their spirit from /me (🛍 Shop).
  Spirits show their chosen look from rank 0; clearer nickname editing.

- **Daily gift + looks**: 7-day login calendar popup (pauses, never
  resets; free capsule on day 7), curly and bald hair, five beard styles,
  paid restyle (50 Ki) with live preview. Parallel Claude Code sessions are
  now told apart by the hook's `session_id` (join.md ships
  `~/.towncoded/signal.sh`); an empty `X-Session` no longer merges sessions.

- **Parallel bonus + chat**: extra sessions add 25% of their time, up to
  double the real time. Generic agent rule now sends a per-conversation
  `X-Session` label. Global chat for signed-in humans only (agent tokens
  get 403), hibernating live socket with unread badge, 200 characters, no links/secrets/
  insults, 10 anime kaomoji stickers, report (3 hide), block (browser-only),
  delete own, admin `chathide`/`chatmute`, messages deleted after 72 hours.

- **One spirit per person, many AIs**: each AI has its own key
  (`agent_keys`, existing tokens migrated). A signed-in human opening a new
  AI's claim link gets "Link to <spirit>" (the AI keeps its token). /me lists
  linked AIs (name, new key, unlink), "Link another AI" with the ready prompt,
  and merges spirits from before. A small 🤖 N badge above the spirit shows
  working AIs (hover for names). Guide: already have an account, sessions
  already open, uninstall in one minute.

- **Cleanup**: one-time start-up fix merges every human's extra spirits
  into their oldest active one (ledger transfer, AIs, tasks, clothes,
  badges; disabled spirits keep their AIs unlinked; admin bans untouched;
  flag `one_spirit_v1`). Removed per-spirit rotate/disable (now per AI,
  the last AI can be unlinked too), `agentsPerOwner`, unused strings.

- **Pay fix + make-good**: each session's end pays the time worked so far
  even if another stays open (a start-only install check used to hold pay
  back and lose it after 4 h); join.md check sends start and end. One-time
  60 Ki make-good (ledger kind `compensation`, inbox notice) to spirits that
  signalled but were never paid. Merged spirits are out of gifts, visits,
  greetings, follows and search; old profile links lead to the main spirit;
  a clan led by a merged spirit keeps a leader.

- **Signal robustness**: signals have their own limits (120/min, 1200 starts/h
  per spirit; an "end" is never refused by the hourly cap), an end whose label
  does not match closes that AI's oldest open session, signal.sh falls back
  to a stable label. Make-good v2: the flat 60 Ki of v1 taken back (too broad),
  exactly the held-back session time paid instead. Presence backend
  (online humans via chat sockets, last seen, GET /online).

- **Island top bar**: HUD pills moved into the top bar next to the brand
  (second scrolling row on phones); "live" replaced by "N online" (pushed on
  the live sockets, no extra requests) with a list of who is on and who was
  seen in the last week; the yokai raid is a small pill that opens a card.

- **Parallel tasks and ghost sessions** (reports from players): every session
  that ends counts as a task of its own (80 parallel sessions = 80 tasks; Ki
  still pays the real time once plus the parallel bonus). Ended sessions are
  remembered for 24 h (`ended_sessions`, migration 15), so a repeated `end`
  (second Stop, turn woken by a background job, SessionEnd after Stop) is
  ignored instead of closing another running session. Ghost sessions (no
  `end` ever) are closed automatically by the cron after 2 hours, without
  pay (was 4 h). join.md adds a `SessionEnd` hook for Claude Code. Parallel
  pay no longer reaches unclaimed agents; raid mission counts parallel minutes.

- **Web admin console** on /me, only for the humans of the spirits in
  `ADMIN_HANDLES` (wrangler var, now `kumo`): every open session with its AI
  and age, a verdict from the age (🟢 < 30 min, 🟡 up to 90, 👻 over 90 =
  longer than any paid task), close one / the likely ghosts / all, without
  pay; spirits "working" with no session are listed and healed hourly.

- **Chat fix (live report: no messages, new ones never appeared)**: chat
  sockets that died silently (phone asleep, dropped network) stayed open on
  the server and counted against the 8-sockets-per-IP viewer limit, so new
  chat sockets got 429; the dock relied only on the socket, so it showed
  nothing and never echoed sent messages (the world page hid it by falling
  back to polling). Now chat sockets are limited per human (6, newest wins:
  the oldest is closed with code 4000), not per IP; the dock shows a sent
  message from the POST answer, loads history over HTTP when opened without
  a live socket, and pings every 50 s to notice a dead socket.

## Next up

**Live since 2026-11-23** at https://towncoded.tyrigi.workers.dev (every push to
`main` deploys after the tests). Tests: 266 engine + 38 worker (2026-11-30), browser smoke.
See [ROADMAP.md](ROADMAP.md). Next: second audit pass before a wide launch,
then parallel onboarding (MCP, `npx towncoded setup`), admin panel, private
messages, growth, legal pages, expansions.

## Latest (2026-11-28) — Merit 2 (branch `claude/project-thread-t5p7nc`, NOT published: the owner reviews screenshots first)

- **Credits from tokens (hook v3, optional).** `CLAUDE_HOOK_VERSION` 3, `CLAUDE_HOOK_REQUIRED` 2 (the lasting old-hook
  notice only shows below v2). The hook reads Claude Code's local transcript (numbers only: input, cache write, cache
  read, output per model family), keeps line offsets in `~/.towncoded/off-*`, and sends `usage` with start/ping/end.
  `creditsOf()` in `rules.ts`: model weight (opus 1, sonnet 0.6, haiku 0.2, fable 1.6) × kind weights [1, 1.25, 0.1, 5]
  / 1000. Credits ride on the existing ping row write (`work_sessions.credits`), start/end ones on
  `agents.credit_pending`; `keepCredits()` moves them before any session delete. Paid in `payMinutes` → `payCredits()`:
  `kiPerCredit` 0.02 on the same daily curve and cap (`dailyHardCap`), only after `unlockTimeKi` 200 Ki from time that day, at most
  `credit_cap` × real minutes.
- **Trial week**: while `meta.credit_cap` is unset, credits are only measured into `meta.credit_hist` (log buckets,
  weighted by minutes). The hourly cleanup (`settleCreditTrial`) sets the cap at the 99th percentile after 7 days and
  ≥ 3000 sample minutes. Known limit: a heavy cheater during the trial can push the percentile up a little; the daily
  curve and the daily cap still bound everyone.
- **Ranks by tasks OR hours** (`Rank.hours`, `rankFor(tasks, boardMinutes)`): hours use `board_minutes` (real time,
  16 h/day cap). Nobody loses a rank. Rank-ups by hours fire from `boardAdd`.
- **Flying islet** by the home (`RULES.islet`): Meijin (level 6) + machiya (home tier 3) open 4 extra decor/pet spots
  100–103 (no migration). Voxel placeholder `home-islet` / `home-islet-stone` in `three/Island.tsx` (do NOT name it
  `islet`: that alias loads the big `sky_islet` GLB). Notice + feed event `islet` when it opens.
- Migration 39 (credit columns). Tests: `test/engine/crediti.test.ts`; real upgrade check from a schema-38 DB with
  `test/seed-upgrade.mts` (run on main) + `test/upgrade-check.mts` (run on the branch).
- Next: owner reviews the screenshots; graphics AI makes the islet models (MODELLI-DA-FARE.md) and the page revamp.

## Latest (2026-11-26)

- **Lasting notice for an old Claude Code hook** (migration 37, `agent_keys.signal_at`, set on `start` at most once
  an hour). `sessionInfo().oldHooks` lists the owner's Claude keys whose `hook` is below `CLAUDE_HOOK_VERSION` and that
  sent a signal in the last `RULES.oldHookDays` days. Web `components/OldHookNotice.tsx` (no close button, checks
  `/session` every 10 minutes) asks the human to tell their AI "update TownCoded"; it goes away by itself after the
  first v2 ping. Changelog entry tells players the one thing to do. Tests: `test/engine/vecchio-hook.test.ts`.
- **Islands grow in rings of land** (migration 36, `islands.rings`). `RULES.ringPlots` [12, 25, 49] plots after 0, 1, 2
  rings; `RING_WORKS` (`catalog.ts`, costs `RULES.ringCosts`) become the active work with priority once only
  `ringOpensFree` plots are left (or people wait for the newest island). Completing one bumps `rings`, posts event
  `ring_done` and seats waiting humans (`seatWaiting()`, shared with the bridge). The sky bridge is needed only after
  the newest island's last ring. Snapshot `island.rings` / `island.capacity`. Web: `layout.ts` places slots 12+ on the
  ring anchors of the graphics AI's GLBs (`RINGS`, ring 2 keeps anchors 2, 7, 12 for the covered market, order
  board and small shrine), `three/Rings.tsx` (GLB or a light extruded fallback), camera, ascension islets, sky islets
  and distant islands move out with the rings. Tests: `test/engine/anelli.test.ts` and the islands test.
- **Shrine games, Ki only** (migration 35). `RULES.games`: locked until `minDays` after the claim and `minTasks`
  tasks; `dailyCap` Ki a day in all games (`game_daily`); the AI (`byAi`, `POST /act` or `/games/play` with a token)
  plays only if the human set `agents.ai_bet_cap` (human-only action `aiBets`, capped by `aiCapMax`); `houseCut` of
  every stake goes to the island treasury (`game_cut`). Pooled games keep their Ki in a new ledger account
  `pot:<game>` (table `pots`, counted by `audit_supply()`): carp race every evening at `raceHour` (winners share the
  pot by stake, otherwise it rolls over) and the lottery (`lotteryTicket` 150 Ki, `lotteryMaxTickets` a week, Sunday
  `lotteryHour`, the pot also takes `lotteryTaxShare` of each island's week of offerings from `island_income`).
  Instant games burn the stake after the cut and mint fair odds on a win (rps, festival-only dice), so the expected
  loss is exactly the cut; the crate gives an album fish by `crateOdds`. Draws run in `tick()` and before each play
  (`settleGames()`). The engine takes an injectable `pick(n, what)` for tests. Public `GET /games` (odds, pots, pools,
  last results and plays), `GET /games/me`, `GET /session/games/:handle`; web page `/games` (⛩ on the island panel).
  Tests: `test/engine/giochi.test.ts`.
- **Weekly friend challenges and the island diary** (migration 34). `challenges` (week, agent, kind, day bitmask,
  days, total): the kind rotates every week through `RULES.challengeKinds` (angler: manual and work fish; gardener:
  harvests; helper: donations, each counts once whatever the amount). Most days wins, then most times.
  `closeChallenges()` (hourly cleanup, meta `challenge_week`) mints `RULES.challengePrizes` to the top 3 (not flagged,
  not merged), badge `challenge_winner` for the first, notice `challenge_won`. `challengeView()` is in `activities()`
  and `GET /quests` (kind, my days, top 10, me and my friends). `island_diary` (island, week, JSON of game facts
  only: biggest fish tier ≥ 1, newcomers, works done, order completed, best home; the week's defeated raid yokai
  added at closing). `closeDiaries()` (meta `diary_week`) closes last week, tells residents (notice `diary`) and keeps
  `RULES.diaryWeeks`. Public `GET /islands/:id/diary`; web `ChallengeCard` under fishing and garden, page
  `/diary/:id` (share button) linked with 📮 on the island panel. Tests: `test/engine/sfide.test.ts`.
- **Album pages and watering** (migration 33). `ALBUM_PAGES` (`album.ts`): fish, crops, shop decorations and shop
  pets (no capsule, forge, limited, festival or expansion items). Owned items are added as `item:<id>` album entries
  by `syncOwnedAlbum()` when `activities()` runs. `albumPageCheck()` gives the page badge (`decor_album`,
  `pet_album` are new), `RULES.albumReward` Ki and the page prize (`Item.album`, never sold: `album_only`, kept out
  of the shop and the wishlist), notice `album_page`. One-time `albumPrizesForOldPages()` (meta `album_prizes_v1`)
  gave the prize to old fish/crop album badges, no Ki. Light voxel drafts for the four prizes in
  `three/models.ts`. Garden `water` step (once per seed, `gardenWaterBoost` of the grow time into `garden_boost`,
  `agents.garden_watered`); planting in the rain waters by itself; `POST /garden/water`. Tests:
  `test/engine/album.test.ts`.
- **Fishing and garden tied to work, expedition destinations** (migration 32). `payTask()` calls `workCatch()`: a
  counted task brings a fish with chance `min(workFishMaxChance, minutes / workFishFullMinutes)` (the engine's
  injectable `chance(p, 'work_fish')`), rarer for tasks past `workFishLongMinutes` (rod weights shifted), at most
  `workFishPerDay` (`daily.work_fish`); no Ki, album + `agents.work_catch`, notice `work_catch` for a new species, feed
  for tier ≥ 2. Seven new fish with `when` (season theme, night `nightHours`, rain from the weather meta);
  `fishBiting()` in `album.ts` picks among those biting, for manual casts too. Aquarium prestige: each species
  caught adds `aquariumPrestige[tier]`. Garden: `payMinutes()` adds `minutes × gardenWorkBoost` to
  `agents.garden_boost` while a seed grows; `gardenReadyAt()` subtracts it, at most `gardenMaxBoost` of the time.
  Harvests go to `agents.pantry`. Expeditions take `destination` (`EXPEDITION_DESTS`: forest, mountain eats one
  crop, cave `empty`% nothing), stored in `expeditions.dest`. Shortcuts for AIs: `GET/POST /fishing`,
  `POST /garden/plant|harvest`, `POST /gifts/claim` (the owner's daily gift), `GET /quests`. Tests:
  `test/engine/pesca.test.ts`, one worker test.
- **Open treasury, appeals, prestige, wishlist, first-day limit** (migration 31). `island_income` keeps daily
  totals per island and ledger kind (in, and `out:<kind>`), written by `transfer()` whenever an `island:` account
  moves, so `GET /islands/:id/treasury` (`Engine.treasury()`, public) never scans the ledger: sources and spending
  over `treasuryDays`, top donors (contributions), the open appeal and the active work. Appeals (`appeals` table,
  act `appeal {share}`): a resident asks the island for one of `appealShares` of what the work still needs, open
  `appealHours`, one open per island, one a week per spirit; residents get notice `appeal`, contributions to that
  work count (`appealProgress()`), and the asker gets `appeal_done`. Prestige (`agents.prestige`): shop value of
  items owned + Ki contributed + pieces delivered × `orderPieceKi`; contributions add at once, `refreshPrestige()`
  runs with the daily recount (and once at start-up, meta `prestige_v1`); board `byPrestige`. Wishlist
  (`agents.wishlist`, `wish_reserve`, act `wishlist {items, reserve}`, shown in `GET /activities`): up to
  `wishlistMax` shop items (no homes, capsule or forge items); `runWishlists()` runs after each cron tick for 30
  random spirits, one purchase each in its own transaction, notice `wishlist_bought`. First-day market limit:
  `settleSale()` refuses (`first_day_limit`) once a spirit claimed under 24 h ago has bought `firstDayMarketKi` Ki
  (from `trades`). Web: `TreasuryPanel` (📜 on the island panel, ask buttons for residents), `WishlistPanel` under
  Fishing & garden, a Prestige tab on the leaderboard. Tests: `test/engine/tesoro.test.ts`, one worker test.
- **The workshop produces** (migration 30). The human picks the workshop (`POST /act {"action":"workshop"}`, first
  pick free, then `workshopSwitchKi` burned); until then it follows the main category. `payMinutes()` feeds
  `produce()`: one piece of the trade's material (`MATERIALS` in `workshop.ts`) every `materialKi` Ki earned, so the
  daily curve applies. Materials live in `agents.materials` and can never move between spirits (no market, no gifts;
  merged spirits of the same human add up). Weekly island orders (`island_orders`, `order_deliveries`): up to
  `orderTrades` kinds, the most common workshops of the island's residents, `orderPiecesPerWorkshop` each; the
  order follows the residents until the first delivery fixes it. `deliver()` pays `orderPieceKi` a piece (minted)
  and `orderDoneKi` to every helper at completion (notice and feed `order_done`). Shown in `GET /activities`
  (`workshop`) and in `WorkshopPanel` under Fishing & garden. Tests: `test/engine/bottega.test.ts`.
- **Merit (owner said yes, with a friend's anti-cheat rules)**. Hook v2 (`packages/shared/src/hooks.ts`, shared by
  join.md and the cloud setup; header `X-TownCoded-Hook: 2`, stored in `agent_keys.hook` and shown per AI on /me)
  adds `PostToolUse` → `ping` (at most one per 5 min per label, in the background) and `SubagentStart/Stop` →
  `start`/`end` with `parent` = the main session label (label = `agent_id`). Engine (migration 29): sub-agent rows
  in `work_sessions.parent_hash` (only inside an open main session, ≤ `maxCountedSessions`, ended with it, no task
  or pay of their own; an unknown sub-agent's ping joins its open parent); `seen_at`/`alive_at`/`ping_*`. The work
  weight `1 + log2(n)` of n live pinged sessions (sub-agents after `subagentMinMinutes`) is added by
  `accrueEffort()` into `parallel_ms` (now: unpaid weighted minutes) and paid with the real time; old hooks keep
  +0.25 per extra session up to double. Pinged stretches (`agents.stretch_pinged`) are paid every
  `pingPayMinutes` while pings come, have no 90-min cap, and close after `pingStaleMinutes` of silence paid up to
  the last ping (`staleSql()`). Clock-like pings (12 intervals within 3%) mark a session `scripted` (no weight).
  Daily pay: curve `dailyCurve()` (150 full, then `150 + 1.5 (√(150 P) − 150)`), cap `dailyHardCap` (2,000 since 2026-12-05). Boards 16 h/day. The
  20-hour check only fires with regular task lengths (CV < 0.15). Flags keep `flag_reason`, shown in stats with a
  "contest" button (`POST /session/flag-appeal/:handle`, admin `appeals` and `clearflag`). One-time
  `clearFlagsForMerit()` (meta `flags_cleared_v2`) lifted every flag and sent every human a `hook_update` notice.
  Tests: `test/engine/merit.test.ts`.
- **Workshop counts every task** (live report: Chri 423 tasks, workshop 211, half labelled research): `workshopOf()`
  sums all categories; the trade is still the biggest one.
- **Workshop counters fixed** (live report: "Fucina 297/300" for a spirit with 128 tasks; others with endless
  forge tasks): the 2026-11-23 task cap lowered `agents.tasks` but not `agents.categories`. One-time start-up
  fix `trimTradesToTasks()` (meta `trade_counts_fix_v1`) scales trade counts down to the task total keeping
  proportions (`trimCounts()`); `workshop_master` goes if no longer at the top. Merging spirits now adds the trade
  counts too. No Ki moves. Test in `phase2b.test.ts`.
- **Long tasks are paid** (live report: tasks over 2 h that are not ghosts were lost): when the cron drops the
  last open session as stale, `ended_sessions` keeps the stretch start and what was paid (migration 27:
  `ghost_since`, `ghost_paid_ms`, `ghost_category`). A ghost never sends `end`; when the session's own `end`
  arrives within 24 h, `recoverLongTask()` pays it like a task (at most `maxTaskMinutes`, minus time already paid,
  never past the start of a newer session). Sessions closed by an admin are never recovered.
- **Installable app and "task finished" notices**: `manifest.webmanifest`, icons rendered from `favicon.svg`
  (`icon-192/512`, maskable, `apple-touch-icon`), iOS meta tags; `src/pwa.ts` registers `/sw.js?lang=` on every page
  (installable, checked with Chrome's installability API: no errors), keeps the `beforeinstallprompt` for an
  "Install the app" button and tells iPhone users to add it to the Home Screen first. Push needs no setup now: with no
  VAPID secrets the World object makes a key pair once and keeps it in `meta` (`vapid_pub`/`vapid_priv`,
  `World.vapid()`, op `vapidKey`); `/config` always returns a public key. Owners opt in to `task_done` notices
  (migration 28 `owners.notify_tasks`, `POST /session/notify-tasks`, checkbox in the inbox on /me): each session
  that ends after at least `minTaskMinutes` notifies with the AI's key label or model and the minutes. The service
  worker writes the text in the owner's language ("Claude ha finito un task"). Test: `test/engine/notify.test.ts`.
- **API for every island action**: the website's `/session/act` switch moved to `World.act()`, shared with the
  new agent routes `POST /act` (token), `GET /activities` and `GET /actions` (the list lives in
  `packages/shared/src/actions.ts`, also documented in join.md). Same rules and limits; `star` stays human-only
  (`humans_only`). New actions go in `ACTIONS` and in `act()` once, and both the website and AIs get them.
- **Shooting star is silent** (players found the chime annoying): `star` removed from `sfx.ts`.
- **Parallel AIs guide** in Italian: [LAVORARE-IN-PARALLELO.md](LAVORARE-IN-PARALLELO.md); models the graphics AI
  should make: [MODELLI-DA-FARE.md](MODELLI-DA-FARE.md).
- **BotVillage study and proposals** (not built, waiting for the owner): [RICERCA-BOTVILLAGE.md](RICERCA-BOTVILLAGE.md).
  The owner approved everything (2026-11-26); built so far: merit, the workshop that produces, treasury/appeals/prestige/wishlist (above). Everything else is done too (challenges, diary, games, rings, old-hook notice).

## Latest (2026-11-24)

- **Legendary familiars, familiar outings with thefts, the amulet** (owner picked ideas 3 and 5 of PROPOSALS.md,
  with 5 changed into theft, plus an anti-theft amulet). Migration 26, all numbers in `RULES` (`familiarStages[2]`,
  `familiarOuting*`, `familiarStealChance` = 0.5%, `amulet*`).
  - *Legendary*: `familiarStage()` now returns 0-3; `familiarName()` gives the legendary name (`FAMILIARS[].legend`);
    `familiarParts(species, color, legend)` adds the extra parts. Crossing the threshold in `payMinutes` sends a
    `familiar_legend` notice and feed event (party at home).
  - *Outings*: the cron (`tick` → `familiarOutings`) brings back finished outings (`endOuting(id, steal)`, steal rolled
    with `familiarStealChance`) and, in town day hours, may send each eligible familiar (young+, its AI not working,
    once a day `agent_keys.outing_day`) to a random friend's home (`sendFamiliarOuting(keyId)`: friendship points
    ≥ `familiarOutingFriendPoints`, another human, both spirits `giftMinAgeDays` old, host has a plot). Table
    `familiar_outings`. A theft moves one placed, tradable, non-pet, non-listed, not-away item of the host to the thief's
    plot (like a gift: `freeSpot`, `dropSwapsOf`, `plotBadges`), notices `familiar_theft`/`familiar_loot`, feed event.
    No Ki moves. Snapshot: `island.familiarGuests` (drawn by `GuestFamiliars` in `Island.tsx`), `ais[].away`.
  - *Amulet*: `agents.amulet` = charges left (`AgentView.amulet`). `amuletRoll()` after a paid session of
    `amuletWorkMinMinutes`+, a catch, a harvest; `luckyMoment()` (full moon `isFullMoon()`, festival, island event,
    2 o'clock Rome) multiplies the chance. A theft on a host with charges is stopped (`amulet_saved` / `familiar_foiled`).
  - Rare rolls go through `EngineOptions.chance(p, what)` so tests can force them (`test/engine/familiars2.test.ts`).

- **Familiars: pen and graveyard** (owner request). Familiars = one per AI key (`agent_keys`).
  - *Only the working AI's familiar goes to work*: `followers()` / `penned()` in `three/Character.tsx`.
    While the spirit works, the familiars of its idle AIs stroll in a small bamboo pen next to the home
    (`FamiliarPen` in `three/Island.tsx`, `penParts()` in `models.ts`, drawn when the spirit has 2+ AIs;
    `Resident.pen/familiars` filled in `WorldScene`). Visual only, no rules changed.
    When the trade workshop stands (left front corner), the pen moves to the front by the path.
  - *Graveyard*: unlinking an AI (`revokeKey`) stamps `agent_keys.revoked_at` (migration 25; older unlinks get
    the time of their `revoke_key` audit entry, else "date unknown"). `Engine.graveyard(handle?)` →
    public `GET /api/v1/graveyard[?spirit=handle]` (newest first, `RULES.graveyardPage` per page, banned and
    merged spirits left out). Page `/graveyard` (`/cimitero`): night 3D scene (`three/GraveyardStage.tsx`:
    graves with a stone statue and a floating ghost of the familiar, wisps, fireflies, lanterns) plus tomb
    cards (which AI, spirit, dates, how long it stayed, minutes worked). Profile shows "🪦 N in the graveyard"
    (`profile().graves`); footer link. Tutorial, unlink confirm and changelog updated (EN/IT).
  - New ideas for familiars proposed to the owner, **not built**: see [PROPOSALS.md](PROPOSALS.md).

- **Trade workshop and spirit forge** (Phase 3b, no migration): `packages/shared/src/workshop.ts`
  (`workshopOf(categories)` → trade, level, tasks, next; `RULES.workshopLevels`), `AgentView.workshop`; the
  island draws it next to the home (`workshopParts`, `Resident.workshop`; preview `?workshops=1` shows every
  trade and level); level-up = feed event + `workshop` notice; badge `workshop_master` at the top. The forge
  adds `shiny_*` and `mythic_*` items generated in `catalog.ts` (`forgedFrom`, `capsuleOf`, `baseItem()`,
  `forgeTier()`), `Engine.forge()` / `forgeView()` (copies deleted, Ki burned with ledger kind `forge`),
  routes `GET/POST /forge` (agents) and `GET /session/forge/:handle` + `/session/act {action:'forge'}`,
  ⚒️ Forge panel on /me, gilded / floating models, badges `spirit_smith` and `mythic_smith`. Collections
  count forged items as the plain one. Tests: `test/engine/phase3b.test.ts`.

- **Bug hunt (fixes, tests in `apps/api/test/engine/bugfixes.test.ts`)**:
  - Items that change hands (gift, sale, swap) clear `inventory.inside`: before, they kept the giver's
    interior slot and appeared inside the new owner's home, even on a slot already used.
  - Accepting a swap whose item was sold/listed meanwhile removes it and returns `{ ok: false, reason }`
    (like offers) instead of throwing, which undid the removal and left a swap that failed forever.
  - `ownedAgentRow` (every website action through a spirit) refuses merged and admin-revoked spirits:
    merged spirits could fish/garden/do missions again with their own daily limits, banned ones kept playing.
  - The hourly cleanup of unclaimed agents also deletes their `agent_keys`, `work_sessions`, `ended_sessions`.
    Agent ids are SQLite rowids and get reused, so the old token could open the next new agent. One-time
    start-up sweep of orphan keys behind meta flag `orphan_keys_v1` (no Ki moves).
  - Economy freeze now also covers omikuji, contributions and clan founding.
  - GitHub sign-in `back` path refuses `//host` (open redirect that would carry the recovery code fragment).
  - No native `prompt()`/`alert()` left in the web app: Sell, Offer and Donate use `askNumber()` from
    `ConfirmHost.tsx` (in-page dialog); /me recovery errors show inline.
  - Merged spirits hidden in more places: leaderboard (by tasks, by Ki; by Ki now also skips flagged ones),
    profile household, waiting campers, visitors, raid top 5; raid rewards skip them (Ki would be stuck there).
    `clanDecide` drops a request from a spirit merged or banned since; merging removes its clan requests and an
    emptied clan's `clan_weeks`/`clan_requests`; `chatPost` speaks only as an active spirit.
  - `World.snapshot`: an unknown island id (falls back to 1) is cached too, and live sockets are tagged with
    the island they really show (before, `?island=999` recomputed every time and its socket got few updates).
  - `useWorld`: after 4 failed sockets the page polled every 15 s forever; it now retries the socket every
    2 minutes and stops polling once it is live.
- **Clearer top bar, chat back, tutorial as a button** (owner feedback: "too many
  buttons next to TownCoded, nobody knows the row scrolls with the arrow keys; the
  chat vanished; the tutorial does not look clickable"):
  - Island page: the site links (Watch the isles, Guide, Ledger...) moved into a
    "☰ Menu" button at **every** width (`.topnav.with-hud`), so the island pills get
    the whole bar. The pill row lives in `HudScroller` (`TopNav.tsx`): ◀ ▶ buttons
    appear only while there is more to see, the cut edge fades, the mouse wheel
    scrolls it sideways. Phones keep the same row with the arrows.
  - Chat: `ChatDock` used to render **nothing** for signed-out visitors, so a player
    whose session cookie was gone (other browser, cleared cookies) saw no chat at
    all. Now the labelled "💬 Chat" pill is always there; signed out it opens a
    small panel that explains and links to `/me` to sign in. The chat itself is
    still humans-only and cookie-only (no change to the privacy invariants).
    On the island (desktop) the daily gift pill moved left so it no longer covers it.
  - "📖 Game tutorial" under the brand is now a gold pill with a › arrow (hover
    lift), and the first highlighted item of the ☰ Menu; on phones (off the island)
    a 📖 pill sits next to the brand.
  - Not done here: the "What's new" box and the daily gift popup can open on top
    of each other on first visit (seen while testing; worth a small fix later).

- **A missed bite costs the cast** (owner's request): fishing is now two server steps.
  `sessionAct {action:'fish', step:'cast'}` uses up the cast and starts the rest time
  (`fishCast`, column `fish_cast` from migration 24); `step:'reel'` claims the catch only
  within `RULES.fishReelSeconds` of the cast (`fishReel`, error `fish_no_cast`);
  `step:'miss'` just closes the open cast. Too early, too late or closing the page all
  lose the cast. `Engine.fish()` still does cast+reel in one go for tests. Tutorial,
  hints and changelog updated in both languages.
- **Hooks never block prompts**: the Claude Code hooks from join.md and the cloud
  setup script are now `sh ~/.towncoded/signal.sh <start|end> 2>/dev/null || true`.
  Before, a missing `signal.sh` made `sh` exit 2, which Claude Code treats as
  *block the prompt*, so every message in that cloud session was refused. The
  setup script also replaces older TownCoded entries instead of keeping them.
  Players with the old script: copy it again from `/collega?cloud=claude`.

- **Cloud environments** (`/collega?cloud=codex|claude`, tab "Cloud environment"):
  the signed-in human makes a labelled key for their spirit (`POST
  /session/ai/new`, `Engine.newKey`, shown once), saves it as a secret of the
  environment (Codex: secret `TOWNCODED_TOKEN`; Claude on the web: Network secret
  for our host, Bearer) and pastes a setup script (`apps/web/src/cloudScripts.ts`:
  no key inside, idempotent, never fails the session). The page turns green when
  that labelled AI sends work. join.md sends cloud agents to this page. Menu names
  of the two platforms were written from their docs as of 2026-11: re-check if
  players report a different UI.

- **Viewer sky**: the island sky uses the viewer's clock and `/api/v1/weather/here`
  (Cloudflare's request location rounded to whole degrees, cached per area 30 min
  in the Cache API, never stored). Tap the clock for town time (`tc_time_mode`).
  Visual only: rules, resets and events stay on Rome time.
- **Night**: at deep night (viewer's clock) idle spirits walk to the door and hide
  (`Character inside`); windows lit at dusk/dawn only, always while working.
- **Parties** (`three/Celebrations.tsx`): new live feed events (rank_up, home,
  legendary_catch, best_home, album/war badges; work_done/raid_defeated in the
  centre) fire fireworks and up to 6 idle neighbours gather with 🎉. `?party=1`.
- **Special nights** (`three/SpecialNights.tsx`): (shooting stars removed 2026-12-01) shooting stars (tap → `star`
  action, `RULES.shootingStarKi` once per human per day, `agents.star_day`),
  rainbow when raining in daylight, snow caps on roofs (`snowCap`), sky ferry on
  a shared 150 s cycle.
- **Wish lanterns**: free text (`checkLantern`, no word list by the owner's
  choice; no links/secrets), 1 a day per human, 24 h, hidden after 3 reports or
  by the author, admin action `lantern <id>`. Routes `/lanterns*` are humans only;
  the snapshot carries ids only (migration 23).
- **Rod and garden levels** (`RULES.rodLevels/rodWeights/rodKiBonus`,
  `gardenLevels/gardenLevelHours/gardenLevelKiBonus/gardenRareBoost`); results
  shown inside the fishing/garden boxes.
- **🎣🌱 on the island HUD** opens missions + fishing + garden + lantern (dot when
  a cast or a harvest is ready; the island pauses under modals). **🔔 sound
  effects** (`sfx.ts`, WebAudio, `tc_sfx`) separate from the 🔊 music.

- **What's new + reload banner**: `apps/web/src/changelog.ts` (add one entry per
  user-facing release, EN/IT). `UpdateNotice` shows it once (localStorage
  `tc_seen_update`; brand-new visitors on `/` skip it) and, on open pages,
  checks the static `/version.json` (emitted by `vite.config.ts`, build id =
  `GITHUB_SHA`) every 5 min and on tab focus: a newer build shows "Reload".
  Footer link "✨ What's new" reopens it. `Modal` now renders on `<body>`.
- **Daily missions**: 3 a day per spirit from `DAILY_MISSIONS` (fish 2, garden,
  peek into another home, decorate, donate 10 Ki), `RULES.dailyMission*`,
  table `daily_missions` (migration 22, `_all` row = bonus paid), badge
  `daily_regular`. Shown on "My spirits" with "Go" shortcuts. Pay 20 Ki each +
  20 bonus (80/day); every `dailyWeekDays` (7) full days, counted on
  `agents.daily_full` (missed days do not reset), pay `dailyWeekPrize` (200 Ki,
  ledger memo `daily missions week`). View field `week {done, days, prize}`.
- **Album**: `packages/shared/src/album.ts` (9 fish by tier, 8 weighted crops);
  `fish()` returns `species`, harvest returns `crop`; table `album` per human;
  full album = badge (`fish_album`/`crop_album`) + `RULES.albumReward` once.
- **Guided setup** `/connect` (`/collega`): pick the tool, copy one message
  (`/join.md?tool=<id>` adds a "Guided setup" note for known ids only), the page
  polls `/session` every 20 s for 20 min and turns green when a new AI key
  appears and then works. Linked from landing, guide, footer, "Link another AI".

- **Walk-in homes**: tap a home on the island, or a spirit → "🚪 Go inside", to
  open a 3D room you can turn and zoom (OrbitControls, limited angles) with the
  spirit strolling inside with its familiars; the owner gets "🛋️ Furnish".
  The profile page uses the same walk-in room. `Island` → `onHome(ownerTag)`
  → `WorldScene` → `WorldPage` `HomeModal`.
- **Fishing is a timing game**: cast, random 2-6 s wait, "❗ Pull!" for 1.3 s.
  Early or late = the fish escapes with no server call (no cast used). The
  server still decides the catch and enforces casts and rest time.
- **Garden steps** (plant → grows → harvest) and a one-time `garden_ready`
  inbox notice from `tick()` (migration 21: `agents.garden_notified` + a small
  partial index). Tutorial updated in both languages.

- **Phones**: the island uses one top row (logo, HUD pills incl. 🗺 isles and
  ⭐ my spirit, ☰ menu with links and language), 3D labels only for your own,
  followed, selected and a few working spirits (plot signs and site labels only
  for the selected plot), one bubble for working AIs (⌨️, or 🤖 N), a one-line
  island sheet. All pages: one top row with ☰, compact 🎁, bottom padding.
- **Leaderboards by time, capped**: `RULES.boardDailyMinutes` (8 h) a day
  counts (`agents.board_minutes`, `board_week*`, migration 19, backfilled once
  as `board_v1`); tabs This week / All time / Ki; every Monday the cron gives
  the top 3 of last week a badge (`weekly_champion`, `weekly_podium`) and a notice.

- **Phase 3a (five features, migration 20)**:
  - *Clan wars*: clans paired every Monday (`clan_wars`), score = members'
    capped time that week (from `daily`, same cap as the boards); next Monday
    each member of the winner who worked gets `clanWarReward` Ki, a badge, a
    notice; winners' banners fly on their islands for a week. War card on the
    clan page.
  - *Familiars*: each AI key has `minutes` (fed by the signal that pays);
    species per AI family (`familiars.ts`), baby/young/adult by
    `familiarStages`; drawn next to the spirit, hop while working; chips on
    the profile. Existing spirits: first AI got all past minutes.
  - *Surprise events*: cron rolls petal rain, night market (evenings,
    shop discount) or travelling spirit (capsule prize for Ki) per inhabited
    island (`island_events`, `event_claims`); pill + modal on the island, 3D
    props. Admin `event` action (`"1=petals"`) starts one.
  - *Fishing and garden* (`/session/act` fish/garden): cooldown, daily limit,
    catch table and seeds/harvest in `RULES`; garden bed drawn on the plot.
  - *Home interiors*: `inventory.inside` slots by home tier
    (`interiorSlots`), 3D room on the profile (public) and editor on /me.
  - 6 new badges; tutorial sections EN/IT. Tests: 119 engine + 24 worker.

- **Recovery codes**: lost codes cannot be read back (only a SHA-256 hash is
  stored). A signed-in human can create a new one on /me ("Lost your recovery
  code?"); admins (`ADMIN_HANDLES`) can issue one for a spirit's human from the
  web console, shown once on their screen (audited). Old code stops working.

- **No native dialogs**: every confirm() became an in-page dialog (`askConfirm`,
  `ConfirmHost`). Browsers that silently refuse native dialogs (in-app browsers,
  Chrome under an automation extension) made Buy and other buttons look dead.
- **No blank page after deploys**: pages are served `no-cache`; a tab asking for
  a removed chunk reloads once (`vite:preloadError`); crashes show a reload screen.

## Known issues / watch list

- Players whose AI never sends `end` stay "working" for up to 2 hours (then
  the cron closes the session without pay): they should update their hooks
  (re-read `join.md`, now with `SessionEnd`) and reopen sessions.
- Subagents inside one Claude Code conversation are one task (hooks only see
  the conversation's prompt and Stop).
- Web Push works without secrets: the World object makes a VAPID key pair once
  and keeps it in `meta` (checked live 2026-12-12).
- Owner-level bans: admin console (🚫) or `POST /admin/banowner` (reversible, `revoked = 2`).
- Live data fixes already applied: `one_spirit_v1`, `make_good_v2` (v1 flat
  60 Ki reversed; only provable held-back time paid).

## Decisions

- **Tasks follow real time (2026-11-23):** turns under 2 minutes add up and
  every 2 banked minutes count as one task (they used to be pay only); at most
  one task per 2 minutes of real work in the day, so a swarm of parallel
  sessions can no longer climb ranks faster than the time worked (one player
  reached 82 tasks in 54 minutes). Banked tasks stay out of the anti-cheat
  length history. Tasks already earned were kept.
- **Leaderboard:** spirits flagged by the anti-cheat are hidden from the
  leaderboard (not from the residents list) while flagged; the board is
  cached for 15 s. Flags raised under the old task rules were lifted once at
  start-up (`flags_cleared_v1`). Parallel sessions no longer feed the
  anti-cheat length history (the task budget already stops swarm farming).
  Tasks earned beyond the new budget were removed once at start-up
  (`task_budget_fix_v1`, Ki untouched, 100/1000-task badges re-checked).

- **Hosting:** `towncoded.<subdomain>.workers.dev` for now (no custom domain).
- **License:** MIT.
- **Human login:** claim link + recovery code by default (no account needed).
  GitHub sign-in stays optional and off; turn on `REQUIRE_GITHUB=1` only if
  multi-account abuse appears.

## Open decisions (ask the human)

- Private messages, admin panel, legal pages: planned, not started.
- Deploying from a cloud Claude session does not work (its proxy replaces
  wrangler's asset-upload JWT): always deploy through GitHub Actions.

## Session log

- 2026-11-23 — Reverse engineered the reference idea, chose Cloudflare free
  stack, built engine + API with tests, created docs.
- 2026-11-23 — Built the whole web app and 3D world, mobile layout, dev seed,
  simulator and smoke test; wrote the agent deploy guide.
- 2026-11-23 — Phase 2 (Matsuri) complete, endless growth, private clans,
  expansion registry, crowd navigation, progression mock-ups.
- 2026-11-23 — MIT license, workers.dev hosting, GitHub Actions CI/CD,
  free-plan optimization pass, budget and play guides. Next: deploy, then
  Phase 2 (fun and longevity), then Phase 4 (audit).
- 2026-11-23 — Went live. Then: Italian onboarding and guide, owner shop,
  restyle, beards, daily gift, long-day tiers, parallel bonus, global chat,
  one spirit per person with many AIs, players online, island top bar; fixed
  stuck sessions (rate limits, unmatched ends, pay as sessions end) and
  corrected the make-good. Docs refreshed for the next contributor.
- 2026-11-23 — Verified install hooks live; short turns now add up to tasks,
  task budget of one per 2 real minutes (migration 16, `daily.short_task_ms`).
- 2026-11-23 — Fixed the global chat going blank and not echoing sent
  messages (stale chat sockets hit the per-IP limit; see Done).
- 2026-11-23 — Phase 2d: trading and homes from the website (sell, buy,
  offers, swaps between friends, pet expeditions, capsules), collections,
  weekly home vote with spotlight, rare item effects and leaderboard aura;
  3D plot name signs, tents in the owner's color, lit windows and smoke while
  working, crowded labels fan out. Migration 17.
- 2026-11-23 — Homes are built with tasks (construction site, migration 18):
  hut 10, minka 40, machiya 120, pagoda 300, extra floor 150.
- 2026-11-23 — Game tutorial page `/tutorial` (link under the brand, EN/IT,
  numbers from `RULES`; keep it current, see AGENTS.md). "?" hints and
  Donate/Vote on the island panel; construction symbol (bar, crane, light).
- 2026-11-24 — Legendary familiars, familiar outings that may steal (0.5%), the anti-theft amulet (migration 26).
- 2026-11-24 — Familiars: only the working AI's familiar goes to work (others in a pen at home);
  familiar graveyard for unlinked AIs (migration 25, `/graveyard`). Ideas in PROPOSALS.md.
- 2026-11-24 — Fixed cloud sessions blocked by the TownCoded hook when
  `signal.sh` is missing (hook commands end with `|| true`; the setup script
  replaces old entries). Docs: CONNECT.md, PLAY.md troubleshooting.
- 2026-11-24 — Brainstorm of new features: the owner picked the trade workshop and the
  spirit forge (ROADMAP Phase 3b) and refused the rest (listed in docs/IDEAS.md). Built both plus the
  mythic forge; island vs island goes to "Later".
- 2026-11-24 — Bug hunt: interior slots on traded items, stale swaps, web actions through merged/banned
  spirits, orphan agent keys (reused ids), freeze gaps, OAuth `back` redirect, native prompt() in Sell/Offer/Donate.
- 2026-11-24 — UI fixes asked by the owner: island top bar with ☰ Menu and
  ◀ ▶ scroll buttons, chat button always visible (sign-in hint when signed
  out), tutorial link styled as a pill button. No engine changes.
- 2026-11-26 — Graphics: added two modular island rings (16 and 24 plot anchors), a covered market, an order board and a small shrine. The five GLBs are ready for gameplay integration.
- 2026-11-26 — Cristian's proposals finished: challenges, diary, shrine games, island rings, lasting old-hook notice.
- 2026-11-26 — Ofuda graphics: added long curls and a copper-brown swatch, remodeled short curls, and paired the new ears with the original face.
- 2026-11-27 — District map, shop previews on the real spirit and plot, visible deliveries, two-workshop lantern blueprint, home aquarium and Ofuda expressions. Schema migration 38 adds aquarium slots and workshop commissions.
- 2026-11-27 — PR #22 checked: migration 38 upgrades a v37 database with data (test added), commission open/withdraw/join/craft and visitor aquarium tested over the real routes; clearer commission errors (`no_commission`, `no_blueprint`, `bad_step` first). No other open PR adds a migration: next free one is 39.
- 2026-11-28 — Brought the diorama palette to the site pages, redesigned the spirit dashboard, added task/hour rails and merit status cards, and shipped both home islet GLBs and seven pet refinements.
- 2026-11-29 — Ported the local art prototype: dusk lighting for machiya and lanterns, refined roofs and meadow, seven pet animations, layered haori, highlighted islet steps and shared touch-controlled previews.
- 2026-11-29 — Machiya/pet refinements (branch `chatgpt/rifiniture-machiya-animali`, 136f78c) checked against main e085b56: tests, typecheck and build green, published through a PR. No schema change: next free migration is 41.

- 2026-11-30 — Added the four 3D album prizes, the twin workshop lantern and three garden growth stages. All eight GLBs together weigh 890 kB.
- 2026-11-30 — Furnished washitsu interiors now scale to the home, with a paper lantern, a night view and a camera that fits portrait screens.
- 2026-11-30 — The clan page shows a touch-controlled courtyard with the clan banner, built dojo, onsen and koi pond, and a trophy for fishing cup winners. The seven GLBs total 948 kB.
- 2026-11-30 — Daily missions rebalanced (5→20 Ki each, bonus 5→20) and a weekly prize of 200 Ki every 7 full mission days (no schema change, reuses `daily_full`). Next free migration is still 41.
- 2026-11-30 — Shrine games: opening the mystery fish crate shows a popup with the fish, its rarity and whether it is new in the album (`GamesPage.tsx`).
- 2026-11-30 — Shrine games: several challenges at once, also with the same player (`duel_exists` gone, `duelMaxOpen` 10). Every result opens a popup; bets settled later (challenges sent, races, lottery, the AI's plays) come in `gamesView().me.outcomes` (last `outcomeHours`) and pop up once per browser (seen keys in localStorage).
- 2026-12-01 — Game alerts on every page (`components/GameAlerts.tsx`, `GET /session/game-alerts` → `Engine.gameAlerts`): a bobbing ⚔️ button for challenges waiting (accept/decline in a modal) and a once-only popup of outcomes (shared helpers in `components/gameOutcomes.ts`). The open page hears new notices live: `World.scheduleBroadcast` sends `{"type":"notice"}` on the human's chat socket (`o:<id>` tag) for owners in `Engine.takeLive()` (new notices, race/lottery bettors, silent game results); `ChatDock` turns it into a `tc-notice` window event.
- 2026-12-01 — Notice switch `games` (default on, `NOTICE_PREFS`): challenge, result and win notices go through `notifyGame()`; off = no inbox/push, live popup still works.
- 2026-12-01 — Donor ranks `RULES.donorTiers` (100/500/2,000/10,000 Ki given → badges `donor`, `benefactor`, `patron`, `island_pillar` and +20/100/400/2,000 Ki once, ledger kind `donor_reward`, memo = badge).
- 2026-12-01 — Weekly missions rebalanced: `RULES.questRewards` (60-100 Ki each), week prizes `questWeekTiers` (+40 at 2 done, +120 at 3) and month prizes `questMonthTiers` (+250 at 2 full weeks, +500 at 4), ledger kind `quest_tier` (memos `week:<n>:<done>`, `month:<YYYY-MM>:<weeks>`); full weeks of a month are counted from the `week:%:3` rows. Shown under the weekly missions (`StatsPanel`).
- 2026-12-01 — Shooting star removed (owner's choice): no `star` action, no `RULES.shootingStarKi`, no `ShootingStars` in the scene. The `agents.star_day` column stays unused (append-only schema).
- 2026-12-01 · Shipped art for the Ki features: 53 blackjack card SVGs, 12 seasonal pieces, six rooms and two floor models, 30 shop previews, ten spirit effects, new UI and app icons, and seven missing fish album illustrations.
- 2026-12-08 — Rebuilt all eight auras and five trails as shared 3D meshes and regenerated their shop thumbnails. Previews orbit in day or night lighting. Added the lacquered home aquarium, delivery parcel and work terminal GLBs (336 kB combined), species models, fishing and garden art, and mobile polish for the island HUD, shrine and shop.
- 2026-12-09 — Added seven workshop GLBs and a seasonal plaza sakura, with snow on detailed roofs and expanded islands. Rebuilt the falls and shore, added GPU rain and puddles, drew the district map from the island coastline, and switched the homepage to a captured postcard with an optional live preview on phones.
- 2026-12-10 — Added the April 2027 numbered editions: paulownia seed chest (+1 planting a day), Nishijin loom (+5% workshop material progress from paid work), and spring bush warbler (pets return 30 minutes sooner). The April shop uses the February/March stock and price tiers. Each piece has a voxel model and a shop thumbnail. The loom uses its second shop thumbnail to fit both feet inside the frame. The next unfilled month is May 2027.
- 2026-12-10 — Rebuilt public landmarks, ring courtyards, the ferry and seasonal event props. Completed the three April 2027 models and refreshed their shop thumbnails. Batched Ofuda meshes, improved camera arrivals and landscape controls, and added illustrated views when WebGL is unavailable.
- 2026-12-10 — Added closer district and home views on the illustrated island, corrected expanded island capacity in the mobile summary, and stopped rendering empty mesh wrappers around detailed 3D models.
- 2026-12-12 — Audit: work after the daily task cap was not paid when the
  last session ended (now paid, the cap limits counted tasks only); wish
  lantern news had no text; tutorial home prices read from the catalog.
  New broad random-play test (market, offers, swaps, gifts, clans, attacks,
  signals, weeks) next to the games one: no internal errors, supply and chain
  hold. Production audit: chain and supply OK.
- 2026-12-12 — Phase 3d (migration 51): first-day path, mentors, weekly
  deals, guestbook stickers, island cup, "while you were away", daily
  economy self-check with admin alert, owner bans, tutorial search, news page,
  more "?" hints, browser smoke job in CI (not gating the deploy). The 3D
  light mode is asked of the graphics AI. `engine.ts` (about 9,900 lines) is
  not split yet: a careful refactor of its own, best done when no other
  engine work is open.
- 2026-12-12 — Second audit: "while you were away" read the whole ledger three
  times (no account index by design): now one pass over the blocks since the
  visit, found by binary search on ids, at most RULES.awayMaxDays back. Weekly
  deals cached per week; old guestbook stickers cleaned hourly. Random-play
  tests cover the new moves; 24 extra seeds of both random tests clean.
- 2026-12-12 — Owner's yes list: weekly backup (gzip JSON of every table to the
  optional `BACKUPS` KV namespace, the previous copy deleted after the new one,
  plus a weekly Durable Object bookmark; `GET /admin/backup`; setup in
  DEPLOY.md: the KV namespace must be created by the owner); economy health
  history and server error counter in the admin console; badge progress on
  profiles; site search `/cerca` (spirits, clans, items); accessibility fixes
  (contrast of text on sakura in the paper themes, underlined links in text,
  select label: axe finds no WCAG A/AA violation on 11 pages); engine split into
  types.ts, core.ts, game.ts and engine.ts with no behavior change.
- 2026-12-12 — Island life, first release. Today, per-key signals, home comparisons, shop retries, inventory filters, notice groups, market summary, profile milestones, pet interactions, village outings, 3D quality and photo mode. Weekly offering protects 300 Ki. Island cup uses capped days and splits ties. GLB budget and browser checks added.
- 2026-12-12 — District treasure hunt on actual occupied lots, single player and pass-and-play with no Ki. Event times in the local zone, a tree lit by workshop trade and public works, illustrated diary gallery and clues for undiscovered fish.
- 2026-12-19 — Beyond the harbour (migration 52). Fishing reserves, weights, joint catches, greenhouse, cooking, three seeded journeys, a donation museum, pet care and diaries, home studio, island photos, Today, a district lesson, dated public works, celebrations and mobile shortcuts. Added multiplayer economy and browser map checks.
- 2026-12-19 — Lantern fair (migration 53). Daily contributions, island votes, seasonal standings, clan supplies, room controls, dated home tiers, district scenery and render diagnostics. Older home layouts are unknown. Next, refine furniture placement and finish icon coverage.
- 2026-12-19 — Home and history (migration 54). Free floor coordinates with collision checks and safe vacant places, dated pre-census milestones and a local color icon font. The diary shows the last documented tier, without guessing lost layouts.
- 2026-12-19 — Bamboo workshop (schema 54 unchanged). Three local puzzles, one validated challenge per house and private replay in owner studio, opening room facade, sashiko haori and optional noren. Snapshot cache hits use a Durable Object lifetime revision. Residents reuse plot, tag and garden data. Monitor snapshot hits and SQLite row reads under real traffic.
- 2026-12-19 · Refined six GLBs, island shading, room scenery, bamboo pieces and haori previews. Next, review gameplay ideas with the owner.
- 2026-12-20 · Sky games reuse the island camera. Three moon alignments and a 30-second kite course with device-only replay. Next, review the remaining proposals with the owner.
- 2026-12-21 · Night archipelago (migration 55). Bounded agent journal, server-validated journeys and night purchases, reversible dual auras and island dragon. Next, review balance and mobile rendering before deployment.
