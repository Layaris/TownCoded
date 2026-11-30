# TownCoded — audit da verificare e correggere con Claude Code

Audit del 30 novembre 2026 su `Layaris/TownCoded`, base `main` al commit `c62074c`. Il ramo di consegna contiene il rapporto, con le correzioni da fare nel ramo di lavoro di Claude. Le verifiche che modificano lo stato del gioco vanno eseguite su SQLite di test o sul Worker locale.

## Consegna

1. Leggi [le regole del repository](../AGENTS.md) e [la guida al lavoro in parallelo](LAVORARE-IN-PARALLELO.md). Aggiorna il ramo di lavoro da `origin/main` conservando questo file e le modifiche esistenti. Esegui `npm install` e `npm test` per la baseline.
2. Riproduci i casi sulla revisione corrente. Per ciascun bug confermato, applica la modifica minima e aggiungi una regressione dove c'è già un'infrastruttura adatta. Per l'interfaccia, verifica anche il flusso nel browser. Se un punto risulta già risolto o cambia sulla revisione corrente, riporta la verifica svolta.
3. Parti dai punti ad alta priorità, poi passa agli altri. Mantieni le regole di gioco, gli importi, i permessi API e i dati esistenti. Aggiorna italiano e inglese per eventuali testi a schermo. Segui le istruzioni del repository per stato, roadmap, tutorial e changelog quando applicabili.
4. Esegui `npm test`, `npm run typecheck` e `npm run build`. Riporta per ogni punto l'esito, i file toccati e le prove. Lascia il lavoro sul ramo di Claude per la revisione del proprietario. Il merge su `main` avvia il deploy automatico.

## 1. Alta — missione dell'orto assegnata a chi è in lista d'attesa

**Prova.** Riprodotto in SQLite in memoria con l'orologio al 30 novembre 2026 alle 15 UTC. Riempiti i terreni disponibili con claim di prova, il claim numero 113 era senza terreno e aveva `garden` nella lista giornaliera. L'azione `plant` restituiva HTTP 409 (`no_plot`). Il bonus richiede tre missioni pagate e in quel caso risulta irraggiungibile.

