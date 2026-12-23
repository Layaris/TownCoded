# Effects of the duels (2026-12-23)

Looks only: no rule, time, number or migration changed.

- `fightShapes.ts`: the plain `paint()` reads `soft` from the shape (how transparent, how white-hot each corner is), so waves, flashes, splinters and
  lightning melt at their edges with the same one draw call. New paints: `puffPaint` (dust lit from above), `haloPaint` and `airPaint` (glows, rays and waves
  that face the eye and thin out before the lawn cuts them), `emberPaint` (balls of light). New shapes: `bolt`, `rock`. New cuts and columns of light.
- Landing of the heavy specials (`Blast` in `SpecialFx.tsx`): dust and stones, two draw calls. Column of light when a fighter fills with energy (`AuraFx.tsx`).
- Fox fires with moving flames, fireflies with a white heart, a smoother dragon, softer guard, wisps of the ninja, papers written on the sprung seal.
- `/effects.html?act=third` shows one thing of a duel an instant at a time, with `&arm=bokken` for the weapons (list at the top of `thumbs/effects.tsx`).

**Shared**: shore, courses, games on the island and company use the same rings, stars and dots, and get the softer look too.
**Never tried**: a real phone. Pictures come from the test page, not from a duel between two people.
**Measured** (drawing without a graphics card, 420x800, the second a special lands): +2 draw calls, about 3-5 ms more on 35-65.
