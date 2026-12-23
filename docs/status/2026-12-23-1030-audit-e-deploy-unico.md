# Quick audit and single deploy (2026-12-23)

Thirteen branches collected in one merge: code cleanup, PvP, duel effects, clothes and weapons, sounds, landscape, pagoda, homes and shops, phone
screens, island games, smoothness, fewer rows written (migration 80), duels for guests; plus the photo scripts of the catalogue.

- Libraries: `npm audit fix`, from 6 known defects to 0.
- `crescita.test.ts`: the limit of `clock` was measured at night; between 8 and 22 (Rome) familiars go out and about 400 rows are read. Limit 480.
  Lesson: a budget test must be tried by day too.
- Read for the audit without finding defects: `world.ts`, `index.ts`, halls of duels and pagoda, pastimes, courses, dyes, isle, shore, mounts.
- Guest arena: silent or nameless lines are closed before the seats are counted, otherwise 20 addresses could keep it full.
- `/pit.html` (rooms of the pagoda) and `/pit-play.html` (a floor for the photos) are both development only.
- Never tried: a real phone, a graphics card, many real people together.

Next: check `/api/v1/usage` after a whole day with migration 80, then the final photos for the PDF.
