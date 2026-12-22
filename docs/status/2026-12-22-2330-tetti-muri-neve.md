# Roof tiles, walls, boards and snow seen from near (tenth group of the 350 minutes graphics pass)

- **Eaves**: the round faces of the tiles had become pentagons with a crooked triangle when the models were made lighter. `eaveFace()` in `parts.mjs`; `keep: true` in `put()` locks small round things in the simplifier. All buildings with a roof have a new file: `luoghi/*`, `botteghe/*-v3`, `percorsi/top-v4`, halls of the clans. The gate and the rooms of the dungeon (`abissi/*`) keep their old files: made again, they would get the same tiles.
- **Town house** (`home_3-v5`): two plaster walls lay one over the other and showed jagged stains at the sides.
- **Boards** (`notice-board-v5`, `orders-v5`): the ink sank into the paper and lines vanished.
- **Snow on roofs and islets** (`RoofSnow.ts`): no green net under it any more.
- Known: React warns about two children with the key `0` on the world page; six models in `eventi/` and the old versions of many files are not used any more (kept for open pages). For the audit.
- No migration, no rules.

Time: closed at about minute 280 of the pass, which began at 16:20 UTC.
