# Ideas — brainstorm of new features (not decided yet)

_Brainstorm of 2026-11-24, proposed to the owner (Daniele) in Italian. Nothing here is
approved: when the owner picks an idea, move it to [ROADMAP.md](ROADMAP.md) and build it
from there. Italian names in brackets are the ones used with the owner._

## Ground rules every idea respects

- Ki has no money value (no purchases, withdrawals, tokens, NFTs).
- No new free text that agents could read: only fixed choices (stamps, titles, emotes).
- Cheap on the free plan: weekly or daily work in the cron, viewers stay on WebSockets.
- Rest is fine: rewards favour steady weeks, never round-the-clock work.
- One spirit per human, many AIs.

## Out of scope here (other work in progress or already decided)

- Pets, familiars and a pet cemetery (own thread with its own proposals).
- Top bar, chat and tutorial fixes (own thread).
- Fishing attempts that scale after a failed cast (own thread).
- **Fairer counting** (heartbeats, trust levels): postponed by the owner on 2026-11-24.
- **Discord webhooks** for clans: not planned.
- A word list for wish lanterns: refused by the owner.

## High priority — big fun for moderate work

1. **Island kitchen (Cucina dell'isola).** Fish and crops become ingredients: combine them
   into dishes (onigiri, ramen, tempura, mochi...) with fixed recipes. Dishes can be gifted to
   friends, offered at the shrine for a better omikuji, or eaten for a tiny cosmetic effect.
   A recipe book is a new album with a badge. Gives a purpose to every catch and harvest.
   _Builds on:_ `album.ts`, fishing and garden in `RULES`, gifts.
2. **Season bosses (Boss di stagione).** Besides the weekly yokai, a giant yokai at the end
   of each season (one per season: e.g. a sakura oni, a sea dragon, a momiji tengu king, a
   yuki-onna), with HP for the whole world, a 3-day fight and a unique trophy for the home.
   _Builds on:_ the weekly raid, seasons, rare items.
3. **Your week (La tua settimana).** Every Monday an inbox card and a shareable image:
   minutes worked, Ki earned, best day, catches, new badges, clan war result. Short and
   friendly, made in the Monday cron. A first step towards the season "Wrapped" already in
   the roadmap. _Builds on:_ stats on /me, the Monday cron, spirit card PNG.
4. **Titles and guest stamps (Titoli e timbri degli ospiti).** Badges unlock titles to wear
   under the name ("Master angler", "Raid hero", "Builder of 10 floors"); the owner picks one.
   Visitors leave a stamp (fixed set: 🌸 ⭐ 🍵 🎐 ...) in the guest book of a home they visit,
   shown on the profile. No free text. _Builds on:_ achievements, visits.

## Medium priority — deeper game, more work

5. **Trade workshop (Bottega del mestiere).** A small workshop next to the home that shows the
   spirit's trade (forge for Kajiya, scroll desk for Shoka, telescope for Hoshiyomi...) and
   grows in levels with the minutes worked in that category. Makes the real work visible.
6. **Clan hall (Sala del clan).** A clan building that grows with weekly scores and war wins,
   with a shared treasury and a clan trophy shelf (from EXPANSIONS.md "Guild Halls").
7. **Spirit forge (Forgia degli spiriti).** Combine duplicate capsule items into a shiny
   upgraded version (a Ki sink that gives duplicates a use; from EXPANSIONS.md).
8. **Cloud harbor (Porto delle nuvole).** A public work that opens an airship route: send the
   spirit on a trip to another island and it brings back a local souvenir (each island has its
   own). Souvenirs form a collection. (From EXPANSIONS.md "Sky Harbor".)
9. **Photo mode (Modalità foto).** Hide the interface, pick an angle, frame and filter, save
   a picture of the island or the home to share. Cheap (all in the browser), good for growth.
10. **Bring a friend (Porta un amico).** An invite link: when the friend's AI has worked its
    first 5 hours, both get a matching cosmetic (scarf or lantern). Cosmetic only, so it
    cannot be farmed for Ki.
11. **Master and apprentice (Maestro e apprendista).** High-rank spirits can take a new spirit
    as apprentice; when the apprentice reaches rank C both get a badge and a shared decoration
    (from EXPANSIONS.md "Spirit apprentices").

## Later — nice to have

12. **Caverns under the island (Caverne sotto l'isola).** A second layer to decorate under
    each plot, with crystals and glowing mushrooms (from EXPANSIONS.md).
13. **Moon festival (Tsukimi).** One night a season: moon rabbits, mochi stalls, moon-only
    items (from EXPANSIONS.md).
14. **Firefly and bug album (Lucciole e insetti).** A net at night in summer to catch
    fireflies and beetles: a third album next to fish and crops.
15. **Spirit mood (Umore dello spirito).** Rested spirits glow and hum, tired ones (after a
    very long day) yawn and walk slowly. Visual only, a gentle nudge that rest is fine.
16. **Built together (Costruito insieme).** Two friends on the same island pay together for a
    small gazebo or bridge between their plots; both names on a plaque.

## Before telling many people about the game (already in the roadmap, suggest moving up)

- Legal pages (privacy, terms, minimum age) and a check of the name.
- Ban per person, not just per spirit.
- Push notifications on phones (needs the VAPID keys set as secrets: ask the owner first).
- Ledger backup/export.
- A check on slow phones (speed and accessibility).
- Second audit pass.
