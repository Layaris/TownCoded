# Esiti dell'audit — ramo `claude/towncoded-audit-fixes` (2026-11-30)

Esito per ogni punto di [CLAUDE-BUG-AUDIT.md](CLAUDE-BUG-AUDIT.md). Tutti i bug sono stati **confermati** sulla revisione
corrente e corretti. Le regressioni del motore sono in `apps/api/test/engine/audit-fixes.test.ts` (nome del test = numero
del punto). Per i punti 14, 15, 25, 34, 35, 39, 40 e 41 ho verificato che il test **fallisce senza la correzione** e passa con
essa. Regole, importi, permessi API e dati sono invariati. Nessuna migrazione (la prossima libera resta 46).

Controlli finali: `npm test` (motore + Worker), `npm run typecheck`, `npm run build`, tutti verdi (vedi STATUS.md).

| # | Esito | File principali | Prova |
| --- | --- | --- | --- |
| 1 | Corretto | `quests.ts` (`PLOT_MISSIONS`, `dailyMissionsFor(..., withPlot)`), `engine.ts` (`missionsToday`) | Test «1 · daily missions for a spirit on the waiting list»: solo missioni fattibili, bonus raggiungibile, missioni iniziate tenute all'arrivo del terreno |
| 2 | Corretto | `WorldPage.tsx` (`#works`, `#peek`, scroll a pesca/orto), `MePage.tsx`, `DailyMissions.tsx` (`scrollWhenReady`) | Typecheck e build; «Dona» senza terreno mostra un messaggio invece di un link sbagliato |
| 3 | Corretto | `InteriorPanel.tsx` | Chromium: 503 su `/interior` → messaggio d'errore e «Riprova»; il nuovo tentativo carica la casa. Le risposte vecchie sono scartate per numero di richiesta |
| 4 | Corretto | `DailyMissions.tsx`, `ActivitiesPanel.tsx` | Ricarica a `resetsAt` + 1,5 s e al ritorno in vista |
| 5 | Corretto | `ActivitiesPanel.tsx`, `engine.ts` (`fish.perDay`) | Test «5 · the clan pond cast shows in the daily total» |
| 6 | Corretto | `ActivitiesPanel.tsx`, `engine.ts` (`garden.hasPlot`) | Semi disattivati con il motivo (niente terreno / tentativi finiti) |
| 7 | Corretto | `actions.ts` (`seed`, `day`, `raceAt`, `price`) | Test Worker: il catalogo elenca i parametri opzionali |
| 8 | Corretto | `engine.ts` (`tick` → `ensureTourney`) | Test «starts from the cron alone» |
| 9 | Corretto | `engine.ts` (`bracketOrder`) | Test con 8 clan: teste di serie 1 e 2 solo in finale |
| 10 | Corretto | `useWorld.ts` | Le risposte HTTP arrivate dopo la chiusura dell'effetto, dopo il ritorno del WebSocket o più vecchie di quella mostrata vengono ignorate; un solo ciclo di polling |
| 11 | Corretto | `WorldPage.tsx` (sincronizzazione di `?focus=`) | Typecheck e build |
| 12 | Corretto | `signedIn.ts` | Un errore non resta in cache: nuovo tentativo con attesa crescente (15 s → 5 min) |
| 13 | Corretto | `Modal.tsx` | Chromium: il focus entra, 25 Tab e 25 Maiusc+Tab restano dentro, Esc chiude e il focus torna al pulsante che l'ha aperta |
| 14 | Corretto | `engine.ts` (`ended_sessions` anche per la chiusura di ripiego) | Test «14»: fallisce senza la correzione |
| 15 | Corretto | `engine.ts` (`keyWorking`, `markDirty`) | Test «15»: fallisce senza la correzione |
| 16 | Corretto | `GamesPage.tsx`, `world.ts`, `engine.ts` (`raceAt`, `race_closed`) | Test «16»: corsa chiusa rifiutata senza togliere Ki |
| 17 | Corretto | `engine.ts` (`movePending`, `activeId`, `mergedLeftoversFix` dietro `merged_fix_v1`) | Test «17 · 32 · 33» con correzione una tantum, `audit_supply` e `verifyChain` ok |
| 18 | Corretto | `hooks.ts` (`hooksInstallerPython`), `cloudScripts.ts` | Provato in una HOME temporanea: unisce, sostituisce solo i comandi TownCoded, lascia intatto un file illeggibile, idempotente |
| 19 | Corretto | `CloudSetup.tsx` (usa l'id della chiave nuova), `engine.ts` (`signalAt` per chiave in `/session`) | Test «19»: con due chiavi omonime conta solo la nuova, anche a task già concluso |
| 20 | Corretto | `util.ts` (`weekStartAfter`), `engine.ts` | Test «20» su autunno e primavera |
| 21 | Corretto | `StatsPanel.tsx`, `engine.ts` (`since` per giorni di calendario) | Typecheck e build |
| 22 | Corretto | `signedIn.ts` (`setSessionDaily`, evento `storage`, ritorno in vista), `DailyGift.tsx` | Il regalo riscosso resta riscosso in tutte le schede e dopo il cambio di giorno |
| 23 | Corretto | `engine.ts` (`settleGames` prima, `duel_expired`/`duel_closed` senza annullare il rimborso) | Test «23 · 24» |
| 24 | Corretto | `engine.ts` (`clanSwapDecide` con motivo), `ClanHall.tsx` | Test «24 · an expired clan swap leaves» |
| 25 | Corretto | `engine.ts`, `i18n.tsx` | Test «25 · 35»: il messaggio consiglia vendere, regalare o scambiare |
| 26 | Corretto | `GamesPage.tsx` | Ricarica allo scadere di `unlocksAt` |
| 27 | Corretto | `GamesPage.tsx`, `i18n.tsx` (`youDraw`) | Typecheck e build |
| 28 | Corretto | `ClansPage.tsx` | Dati ed errore azzerati al cambio di tag, risposte fuori ordine scartate, «Riprova» dopo un errore temporaneo |
| 29 | Corretto | `WorldPage.tsx` | Il titolo del pulsante segue lo stato reale della musica |
| 30 | Corretto | `engine.ts` (`nextId`, `listing_changed`, `offer_changed`), `ExplorerPage.tsx`, `PlotPanel.tsx` | Test «30 · 31» |
| 31 | Corretto | `engine.ts` (`nextId` per i clan) | Test «a clan founded after the last one dissolved» |
| 32 | Corretto | `engine.ts` (`settleSale` → `activeId`) | Test «17 · 32 · 33» |
| 33 | Corretto | `engine.ts` (`following` filtra gli uniti, seguiti spostati) | Test «17 · 32 · 33» |
| 34 | Corretto | `engine.ts` (`interior`) | Test «34»: fallisce senza la correzione; al ritiro l'animale torna nel suo posto |
| 35 | Corretto | `engine.ts` (`gift` → `receiver_full`; anche `offerDecide` → `buyer_storage_full`, l'offerta resta) | Test «25 · 35»: niente si muove, il regalo giornaliero non si consuma, un deposito già oltre il limite tiene i suoi oggetti |
| 36 | Corretto | `WorkshopPanel.tsx`, `i18n.tsx` | Il messaggio usa `delivered` e `ki` della risposta, più il bonus se l'ordine si completa; ordine esaurito tradotto |
| 37 | Corretto | `Modal.tsx` (pila delle finestre) | Solo la finestra in cima riceve Esc e Tab |
| 38 | Corretto | `Inbox.tsx` | «Attive» solo dopo la registrazione accettata dal server; le sottoscrizioni precedenti vengono confermate una volta |
| 39 | Corretto | `engine.ts` (`payMinutes` → `weeklyPrizes` prima) | Test «39» in entrambi gli ordini: fallisce senza la correzione |
| 40 | Corretto | `engine.ts` (`keepInAlbum` prima di regalo, vendita, scambio, furto, fucina) | Test «40»: fallisce senza la correzione; la pagina paga una volta sola |
| 41 | Corretto | `engine.ts` (`closeAppealsFor` al completamento, anche per l'ascensione) | Test «41»: fallisce senza la correzione; i Ki donati restano in `raised` |
| 42 | Corretto | `catalog.ts` (`isWishable`, una regola per sito e server), `WishlistPanel.tsx` | Test «42»: ogni opzione offerta è accettata dal server |
| 43 | Corretto | `PlotPanel.tsx` (`baseItem`) | Test «43» sulla regola condivisa con Daruma normale, brillante e mitico |
| 44 | Corretto | `ExplorerPage.tsx` | La risposta della cronologia di un articolo precedente viene scartata |

## Richieste aggiuntive di Daniele

- **Quale IA sta lavorando:** fumetto sul personaggio con il nome dell'IA (`workingAiText`, numerati i doppioni),
  riga «Al lavoro ora» nella scheda dello spirito, etichetta sulla pagina dello spirito (`modelName.ts`, `Character.tsx`,
  `WorldPage.tsx`, `AgentPage.tsx`).
- **Regalo dei 7 giorni:** vedi punti 12 e 22.
- **Hook per Codex e le altre IA:** hook nativi per Codex (`~/.codex/hooks.json`: `UserPromptSubmit`, `Stop`,
  `PostToolUse`), Gemini CLI (`~/.gemini/settings.json`) e Copilot CLI (`~/.copilot/hooks/towncoded.json`) con lo stesso
  script `signal.sh` (`TC_TOOL`, chiave per strumento in `~/.towncoded/<tool>-token`, `session_id` → etichetta).
  L'installatore unisce gli hook esistenti. La regola in `AGENTS.md` resta come ripiego e tace finché gli hook funzionano
  (`~/.towncoded/hooks-on-codex`), così lo stesso turno non viene contato due volte. Script cloud di Codex aggiornato.

## Audit mio

- Pagina dello spirito e diario dell'isola: una risposta in ritardo per lo spirito o l'isola appena lasciati non sostituisce
  più quella nuova (stesso difetto dei punti 28 e 44).
- Richiesta d'ingresso a un clan da uno spirito entrato nel frattempo in un altro clan: prima l'errore annullava la
  rimozione e la richiesta restava per sempre nell'elenco del capo. Ora viene rimossa con un motivo chiaro (test «own audit»).
- Offerte accettate con il deposito dell'acquirente pieno (stesso limite del punto 35).
- Verificato e non un bug: uno spirito unito non può ricevere il regalo giornaliero (l'unione lo segna anche come revocato).

## Limiti

- Le prove nel browser sono state fatte per i punti 3 e 13. Per 37 la pila delle finestre è verificata dal codice, per 10
  non ho simulato in Chromium i quattro WebSocket falliti.
- Gli hook di Codex richiedono l'approvazione `/hooks` da parte del giocatore, la prima volta.
