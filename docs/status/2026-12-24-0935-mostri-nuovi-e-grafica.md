# Twenty-one monsters for the next dungeons, and graphics

Asked by the owner (500 minutes). On the branch, not published. **Monsters**: seven for each of three places to come (drowned gate, field
of bones, thunder peak: five common, a champion, a lord), sculpted in `scripts/creatures/` (`tide`, `crab`, `bones`, `gasha`, `peak`,
`orochi`, `minions`, `champions`), with minds and blows (`abyssNext.ts`, `abyssLords.ts`, `sweepArm()` in `pitBlows.ts`), poses
(`foePose.ts`, `dreadMotion.ts`) and voices (`scripts/sounds/dread.py`, a pack nobody downloads). No floor of today sends them: the rooms
for them are for the owner to ask. **Living fire**: `fire()` of `beast.py`, `BURN` of `creature.ts` (wheel, bones, rider, giant, and the fox
mask of today's pagoda). **Island**: flowers, petals and leaves on the lawns (`litter.ts`), rings of land that end in tufts instead of a
straight line (`frays`), clouds that come apart at the edges, small trees that vanish whole near the camera, islets that stop the camera
(`SHORE_ISLET`, `screens` in `WalkRig.tsx`). **Rooms**: walls of the pagoda, candles and mist in the graveyard (`/rooms.html?show=graves`),
a floating islet while the page loads (`arriving.svg`, `.loading`), small clouds in `GraphicAppear.tsx`. The clan courtyard stands on a
floating rock (`Bedrock` in `ClanCourtyard.tsx`); homes are warm at night (`HomeWalk.tsx`); the nine fox fires are torn flames
(`fireMaterial` in `SpecialFx.tsx`). **Fixed**: cherry trees in every season around the drum and the archery (`leafy()` in `models.ts`); white
cloth painted as marble (`handGrain.ts`); a crack of daylight beside the stairs of the homes; beak of the crow and back
of the fox mask inside out; champions turned white under many blows. No migration. Tests: engine 605, worker 75, web 191, typecheck and
build. Never tried: a real phone, fights with real people, and nobody has listened to the voices. Next: the owner judges photos and films
(`/mnt/project-files/towncoded/catalogo/mostri-nuovi-*`); a user-facing release needs its file in `apps/web/src/news/`.
