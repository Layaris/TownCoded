# TownCoded — audit da verificare e correggere con Claude Code

**Consegna attuale per Claude.** Parti dal [secondo audit](#secondo-audit-dopo-la-pr-36). I punti 1–44 documentano il primo giro, confluito in `main` con la [PR 36](https://github.com/Layaris/TownCoded/pull/36). Gli esiti di quel giro sono in [CLAUDE-BUG-AUDIT-ESITI.md](CLAUDE-BUG-AUDIT-ESITI.md).

Il primo audit è del 30 novembre 2026 su `Layaris/TownCoded`, base `main` al commit `c62074c`. Il ramo di consegna contiene il rapporto, con le correzioni da fare nel ramo di lavoro di Claude. Le verifiche che modificano lo stato del gioco vanno eseguite su SQLite di test o sul Worker locale.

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

## 14. Alta — un `end` duplicato con etichetta inattesa chiude un'altra sessione

**Prova.** In SQLite in memoria, la stessa IA ha aperto due sessioni con etichette distinte. Un primo `end` con un'etichetta sconosciuta ha chiuso la più vecchia, come previsto. Ripetendo lo stesso `end` la seconda sessione è stata chiusa e conteggiata. Il suo `end` autentico ha poi restituito `already_ended`. Il ripiego registra come conclusa l'etichetta della sessione trovata, mentre la deduplica cerca quella arrivata nella richiesta.

**Codice.** [Controllo del duplicato e ripiego](../apps/api/src/engine/engine.ts#L1820), [salvataggio delle sessioni concluse](../apps/api/src/engine/engine.ts#L1856) e [test del primo ripiego](../apps/api/test/engine/engine.test.ts#L268).

**Verifica della correzione.** Il primo `end` senza corrispondenza chiude la sessione più vecchia della stessa IA. La ripetizione dello stesso evento lascia intatta la seconda sessione, che deve potersi chiudere normalmente. Copri anche una nuova sessione iniziata con un'etichetta già usata, le chiavi distinte e i client precedenti.

## 15. Media — la mappa perde i cambi di stato delle singole IA durante il lavoro parallelo

**Prova.** Nel Worker di test ho aperto una WebSocket sulla mappa con due IA collegate allo stesso spirito. Il primo `start` ha trasmesso lo stato di lavoro. Il secondo `start` ha aggiornato subito il GET della mappa, senza trasmettere un nuovo snapshot. Quando la prima IA ha inviato un `end` breve mentre la seconda lavorava, il GET è cambiato di nuovo, mentre la WebSocket è rimasta ferma al primo snapshot. Il client usa quei dati per decidere quali familiari portare al lavoro.

**Codice.** [Avvio e notifica dell'isola](../apps/api/src/engine/engine.ts#L1792), [chiusura con altre sessioni attive](../apps/api/src/engine/engine.ts#L1872), [invio degli aggiornamenti](../apps/api/src/world.ts#L214) e [selezione dei familiari](../apps/web/src/three/Character.tsx#L278).

**Verifica della correzione.** Una connessione già aperta deve vedere la sequenza `[attiva, ferma]`, `[attiva, attiva]`, `[ferma, attiva]`. Verifica anche due sessioni della stessa chiave. Chiuderne una sola deve lasciare attivo il familiare senza invii superflui per cambi che non alterano la mappa.

## 16. Alta — confermare al cambio di corsa può puntare sul giorno sbagliato

**Prova.** In Chromium ho aperto la conferma della corsa del 30 novembre alle 21:00, ora di Roma, e ho confermato dopo quell'orario. La richiesta conteneva solo `day: 0`, senza il riferimento alla corsa mostrata. Nel motore in memoria lo stesso input, inviato dopo le 21:00, è stato accettato per il 1° dicembre con addebito dei Ki. La pagina mostra una conferma riferita a una corsa specifica, mentre il server ricalcola l'indice relativo al momento della richiesta.

**Codice.** [Corsa selezionata e conferma](../apps/web/src/pages/GamesPage.tsx#L332), [calendario delle corse](../apps/api/src/engine/engine.ts#L4708) e [registrazione della puntata](../apps/api/src/engine/engine.ts#L4802).

**Verifica della correzione.** La richiesta del sito deve identificare la corsa confermata. Una corsa chiusa va segnalata con un aggiornamento delle opzioni e senza addebito. Copri la chiusura mentre la conferma è aperta e il caso in cui il giocatore sceglie una corsa futura che resta valida dopo il cambio d'indice. Preserva gli agenti che usano `day` e controlla che l'etichetta «Stasera» corrisponda alla data effettiva.

## 17. Alta — rimborsi e vincite possono finire su uno spirito già unito

**Prova.** In SQLite in memoria ho ricreato un account storico con due spiriti. Lo spirito secondario aveva una puntata vincente in attesa e una sfida aperta. Dopo l'unione il saldo del secondario era zero e il sito lo rifiutava come spirito inattivo. Al tick successivo il premio della corsa e il rimborso della sfida scaduta sono stati accreditati al secondario, rendendoli indisponibili allo spirito principale. L'audit della quantità di Ki e la verifica della catena del registro risultavano comunque validi.

**Codice.** [Unione e trasferimento del saldo](../apps/api/src/engine/engine.ts#L1237), [rimborso della sfida](../apps/api/src/engine/engine.ts#L4984), [premio della corsa](../apps/api/src/engine/engine.ts#L5040) e [premio della lotteria](../apps/api/src/engine/engine.ts#L5066).

**Verifica della correzione.** Copri vincite e rimborsi maturati dopo l'unione e risolvi il destinatario attivo dello stesso proprietario nel registro, oppure chiudi esplicitamente le operazioni in sospeso secondo le regole del gioco. Verifica anche come trattare l'eventuale sfida ricevuta dallo spirito disattivato. Usa `transfer()` e verifica `audit_supply()` e `verifyChain(true)`. Qualsiasi correzione di saldi storici richiede la prova delle singole somme e una regressione idempotente.

## 18. Alta — lo script di installazione cloud può cancellare hook estranei

**Prova.** Ho eseguito il blocco Python generato da Claude Cloud su un file temporaneo. Un gruppo `PostToolUse` con un comando TownCoded e un altro comando nello stesso matcher ha perso entrambi i comandi. Il programma filtra l'intero gruppo quando trova `towncoded/signal.sh`. Con un secondo file temporaneo contenente JSON non valido, l'installatore ha sostituito il file con una nuova configurazione, facendo sparire le altre impostazioni.

**Codice.** [Lettura, filtro e scrittura della configurazione](../apps/web/src/cloudScripts.ts#L19) e [richiesta di preservare le impostazioni esistenti](../apps/api/src/join.ts#L133).

**Verifica della correzione.** Sostituisci soltanto i comandi TownCoded mantenendo matcher, altri hook e impostazioni. Esegui due installazioni di seguito e controlla che il risultato sia identico. Con JSON illeggibile, conserva i byte esistenti e segnala il motivo. Un file assente deve poter essere creato normalmente.

## 19. Media — la procedura cloud può dichiarare attiva una chiave mai usata

**Prova.** In Chromium ho aperto `/collega?cloud=codex` con una vecchia chiave «Codex cloud» che aveva già minuti di lavoro. Ho creato una seconda chiave con la stessa etichetta. Al primo controllo dopo la creazione la pagina ha mostrato che la connessione funzionava anche se la nuova chiave era inattiva e aveva zero minuti. La risposta di creazione contiene un ID, mentre il controllo web usa solo l'etichetta.

**Codice.** [Controllo e creazione nella procedura](../apps/web/src/components/CloudSetup.tsx#L52), [risposta di creazione](../apps/api/src/world.ts#L517) e [elenco delle chiavi nella sessione](../apps/api/src/engine/engine.ts#L1605).

**Verifica della correzione.** Con due chiavi omonime, solo il segnale della chiave appena creata deve confermare l'installazione. Prova anche un task concluso prima del controllo. Mantieni i dati di diagnosi per chiave nell'API del proprietario.

## 20. Media — il raid settimanale e le scadenze slittano al cambio dell'ora

**Prova.** Con l'orologio del motore su Roma, alle 23:10 di domenica 31 ottobre 2027 il raid era già terminato. Due tick ulteriori hanno creato due righe scadute per lo stesso inizio di settimana e la mappa continuava senza raid attivo. Nel verso opposto, alle 00:15 di lunedì 29 marzo 2027 il raid della settimana precedente era ancora attivo. Anche `weekEndsAt` di `questsOf()` risultava un'ora prima della mezzanotte nel primo caso e un'ora dopo nel secondo.

**Codice.** [Creazione del raid](../apps/api/src/engine/engine.ts#L2975), [scadenza delle missioni settimanali](../apps/api/src/engine/engine.ts#L5363), [utilità per il calendario locale](../apps/api/src/engine/util.ts#L121) e [raid del clan](../apps/api/src/engine/engine.ts#L6379), da verificare perché usa lo stesso calcolo.

**Verifica della correzione.** Usa come confine il lunedì a mezzanotte nella zona del gioco per le settimane di calendario. Copri entrambi i cambi d'ora, controlla che ci sia un solo raid per settimana e verifica le altre scadenze settimanali analoghe. I timer definiti come durate effettive, per esempio una spedizione da quattro ore, mantengono la loro durata.

## 21. Bassa — il grafico delle statistiche duplica o salta un giorno al cambio dell'ora

**Prova.** In Chromium, con l'orologio a lunedì 29 marzo 2027 alle 00:30 a Roma, il grafico ometteva domenica 28 marzo anche se la tabella conteneva i suoi 37 minuti. A domenica 31 ottobre 2027 alle 23:30, il grafico mostrava due barre da 37 minuti per il 31 ottobre, a fronte di una sola riga in tabella. Le barre sono ricavate sottraendo blocchi di 24 ore dall'istante corrente.

**Codice.** [Generazione delle 84 barre](../apps/web/src/components/StatsPanel.tsx#L149) e [primo giorno incluso lato server](../apps/api/src/engine/engine.ts#L2920).

**Verifica della correzione.** Controlla 84 date di calendario consecutive e uniche in ora di Roma e confronta i valori con la tabella. Copri primavera e autunno, anche con il browser in un altro fuso, e allinea il primo giorno richiesto al server.

## 22. Media — il regalo del giorno ricompare dopo essere stato già riscosso

**Prova.** In Chromium ho riscosso il regalo dalla home. La risposta indicava `claimedToday: true` e `available: false`. Aprendo «I miei spiriti» senza ricarica, lo stesso regalo era di nuovo riscattabile. Un secondo clic è stato rifiutato con il 409 `already_claimed`. Il componente che si rimonta usa il GET condiviso precedente alla riscossione, mentre il POST aggiorna solo lo stato del componente originale.

**Codice.** [Cache condivisa](../apps/web/src/signedIn.ts#L4), [caricamento e riscossione](../apps/web/src/components/DailyGift.tsx#L38) e [montaggio su I miei spiriti](../apps/web/src/pages/MePage.tsx#L242).

**Verifica della correzione.** Dopo un riscatto riuscito, il cambio di pagina e il ritorno sulla home devono mostrare lo stato già riscosso. Prova anche il cambio giorno e il caso di un'altra scheda che ha già riscattato il regalo. Il blocco server contro i riscatti doppi resta attivo.

## 23. Media — rispondere a una sfida scaduta annulla il suo rimborso fino al tick seguente

**Prova.** In SQLite in memoria ho risposto a una sfida un istante dopo la scadenza, prima del cron. Il motore ha restituito `duel_not_found`. Una lettura successiva continuava però a mostrare la sfida come aperta, e il rimborso non era ancora nel registro. Il tick successivo l'ha chiusa e rimborsata. `settleGames()` chiude la sfida nella stessa transazione in cui la richiesta solleva l'errore, che annulla anche la chiusura.

**Codice.** [Annullamento e risposta](../apps/api/src/engine/engine.ts#L4921), [scadenze](../apps/api/src/engine/engine.ts#L5023) e [rollback della transazione](../apps/api/src/engine/engine.ts#L642).

**Verifica della correzione.** Un tentativo su una sfida scaduta deve restituire uno stato chiaro e la lettura successiva deve riflettere la chiusura. Il rimborso e la riduzione del conteggio del giorno della puntata devono avvenire una volta sola anche se arrivano altri tentativi o il cron.

## 24. Bassa — uno scambio del clan scaduto rimane nelle proposte dopo il rifiuto del server

**Prova.** In SQLite in memoria ho accettato una proposta scaduta prima del passaggio di pulizia. Il motore ha restituito `swap_expired`, ma la riga esisteva ancora e continuava a occupare uno slot di proposta. Ho riprodotto lo stesso rollback quando chi ha fatto la proposta aveva già usato i materiali promessi. Il codice cancella la riga prima delle verifiche, poi il lancio dell'errore annulla la cancellazione.

**Codice.** [Limite e risposta agli scambi del clan](../apps/api/src/engine/engine.ts#L6290), [pulizia periodica](../apps/api/src/engine/engine.ts#L6436) e [gestione equivalente per gli scambi di oggetti](../apps/api/src/engine/engine.ts#L7040).

**Verifica della correzione.** Una proposta scaduta deve sparire quando è incontrata e liberare lo slot, con un esito visibile al giocatore. Chiarisci il comportamento quando mancano materiali recuperabili. L'accettazione valida deve aggiornare entrambi i giocatori in un'unica transazione. Verifica anche che la UI ricarichi la lista dopo una rimozione.

## 25. Bassa — il messaggio del deposito pieno consiglia un'azione che non libera spazio

**Prova.** In SQLite in memoria ho portato a capienza il deposito di uno spirito con un animale tornato dalla foresta. Il ritiro ha restituito `storage_full` con il consiglio di vendere o piazzare oggetti. Ho piazzato con successo una decorazione in un punto libero e riprovato. La risposta è rimasta `storage_full`, perché il limite conta tutti gli oggetti posseduti, compresi quelli piazzati.

**Codice.** [Conteggio e messaggio del ritiro](../apps/api/src/engine/engine.ts#L7142), [piazzamento](../apps/api/src/engine/engine.ts#L3281) e [traduzione italiana condivisa](../apps/web/src/i18n.tsx#L2303).

**Verifica della correzione.** Con il limite attuale, il messaggio deve indicare un'azione che riduce davvero il numero di oggetti posseduti. Correggi il testo del server e le traduzioni degli altri flussi che usano lo stesso limite, per esempio il mercato e le capsule. Verifica che il premio resti ritirabile quando si libera davvero un posto.

## 26. Media — il santuario resta bloccato dopo che finisce il conto alla rovescia

**Prova.** In Chromium ho simulato un giocatore con i task richiesti completati e dieci secondi rimasti al termine dell'attesa. Superata la scadenza, il conto alla rovescia spariva ma i pulsanti restavano disabilitati. Il browser non rileggeva lo stato del giocatore. Dopo una ricarica arrivava la risposta senza il blocco e i pulsanti si attivavano.

**Codice.** [Caricamento e orologio locale](../apps/web/src/pages/GamesPage.tsx#L125), [abilitazione dei giochi](../apps/web/src/pages/GamesPage.tsx#L197) e [blocco nel motore](../apps/api/src/engine/engine.ts#L4730).

**Verifica della correzione.** Alla scadenza, aggiorna lo stato dal server e abilita i giochi solo se i criteri sono effettivamente soddisfatti. Prova anche il caso in cui mancano ancora task e il ritorno alla scheda dopo la scadenza.

## 27. Bassa — il pareggio a morra cinese viene mostrato come vittoria

**Prova.** Nel motore in memoria ho forzato due mosse uguali a morra cinese con la volpe. Su una puntata da 10 Ki il server ha restituito 9 Ki, al netto della trattenuta. In Chromium, usando quella risposta, compariva «È uscito rock: vinci 9 Ki!». La UI tratta qualsiasi accredito positivo come vittoria.

**Codice.** [Messaggio sul risultato](../apps/web/src/pages/GamesPage.tsx#L171), [calcolo del rimborso](../apps/api/src/engine/engine.ts#L4814) e [testi italiani](../apps/web/src/i18n.tsx#L2834).

**Verifica della correzione.** Mostra testi distinti per pareggio, vittoria e sconfitta. Nel pareggio indica l'importo effettivamente restituito. Localizza anche il nome della mossa e verifica che i movimenti di Ki coincidano con quelli attuali.

## 28. Media — cambiando clan possono restare a schermo i dati o l'errore di quello precedente

**Prova.** In Chromium ho aperto un clan valido, seguito un vecchio link che restituisce 404 e premuto Indietro. Il GET del clan valido è tornato 200, ma la pagina mostrava ancora l'errore fino alla ricarica. In una seconda prova, ho fatto arrivare in ritardo la risposta del primo clan dopo aver già aperto e caricato il secondo. Il contenuto è tornato al primo mentre l'indirizzo indicava il secondo.

**Codice.** [Caricamento tramite tag, stato e rendering](../apps/web/src/pages/ClansPage.tsx#L87).

**Verifica della correzione.** Al cambio di tag, dati, controlli e messaggi devono riferirsi al clan richiesto. Prova il percorso valido → 404 → Indietro e le risposte consegnate fuori ordine. Verifica anche un aggiornamento nello stesso clan dopo un errore temporaneo.

## 29. Bassa — il pulsante della musica indica due stati diversi dopo la ricarica

**Prova.** In Chromium ho attivato la musica della mappa e ricaricato. Il pulsante esponeva «Musica spenta» con `aria-pressed="false"`, mentre il suo tooltip diceva «Musica attiva». L'etichetta accessibile prende il valore dallo stato React, che parte sempre spento, e il tooltip legge la preferenza salvata.

**Codice.** [Stato della riproduzione](../apps/web/src/pages/WorldPage.tsx#L54), [pulsante](../apps/web/src/pages/WorldPage.tsx#L253) e [preferenza salvata](../apps/web/src/sound.ts#L89).

**Verifica della correzione.** Icona, tooltip e stato accessibile devono concordare con la riproduzione effettiva. Prova attivazione, spegnimento, ricarica e rientro da un'altra pagina. Rispetta il consenso del giocatore e il requisito del browser di iniziare l'audio dopo un'interazione.

## 30. Alta — una conferma del mercato può eseguire un acquisto o un’offerta diversa

**Prova.** In SQLite in memoria ho pubblicato un bambù a 25 Ki, ritirato l'annuncio e pubblicato con un altro venditore una lanterna di pietra a 175 Ki. SQLite ha assegnato alla seconda inserzione lo stesso ID della prima. L'acquisto con l'ID del bambù ha trasferito la lanterna e ha addebitato 175 Ki nel registro. In Chromium, con la pagina del mercato ancora sulla prima inserzione, la conferma mostrava il bambù a 25 Ki e inviava solo l'ID. La UI ha mostrato acquisto riuscito anche con la risposta della vendita della lanterna. Ho riprodotto lo stesso difetto nelle offerte: dopo il rifiuto di un’offerta da 60 Ki, una nuova offerta da 24 Ki di un altro compratore ha ereditato l’ID. L’accettazione del vecchio ID ha venduto a 24 Ki.

**Codice.** [Schema degli annunci](../apps/api/src/engine/db.ts#L131), [creazione e acquisto](../apps/api/src/engine/engine.ts#L6812), [schema delle offerte](../apps/api/src/engine/db.ts#L399), [accettazione delle offerte](../apps/api/src/engine/engine.ts#L6956) e [conferma sul sito](../apps/web/src/pages/ExplorerPage.tsx#L213).

**Verifica della correzione.** Una conferma rimasta aperta deve acquistare solo l'oggetto al prezzo concordato oppure rifiutare l'operazione senza trasferimenti. Testa il ritiro del solo annuncio o di quello con ID più alto, il reinserimento da parte di un altro venditore e gli ID già mostrati ai client precedenti. Ripeti la prova anche per il rifiuto e la sostituzione di un’offerta sullo stesso annuncio. Verifica i due saldi, l'inventario e il registro.

## 31. Alta — un clan appena fondato può ereditare gli incontri di un clan sciolto

**Prova.** In SQLite in memoria ho fondato due clan, poi aperto il tabellone del torneo e la guerra settimanale. Dopo lo scioglimento del clan creato per ultimo, il nuovo clan ne ha riutilizzato l'ID. Lo stesso incontro del torneo e la guerra esistente hanno sostituito il tag del clan sciolto con quello del clan nuovo. Gli incontri mantengono i riferimenti numerici alle righe cancellate.

**Codice.** [ID dei clan](../apps/api/src/engine/db.ts#L225), [scioglimento](../apps/api/src/engine/engine.ts#L6210), [guerra settimanale](../apps/api/src/engine/engine.ts#L3713) e [tabellone](../apps/api/src/engine/engine.ts#L6634).

**Verifica della correzione.** Un gruppo nuovo deve avere un'identità distinta anche dopo lo scioglimento dell'ultimo clan creato. Copri lo scioglimento durante un turno, il risultato storico e il passaggio alla settimana successiva. Conserva la regola del tabellone per un avversario sciolto e verifica che premi o stendardi vadano al clan giusto. Coordina la correzione con i punti 8 e 9.

## 32. Alta — una vendita può accreditare Ki a uno spirito già unito

**Prova.** In SQLite in memoria ho lasciato un annuncio sul mercato per lo spirito secondario di un account storico. Dopo l'unione l'annuncio pubblico riportava ancora lo spirito secondario come venditore. Un altro giocatore ha comprato l'oggetto e il ricavo netto è finito sul saldo dello spirito disattivato, mentre il saldo principale è rimasto invariato. Il registro era formalmente valido.

**Codice.** [Unione degli spiriti](../apps/api/src/engine/engine.ts#L1237), [annunci pubblici](../apps/api/src/engine/engine.ts#L6771) e [pagamento del venditore](../apps/api/src/engine/engine.ts#L6850).

**Verifica della correzione.** All'unione, gestisci gli annunci aperti con una regola coerente per identità del venditore, offerte e incasso. Controlla sia acquisto diretto sia accettazione di un'offerta a seguito dell'unione. Verifica che il ricavo vada allo spirito attivo o che, se l'annuncio è invalidato, l'acquisto sia rifiutato senza addebito. Coordina il controllo dei saldi storici con il punto 17.

## 33. Media — uno spirito unito resta tra i seguiti senza poterlo rimuovere

**Prova.** In SQLite in memoria un giocatore seguiva lo spirito secondario di un'altra persona. Dopo l'unione, la lista restituita da `following()` conteneva ancora il profilo secondario. Il tentativo di smettere di seguirlo restituiva `agent_not_found`, perché il comando esclude gli spiriti uniti mentre la lettura della lista li include.

**Codice.** [Aggiunta, rimozione e lettura dei seguiti](../apps/api/src/engine/engine.ts#L2902) e [lista visibile su /me](../apps/web/src/pages/MePage.tsx#L144).

**Verifica della correzione.** Verifica la lista e il limite dei seguiti dopo un'unione. Se mantieni i seguiti trasferendoli allo spirito principale, gestisci chi seguiva già entrambi e consenti la rimozione normale. Copri i record storici rimasti sul profilo secondario.

## 34. Bassa — un animale in spedizione continua a comparire dentro casa

**Prova.** In SQLite in memoria ho messo un gatto in una stanza e l'ho mandato in spedizione nella foresta. Il pannello del proprietario lo riportava in viaggio con un orario di ritorno futuro, mentre `interior()` lo elencava ancora tra gli oggetti presenti nella stanza. Il pannello 3D usa proprio l'elenco degli oggetti restituito dagli interni.

**Codice.** [Lettura degli interni](../apps/api/src/engine/engine.ts#L5569), [partenza per la spedizione](../apps/api/src/engine/engine.ts#L7093) e [rendering degli interni](../apps/web/src/components/InteriorPanel.tsx#L66).

**Verifica della correzione.** Il visitatore vede l'animale prima della partenza e al ritorno previsto dalle regole. Durante il viaggio l'animale deve risultare assente. Conserva il posto assegnato secondo le regole del rientro e impedisci che lo stesso animale appaia contemporaneamente a casa e in viaggio.

## 35. Bassa — un regalo può portare il deposito a 25 oggetti su 24

**Prova.** In SQLite in memoria, un giocatore con 24 oggetti non poteva comprarne un altro e riceveva `storage_full`. Un regalo da un altro giocatore veniva invece accettato e portava gli oggetti a 25. Il pannello usa il rapporto fra il numero totale posseduto e la capienza pubblicata dal motore.

**Codice.** [Regalo di oggetti](../apps/api/src/engine/engine.ts#L2839), [limite degli acquisti](../apps/api/src/engine/engine.ts#L3189) e [contatore del deposito](../apps/web/src/components/PlotPanel.tsx#L221).

**Verifica della correzione.** Allinea il comportamento dei regali con la capienza dichiarata, oppure rendi esplicita l'eventuale eccezione. Se il regalo è respinto per capienza, oggetto, contatore giornaliero e saldi devono rimanere coerenti. Copri anche i depositi già oltre limite, preservando gli oggetti posseduti.

## 36. Media — la bottega mostra un pagamento superiore a quello della consegna

**Prova.** In SQLite in memoria ho letto un ordine che chiedeva ancora dieci pezzi dello stesso materiale. Un vicino ne ha consegnato uno nel frattempo. Il motore ha poi accettato nove pezzi dalla richiesta originaria e ha restituito 54 Ki come pagamento diretto. In Chromium, con il pannello aperto prima della consegna del vicino, il messaggio mostrava «Consegnato: +60 Ki». La UI usa il conteggio richiesto invece del pagamento restituito dal server.

**Codice.** [Validazione e risposta dalla consegna](../apps/api/src/engine/engine.ts#L4503) e [messaggio nella bottega](../apps/web/src/components/WorkshopPanel.tsx#L75).

**Verifica della correzione.** Il messaggio dopo una consegna deve usare il numero accettato e i Ki effettivamente restituiti dal server. Prova consegna completa, parziale e ordine esaurito mentre la pagina è aperta. Mantieni distinguibile l'eventuale bonus di completamento.

## 37. Media — Escape chiude anche la finestra sotto una conferma

**Prova.** In Chromium ho aperto Attività sulla mappa, premuto «Cambia» nella bottega e selezionato un'altra specializzazione. Con due finestre aperte, Escape ha chiuso sia la conferma a pagamento sia Attività. Ogni finestra registra il proprio ascoltatore di Escape sulla stessa finestra del browser.

**Codice.** [Ascoltatore di Escape](../apps/web/src/components/Modal.tsx#L5), [conferma della bottega](../apps/web/src/components/WorkshopPanel.tsx#L27) e [finestra Attività](../apps/web/src/pages/WorldPage.tsx#L486).

**Verifica della correzione.** Il primo Escape chiude solo la finestra in primo piano senza eseguire l'azione. Il secondo chiude la finestra sottostante se ancora aperta. Coordina il ripristino del focus con il punto 13.

## 38. Media — le notifiche possono risultare attive dopo una registrazione fallita

**Prova.** In Chromium ho simulato il permesso concesso, una sottoscrizione push locale riuscita e un errore 503 di `POST /api/v1/session/push`. Alla ricarica «Disattiva le notifiche» indicava che erano attive, senza un nuovo tentativo di registrazione al server. La UI iniziale usa solo la presenza della sottoscrizione nel browser.

**Codice.** [Stato all'apertura e registrazione](../apps/web/src/components/Inbox.tsx#L30) e [endpoint di registrazione](../apps/api/src/index.ts#L343).

**Verifica della correzione.** Un errore API deve lasciare uno stato coerente e recuperabile. Verifica la ricarica quando esiste solo la sottoscrizione locale, un successivo tentativo riuscito e una sottoscrizione che era già stata registrata. Mantieni l'attivazione come scelta esplicita del giocatore.

## 39. Alta — un task concluso dopo mezzanotte può togliere al vincitore il podio settimanale

**Prova.** In SQLite con fuso Europe/Rome, domenica 6 dicembre due spiriti hanno accumulato rispettivamente 18 e 8 minuti validi. Il primo ha iniziato un altro task alle 23:57 e lo ha concluso lunedì alle 00:01, prima del tick. I suoi 4 minuti sono entrati nella nuova settimana. Al tick, lo spirito con 8 minuti ha ricevuto il primo posto e quello con 18 è rimasto senza premio. Il saldo complessivo dei Ki e la catena del registro sono risultati coerenti.

**Codice.** Il pagamento conserva un solo contatore settimanale per spirito. Il primo accredito della nuova settimana sovrascrive il precedente, dal quale il tick legge ancora il podio. [Aggiornamento dei minuti](../apps/api/src/engine/engine.ts#L2504) e [assegnazione dei premi](../apps/api/src/engine/engine.ts#L359).

**Verifica della correzione.** Prova entrambi gli ordini di esecuzione fra il primo accredito e il tick del lunedì. Il primo classificato deve ricevere il premio per i 18 minuti, il secondo per gli 8. I 4 minuti della nuova settimana devono restare validi. Ripeti il tick e verifica che distintivi e notifiche vengano assegnati una sola volta.

## 40. Media — regalare un oggetto prima di aprire Attività può cancellarne la traccia nell’album

**Prova.** Uno spirito ha comprato un bambù e lo ha regalato a un altro prima di aprire Attività. Al primo controllo, l’album del compratore era privo di `item:bamboo`, mentre quello del destinatario conteneva la voce. Il testo dell’album promette di ricordare ogni decorazione e animale del negozio che il giocatore ha posseduto.

**Codice.** L’album ricostruisce queste pagine dagli oggetti presenti quando viene aperto il pannello. [Promessa al giocatore](../apps/web/src/i18n.tsx#L3127), [lettura delle attività](../apps/api/src/engine/engine.ts#L4311) e [sincronizzazione degli oggetti posseduti](../apps/api/src/engine/engine.ts#L5424).

**Verifica della correzione.** Compra e cedi l’ultima copia prima di leggere l’album. Entrambi i proprietari devono conservarne traccia. Copri acquisto, vendita, regalo e scambio. Controlla che l’ultima voce completi la pagina e che la stessa pagina paghi una sola volta.

## 41. Media — una raccolta fondi resta aperta dopo che il tesoro ha completato l’opera

**Prova.** In SQLite ho aperto una raccolta da 50 Ki per i sentieri di pietra, opera da 200 Ki. Ho accreditato al tesoro dell’isola i 200 Ki mancanti come dato di prova e avviato il normale tick. I sentieri sono stati completati e l’isola è passata al progetto successivo. Il pannello del tesoro continuava a restituire la vecchia raccolta a 0/50. Un secondo residente che chiedeva di raccogliere per il nuovo progetto riceveva `appeal_open`.

**Codice.** Il finanziamento automatico e le donazioni dirette seguono due percorsi. Solo la donazione diretta aggiorna la raccolta. [Spesa del tesoro](../apps/api/src/engine/engine.ts#L1064), [avanzamento della raccolta](../apps/api/src/engine/engine.ts#L5251) e [selezione della raccolta aperta](../apps/api/src/engine/engine.ts#L5196).

**Verifica della correzione.** Completa l’opera con soli fondi del tesoro e poi con una combinazione di fondi e donazioni. Al completamento il progetto successivo deve poter ricevere una nuova raccolta. Mantieni distinguibili i Ki donati dai giocatori e quelli spesi dal tesoro.

## 42. Bassa — la lista dei desideri propone una lanterna che il server rifiuta

**Prova.** In Chromium, nella lista dei desideri del pannello Attività, compare «Lanterna delle due botteghe · 0 Ki». In SQLite, salvare `paired_lantern` tramite `setWishlist` restituisce `bad_item`. La lanterna è una ricompensa della collaborazione tra botteghe.

**Codice.** [Filtro delle opzioni sul sito](../apps/web/src/components/WishlistPanel.tsx#L7), [definizione della lanterna](../packages/shared/src/catalog.ts#L100) e [validazione del motore](../apps/api/src/engine/engine.ts#L5273).

**Verifica della correzione.** Ogni opzione offerta nel selettore deve superare il controllo di ammissibilità del server. Verifica la rimozione della lanterna dal selettore e il salvataggio di un comune articolo del negozio con la riserva scelta.

## 43. Bassa — il pannello del terreno indica incompleta una collezione con un pezzo forgiato

**Prova.** In SQLite ho preparato la collezione Portafortuna con tre pezzi normali e un Daruma brillante. La mappa restituiva la collezione completa. Sui medesimi oggetti restituiti da `tradeView`, il calcolo usato dal pannello del terreno riconosceva solo tre pezzi su quattro. La verifica ha confrontato i dati e il calcolo del componente.

**Codice.** La regola condivisa riconduce varianti brillanti e mitiche all’oggetto base. Il pannello confronta gli identificatori letterali anche nella lista dei pezzi mancanti. [Regola delle collezioni](../packages/shared/src/collections.ts#L32), [collezioni della mappa](../apps/api/src/engine/engine.ts#L7522) e [pannello del terreno](../apps/web/src/components/PlotPanel.tsx#L258).

**Verifica della correzione.** Apri il terreno con un Daruma normale, brillante e mitico in tre prove distinte. Il completamento e i segni di spunta devono coincidere con la mappa. Due varianti dello stesso oggetto devono continuare a coprire un solo requisito.

## 44. Media — il grafico del mercato può mostrare i prezzi dell’articolo precedente

**Prova.** In Chromium sul mercato locale ho trattenuto la risposta dello storico del bambù, quindi ho selezionato la lanterna di pietra. La lanterna ha mostrato la sua candela di prova da 77 Ki. All’arrivo della risposta precedente è comparsa la candela del bambù da 11 Ki, mentre il selettore e il prezzo di riferimento restavano quelli della lanterna.

**Codice.** L’effetto che carica lo storico aggiorna lo stesso stato anche quando nel frattempo il giocatore ha selezionato un altro articolo. [Caricamento dello storico](../apps/web/src/pages/ExplorerPage.tsx#L172) e [riferimento e grafico dell’articolo](../apps/web/src/pages/ExplorerPage.tsx#L258).

**Verifica della correzione.** Cambia articolo prima che arrivi la prima risposta. Fai terminare la vecchia richiesta per ultima, prima con dati e poi con un errore. In entrambi i casi il grafico, l’eventuale stato vuoto e il prezzo di riferimento devono appartenere all’articolo correntemente selezionato.

## Secondo audit dopo la PR 36

Revisione iniziale `1e6cb62`. Durante l’audit è entrato in `main` anche il cortile dei clan. La revisione di riferimento per questa consegna è `542e1a9`. Le prove usano database SQLite in memoria, un Worker locale e Chromium. Le date di dicembre nei singoli casi sono date simulate nel fuso del gioco, Europe/Rome.

**Come procedere.** Riproduci ogni caso sull’ultimo `main` prima di modificarlo. Le priorità alte riguardano addebiti diversi da quelli confermati, progressi, premi o segnali di lavoro persi. Usa i casi di controllo indicati per distinguere il difetto da un comportamento previsto. Per un intervento su dati esistenti verifica l’idempotenza e conserva il registro dei Ki. Per ogni punto annota l’esito, la revisione e il test eseguito nel rapporto degli esiti. Dal punto 45 al 75 ci sono 29 difetti riprodotti, un controllo automatico inefficace (66) e una misura di bilanciamento (65).

### 45. Alta — dopo l’aggiornamento degli hook un turno Codex può iniziare due volte

**Prova.** Ho eseguito in una directory temporanea il generatore cloud del commit `c62074c`, poi quello attuale. Il secondo ha installato `UserPromptSubmit` e `Stop`, ma ha lasciato in `AGENTS.md` la regola precedente. Simulando un turno, il destinatario locale ha registrato uno `start` nativo e uno manuale con etichette diverse. Ripassando i due eventi al motore, mi sono ritrovato con due sessioni aperte per lo stesso turno. Un’installazione pulita contiene il controllo di freschezza che manca nel file aggiornato. [Generatore cloud](../apps/web/src/cloudScripts.ts#L51)

**Accettazione.** Installa sopra un vero file della revisione precedente, con istruzioni dell’utente prima e dopo il blocco. Ripeti l’installazione. Le istruzioni personali devono restare e un turno deve aprire e chiudere una sola sessione. Verifica anche una macchina che usa soltanto la regola manuale.

### 46. Alta — l’attività degli hook di una chat può impedire la chiusura di un’altra

**Prova.** Ho eseguito la regola manuale attuale e lo script nativo con un finto destinatario HTTP 200. La chat A apre una sessione manuale. Prima che finisca, la chat B invia in modo nativo inizio e fine sulla stessa macchina. All’uscita di A il destinatario aveva tre eventi, `A start`, `B start`, `B end`. Il file comune `hooks-on-codex`, aggiornato da B, aveva fatto saltare la fine di A. Ripassando i tre eventi al motore, restava una sessione aperta e il personaggio risultava al lavoro. Il caso riguarda chat che condividono quella directory. [Regola manuale](../apps/web/src/cloudScripts.ts#L30) · [Scrittura del segnale di freschezza](../packages/shared/src/hooks.ts#L90)

**Accettazione.** Due chat sovrapposte, con hook nativi attivi solo nella seconda, devono produrre una coppia inizio/fine ciascuna. Prova anche l’ordine inverso e il caso in cui gli hook funzionino per entrambe. Si può verificare tutto con un destinatario locale e credenziali fittizie.

### 47. Alta — la guerra settimanale tra clan può saltare senza spettatori

**Prova.** Ho creato due clan lunedì e fatto lavorare un membro per 20 minuti. Ho eseguito il tick ogni giorno fino al lunedì seguente. Senza aprire il dettaglio di un clan il risultato della settimana era assente e il registro non conteneva il premio. Con gli stessi dati e una sola visita al clan nella prima settimana è risultata una vittoria e il membro ha ricevuto 30 Ki. Il punto 8 storico copriva il torneo a eliminazione. [Creazione delle coppie e chiusura delle guerre](../apps/api/src/engine/engine.ts#L3836)

**Accettazione.** Il solo cron deve produrre lo stesso abbinamento, risultato e accredito del caso con spettatore. Ripetere il tick deve lasciare un solo premio. Copri anche una settimana con un solo clan.

### 48. Alta — un vecchio database può ancora assegnare a un nuovo clan una guerra storica

**Prova.** Ho creato il database col motore reale di `c62074c`. I clan AAA e BBB hanno ricevuto una guerra. Ho sciolto BBB, che aveva l’ID massimo 2. Dopo aver aperto lo stesso database con il motore attuale, ho fondato CCC. CCC ha ricevuto l’ID 2 e il dettaglio della guerra già assegnata ad AAA indicava CCC come avversario. È il percorso di aggiornamento rimasto scoperto dal punto 31. [Assegnazione degli ID](../apps/api/src/engine/engine.ts#L1386) · [Scioglimento del clan](../apps/api/src/engine/engine.ts#L6422)

**Accettazione.** Verifica l’aggiornamento effettivo da `c62074c` con il clan di ID massimo già sciolto e ancora presente nello storico. Il nuovo clan deve ricevere un ID estraneo sia alle guerre sia ai tornei passati. Verifica anche il riavvio successivo.

### 49. Alta — una lanterna confermata a 36 Ki può costarne 45

**Prova.** In Chromium ho aperto il negozio durante un mercato notturno. La conferma della lanterna di pietra mostrava 36 Ki. Ho fatto scadere l’evento prima del clic finale. Il pulsante ha inviato solo spirito e articolo. Il vero motore, con l’orologio oltre la scadenza, ha completato l’acquisto per 45 Ki. Nel controllo con l’evento ancora in corso, preventivo e addebito erano entrambi di 36 Ki. Il punto 30 proteggeva le inserzioni tra giocatori. [Conferma nel negozio](../apps/web/src/components/ShopPanel.tsx#L121) · [Prezzo applicato](../apps/api/src/engine/engine.ts#L3360)

**Accettazione.** Allo scadere dello sconto, se il prezzo aumenta, mostra il nuovo importo e richiedi una nuova conferma prima di trasferire Ki o consegnare l’oggetto. Prova anche un acquisto interamente durante l’evento e i chiamanti esistenti dell’API.

### 50. Alta — allo scadere della lotteria il biglietto viene comprato per la settimana successiva

**Prova.** In Chromium ho aperto la conferma per l’estrazione di domenica 13 dicembre, poco prima delle 21 in Italia. Ho confermato subito dopo le 21. Il motore ha addebitato 150 Ki e assegnato il biglietto al 20 dicembre. La pagina invia solo il numero di biglietti e la conferma non specifica l’estrazione. Nel controllo concluso prima delle 21 il biglietto risultava regolarmente assegnato al 13. Per la corsa delle carpe il punto 16 aveva già introdotto un controllo sul turno. [Acquisto del biglietto](../apps/web/src/pages/GamesPage.tsx#L476) · [Scelta dell’estrazione](../apps/api/src/engine/engine.ts#L4939)

**Accettazione.** Associa la conferma all’estrazione mostrata. Superata la scadenza, il vecchio consenso deve lasciare invariati saldo, biglietti e limite giornaliero. Una nuova conferma per la settimana seguente deve riuscire.

### 51. Alta — dopo una fusione il premio della bottega va allo spirito archiviato

**Prova.** Lo spirito secondario di una famiglia ha consegnato un pezzo per l’ordine dell’isola. Ho unito gli spiriti e un vicino ha completato l’ordine. Lo spirito archiviato ha ricevuto 40 Ki, il principale 0 Ki di bonus. Ripetendo la prova con un pezzo consegnato anche dal principale, il registro mostrava tre premi da 40 Ki, uno al vicino e due su ID della stessa famiglia. Il registro e la quantità totale di Ki risultavano coerenti anche con il destinatario sbagliato. [Fusione delle attività pendenti](../apps/api/src/engine/engine.ts#L1345) · [Premio per i partecipanti](../apps/api/src/engine/engine.ts#L4688)

**Accettazione.** Paga il bonus allo spirito visibile. Prova anche una famiglia in cui entrambi gli spiriti avevano contribuito allo stesso ordine. Verifica l’unicità del premio e valuta secondo il registro le somme già finite su spiriti archiviati.

### 52. Alta — la fusione perde le ore valide per il grado

**Prova.** Cinque task da 60 minuti in cinque giorni hanno portato uno spirito storico a Kozō con 5 ore e 5 task. Dopo averlo unito al principale, il profilo attivo mostrava Ofuda, 0 ore, 5 task. I 300 minuti giornalieri erano ancora associati all’ID nascosto. [Trasferimento dei progressi](../apps/api/src/engine/engine.ts#L1285) · [Calcolo del grado mostrato](../apps/api/src/engine/engine.ts#L3172)

**Accettazione.** Con un solo spirito attivo prima della fusione, conserva le sue ore valide, il grado e la posizione pertinente in classifica. Se entrambi hanno lavorato nello stesso giorno, definisci il totale applicando il tetto del gioco anche ai dati uniti. Copri i dati già migrati e un secondo riavvio.

### 53. Media — le copie della lanterna di bottega possono bloccare il deposito

**Prova.** Due botteghe di mestieri diversi hanno completato una commissione. Con i materiali di prova ho fabbricato altre 23 lanterne, passando ogni volta il conteggio corrente. Con 24 copie di `paired_lantern` l’acquisto di una normale decorazione restituiva `storage_full`. La bottega ha accettato anche la venticinquesima copia. Queste lanterne occupano posto e sono escluse da vendita, regalo e scambio. Su una copia posseduta ho verificato anche gli esiti di tre azioni, vendita `not_tradable`, regalo `not_owned` e forgia `not_forgeable`. Spostarle in casa lascia invariato il conteggio. [Fabbricazione](../apps/api/src/engine/engine.ts#L4555) · [Capienza](../apps/api/src/engine/engine.ts#L3336) · [Oggetto](../packages/shared/src/catalog.ts#L100)

**Accettazione.** Verifica un deposito misto, uno con 24 sole lanterne e uno già oltre il limite. Serve un modo per tornare ad acquistare che preservi gli oggetti già guadagnati. Se la soluzione cambia il trattamento delle copie o dei premi, chiedi al proprietario quale regola adottare.

### 54. Media — la pesca offre di tirare la lenza quando il lancio è già scaduto

**Prova.** In Chromium contro il Worker locale ho rallentato di 15,5 secondi solo la lettura delle attività successiva al lancio. Il server aveva accettato subito il lancio. Al primo segnale di abboccata ho premuto il pulsante. Erano passati circa 19 secondi, il server ha risposto `409 fish_no_cast` e i lanci rimasti erano passati da 10 a 9. Il timer del browser parte dopo avere atteso un aggiornamento del pannello. [Sequenza del browser](../apps/web/src/components/ActivitiesPanel.tsx#L95) · [Scadenza sul server](../apps/api/src/engine/engine.ts#L4211)

**Accettazione.** Ritarda soltanto la lettura successiva a un lancio riuscito. Se il gioco mostra l’abboccata, un clic immediato deve poter riuscire. Copri separatamente una vera abboccata mancata e una risposta al lancio arrivata dopo la scadenza.

### 55. Media — 50 semi lenti possono rimandare di ore la notifica di un orto pronto

**Prova.** Con meteo identico ho piantato 50 semi lenti, poi un seme rapido un minuto dopo. La preferenza per la notifica era attiva. L’orto rapido era raccoglibile ma mancava ancora l’avviso dopo due ore. Ho ripetuto la prova con un tick ogni 10 minuti dalla semina. L’avviso è arrivato 490 minuti dopo la maturazione. Con 49 semi lenti è arrivato al primo tick utile. La query prende i primi 50 per data di semina prima di verificare la maturazione effettiva. [Selezione degli orti da notificare](../apps/api/src/engine/engine.ts#L4390)

**Accettazione.** Con almeno 51 orti, semi e bonus diversi, un orto pronto deve essere considerato dal cron anche quando i primi cinquanta sono ancora in crescita. Mantieni limitato il lavoro per tick e verifica un solo avviso per raccolto.

### 56. Media — un errore temporaneo su «I miei spiriti» cancella una modifica in corso

**Prova.** In Chromium ho scritto un soprannome senza salvarlo. Una sola risposta 503 al controllo periodico di `/session` ha smontato il modulo e mostrato «Sign in». Alla risposta valida successiva è ricomparso lo stesso account con il vecchio soprannome. La prova ha usato la stessa sessione autenticata. [Caricamento periodico](../apps/web/src/pages/MePage.tsx#L31) · [Stato locale del soprannome](../apps/web/src/pages/MePage.tsx#L177)

**Accettazione.** Dopo una lettura fallita mantieni il modulo e il testo in corso. Una risposta che attesta davvero la fine della sessione deve ancora mostrare l’accesso. Prova anche due controlli consecutivi, il primo fallito e il secondo riuscito.

### 57. Media — prima del tick il prossimo montepremi include la giocata precedente

**Prova.** Ho puntato 100 Ki sulla carpa vincente con un sorteggio deterministico. Subito dopo la scadenza, la nuova corsa aveva zero puntate ma mostrava 95 Ki. Dopo il tick la stessa corsa mostrava 0 Ki. Nel controllo senza nessuna puntata sulla carpa vincente, i 95 Ki rimanevano correttamente nel fondo dopo il tick. Con un biglietto da 150 Ki anche la nuova lotteria, a zero biglietti, è passata da 142 a 0 Ki dopo il pagamento al vincitore precedente. [Attribuzione dei fondi al turno](../apps/api/src/engine/engine.ts#L5204) · [Dati mostrati al giocatore](../apps/api/src/engine/engine.ts#L5267)

**Accettazione.** La pagina deve distinguere importi ancora da liquidare, fondo del turno corrente e riporti legittimi quando nessuno vince. Leggi la stessa estrazione prima e dopo il tick, sia con un vincitore sia con un vero riporto, e verifica che il registro resti coerente.

### 58. Media — confermare di nuovo le notifiche sul quinto dispositivo scollega il primo

**Prova.** Ho registrato cinque destinazioni fittizie per lo stesso proprietario, A–E, senza inviare push. Registrando nuovamente E, l’elenco è diventato B–E. L’operazione elimina il dispositivo più vecchio prima di verificare se l’endpoint esiste già. Anche la pagina della posta riconferma una sottoscrizione esistente quando manca il marcatore locale. [Registrazione sul server](../apps/api/src/engine/engine.ts#L894) · [Riconferma nel browser](../apps/web/src/components/Inbox.tsx#L62)

**Accettazione.** Con cinque dispositivi, registrare più volte ciascuno dei cinque deve conservare esattamente gli stessi cinque. Registra poi un sesto dispositivo nuovo e verifica l’applicazione del limite previsto.

### 59. Media — dal venticinquesimo spirito al lavoro i personaggi si sovrappongono

**Prova.** Ho eseguito la funzione delle posizioni usata dalla scena della piazza. Con 24 lavoratori si ottengono 24 posizioni diverse. Con 25, 36 e 56 lavoratori le posizioni distinte rimangono 24. Il tredicesimo e il venticinquesimo distano circa `1,4 × 10⁻¹⁵` unità. [Posizionamento](../apps/web/src/three/layout.ts#L80) · [Uso nella scena](../apps/web/src/three/WorldScene.tsx#L96)

**Accettazione.** Renderizza 24, 25 e una piazza piena di lavoratori. Controlla la distanza fisica e la possibilità di distinguere e selezionare i personaggi. Verifica anche l’aspetto di una piazza con pochi lavoratori.

### 60. Media — negozio e attività restano su «Caricamento» dopo un singolo errore

**Prova.** In Chromium ho fatto fallire con 503 solo la prima lettura di ciascun pannello, a pagina personale già caricata. Trascorsi 121 secondi simulati entrambi mostravano ancora «Loading…» e nessuno dei due aveva ritentato. Chiudendo e riaprendo i pannelli, le letture successive hanno mostrato il negozio e la pesca. [Negozio](../apps/web/src/components/ShopPanel.tsx#L47) · [Attività](../apps/web/src/components/ActivitiesPanel.tsx#L54)

**Accettazione.** Una richiesta conclusa con errore deve mostrare uno stato recuperabile. Prova il recupero lasciando aperto il pannello e verifica anche che un aggiornamento fallito conservi i dati già utili.

### 61. Bassa — due clan che pareggiano vedono entrambi una sconfitta

**Prova.** Due clan hanno lavorato 10 minuti a testa. Dopo la chiusura della settimana il database aveva registrato il pareggio con `winner = 0`. L’API restituiva `us = 10`, `them = 10`, `won = false` da entrambe le prospettive. La scheda visualizza il testo di sconfitta per quel valore. [Esito API](../apps/api/src/engine/engine.ts#L3870) · [Scheda della guerra](../apps/web/src/components/WarCard.tsx#L26)

**Accettazione.** Controlla la scheda in italiano e inglese per entrambe le parti di un pareggio. Mantieni distinti vittoria, sconfitta, incontro in corso e turno senza avversario.

### 62. Bassa — la notifica del raid annuncia 25 Ki anche a chi ha ricevuto zero

**Prova.** Due spiriti hanno sconfitto un raid di prova infliggendo 8 danni ciascuno. Uno era già sotto revisione. Il registro ha pagato rispettivamente 0 e 25 Ki, mentre entrambi hanno ricevuto `raid_win` con `reward = 25`. Il testo usa quel valore per mostrare l’accredito. [Pagamento e notifica](../apps/api/src/engine/engine.ts#L3153) · [Testo della notifica](../apps/web/src/i18n.tsx#L466)

**Accettazione.** L’informazione sulla partecipazione e l’importo annunciato devono concordare col registro in entrambi i casi, conservando la regola del raid.

### 63. Bassa — la mappa continua a dichiararsi offline mentre riceve dati nuovi

**Prova.** In Chromium ho simulato l’indisponibilità del WebSocket e una sola risposta HTTP 503 nel polling. La lettura successiva ha aggiornato il nome dell’isola visibile. Il pallino conservava però la classe `live-dot offline` e il relativo titolo. [Recupero tramite polling](../apps/web/src/useWorld.ts#L41) · [Indicatore](../apps/web/src/pages/WorldPage.tsx#L268)

**Accettazione.** Alla prima lettura valida ripristina l’indicazione del polling. Prova anche la riconnessione WebSocket e una vecchia lettura HTTP che si conclude dopo la riconnessione.

### 64. Bassa — il conteggio pubblico torna a includere uno spirito archiviato

**Prova.** Con due spiriti storici della stessa famiglia, dopo la fusione lo snapshot mostrava un residente visibile e `stats.claimed = 1`. Senza nuovi claim, al riconteggio del giorno seguente il valore è risalito a 2 mentre il residente visibile era sempre uno. [Riconteggio](../apps/api/src/engine/engine.ts#L634) · [Contatori alla fusione](../apps/api/src/engine/engine.ts#L1334)

**Accettazione.** Sullo stesso stato, il conteggio incrementale e quello ricostruito devono concordare dopo fusione, tick e riavvio. Mantieni distinti il totale storico delle registrazioni e la misura che l’interfaccia presenta come spiriti rivendicati.

### 65. Bilanciamento da decidere — quasi tutte le settimane offrono la stessa missione

**Misura.** Ho chiamato `questsFor(id, week)` per gli ID da 1 a 100 e 52 settimane consecutive dalla 2969. Su 5.200 terne, «Lavora in 3 categorie diverse» era presente in 5.189 e in prima posizione in 5.180. In prima posizione le altre 20 erano tutte «mercato». La moltiplicazione del generatore settimanale supera la precisione intera esatta dei numeri JavaScript. [Generatore e assortimento](../packages/shared/src/quests.ts#L28)

**Decisione.** Lo sbilanciamento è misurato. La distribuzione desiderata è una scelta del gioco. Se il proprietario vuole più varietà, concorda il criterio prima di cambiare il generatore e conserva le missioni già iniziate nella settimana di attivazione.

### 66. Test — lo smoke grafico dichiara renderizzata una mappa senza canvas

**Prova.** Sulla mappa locale ho verificato la presenza di un canvas, poi l’ho rimosso in Chromium. Il conteggio è passato da 1 a 0. L’espressione dello smoke, `count() >= 0`, continuava a dare successo. Lo smoke standard era verde anche prima della prova. [Controllo del rendering](../scripts/smoke.mjs#L55)

**Accettazione.** Il controllo della mappa deve fallire davvero se il rendering 3D manca. Per le pagine che non richiedono un canvas scegli un elemento significativo di quella pagina. Dimostra sia il successo normale sia il fallimento provocato.

### 67. Media — il trofeo di pesca appare nel cortile del vincitore del torneo a eliminazione

**Prova sulla PR 40.** Nello stesso mondo, FISH ha vinto la gara di pesca del sabato e ricevuto la notifica. WORK ha vinto 8–0 il torneo a eliminazione e non aveva pescato. Ho aperto in Chromium i due cortili con i dettagli restituiti dal motore. Il pulsante del trofeo era assente per FISH e presente per WORK. Il cortile legge `ribbons.cup`, assegnato alla vittoria del torneo. [Esito della gara di pesca](../apps/api/src/engine/engine.ts#L6656) · [Premio del torneo](../apps/api/src/engine/engine.ts#L6845) · [Condizione del cortile](../apps/web/src/three/ClanCourtyard.tsx#L123)

**Accettazione.** Verifica quattro clan con vittorie diverse, solo pesca, solo torneo, entrambe, nessuna. Il trofeo del cortile deve seguire il risultato della pesca e il nastro del torneo deve conservare il proprio significato. Tieni distinto anche il distintivo personale per la cattura più pesante. Per le vittorie storiche usa solo risultati attribuibili a un clan.

### 68. Media — una vecchia ricerca può riportare la mappa su uno spirito già deselezionato

**Prova.** In Chromium ho aperto il link a uno spirito fuori dall’isola 1 e trattenuto la ricerca della sua posizione. Nel frattempo sono passato con la navigazione interna a un residente dell’isola 1. Il nuovo indirizzo e la nuova selezione erano attivi. Quando la prima risposta ha indicato l’isola 2, la pagina mi ha trasferito lì e ha rimesso nel link il primo spirito. È un caso diverso dalla sola sincronizzazione del parametro `focus` del punto 11. [Navigazione dopo la ricerca](../apps/web/src/pages/WorldPage.tsx#L107)

**Accettazione.** Fai terminare per ultima la ricerca di un bersaglio abbandonato. Indirizzo, isola e scheda devono restare quelli dell’ultima scelta, anche quando questa avviene tramite Indietro o Avanti.

### 69. Media — con l’archiviazione di sessione bloccata la mappa non si apre

**Prova.** In Chromium ho fatto sollevare a `window.sessionStorage` la `SecurityError` prevista quando l’accesso è negato. La mappa locale ha mostrato «Something went wrong», zero canvas e il pulsante di ricarica. Ricaricando il risultato era identico. La scena legge quel dato per ricordare l’ultima animazione di consegna. [Lettura nella scena](../apps/web/src/three/WorldScene.tsx#L186) · [Scrittura](../apps/web/src/three/WorldScene.tsx#L213)

**Accettazione.** La mappa deve aprirsi anche con lettura o scrittura negate. Controlla il primo caricamento e una consegna in diretta. Valuta un ricordo limitato alla scheda in memoria se lo storage non è disponibile.

### 70. Media — l’arredo propone l’animale in spedizione e fa apparire libero il suo posto

**Prova.** Ho sistemato un neko nello slot 0 e l’ho mandato in foresta. In Chromium il selettore mostrava lo slot vuoto e offriva il neko tra gli oggetti da mettere dentro. Sceglierlo restituiva `409 on_expedition`. Inserendo invece il bambù nel posto apparentemente libero, al rientro e al ritiro della spedizione in casa c’era solo il bambù. Il test storico del punto 34 copre il rientro quando nessuno modifica quel posto. [Dati della casa](../apps/api/src/engine/engine.ts#L5777) · [Cambio slot](../apps/api/src/engine/engine.ts#L5832) · [Opzioni del selettore](../apps/web/src/components/InteriorPanel.tsx#L91)

**Accettazione.** Un animale in viaggio deve risultare indisponibile per l’arredo. L’editor deve rendere comprensibile che il suo posto è riservato, oppure esplicitare l’effetto di una sostituzione. Prova il rientro con e senza modifiche agli altri slot.

### 71. Media — l’azione generica della sessione non può nominare un vice del clan

**Prova.** Sul Worker di test, con sessione del leader e un altro membro nel suo clan, ho confrontato le due rotte. Su `/session/act` l’unico campo `handle` identifica sia chi agisce sia il destinatario di `clanRole`. Col nome del membro il controllo di proprietà rifiuta la richiesta. Col nome del leader il motore restituisce `self_role`. Su `/session/clan` gli stessi due giocatori, indicati separatamente come `as` e `handle`, hanno completato la nomina. [Dispatch della sessione](../apps/api/src/world.ts#L581) · [Azione condivisa](../apps/api/src/world.ts#L713) · [Catalogo](../packages/shared/src/actions.ts#L44)

**Accettazione.** Chiarisci il contratto della rotta generica e rappresenta separatamente attore e destinatario se l’azione è supportata. Conserva il controllo di proprietà e di ruolo, la rotta usata dal sito e la chiamata dell’IA autenticata col token.

### 72. Media — un errore nel modello di una koi fa sparire l’intero cortile del clan

**Prova sulla PR 40.** Ho aperto il cortile con tutti gli edifici e il trofeo. Con le risorse disponibili Chromium mostrava un canvas e sei controlli. Facendo restituire 503 al solo file `clan_koi.glb`, canvas e controlli sono scesi entrambi a zero, mentre il resto della scheda clan restava leggibile. Il confine che gestisce l’errore sostituisce l’intero cortile con un contenuto vuoto. [Modelli del cortile](../apps/web/src/three/ClanCourtyard.tsx#L175) · [Gestione degli errori](../apps/web/src/three/ClanCourtyardSlot.tsx#L28)

**Accettazione.** Con una sola decorazione indisponibile, verifica la fruibilità di sala, dojo e altri edifici. Copri anche il caso più ampio in cui il canvas stesso non possa partire e il ripristino dopo un errore temporaneo.

### 73. Media — il giorno e l’ora della corsa delle carpe usano due fusi diversi

**Prova.** Ho aperto la stessa corsa in due contesti Chromium in italiano alle 10 del 7 dicembre a Roma, le 17 a Shanghai. In Italia il pulsante indicava «Stasera · 21:00». A Shanghai indicava «Stasera · 04:00», sebbene l’ora locale della corsa fosse le 04:00 dell’8 dicembre. Anche la conferma della puntata riutilizza quell’etichetta. [Giorno e ora dell’etichetta](../apps/web/src/pages/GamesPage.tsx#L174) · [Conferma](../apps/web/src/pages/GamesPage.tsx#L360)

**Accettazione.** Giorno relativo, data, ora e conferma devono identificare la stessa estrazione. Verifica Roma e un fuso in cui l’estrazione cade il giorno successivo, sia prima sia dopo la mezzanotte locale.

### 74. Media — cambiando servizio durante la creazione, la guida mostra la chiave del servizio precedente

**Prova.** In Chromium ho chiesto una chiave Codex, trattenuto la risposta e selezionato «Claude Code on the web». Al completamento della prima richiesta, la pagina di Claude mostrava il valore di prova nella sua procedura. L’unica chiave creata nel motore aveva modello `chatgpt` ed etichetta `Codex cloud`. La prova ha usato uno spirito sintetico e un segnaposto per il valore visualizzato. [Richiesta di creazione](../apps/web/src/components/CloudSetup.tsx#L65) · [Cambio del servizio](../apps/web/src/components/CloudSetup.tsx#L98)

**Accettazione.** Cambia servizio con la creazione ancora in corso e fai terminare le risposte in ordine inverso. La schermata deve mostrare i dati del servizio selezionato e dare modo di capire a quale servizio appartiene la chiave effettivamente creata. Controlla anche il doppio clic sulla creazione.

### 75. Media — nel tema chiaro tutti e dieci i gradi hanno poco contrasto nella tabella del clan

**Prova.** Nella tabella membri in Chromium ho misurato il testo «— Ofuda», 14 px con peso 400. In tema chiaro il testo `#d9d4c7` su fondo pieno `#fff8ed` ha contrasto **1,40:1**. Sulla stessa riga in tema scuro il contrasto è **10,63:1**. Ho ripetuto la misura con una riga per ciascuno dei dieci gradi. In tema chiaro tutti sono sotto 4,5:1, da 1,07:1 per Kami a 3,05:1 per Densetsu. Nel tema scuro il minimo misurato è 4,90:1. [Colore della cella](../apps/web/src/pages/ClansPage.tsx#L176) · [Colori dei gradi](../packages/shared/src/ranks.ts#L20) · [WCAG 2.2, contrasto minimo](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html)

**Accettazione.** Verifica il contrasto delle etichette di tutti i gradi sui fondi effettivi nei due temi, compresa la scheda sulla mappa. Se il colore identificativo resta come elemento decorativo, assicurati che il nome del grado si legga da solo.

### Prove eseguibili e consegna

Le [quattro prove locali](prove-audit-post-fix.mts) coprono i punti 47, 51, 52 e 58. Ognuna esprime il risultato atteso dopo la correzione. Sulla base verificata falliscono tutte e quattro nei rispettivi confronti. La suite ordinaria passa con 266 test del motore e 38 test del Worker. Passano anche typecheck e build. Lo smoke è passato anche sul checkout pulito con Chromium locale. Ripetendolo sul Worker che aveva già servito altri account di prova, il claim ha raggiunto la quota giornaliera e ha risposto 429. Con un nuovo archivio locale l’intero flusso è passato. Il limite del controllo visivo è documentato al punto 66.

Dalla radice del repository, con Node compatibile con il progetto e le dipendenze già installate, esegui entrambe le righe nello stesso terminale.

```bash
audit_dir=$(mktemp -d)
./node_modules/.bin/esbuild docs/prove-audit-post-fix.mts --bundle --platform=node --format=cjs --outfile="$audit_dir/prove.cjs" && node --test "$audit_dir/prove.cjs"
```

Per Claude Code su un checkout di TownCoded, il comando seguente apre la consegna. Il nuovo lavoro parte dal ramo del rapporto, così Claude ha anche le quattro prove.

```bash
claude 'Nel repository Layaris/TownCoded recupera da origin il ramo codex/towncoded-postfix-audit. Crea un tuo ramo da quello e integraci origin/main aggiornato. Leggi il secondo audit in docs/CLAUDE-BUG-AUDIT.md, punti 45–75. Riproduci i casi in locale partendo dalle priorità alte e dal trofeo del punto 67. Esegui le quattro prove incluse, correggi i difetti confermati e aggiungi le regressioni pertinenti. Per le scelte di gioco ai punti 53 e 65 chiedimi la decisione. Registra un esito e una prova per ogni punto, esegui npm test, npm run typecheck e npm run build, poi apri una PR per la mia revisione. Il merge spetta a me.'
```
