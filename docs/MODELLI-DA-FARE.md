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
| [x] | Icona dell'app e favicon | `apps/web/public/icon-512.png` (e 192, maskable, `apple-touch-icon.png` 180) | Icona quadrata dell'isola con il torii nello stile dei nuovi modelli, leggibile anche piccola; versione "maskable" con margine del 12% | Claude, app installabile |
| [x] | Illustrazioni dei pesci nuovi per l'album | `immagini-album/wakasagi.png`, `ayu.png`, `kajika.png`, `iwana.png`, `amago.png`, `sakura_masu.png`, `hotaru_ika.png` | Stesso stile delle altre immagini dell'album (eperlano d'inverno, pesce dolce d'estate, scazzone d'autunno, salmerino di notte, trota della pioggia, salmone dei ciliegi, calamaro lucciola). Poi aggiungere i nomi a `ALBUM_ILLUSTRATIONS` in `ActivitiesPanel.tsx` | Claude, pesca legata al lavoro |
| [x] | Acquario in casa (facoltativo) | `interni/aquarium.glb`, `AquariumFishModel.tsx` | Vasca domestica laccata con tre posti; la stanza dell’acquario ne ospita sei. I pesci hanno forme, pinne, macchie e nuoto riconoscibili per specie. | Claude, pesca legata al lavoro |
| [x] | Premi dell'album | `decorazioni/album_aquarium.glb`, `album_scarecrow.glb`, `album_cabinet.glb`, `album_kennel.glb` | Acquario d'oro, spaventapasseri del raccolto, vetrina del collezionista, pagoda degli animali: decorazioni uniche del terreno, un po' più ricche delle altre | Claude, album delle collezioni |
| [x] | Effetti del meteo (facoltativo) | `SeasonalDrift.tsx`, `EveningSpirits.tsx`, `Landmarks.tsx` | Lanterne accese e fuochi fatui al crepuscolo. In stagione i fiori di sakura si illuminano, e fiocchi, petali e foglie seguono anche gli anelli esterni. | Claude, idee di Cristian · rifinitura del 2026-12-10 |
| [x] | Sala del clan ed edifici (facoltativo) | `ambiente/clan_hall.glb`, `ambiente/clan_dojo.glb`, `ambiente/clan_onsen.glb`, `ambiente/clan_pond.glb`, `decorazioni/clan_trophy.glb` | Sala con stendardo, dojo, onsen, stagno con le koi e trofeo esposto nel cortile del clan vincitore. | Claude, clan che crescono |
| [ ] | Trofeo di pesca in casa (facoltativo) | `decorazioni/clan_trophy.glb` (modello pronto) | Collegare il trofeo all’arredo personale del vincitore, se sarà previsto dal gioco. | Claude, clan che crescono |
| [x] | Isolotto volante della casa | `ambiente/home_islet.glb`, `ambiente/home_islet_stone.glb` | Piccola isola fluttuante (circa 3,5 unità di diametro) dietro la casa, a 3,4 di altezza (sotto ci passano tende e spiriti), spostata di lato se c’è un’opera pubblica vicina (`isletLocal()` in `three/layout.ts`): prato in cima con 4 posti per decorazioni/animali, roccia a cono sotto; più 3 pietre-gradino sospese che salgono dal retro del terreno. Si apre a grado Meijin con casa machiya. Bozza voxel oggi in `three/Island.tsx` (`home-islet`) | Claude, meritocrazia 2 |
| [x] | Oggetti in edizione limitata (12) | `catalogo/ltd_*.glb` (id in `catalog.ts`, campo `drop`; registrarli in `three/graphics.ts`) | Dicembre: lanterna di neve, camelia d’inverno, volpe delle nevi. Gennaio: kadomatsu, aquilone del drago d’oro, gru della fortuna. Febbraio: pruno in fiore, altare oni del Setsubun, tanuki d’argento. Marzo: bambole hina, portale di sakura, coniglio di sakura. Più ricchi degli oggetti normali; poi le anteprime del negozio | Claude, spendere Ki |
| [x] | Edizioni limitate di aprile 2027 | `catalogo/ltd_kiri_seed_chest.glb`, `catalogo/ltd_nishijin_loom.glb`, `catalogo/ltd_uguisu.glb` | Cassetta di paulonia con bustine dipinte, telaio in legno con broccato indaco e oro, uguisu con testa e coda animate. Anteprime del negozio rigenerate. | Richiesta edizioni limitate del 2026-12-10 |
| [x] | Aure (8) e scie (5) dello spirito | `SpiritAuraDesigns.ts`, `SpiritTrailDesigns.ts` (mesh procedurali) | Aure dei petali di sakura, delle lucciole e dei fuochi kitsunebi, dorata, cremisi, azzurra, del tuono e sovrana; scie di foglie, scintille, inchiostro, polvere di stelle e drago del cielo. Gli ID del catalogo restano identici e le anteprime del negozio sono state rigenerate. | Claude, spendere Ki · rifinitura del 2026-12-08 |
| [x] | Stanze e piani della casa | `interni/room_*.glb`, `catalogo/floor_1.glb`, `catalogo/floor_2.glb` | Engawa (veranda), stanza del tè, studio, stanza acquario, onsen, stanza del cielo; piano 1 e 2 sono livelli degli interni (si vedono nella vista interna, non fuori: non confonderli con i piani della pagoda) | Claude, spendere Ki |
| [x] | Carte da gioco del blackjack | `apps/web/public/assets/carte/` (SVG o PNG) | 52 carte e un dorso, stile hanafuda/carta di riso; con semi e valori vettoriali leggibili a 34 px | Claude, spendere Ki |
| [x] | Pacco da consegna | `ambiente/delivery_parcel.glb` | Pacco legato con nastro, etichetta e sigillo. È proporzionato alle mani dello spirito durante il tragitto alla bacheca degli ordini. | Rifinitura del 2026-12-08 |
| [x] | Terminale dello spirito al lavoro | `ambiente/work_terminal.glb` | Portatile in miniatura con tastiera e schermata accesa. Compare davanti allo spirito quando lavora da fermo. | Rifinitura del 2026-12-08 |
| [x] | Botteghe dei mestieri | `botteghe/*.glb` | Fucina, scriptorium, biblioteca, atelier, osservatorio, torre di guardia e carretto. Insegne, lanterne, stendardi e fregi mostrano la crescita della bottega. | Rifinitura del 2026-12-09 |
| [x] | Grande ciliegio della piazza | `ambiente/plaza_sakura.glb` | Rami scolpiti, radici, corda di paglia e fiori. La chioma diventa verde in estate e ramata in autunno. In inverno la neve si posa sui rami spogli. | Rifinitura del 2026-12-09 |
| [x] | Sorgenti, cascate, scogliera e neve sulle case | `IslandFalls.tsx`, `DioramaRain.tsx`, `RoofSnow.ts` | Le cascate scorrono dal bordo esterno, con rocce e nebbiolina. La pioggia forma pozzanghere. La neve colora i tetti dettagliati e gli anelli di terra. | Rifinitura del 2026-12-09 |
| [x] | Opere pubbliche e cortili | `luoghi/*.glb`, `Landmarks.tsx`, `RingGardens.tsx` | Pozzo, bacheca, santuario, vicolo del ramen, onsen, sala giochi, grande torii, pagoda, ponte, lanterna e cantieri pubblici e residenziali. Nuovi edifici e cortili del mercato, degli ordini e del santuario degli anelli. | Rifinitura del 2026-12-10 |
| [x] | Traghetto e luoghi degli eventi | `luoghi/*.glb`, `SpecialNights.tsx` | Traghetto con vela in tessuto e molo sul bordo esterno, mercante viandante, bancarella notturna e lanterna dei desideri. | Rifinitura del 2026-12-10 |

I due anelli sono esportati in scala di gioco (1 unità = 1 tile), centrati
sull'origine dell'isola, con 16 e 24 punti `lot_01`, `lot_02`, ecc. Il loro
asse locale +Z punta verso il centro. I punti sono riferimenti per il futuro
layout. La superficie di ogni anello è indicata nel metadato `surfaceY`
(`-0.045` e `-0.090`) per evitare superfici sovrapposte. I tre edifici hanno
la base a Y = 0 e la facciata verso +Z. Caricamento e posizionamento in gioco
dipendono dall'integrazione degli anelli.
