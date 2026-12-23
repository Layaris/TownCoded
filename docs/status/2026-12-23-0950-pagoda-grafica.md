**The rooms of the pagoda look better** (looks only: no rule, blow, prize or number changed; no migration, no new file to download).
- Under the boards there is now mist that turns, or water (Kappa, Umibozu), in place of the bare roofs. The lacquered boards mirror the walls and the lanterns; pillars shade what is around them and are joined by beams.
- Each lord has its own lacquer, seal on the boards, ink on the walls and things around the room (`ROOM_OF` in `pitAir.ts`). They stand past the edge of the boards, so nothing is solid.
- Monsters: light of the room on their edges, eyes that glow a little, a flash when struck, and they burn away instead of shrinking (`pitCoat.ts`). Lords smoke with their colour, more below half health.
- Eyes in the dark room, fewer with each fire. Rays of light in the well of the gate.
- `/pit.html` (development only) draws a room without a server.
Weight with the light quality: two or three draw calls more a room, about the same triangles (Tengu +30 thousand). One frame drawn by the processor alone takes 10 to 30% longer. Never tried on a real phone.
