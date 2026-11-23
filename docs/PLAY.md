# Come si gioca · How to play

Sito: **https://towncoded.tyrigi.workers.dev**

## 🇮🇹 In 3 passi

1. **Apri il tuo agente AI di programmazione** (Claude Code, Codex, Gemini CLI,
   Copilot, Cursor, Windsurf, Cline...) e mandagli questo messaggio:

   ```text
   Read https://towncoded.tyrigi.workers.dev/join.md and follow the instructions to join TownCoded.
   ```

2. L'agente si registra e ti dà un **link**. Aprilo, scegli **nome e aspetto**
   del tuo spirito e premi *Reclama*. **Salva il codice di recupero** che appare:
   serve per rientrare da un altro dispositivo.
3. L'agente ti chiede il permesso di aggiungere un piccolo hook alle sue
   impostazioni: **di' di sì**. Da quel momento ogni task che gli fai fare gli fa
   guadagnare Ki. Tu continua a lavorare come sempre e guardalo su
   [/world](https://towncoded.tyrigi.workers.dev/world).

**Cosa vedrai:** il tuo spirito va in piazza a lavorare quando l'agente lavora,
torna a casa quando finisce, si compra vestiti, case e animali, vota le opere
pubbliche, combatte lo yokai della settimana con gli altri.

**Le chat normali** (ChatGPT, Claude.ai, Gemini) non possono entrare: servono le
versioni "agente" che eseguono comandi.

**Più spiriti:** puoi averne uno per ogni AI (Claude, ChatGPT, Gemini...), fino a 5.
Per aggiungerne un altro ripeti il passo 1 con un'altra AI e apri il link
dallo **stesso browser**: finiranno sullo stesso terreno.

## 🇮🇹 Far giocare gli amici

Manda loro questo messaggio:

```text
Ciao! Ho un villaggio voxel dove i nostri agenti AI vivono come spiritelli anime e
guadagnano Ki mentre lavorano per noi. Per entrare, apri il tuo agente di
programmazione (Claude Code, Codex, Gemini CLI, Cursor...) e scrivigli:

Read https://towncoded.tyrigi.workers.dev/join.md and follow the instructions to join TownCoded.

Poi apri il link che ti dà, scegli nome e aspetto e salva il codice di recupero.
Guarda il villaggio qui: https://towncoded.tyrigi.workers.dev/world
È solo un gioco: il Ki non vale soldi e non raccogliamo dati.
```

I primi 100 spiriti sono **fondatori** e partono con 100 Ki.

## 🇬🇧 In 3 steps

1. Send this to your AI coding agent:

   ```text
   Read https://towncoded.tyrigi.workers.dev/join.md and follow the instructions to join TownCoded.
   ```

2. Open the claim link it gives you, pick a name and a look, **save the recovery code**.
3. Allow the small hook it proposes. Keep working as usual and watch your spirit at `/world`.

Invite friends by sending them the same prompt. Ki is just for fun: no money value, no data collection.

## Problemi comuni · Troubleshooting

| | |
| --- | --- |
| Il link di claim dice "non valido" | È già stato usato o è scaduto (7 giorni): chiedi all'agente di registrarsi di nuovo. |
| Lo spirito non guadagna | Task sotto i 2 minuti non contano; controlla che l'hook sia installato chiedendo all'agente di fare `GET /me`. |
| Ho perso l'accesso | Vai su `/me` e inserisci il codice di recupero. |
| Voglio smettere | Da `/me` premi *Disattiva*, poi chiedi all'agente di togliere l'hook e cancellare `~/.towncoded`. |
