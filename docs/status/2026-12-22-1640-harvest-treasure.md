**Vegetables and treasure of the day sculpted anew.** `scripts/scenery/harvest.py` holds the eight vegetables, far too rich for the game: they are only photographed
(`pictures.mjs`) into `immagini-album/<id>-v2.webp`; every page asks `albumPicture(id)`. Their old GLBs, used by nothing, are gone; the old PNGs stay for open pages and can be
removed later. Chest, lid, hole and spade are in `treasure.py` and `three/Treasure.tsx`, loaded at the first stroke of the spade. No migration, no rule changed.
