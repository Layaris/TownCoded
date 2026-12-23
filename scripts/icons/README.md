# Icons

One family for every icon of the game: the symbols inside the texts (🏮 ⚔ 🎮...) and the `<GameIcon>` pictures.

- `drawn.py`: drawings made for TownCoded, on a grid of 64, flat colours only (`DRAWN` by symbol, `NAMED` by `<GameIcon>` name).
- `twemoji/`: symbols taken as they are from Twemoji (CC BY 4.0, credits in the footer).
- `make.py`: gives all of them the same outline, light and dark side, then writes `apps/web/public/assets/icone-v3` (the fonts and the SVGs)
  and `apps/web/src/symbols.css`. Takes about ten seconds.

A symbol that is not in the fonts is drawn by the phone or the computer in its own style: `apps/web/test/symbols.test.ts` finds them.
To add one, draw it in `DRAWN` or put its Twemoji file (named by its code) in `twemoji/`, then run `make.py`.
A new one also goes in `LATER` (a small font of its own, so nobody downloads the others again). Symbols seen as soon as an island opens are in `FIRST`: their font is small and comes first. Those in the bars and at the foot of every page are in `COMMON`; the rest is spread over five fonts, and a page takes only the ones it shows.

Files in `/assets` are kept by browsers for a year: when a picture that is already online changes, change the folder number (`NEW` in
`make.py`, `symbols.css`, `GameIcon.tsx`, `island-graphics.css`) and leave the old folder where it is. `icone-v2` is also a source: do not delete it.
