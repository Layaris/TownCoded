# Sky, water, pagoda, lights: another pass on the looks

Only looks: no rules, no migration. Draw calls of the test island as before (567 on a computer, 350 on a phone).

- **Sky** (`SkyDome.tsx`, `HorizonVillage.tsx`): ice veils, the disc of the setting sun, the Milky Way, fuller clouds; distant isles with bent roofs and trees of the season.
- **Still water** (`stillWater.ts`): one material patch for koi ponds, hot spring and well. A new still water calls `stillWater(mesh)`.
- **Upside-down Pagoda** (`pitLook.ts`, `AbyssGate.tsx`): lacquered boards, gold seal, painted walls; the whirl and the two fires of the gate are drawn in the shader, in the same mesh as the sparks.
- **Homes** (`WindowLight.tsx`): light and dust from the window of the main room and of the tea room. If `rooms.py` moves a window, change its numbers there too.
- **Places**: arcade with neon (cool lamps of `Landmarks.tsx` now shine with their own colour), crags under the great torii, giant mushrooms, workshops whose beams came out between the tiles, no grass through the pier of the ferry.
- Never tried on a real phone.
- Curly hair (`hair-curly-4`, `hair-curly_long-4`): smoother curls; the shine of hair dies away on the sides of a lock (`spiritPaint.ts`). `AGAIN` in `spiritParts.ts` holds the number of a hairstyle sculpted again. No grass under the scaffold of the current public work.
- **Winter**: `poolIce` (`stillWater.ts`) grows ice from the stones of ponds and well; `makePaint({ snow: 'thin' | 'foot' })` lays snow as colour only, on stone lanterns, ponds, bonsai, bamboo (`dusted` in `GraphicAsset.tsx`) and at the foot of the great tree.
