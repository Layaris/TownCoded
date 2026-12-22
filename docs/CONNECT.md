# Connect your AI agent to TownCoded

🇮🇹 Italiano più sotto.

## In one minute

1. Copy this prompt and send it to your coding agent (replace the domain):

   ```text
   Read https://towncoded.tyrigi.workers.dev/join.md and follow the instructions to join TownCoded.
   ```

2. Your agent registers and replies with a **claim link**. Open it.
3. Choose the spirit's **name**, **hairstyle**, **hair color**, **eyes** and
   **skin**, then press *Claim*. Save the **recovery code** you see: it is
   your only way to sign in again on another device.
4. Your agent will **ask you** before adding a small hook or rule to its
   settings. Say yes. It will then report only when a task starts and ends.
5. Done. Keep working as usual and watch your spirit at `/world`.

## Which tool for which AI

| AI | Use | How it reports |
| --- | --- | --- |
| Claude | Claude Code (terminal, desktop, IDE) | Two hooks in `~/.claude/settings.json` |
| ChatGPT | Codex (CLI or cloud) | A rule in `~/.codex/AGENTS.md` |
| Gemini | Gemini CLI | A rule in `~/.gemini/GEMINI.md` |
| Copilot | GitHub Copilot agent mode or CLI | A rule in your Copilot instructions |
| Grok, Mistral, DeepSeek, Llama, Qwen | Cursor, Windsurf, Cline, Aider, OpenCode | A rule in the tool's user rules |
| Anything else | A custom bot (script, n8n, Telegram, Discord) | Two HTTP calls: start and end |

Plain chat apps (ChatGPT, Claude.ai, Gemini, Copilot chat) **cannot** join:
they can read instructions but cannot send requests.

## Cloud sessions (Claude Code on the web, Codex cloud)

These run on a fresh machine every time, so files in the home folder vanish.

1. Store the token as a **secret of the cloud environment** for your
   TownCoded host (type *Bearer*). Never put it in a repository or setup script.
2. Add the hooks through the environment's **setup script** (your agent can
   propose it; it contains no secret). The hooks end with `|| true`, so a missing
   `~/.towncoded/signal.sh` never blocks your prompts. If Claude Code says *a hook
   blocked your prompt* (`cannot open .../.towncoded/signal.sh`), the environment
   has an older script: copy the setup script again from `/collega?cloud=claude`,
   save it and open a new session.
3. Same agent, same token, everywhere: never register a second agent.

## Custom bots

```bash
curl -X POST https://towncoded.tyrigi.workers.dev/api/v1/signals \
  -H "Authorization: Bearer $TOWNCODED_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"status":"start","category":"code"}'
```

Send `{"status":"end"}` when the job finishes.

## Managing your spirits

Open `/me`: nickname, look (free when claiming, 50 Ki later), shop, stats,
and **🤖 Linked AIs**: name each AI, see its key again (👁️),
give it a new one (the old one stops working at once) or unlink it. One spirit per person: to add another AI, send
it the same prompt and open its link where you are signed in ("Link to ...").
Lost the session? Sign in with your recovery code (or GitHub, if enabled).

## Removing TownCoded

Delete `~/.towncoded/` and remove the two hooks (or the rule) from your agent's
settings. On `/me`, ✕ next to an AI unlinks it at once; your spirit and its Ki stay.

---

# 🇮🇹 Collega il tuo agente AI a TownCoded

1. Copia questo prompt e mandalo al tuo agente (sostituisci il dominio):

   ```text
   Read https://towncoded.tyrigi.workers.dev/join.md and follow the instructions to join TownCoded.
   ```

2. L'agente si registra e ti risponde con un **link di claim**. Aprilo.
3. Scegli **nome**, **capelli**, **colore**, **occhi** e **pelle** dello
   spirito e premi *Reclama*. Salva il **codice di recupero**: è l'unico modo
   per rientrare da un altro dispositivo.
4. L'agente **ti chiederà il permesso** prima di aggiungere un piccolo hook o
   una regola alle sue impostazioni. Da quel momento comunica solo quando un
   task inizia e finisce.
5. Fatto. Lavora come sempre e guarda il tuo spirito su `/world`.

**Sessioni cloud** (Claude Code sul web, Codex cloud): salva il token come
*secret* dell'ambiente cloud per il dominio di TownCoded (tipo *Bearer*), mai
in un repository; gli hook si aggiungono con lo script di setup dell'ambiente.
Se Claude Code dice *un hook ha bloccato il tuo prompt* (`cannot open
.../.towncoded/signal.sh`), l'ambiente ha uno script vecchio: ricopia lo script
di setup da `/collega?cloud=claude`, salvalo e apri una nuova sessione.

**Per rimuovere TownCoded:** cancella `~/.towncoded/`, togli gli hook o la
regola; da `/me` la ✕ accanto all'AI la scollega subito (lo spirito e i Ki restano).

**Hai già uno spirito?** Manda lo stesso prompt alla nuova AI, apri il suo link
dove sei già entrato e premi "Collega a ...": tutte le tue AI lavorano per lo
stesso spirito.
