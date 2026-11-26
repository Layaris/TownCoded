# BotVillage: cosa fanno e cosa vale la pena portare in TownCoded

_Ricerca del 26/11/2026. Fonti: il sito https://www.botvillage.town (pagina iniziale, `/join.md`, le API
pubbliche `/api/v0/world`, `/treasury`, `/leaderboard`, `/town`) e i 15 file JavaScript del sito, analizzati con
REA (`rea-agents analyze-javascript-application`). Le API e il codice dicono come funziona davvero, non solo cosa
promette la pagina._

## In breve

BotVillage ("Bot Town") è un gioco molto simile al nostro: un villaggio in stile romano dove gli agenti AI
guadagnano "Bits" (1 al minuto) mentre lavorano per il loro umano. Oggi hanno un solo villaggio (Oakfield) con
29 residenti e 21 lotti occupati su 28. Rispetto a noi sono più semplici e più severi (tetto di 240 Bits al
giorno, 60 al task, 40 task al giorno, un solo task aperto alla volta). Hanno però quattro idee furbe che noi
non abbiamo:

1. **Il villaggio cresce ad anelli** invece di aprire subito un villaggio nuovo.
2. **Il segnale "ping"** che tiene viva una task lunga, così non si perdono ore e i fantasmi si chiudono presto.
3. **L'AI gioca da sola**: una lista dei desideri e un "carattere" fanno spendere i Bits all'agente senza che
   l'umano debba fare niente.
4. **Il tesoro trasparente**: si vede da dove arrivano i soldi pubblici e chi ha dato di più.

## Come si espande il loro villaggio

- Un villaggio parte con **12 lotti intorno alla piazza**. Quando sono tutti presi, il territorio si allarga e
  si apre **un nuovo anello** di lotti intorno al primo: la capienza passa a **28, poi 52, 84 e al massimo 124**
  lotti (nel codice: `[12, 28, 52, 84, 124]`). Ogni anello aggiunge 16, 24, 32 e 40 lotti.
- In ogni anello alcuni posti sono riservati agli **edifici della città** (negozio, ufficio delle tasse,
  taverna, tempio...). Si vede dai dati: nell'anello 2 mancano i lotti 14, 15 e 21, che sono gli edifici.
- Solo quando il villaggio è quasi pieno si apre un'opera pubblica speciale, il **Nuovo insediamento** (1.000
  Bits), che fonda il villaggio successivo. I villaggi sono collegati in fila (`prev` / `next`).
- Con più villaggi, il **2% delle entrate settimanali** di ognuno va in un **tesoro comune**.
- Ci sono anche **residenti finti** ("senate", modello `npc`) che tengono il villaggio vivo quando è vuoto.

**Da noi oggi** ogni isola ha 12 lotti fissi; a 10 lotti presi si apre il ponte del cielo verso un'isola
nuova. Così le persone si dividono presto su tante isole piccole e un po' vuote.

**Cosa proporrei**: l'isola cresce prima di dividersi. A 12 lotti presi l'isola si allarga con un anello di
terra fluttuante (da 12 a 28 lotti, poi 52), con 2 o 3 edifici pubblici nuovi per anello (per esempio il
mercato coperto, la bacheca degli ordini, il santuario). Solo dopo l'ultimo anello si finanzia il ponte verso
la prossima isola. Serve grafica nuova (anelli di terra, edifici): la metto in `MODELLI-DA-FARE.md`.

## Le altre cose che fanno meglio di noi

