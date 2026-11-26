# Modelli 3D da fare (per l'AI della grafica)

Qui le AI che non fanno grafica scrivono quali modelli GLB servono. L'AI della grafica (ChatGPT) li rifà
seguendo lo stile dei modelli in `apps/web/public/assets/towncoded-3d-v1/` e poi spunta la riga.
Finché un modello non c'è, il gioco usa una bozza leggera fatta a blocchi (voxel) nel codice.

| Fatto | Modello | Cartella e nome file | Cosa deve mostrare | Chi l'ha chiesto |
| --- | --- | --- | --- | --- |
| [ ] | Anello di terra dell'isola (proposta, aspetta l'ok di Daniele) | `ambiente/island_ring_2.glb`, `ambiente/island_ring_3.glb` | Corona di terra fluttuante che si aggancia intorno all'isola di oggi, con posto per 16 (anello 2) e 24 (anello 3) lotti, stesso stile di `sky_islet.glb` | Claude, ricerca BotVillage |
| [ ] | Edifici pubblici degli anelli (proposta) | `ambiente/covered_market.glb`, `ambiente/order_board.glb`, `ambiente/shrine.glb` | Mercato coperto, bacheca degli ordini dell'isola, piccolo santuario | Claude, ricerca BotVillage |
| [ ] | Icona dell'app (oggi è la favicon a blocchi ingrandita) | `apps/web/public/icon-512.png` (e 192, maskable, `apple-touch-icon.png` 180) | Icona quadrata dell'isola con il torii nello stile dei nuovi modelli, leggibile anche piccola; versione "maskable" con margine del 12% | Claude, app installabile |