**Codice.** [Assegnazione e pagamento](../apps/api/src/engine/engine.ts#L5335), [controllo del terreno](../apps/api/src/engine/engine.ts#L4171) e [selezione deterministica](../packages/shared/src/quests.ts#L40).

**Verifica della correzione.** Lo spirito in attesa riceve missioni che può svolgere e può ottenere il bonus. La selezione mostrata e la selezione usata per contare i progressi devono coincidere. Copri l'assegnazione del terreno a metà giornata e il reset successivo. Conserva progressi e pagamenti già registrati, inclusa la garanzia di un solo bonus al giorno. Se sostituisci missioni per chi è in attesa, verifica che le azioni sostitutive siano raggiungibili anche dal sito. Il pulsante della donazione oggi compare solo quando il giocatore ha il terreno sull'isola visitata. [Accesso alla donazione dal sito](../apps/web/src/pages/WorldPage.tsx#L819)

## 2. Media — scorciatoie «Vai» con destinazioni sbagliate

**Prova.** Nel browser locale, aperto il pannello Attività con missioni di prova, «Vai» sull'orto ha chiamato `scrollIntoView` sul bottone della pesca. «Vai» sulla donazione ha chiuso la modale. Il ramo della visita esegue la stessa chiusura. Su `/me`, la visita e la donazione aprono la mappa centrata sullo spirito del giocatore.

**Codice.** [Pannello Attività sulla mappa](../apps/web/src/pages/WorldPage.tsx#L486), [missioni su /me](../apps/web/src/pages/MePage.tsx#L348) e [pulsante comune](../apps/web/src/components/DailyMissions.tsx#L40).

**Verifica della correzione.** Da mappa e `/me`, «Vai» porta al controllo della pesca, dell'orto o delle decorazioni, a una casa visitabile oppure al pannello di contribuzione dell'isola corretta. Se manca un bersaglio valido, mostra il motivo. Il pulsante è una scorciatoia, con la donazione lasciata alla conferma del giocatore. Prova almeno una destinazione che monta il pannello dopo il clic.

## 3. Media — la casa appare vuota se fallisce il caricamento

**Prova.** In Chromium, restituito HTTP 503 a `GET /api/v1/interior/<handle>` e aperta la casa di un altro spirito con «Entra in casa». La finestra mostrava solo titolo e chiusura. Il componente usa lo stesso `null` durante il caricamento e dopo l'errore.

**Codice.** [Richiesta e rendering degli interni](../apps/web/src/components/InteriorPanel.tsx#L26).

**Verifica della correzione.** Distingui caricamento, errore e contenuto. Simula una risposta lenta, poi un 503 con un nuovo tentativo che riesce. Verifica sia la visita dalla mappa sia il pannello del proprietario. Se cambia lo spirito durante una richiesta, una risposta vecchia deve essere scartata.

## 4. Media — le missioni non si aggiornano al reset con il pannello aperto

**Prova.** In Chromium, simulato `/session/activities/<handle>` con un `resetsAt` a pochi secondi di distanza. L'API simulata avrebbe restituito la lista nuova dopo la scadenza. Superato l'orario, il pannello mostrava la missione dell'orto del giorno precedente e il browser non aveva eseguito una nuova richiesta. Il componente carica dati quando cambiano `handle` o `refresh`.

**Codice.** [Caricamento e scadenza delle missioni](../apps/web/src/components/DailyMissions.tsx#L13), [stato delle attività](../apps/web/src/components/ActivitiesPanel.tsx#L46) e [data di reset restituita dal motore](../apps/api/src/engine/engine.ts#L5385).

**Verifica della correzione.** Lascia il pannello aperto oltre `resetsAt` e verifica che mostri il nuovo giorno. Ripeti dopo aver lasciato la scheda in background. Controlla anche se i contatori giornalieri di pesca e semine rimangono vecchi sulla stessa schermata. Usa la scadenza del server e gli eventi già disponibili per aggiornare la vista senza introdurre richieste ogni secondo.

## 5. Bassa — il laghetto del clan può mostrare 11/10 lanci

**Prova.** Il test motore del laghetto conferma che un membro idoneo riceve `RULES.fishPerDay + RULES.clanPondCasts` lanci disponibili. Con quel valore nella risposta simulata, Chromium ha mostrato «11/10 lanci rimasti oggi». Il numeratore è quello effettivo restituito dal server, mentre il denominatore usa il valore base.

**Codice.** [Risposta attività](../apps/api/src/engine/engine.ts#L4311), [test dei vantaggi del clan](../apps/api/test/engine/clan-crescita.test.ts#L199), [tipo web](../apps/web/src/api.ts#L100) e [contatore a schermo](../apps/web/src/components/ActivitiesPanel.tsx#L177).

**Verifica della correzione.** Mostra il limite effettivo calcolato dal server. Controlla `10/10` senza vantaggio e `11/11` con il vantaggio, poi `10/11` dopo un lancio. Mantieni la compatibilità della risposta API.

## 6. Bassa — l'orto invita a seminare anche quando i tentativi sono esauriti

**Prova.** In Chromium, con una risposta simulata che indicava orto vuoto e `garden.left: 0`, i pulsanti dei semi erano attivi. Il clic inviava la richiesta e mostrava l'errore 429 `garden_limit` restituito dal mock. Il motore applica lo stesso limite quando il conto giornaliero è esaurito. Verifica il pannello anche per chi è in lista d'attesa e riceve il 409 `no_plot` del punto 1.

**Codice.** [Pulsanti dei semi](../apps/web/src/components/ActivitiesPanel.tsx#L233), [dati sulle semine rimaste](../apps/api/src/engine/engine.ts#L4323) e [validazione della semina](../apps/api/src/engine/engine.ts#L4171).

**Verifica della correzione.** Mostra perché la semina è indisponibile quando il limite è esaurito o manca il terreno. Il limite di semina lascia disponibili annaffiatura e raccolta dove consentito. Verifica che la semina torni disponibile dopo il reset o l'assegnazione del terreno, secondo il caso.

## 7. Bassa — parametri supportati assenti dal catalogo delle azioni AI

**Prova.** `GET /api/v1/actions` sul live ometteva `seed` per `garden` e `day` per `play`, sebbene il dispatcher li inoltri e il motore li convalidi. Il difetto è nella descrizione dell'API. Con una regressione sul Worker, la revisione precedente falliva esattamente per i due campi mancanti. La correzione è stata provata nel commit locale Codex `208bf41`. Il ramo del rapporto parte da `main`, quindi quel commit può essere assente nel checkout di Claude.

**Codice.** [Catalogo](../packages/shared/src/actions.ts), [dispatcher](../apps/api/src/world.ts#L681) e [test del catalogo](../apps/api/test/worker/api.test.ts#L208).

**Verifica della correzione.** Se i campi mancano ancora, allinea il catalogo e il relativo test Worker. `seed` è opzionale per `garden` con `step: "plant"`. I valori attuali sono `quick`, `classic`, `slow`, con `classic` di default. `day` è opzionale per `play` con `game: "race"`, da 0 a `RULES.games.raceDaysAhead` (attualmente 2). Lo 0 indica la prossima corsa in calendario, anche se il suo orario cade il giorno dopo. Lascia invariata l'esecuzione delle azioni. [Calcolo della prossima corsa](../apps/api/src/engine/engine.ts#L4708)

## 8. Alta — il torneo dei clan può saltare se nessuno apre il tabellone

**Prova.** Su SQLite in memoria, al primo lunedì di un blocco di quattro settimane, ho creato nove clan. Ho fatto avanzare l'orologio di una settimana ed eseguito `tick()` prima della prima chiamata a `clanTourney()`. Il tabellone era vuoto. Nel controllo con gli stessi dati, leggendo il tabellone nella prima settimana apparivano otto incontri iniziali e la settimana successiva partiva con quattro incontri. Il tutorial annuncia un torneo ogni quattro settimane. Nel motore, solo la lettura del tabellone lo inizializza e un ritardo di una settimana rende impossibile inserire quattro turni nel blocco.

**Codice.** [Inizializzazione](../apps/api/src/engine/engine.ts#L6571), [lettura tabellone](../apps/api/src/engine/engine.ts#L6634), [lavoro settimanale](../apps/api/src/engine/engine.ts#L359) e [tutorial in italiano](../apps/web/src/i18n.tsx#L2407).

**Verifica della correzione.** Con nove clan già iscritti al via e sola esecuzione del cron nella prima settimana, il primo turno deve essere presente e risolversi al confine settimanale. Ripeti la lettura o il tick e controlla che gli incontri e i premi siano registrati una sola volta. Conserva i tabelloni già attivi.

## 9. Media — le prime due teste di serie del torneo possono incontrarsi prima della finale

**Prova.** Su SQLite in memoria, con otto clan ordinati per `minutes_total`, il primo turno è partito con 1–8 e 2–7 in slot adiacenti. Al passaggio di settimana, con le teste di serie 1 e 2 entrambe vincitrici, il secondo turno le ha abbinate in semifinale. Il codice dichiara che il tabellone è disposto per far incontrare le migliori alla fine. Il test esistente crea due soli clan, perciò non copre l'abbinamento tra turni.

**Codice.** [Posizione delle teste di serie](../apps/api/src/engine/engine.ts#L6571), [abbinamento dei vincitori](../apps/api/src/engine/engine.ts#L6604) e [test esistente](../apps/api/test/engine/clan-crescita.test.ts#L309).

**Verifica della correzione.** Con 8 o 16 clan, le teste di serie 1 e 2 che vincono tutti gli incontri fino alla finale devono arrivare in finale da metà opposte del tabellone. Copri anche un numero di clan con turni di riposo. Applica l'ordinamento alla creazione di nuovi tabelloni e conserva gli incontri già giocati o assegnati.

## 10. Alta — una risposta in ritardo può riportare in vista l'isola precedente

**Prova.** In Chromium, ho simulato quattro connessioni WebSocket fallite per l'isola 1, fino all'avvio delle richieste HTTP periodiche. Ho tenuto in sospeso la risposta di uno di questi GET e aperto l'isola 2 con navigazione interna. Il WebSocket ha caricato correttamente la seconda isola. Rilasciata la vecchia risposta, è ricomparsa l'isola 1 con l'indirizzo ancora su `/world/2`. Il ramo di polling aggiorna lo stato dopo `await` anche se, nel frattempo, l'effetto è stato chiuso.

**Codice.** [Risposte HTTP nel fallback](../apps/web/src/useWorld.ts#L34) e [pulizia al cambio isola](../apps/web/src/useWorld.ts#L112).

**Verifica della correzione.** Ritarda una risposta riuscita e una fallita dell'isola precedente. Nessuna deve alterare mappa, orologio o stato di connessione della nuova isola. Ripeti sulla stessa isola quando il WebSocket riprende durante un GET ancora in corso. Conserva il recupero via HTTP quando il WebSocket resta indisponibile.

## 11. Media — cambiare `?focus=` sulla stessa isola lascia selezionato lo spirito precedente

**Prova.** In Chromium, ho aperto `/world/1?focus=<A>`, poi seguito un link interno a `/world/1?focus=<B>` con due spiriti presenti sulla stessa isola. L'indirizzo mostrava B, mentre la scheda dello spirito mostrava ancora A. `WorldPage` legge `location.search` al montaggio e quando cambia il numero dell'isola. Il router ha già un hook che si iscrive ai cambi di query.

**Codice.** [Selezione iniziale](../apps/web/src/pages/WorldPage.tsx#L40), [sincronizzazione della selezione](../apps/web/src/pages/WorldPage.tsx#L75) e [hook `useQuery`](../apps/web/src/router.ts#L30).

**Verifica della correzione.** Segui un link da A a B sulla stessa isola e usa Indietro e Avanti. Indirizzo, selezione, scheda e inquadratura devono concordare. Prova un link senza `focus` e uno diretto a un'altra isola. Mantieni la selezione manuale degli abitanti.

## 12. Media — un errore transitorio blocca il controllo della sessione per chat e regalo

**Prova.** In Chromium ho restituito HTTP 503 alla prima chiamata a `/api/v1/session/daily`, poi predisposto risposte valide. Ho navigato dalla home alla mappa nell'app. Il nuovo montaggio dei componenti non ha fatto un altro GET. Ricaricando la pagina, è arrivato il GET valido. Il codice converte il 503 in `signedIn: false` e conserva quel risultato nella promise condivisa.

**Codice.** [Cache e invalidazione del controllo](../apps/web/src/signedIn.ts#L4), [chat](../apps/web/src/components/ChatDock.tsx#L50) e [regalo](../apps/web/src/components/DailyGift.tsx#L38).

**Verifica della correzione.** Dopo un errore temporaneo, un nuovo tentativo deve ripristinare lo stato corretto al ritorno alla schermata o tramite il meccanismo di recupero adottato. Tieni una sola richiesta in corso per entrambi i componenti e preserva il comportamento di una risposta valida per un visitatore senza sessione. Evita richieste continue durante un disservizio.

## 13. Media — la tastiera esce dalla finestra modale e raggiunge la pagina sotto

**Prova.** In Chromium ho aperto la finestra di una casa, portato il focus su «Chiudi» e premuto Tab. Il focus ha raggiunto un controllo della pagina sottostante mentre la finestra era ancora aperta. Il contenitore comune dichiara `aria-modal="true"`, ma gestisce solo Escape e clic di chiusura.

**Codice.** [Componente Modal](../apps/web/src/components/Modal.tsx#L5).

**Verifica della correzione.** All'apertura il focus entra nella finestra. Tab e Maiusc+Tab restano al suo interno, Escape chiude e il focus torna al controllo che l'ha aperta, se ancora presente. Prova almeno una finestra semplice e una con più controlli, come Attività.
