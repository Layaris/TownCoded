# 2026-12-23 · Gold, auras, animals, things worn

Looks only: no rule, price, migration or GLB file changed.

- **Gold, lacquer, glaze** (`STUDIO` in `three/townLight.ts`): outside the island (shop, wardrobe, rooms, pagoda) nothing mirrored
  anything and gold was brown. `studioGloss()` is made of the lights really in the scene (hemisphere, ambient, first directional), so
  a dark place stays dark. On the island nothing changes: there `townOn` gives its own sky. What spirits wear uses it everywhere
  (`GLOSS` in `spiritPaint.ts`), with a soft light on silk. Skin, face and hair are untouched.
- **Shiny and mythic decorations**: brighter gold, more metal (`METALS` in `forged.ts`).
- **Auras** (`EnergyAura.tsx`): `threads()` moves inside crimson, azure, sovereign and abyss; it costs nothing outside the flame.
- **Animals** (`creature.ts`): painted hairs stand out (the same picture, blurred), threads of light in the iris.
- **New details in code**: spirit orb with a night sky, scroll in brocade with a seal, thunder geta, headband, larger sparks.
- A wall that looks inwards on purpose is marked `lining: true`: `inside-out.test.ts` skips it (only the orb has one).
- `shop-thumbs.mjs` draws several pictures at once and without motion. New pictures are `-v6` (`polished` in `shopThumbs.ts`).
- Not tried on a real phone.
