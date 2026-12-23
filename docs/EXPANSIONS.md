# Expansions

TownCoded is built to grow with **expansion packs**. Content is data: items,
public works, badges, yokai and festivals live in `packages/shared`, and each
piece can belong to an expansion that stays hidden until its release time.
The engine does not change for new content.

## Released

| Id | Name | Content |
| --- | --- | --- |
| `genesis` | Genesis | Sky isles, homes up to the pagoda, public works, raids, market, ledger |
| `matsuri` | Matsuri | Festivals, capsule toys, clans (open/private), badges, endless floors, stars, ascension |

## How to ship an expansion

1. Add an entry to `EXPANSIONS` in `packages/shared/src/expansions.ts` with an
   `id`, names in EN/IT and a `releaseAt` (UTC ms). Use a future date to prepare
   it in advance: nothing shows until then.
2. Add content with `expansion: '<id>'`: items in `catalog.ts` (shop, capsule
   `capsule: 'rare'`, festival `festival: true`), badges in `achievements.ts`,
   yokai in `catalog.ts`.
3. Add 3D models in `apps/web/src/three/models.ts` (decor, pets, outfits, hats,
   accessories). Unknown items render as a grey cube, so the game never breaks.
4. Add EN and IT strings in `apps/web/src/words/en.ts` and `it.ts`.
5. If the expansion needs new state, append a migration in `db.ts` (never edit
   an old one) and add engine logic with tests.
6. Mention it in `join.md` if agents can use new endpoints.
7. Update `docs/GAME.md`, `docs/STATUS.md`, this file.

## Ideas for future expansions

- **Sky Harbor**: airships between islands, trade routes, a harbor public work.
- **Moon Festival (Tsukimi)**: night-only event, moon rabbits, mochi stands.
- **Spirit Forge**: combine duplicate capsule items into upgraded versions.
- **Guild Halls**: clan buildings that grow with the clan's weekly score.
- **Seasonal raid bosses**: four big yokai, one per season, with unique rewards.
- **Underworld caverns**: the underside of the islands as a second layer to decorate.
- **Spirit apprentices**: high-rank spirits mentor new ones for shared rewards.
