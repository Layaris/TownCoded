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
