# Faces and graphics, 500 minutes (2026-12-23)

Asked by the owner: the faces online looked too round and unnatural; the rest of the graphics "beyond the limits". No migration, no rules, no server code.

- **Spirits**: an oval head with chin, jaw, nose, lips and ears (`scripts/spirits/head.py`), eyes and smile painted again (`spiritPaint.ts`), curls, spikes and
  single hairs in the locks, folds in the cloth, hands with fingers, the paper charm of the newcomers, portraits of the classes. All 21 hats and masks tried on the new hair.
- **The picture itself**, on computers only: dark corners, short shadows, sharpness (`deep.ts`). A slow computer gives it up by itself.
- **Close to the ground**: snow carved by the wind, sand in ripples, cooled lava (`groundRelief.ts`); stone with chips and mica on every grey thing (`handGrain.ts`).
- **Animals**: the six yokai, also lords of the pagoda, made again (`lords.py`), those who walk ride a cloud; four hosts of the fair and the traveller (`hosts.py`); pets smile.
- **Places**: carved edge under the boards of the pagoda; red rafters and golden corners under every roof; cedar plaque of the building sites; boulders and cut
  crystals at the great cherry; winter trees with heaped snow; volcano, fire, maples, bamboo, pines and firs of the rings with real leaves.
- **Sky**: no knot overhead, white sun, high clouds dragged by the wind, richer Milky Way, a moon with its seas, also over the graveyard with its burning hitodama.
- **Weight**: 559 draw calls on a computer, 294 on a phone (limits 1200 and 600), measured with `island-weight.mjs`, which now counts every step of the picture.
- **Never tried**: a real phone, a real graphics card (all looked at with software drawing).
- **Next**: the owner looks at the photos and says when to publish. Not merged: he asked to wait.
- Duel specials: the dragon of the deep is one scaled body with bones (`Dragon` in `SpecialFx.tsx`, shapes from `greatDragon()`), lightning has branches, the crimson cuts leave tears in the air (`tearMaterial`).
- Class abilities (`ClassFx.tsx`): the shadow step is smoke with crow feathers, paper spirits are drawn and folded, stones are `stoneMaterial()` of `fightShapes.ts` with fire in their cracks (`heat`), the quake splits the ground.
- Homes: a garden of the season around the ground floor (`HomeGarden.tsx`) in place of the flat backdrop; at night the lamps of the step light it.
- Common foes of the pagoda (`pit.py`): the fox mask is carved and its marks are strokes laid on it (`ink()`), the oni have fingers, borders of the plates are sharp (`trim` of `plate()`), forks of lightning on the crow.
- Hungry lantern, hopping umbrella and spider of the pagoda: arms and hands are part of the body (`open_hand()` in `pit.py`), the hem of the umbrella is cut between the ribs, bristles on the spider. Braziers are bronze cauldrons on clawed feet, the lamp of the dark room has its fretwork (`abissi/brazier-v2`, `lamp-v2`). Twelve fish have a gill plate that bends.
- Beards: the full one is three rows of slender locks that follow the jaw, the short one ends in tufts, the goatee is on the chin (`bend()` in `hair.py` for lines without corners).
- Seen from very near: lips, light inside the iris, lashes that thin out (`spiritPaint.ts`); collars that never cut each other, a light lining at the neck, coat bands without corners (`trunk()`, `collar()`, `coat()` in `spirit.py`).
- High clouds are combed by the wind with fewer readings of the noise; finer turf, no step between the rings of land.
- Hair from above and from behind, the side who plays always sees: a whorl closes the top of the head (`whorl()` in `hair.py`), curls on the neck; `/spirits.html?...&high=0.8` looks from there.
- Skirts of the robes: the step is shared by a wider strip of cloth, the pattern no longer smears between the legs (`skirt_skin()`).
- Stone from near has flakes, dark hollows and hairline cracks, also the blue rock in the shade under the floating islands (`handGrain.ts`).
- Lords and yokai weigh 255-307 KB each instead of 354-511: `pack.mjs` keeps 12,500 triangles at most (`MOST`) and writes large pictures again; hair and clothes under 40,000 triangles.
- Weight measured again at the end: island 496 draw calls on a computer, 361 on a phone; inside a home with its garden 79 and 34, taiko 30, archery 45 (phone). Same machine, software drawing, phone settings: 1.8 pictures a second against 1.4 of main. Never tried on a real phone.
