# Rain, storm, maple leaves and islets of the season (ninth group of the 350 minutes graphics pass)

- **Rain and storm** (`skyLight.ts`, `SkyDome.tsx`): a ceiling of clouds that moves, darker than before, much darker in a storm; no stars behind the rain. What looks up is wet: `townWet` in `townLight.ts` makes roofs, stones and planks darker and smoother, thin water on the ground. No draw calls more.
- **Falling leaves** are leaves of momiji with a stalk, and turn over as they fall like the petals (`SeasonalDrift.tsx`).
- **Islets** (home islet, its stones, ascension islets): lawn and rock of the island (`ringLawnMaterial`), dry grass in autumn. The steps of the sky course dry too: `coverOf(season)`, `AUTUMN` in `sculpted.ts` recolours the same file.
- **Great tree** seen from near: furrows of bark and tufts of moss drawn in the shader (`bark` in `makePaint`, only this tree), rope of three strands, folded paper and tassels laid on the real trunk (`plaza()` in `trees.py`, files `plaza_sakura-v5`, `plaza_leaves-v3`, `plaza_winter-v3`).
- No migration, no rules.

Time: closed at about minute 260 of the pass, which began at 16:20 UTC.
