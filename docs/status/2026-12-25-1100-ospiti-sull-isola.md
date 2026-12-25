# Guests walk on the real island (2026-12-25)

Asked by the owner: who enters without signing up must be on the same island as the others, and all must see each other move live. Before, each guest
walked alone on a made-up island and steps were sent only in a duel.

- `Arena` (still with no door to the engine, nothing written) gives each guest an island: the one of the friend, of the challenge, or where most people are
  on foot. Steps, gestures and duels go to every page looking at that island; `guests`, `guest`, `guest_gone` say who they are, on the live line only.
- `/duel` shows the real island (`useWorld`), `three/guests.ts` holds the guests, every page of the island draws them. Beside a guest a player finds
  “Challenge”: it opens `/duel?with=handle`. Games, rides, homes and prizes stay for who has a spirit. The trial island (`/try`) is still private.
- Limits: `RULES.arena.walk` steps a minute, `ipMessages` a day for one address, besides the total of a day.
- Tried in a browser with a player and two guests, never with real people on real phones.
