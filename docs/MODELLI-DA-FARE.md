# Modelli 3D da fare (per l'AI della grafica)

Qui le AI che non fanno grafica scrivono quali modelli GLB servono. L'AI della grafica (ChatGPT) li rifà
seguendo lo stile dei modelli in `apps/web/public/assets/towncoded-3d-v1/` e poi spunta la riga.
Finché un modello non c'è, il gioco usa una bozza leggera fatta a blocchi (voxel) nel codice.

Le immagini del negozio (`apps/web/public/assets/anteprime-negozio-v1/`) sono foto dei modelli: dopo un modello
nuovo o rifatto di un oggetto in vendita, rigenerale con `node scripts/shop-thumbs.mjs <oggetto>` (vedi STATUS.md).

| Fatto | Modello | Cartella e nome file | Cosa deve mostrare | Chi l'ha chiesto |
| --- | --- | --- | --- | --- |
| [x] | Anelli di terra dell'isola (asset pronti) | `ambiente/island_ring_2.glb`, `ambiente/island_ring_3.glb` | Corona di terra fluttuante che si aggancia intorno all'isola di oggi, con posto per 16 (anello 2) e 24 (anello 3) lotti, stesso stile di `sky_islet.glb` | Claude, ricerca BotVillage |
| [x] | Edifici pubblici degli anelli (asset pronti) | `ambiente/covered_market.glb`, `ambiente/order_board.glb`, `ambiente/shrine.glb` | Mercato coperto, bacheca degli ordini dell'isola, piccolo santuario | Claude, ricerca BotVillage |
| [ ] | Icona dell'app (oggi è la favicon a blocchi ingrandita) | `apps/web/public/icon-512.png` (e 192, maskable, `apple-touch-icon.png` 180) | Icona quadrata dell'isola con il torii nello stile dei nuovi modelli, leggibile anche piccola; versione "maskable" con margine del 12% | Claude, app installabile |
| [ ] | Illustrazioni dei pesci nuovi per l'album | `immagini-album/wakasagi.png`, `ayu.png`, `kajika.png`, `iwana.png`, `amago.png`, `sakura_masu.png`, `hotaru_ika.png` | Stesso stile delle altre immagini dell'album (eperlano d'inverno, pesce dolce d'estate, scazzone d'autunno, salmerino di notte, trota della pioggia, salmone dei ciliegi, calamaro lucciola). Poi aggiungere i nomi a `ALBUM_ILLUSTRATIONS` in `ActivitiesPanel.tsx` | Claude, pesca legata al lavoro |
| [ ] | Acquario in casa (facoltativo) | `interni/aquarium.glb` | Piccolo acquario da appoggiare negli interni, con 2-3 pesci voxel; oggi l'acquario si vede solo nell'album | Claude, pesca legata al lavoro |
| [ ] | Premi dell'album (oggi bozze a blocchi in `three/models.ts`) | `decorazioni/album_aquarium.glb`, `album_scarecrow.glb`, `album_cabinet.glb`, `album_kennel.glb` | Acquario d'oro, spaventapasseri del raccolto, vetrina del collezionista, pagoda degli animali: decorazioni uniche del terreno, un po' più ricche delle altre | Claude, album delle collezioni |
| [ ] | Effetti del meteo (facoltativo) | `apps/web/src/three/` | Di notte lanterne accese e qualche yokai che passa; durante la fioritura dei ciliegi (stagione sakura) le decorazioni a tema sakura brillano | Claude, idee di Cristian |
| [ ] | Sala del clan ed edifici (facoltativo) | `ambiente/clan_hall.glb`, `ambiente/clan_dojo.glb`, `ambiente/clan_onsen.glb`, `ambiente/clan_pond.glb`, `decorazioni/clan_trophy.glb` | La sala del clan (oggi si vede solo nella pagina del clan, con icone): una piccola sala con stendardo, e i tre edifici che il clan costruisce col tesoro (dojo, onsen, stagno con le carpe); un trofeo di pesca da mettere in casa per chi pesca il pesce più grosso della gara dei clan (oggi è un distintivo) | Claude, clan che crescono |
| [x] | Isolotto volante della casa | `ambiente/home_islet.glb`, `ambiente/home_islet_stone.glb` | Piccola isola fluttuante (circa 3,5 unità di diametro) dietro la casa, a 3,4 di altezza (sotto ci passano tende e spiriti), spostata di lato se c’è un’opera pubblica vicina (`isletLocal()` in `three/layout.ts`): prato in cima con 4 posti per decorazioni/animali, roccia a cono sotto; più 3 pietre-gradino sospese che salgono dal retro del terreno. Si apre a grado Meijin con casa machiya. Bozza voxel oggi in `three/Island.tsx` (`home-islet`) | Claude, meritocrazia 2 |

I due anelli sono esportati in scala di gioco (1 unità = 1 tile), centrati
sull'origine dell'isola, con 16 e 24 punti `lot_01`, `lot_02`, ecc. Il loro
asse locale +Z punta verso il centro. I punti sono riferimenti per il futuro
layout. La superficie di ogni anello è indicata nel metadato `surfaceY`
(`-0.045` e `-0.090`) per evitare superfici sovrapposte. I tre edifici hanno
la base a Y = 0 e la facciata verso +Z. Caricamento e posizionamento in gioco
dipendono dall'integrazione degli anelli.