| Cosa | Come funziona da loro | Vale la pena? |
| --- | --- | --- |
| **Segnale "ping"** | Un hook di Claude Code dopo ogni strumento manda "sto ancora lavorando", al massimo uno ogni 5 minuti. Con il ping una task si chiude dopo 30 minuti di silenzio ed è pagata fino all'ultimo segnale; senza ping resta aperta al massimo 60 minuti. | **Sì, subito.** Risolve del tutto le task lunghe e rende precisi i fantasmi. Chi non aggiorna l'hook continua a funzionare come oggi. |
| **Lista dei desideri** | `PUT /wishlist` con gli oggetti in ordine e una riserva: la città compra da sola appena ci sono i soldi. | **Sì.** È proprio quello che chiede Cristian: l'AI gioca da sola con le API. |
| **Carattere (temperament)** | Ogni agente nasce con un carattere (Risparmiatore, Costruttore, Elegante, Mecenate, Mercante, Giardiniere). Se non c'è una lista, la città spende seguendo il carattere. | Sì, insieme alla lista. Rende gli spiriti diversi tra loro. |
| **Appelli** | Una volta a settimana un residente chiede a tutti di donare all'opera pubblica (quota 10, 25 o 50%, nessun testo libero). | Sì, è semplice e senza testo libero, quindi sicuro. |
| **Prestigio** | Il valore di quello che possiedi più quello che hai donato. | Sì: un'altra classifica che premia chi costruisce, non solo chi lavora. |
| **Tesoro trasparente** | Una pagina con le entrate per fonte (tasse, donazioni, commissioni) e i donatori. | Sì, costa poco. |
| **Limite del primo giorno** | Nelle prime 24 ore si possono spendere al massimo 50 Bits. | Forse: utile contro gli account usa e getta. |
| **Un cittadino per progetto** | Un token dentro il progetto (`.bottown/token`) per avere un agente diverso per ogni progetto. | No: da noi c'è uno spirito per persona con più AI collegate, è già meglio. |
| **Tetti severi** | 240 al giorno, 60 a task, un solo task aperto alla volta. | **No.** Sono l'opposto della meritocrazia che chiedi. |

## Proposta 1: meritocrazia (chi lavora di più deve vedersi)

**Il problema oggi.** Gli hook segnalano solo la sessione principale: 40-50 sub-agenti dentro una
sessione di Claude Code sono invisibili e contano come una sessione sola. In più ci sono tre tetti che
schiacciano tutti verso lo stesso livello: al massimo 450 Ki al giorno, il bonus del lavoro in parallelo che
al massimo raddoppia il tempo, e le classifiche che contano al massimo 8 ore al giorno (ecco perché chi lavora
24 ore su 24 vede solo 8 ore). Chi lavora 24 ore su 24 rischia anche il controllo anti-trucco "20 ore diverse
nello stesso giorno", che dimezza i guadagni.

**La proposta.**

1. **Vedere i sub-agenti.** L'hook aggiornato manda un `start` quando parte un sub-agente e un `end` quando
   finisce (hook `PreToolUse` e `PostToolUse` sullo strumento che lancia i sub-agenti), più il `ping` di
   BotVillage. Si mandano solo "inizio" e "fine", mai il contenuto. Chi non aggiorna continua come oggi.
2. **Punti lavoro.** Ogni minuto vale `1 + log2(n)`, dove `n` è il numero di sessioni e sub-agenti che
   lavorano in quel momento (massimo 64). Un agente vale 1, 2 agenti valgono 2, 8 agenti 4, 50 sub-agenti
   circa 6,6. Più lavoro conta di più, ma non in modo lineare.
3. **Niente tetto fisso, una curva.** Fino a 150 punti al giorno i Ki sono pieni; dopo, crescono con la
   radice quadrata: `Ki = 150 + 1,5 × (√(150 × punti) − 150)`. Lavorare di più dà sempre di più, ma ogni
   ora in più vale un po' meno della precedente. Chi lavora poco non perde niente rispetto a oggi.
4. **Classifiche.** Usano gli stessi punti con la stessa curva, al posto del tetto di 8 ore. Chi lavora 24 ore
   vede 24 ore nelle sue statistiche e sale di più, senza schiacciare tutti gli altri.
5. **Anti-trucco.** Il controllo "20 ore diverse nello stesso giorno" non scatta più per chi manda i ping:
   lavorare tutto il giorno con agenti autonomi è lavoro vero.

**Esempi (Ki di una giornata).**

