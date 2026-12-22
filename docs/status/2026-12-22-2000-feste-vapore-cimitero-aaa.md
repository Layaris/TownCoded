# Festivals, fireworks, steam, paths of the rings and graveyard in triple A (fourth group of the 350 minutes graphics pass)

Closed at about minute 170 of the pass (which began at 16:20 UTC).

- **Festivals** (`Festival.tsx`): the 36 glowing cubes around the square are now paper lanterns on cords between six lacquered masts, right behind the lamps of the path, so nothing new stops who walks. From 72 draw calls to 2.
- **Fireworks** (`Fireworks.tsx`): one shader for festivals and celebrations. A shell climbs, opens as a sphere, a willow, a ring with a heart or a double sphere, changes colour, crackles and falls. One draw call per show; nothing is moved by the processor. Festivals respect "reduce motion".
- **Vapour**: `mistTexture()` in `voxel.ts`, curls instead of round spots: baths, chimneys, falls, gardens, themes of the rings.
- **Rings of land**: paths with pebbles and an uneven edge of grass (`earthAt()` in `lawn.ts`), no more line between two rings, and the lawn of the island takes the green of the ring towards the coast (`joins` of `landMaterial()`).
- **Graveyard** (`GraveyardStage.tsx`): a real floating island with the lawn, rock, stones and flowers of the others, and a moon with its seas.
- No migration, no rules. Never tried on a real phone.
