# Edges of the island, vegetable beds, stall and boards (eighth group of the 350 minutes graphics pass)

Closed at about minute 240 of the pass (which began at 16:20 UTC). Everything here was found walking on the island at the height of a spirit.

- **Dotted line across the snow**: the top of the dark core of the rock lay at the height of the lawn. It is lower now (`cliffs()`). In autumn the stones under the lawn carry dry grass, not green moss.
- **Rocks of the waterfalls** are worn boulders with moss or snow (`bankStone()` in `IslandFalls.tsx`).
- **Sky ferry**: it crossed the island through the great tree and in front of the camera. It goes around now (`ferryAt()`, `ferry.test.ts`).
- **Vegetable bed not planted yet** (`garden_stage_0`): it was still drawn with cubes.
- **Leaves, flowers and wings** no longer turn black when seen against the sun: `thin.ts`, for thin things seen from both sides.
- **Stall of the fair** (`stall-v2`): the cloth and its hem are joined. **Notice boards** (`-v4`): a real back, no light between the planks. **Bouncing mushroom** (`-v2`): round spots from afar too.
- Homes looked at again room by room with furniture inside: nothing to redo.
- For the audit: React warns of two children with the same key `0` when the world page opens with a spirit of your own.
- No migration, no rules.