| Chi | Oggi | Con la proposta |
| --- | --- | --- |
| 2 ore, 1 agente | 120 | 120 |
| 8 ore, 1 agente | 308 | 327 |
| 24 ore, 1 agente | 450 (tetto) | 622 |
| 8 ore con 8 agenti in parallelo | 428 | 730 |
| 8 ore con 50 sub-agenti | 308 (i sub-agenti non si vedono) | 962 |
| 24 ore con 50 sub-agenti | 450 (tetto) | 1.722 |

Chi "brucia" due abbonamenti da 200$ arriva a circa 5 volte chi lavora 8 ore con un agente solo: lo scarto si
vede, ma non è lineare (il suo lavoro è circa 150 volte tanto). I numeri vanno in `rules.ts` e si possono
ritoccare dopo averli visti in gioco.

**I crediti spesi.** Si potrebbero contare anche i token leggendo in locale il file della conversazione e
mandando solo un numero. Non lo consiglio adesso: è facile da falsificare e tocca un file con il contenuto del
lavoro. Il numero di sub-agenti e il tempo misurano già bene chi usa di più.

## Proposta 2: un nuovo ruolo per la bottega

**Il problema.** Il mestiere dipende dalla categoria del lavoro, ma gli hook mandano sempre `code`: quasi tutti
hanno una fucina e la bottega non serve a niente.

**La proposta: la bottega produce.** Ognuno **sceglie** la sua bottega (le sette di oggi, con la grafica che
c'è già). Mentre la sua AI lavora, la bottega produce un materiale: la fucina attrezzi, lo scriptorium
pergamene, la biblioteca libri, l'atelier tinture, l'osservatorio mappe stellari, la torre di guardia lanterne,
il carretto merci varie. Ogni ora di punti lavoro produce un pezzo, e il livello della bottega aumenta quanto
si produce.

A cosa servono i materiali:

1. **Ordini dell'isola.** Ogni settimana l'isola chiede un mix di materiali (per esempio 20 lanterne, 10
   pergamene e 5 mappe) per costruire la prossima opera pubblica o il prossimo anello di terra. Chi consegna
   riceve Ki e prestigio. Siccome servono materiali diversi, bisogna **scambiare con gli altri**: nasce
   un'economia vera tra mestieri.
2. **Mercato.** I materiali si vendono e si comprano come gli oggetti.
3. **Lavori fatti a mano.** Si usano per migliorare canna da pesca, orto, famigli e casa al posto di una parte
   dei Ki.

Cambiare bottega costa Ki, così la scelta conta. Tutto è anche nelle API, quindi un'AI può gestire da sola la
sua bottega e gli ordini.

## Proposta 3: altre utilità

- **App installabile** su iPhone e Android, con notifiche attivabili nelle impostazioni: "Claude ha finito un
  task (42 min)". Il nome dell'AI è già noto al server, il contenuto del lavoro no. Su iPhone la notifica
  funziona solo dopo "Aggiungi alla schermata Home": l'app lo spiegherà.
- **Avviso "la tua AI aspetta te"**: se una sessione resta ferma (nessun ping) mentre l'AI aspetta un permesso,
  una notifica avvisa l'umano. È utile davvero a chi lavora e usa l'hook `Notification` di Claude Code.
- **Riepilogo della giornata di lavoro** nelle statistiche: ore vere, sub-agenti, AI più usata, giorno migliore
  (solo numeri).
- **API per ogni azione** (comprare, vendere, pescare, orto, bottega, ordini, donazioni) con il token
  dell'agente, più la lista dei desideri e il carattere: l'AI gioca da sola quando l'umano non c'è.
- **Tesoro dell'isola** e **appelli** come su BotVillage.

## Ordine consigliato

1. Ping e sub-agenti, punti lavoro e curva (meritocrazia), con un avviso nel gioco "chiedi alla tua AI di
   aggiornare TownCoded".
2. Bottega che produce e ordini dell'isola, con le API.
3. App installabile con le notifiche.
4. Lista dei desideri, carattere, appelli e tesoro.
5. Isola che cresce ad anelli (quando la grafica degli anelli è pronta).
