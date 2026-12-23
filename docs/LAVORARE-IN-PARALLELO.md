# Lavorare con più AI insieme (guida semplice)

Questa guida è per Daniele e per ogni AI (Claude, ChatGPT/Codex, Gemini, Cursor...) che lavora su
TownCoded nello stesso momento. Serve a non rompere il lavoro degli altri.

## Le 5 regole d'oro

1. **Ogni AI lavora sul suo branch**, mai direttamente su `main`. `main` è il sito vero: ogni cosa che
   entra in `main` va online da sola dopo i test.
2. **Una zona per AI.** Due AI non devono cambiare gli stessi file nello stesso momento (vedi la tabella).
3. **Prima di iniziare e prima di consegnare**, l'AI scarica l'ultima versione di `main` e la unisce al suo
   branch. Se ci sono conflitti li risolve lei, tenendo le modifiche di tutti.
4. **Una PR alla volta in `main`.** Dopo ogni unione, le altre AI devono aggiornare il loro branch.
5. **I test devono essere verdi** (`npm test`) prima di ogni PR. Se un'AI non può farli girare, lo deve dire.

## Chi tocca cosa

| Zona | File | Note |
| --- | --- | --- |
| Grafica 3D (modelli GLB) | `apps/web/public/assets/`, `apps/web/src/three/` | Zona dell'AI della grafica (ChatGPT). Le altre AI non cambiano i modelli: scrivono in `docs/MODELLI-DA-FARE.md` cosa serve. |
| Motore del gioco | `apps/api/src/engine/`, `packages/shared/src/` | Zona di Claude (logica, economia, regole). |
| Database | `apps/api/src/engine/db.ts` | **Una sola AI alla volta** aggiunge una "migrazione" (in fondo alla lista). Due migrazioni nello stesso momento hanno lo stesso numero e rompono il sito. |
| Testi del sito | `apps/web/src/words/en.ts` e `it.ts` | Tutti lo toccano: solo **aggiungere** righe, mai riordinare o riformattare il file. Sempre inglese **e** italiano. |
| Novità per i giocatori | `apps/web/src/news/` | Un **file nuovo** per ogni voce (`news/README.md` dice come). Non toccare `changelog.ts`. |
| Stato e piani | `docs/status/`, `docs/ROADMAP.md` | Un **file nuovo** in `docs/status/` per ogni lavoro finito (`docs/status/README.md` dice come), invece di righe in `STATUS.md`. |

## Cosa dire alle AI (da copiare)

**Quando inizi un lavoro nuovo con un'AI:**

> Lavora su TownCoded (repo Layaris/TownCoded). Prima leggi AGENTS.md e docs/LAVORARE-IN-PARALLELO.md.
> Crea un branch nuovo solo per questo lavoro, non lavorare su main. Tocca solo i file della tua zona:
> [grafica / motore del gioco / ...]. Altre AI stanno lavorando insieme a te sullo stesso repo.

**All'AI della grafica (ChatGPT):**

> Lavori solo sulla grafica: modelli GLB in apps/web/public/assets e il codice in apps/web/src/three.
> Non cambiare apps/api, packages/shared né db.ts. Guarda docs/MODELLI-DA-FARE.md per i modelli che servono.

**Prima di consegnare (aprire la PR):**

> Scarica l'ultima versione di main e uniscila al tuo branch. Risolvi i conflitti tenendo le modifiche di tutti.
> Fai girare npm test e npm run typecheck, aggiungi il tuo file in docs/status/ e poi apri la PR.

**Dopo che hai unito una PR in main:**

> Main è cambiato: scarica l'ultima versione e uniscila al tuo branch prima di continuare.

**Se un'AI vuole aggiungere una migrazione al database e un'altra ne sta già facendo una:**

> Aspetta: un'altra AI sta cambiando db.ts. Fai prima il resto, la migrazione la aggiungi dopo che la sua PR è in main.

## Se qualcosa va storto

- Il sito non si aggiorna: guarda su GitHub la scheda **Actions**; se c'è una X rossa, chiedi all'AI di leggere
  l'errore e correggerlo su un branch nuovo.
- Due AI hanno cambiato lo stesso file: chiedi a una delle due di "unire main nel suo branch e risolvere i
  conflitti tenendo le modifiche di entrambe".
- Non sai se una cosa è già stata fatta: chiedi all'AI di leggere `docs/STATUS.md`.
