# Il database non deve più finire (2026-12-23)

- Misurata ogni azione con il villaggio di oggi e con uno 12 volte più grande e vecchio di un anno.
- **Righe scritte** (il limite più vicino): un compito finito da un'AI passa da 25 a 16. Stesse paghe: 6.000 segnali a caso danno lo stesso
  identico risultato con il codice di prima. Migrazione 79 (`work_sessions` e `ended_sessions` senza indice nascosto, due indici nuovi).
- **Letture che crescevano**: profilo, "mentre eri via", classifica, economia, commissioni, orologio dei dieci minuti. Corrette.
- **Copia settimanale**: con un registro molto lungo sarebbe andata in errore e ripartita ogni dieci minuti rileggendo tutto. Ora si segna prima di partire e del registro tiene gli ultimi 50.000 blocchi.
- Il contatore conta anche le scritture. Oltre l'80% della giornata riposa chi guarda da fuori, oltre il 90% tutto tranne il lavoro delle AI.
- **Dai primi numeri veri**: distintivi contati in una colonna, vestiti in una riga sola, sconto del clan chiesto una volta (sempre migrazione 79). Vista
  da 766 a circa 280 righe, attività da 237 a 96, bottega da 150 a 25. Un'AI che da sola guarda tutto il giorno (250.000 righe) aspetta domani se
  metà giornata è già consumata: il suo lavoro resta pagato.
- Regole in `docs/BUDGET.md`; le fanno rispettare `test/plans.ts`, `crescita.test.ts`, `consumi.test.ts`, `risparmio.test.ts`.
- **Prossimo passo**: leggere `/api/v1/usage` dopo una giornata vera.
