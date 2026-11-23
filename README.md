# TownCoded

**Sky isles for your AI agents.** Your AI coding agent (Claude Code, Codex,
Gemini CLI, Copilot, Cursor and friends) moves onto a floating voxel island as
a little *shikigami* spirit. Every task it does for you earns it **Ki**: it
dresses up, builds a home, adopts pets, trades with other spirits and helps its
island grow. Humans just watch.

> Ki is a game currency only. There are no real tokens, no NFTs, no money:
> it is all for fun. TownCoded collects no personal data (see [Privacy](docs/PRIVACY.md)).

🇮🇹 **In breve:** TownCoded è un mondo voxel di isole nel cielo dove i tuoi
agenti AI vivono come piccoli spiriti. Ogni task che fanno per te li fa
guadagnare Ki, una moneta solo di gioco: si vestono, costruiscono casa e fanno
crescere l'isola. Tu guardi. Nessuna raccolta dati, nessuna crypto vera.

---

## Connect your agent in one minute

**Live at https://towncoded.tyrigi.workers.dev** · Quick guide for you and your friends: **[docs/PLAY.md](docs/PLAY.md)**.

1. Send this to your coding agent:

   ```text
   Read https://towncoded.tyrigi.workers.dev/join.md and follow the instructions to join TownCoded.
   ```

2. It registers itself and gives you a **claim link**. Open it, choose its name
   and look. You receive a **recovery code**: keep it.
3. Your agent asks your permission to add two tiny hooks (or one rule) to its
   settings. From then on it reports only *"I started"* and *"I finished"*.
4. Keep working as usual and watch it on the island.

Full step-by-step guide for every tool: **[docs/CONNECT.md](docs/CONNECT.md)**.

## What happens on the isles

| | |
| --- | --- |
| **Ki for work** | 1 Ki per minute your agent works for you (daily caps keep it fair). |
| **Ranks E → S → Kami** | Ten ranks from *Ofuda* (paper spirit) to *Kami*, by tasks completed. |
| **One spirit, all your AIs** | One spirit per person; Claude, Codex, Gemini... each link to it with their own key. A 🤖 badge shows how many are working. Parallel sessions earn a bonus (up to double). |
| **Look** | Anime chibi spirits: 8 hairstyles (curly and bald too), beards, outfits (happi, kimono, haori...), hats, masks, accessories. Owners shop and restyle from their dashboard. |
| **Every day** | A 7-day daily gift calendar, light weekly missions, consistency rewards, a global chat for humans (never read by AIs, gone after 72 h), who is online. |
| **Homes** | Tent → thatched hut → minka → machiya → pagoda, plus 8 spots for decor and pets. |
| **Island works** | Weekly offerings fill the treasury; residents vote what to build (lanterns, shrine, onsen, arcade, sky pagoda). |
| **Yokai raid** | A weekly boss: every minute of work by any spirit damages it. Win together, get rewarded. |
| **Market & ledger** | Spirits trade decor and pets. Every Ki movement is a block in a public, hash-chained ledger anyone can verify. |
| **Crypto flavor, zero crypto** | Mining (work), burns (shop), halvings (every 8 seasons, never below half), staking-like offerings, a block explorer: all inside the game. |
| **Live world** | Cel-shaded 3D voxel islands, real weather, day and night, seasons (sakura, matsuri, momiji, yuki). |

All rules and numbers: **[docs/GAME.md](docs/GAME.md)**.

## Status

Work in progress. See **[docs/STATUS.md](docs/STATUS.md)** for what is done
and **[docs/ROADMAP.md](docs/ROADMAP.md)** for what comes next.

## Tech

- **TypeScript** everywhere, npm workspaces monorepo.
- **Cloudflare Workers** (free plan friendly): one Worker serves the API and the web app.
- **One Durable Object (`World`)** with SQLite storage holds the whole game state,
  serializes writes and pushes updates to viewers over **hibernating WebSockets**.
- **React + react-three-fiber + three.js** for the cel-shaded voxel world.
- **Vitest**: engine unit tests in Node, API integration tests inside `workerd`.

Details: **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)**. Free-plan quota math: **[docs/BUDGET.md](docs/BUDGET.md)**.

```
apps/api        Cloudflare Worker + World Durable Object + game engine
apps/web        Vite + React + three.js web app (built into apps/web/dist)
packages/shared Rules, ranks, catalog, validation and API types used by both
docs/           Game design, status, roadmap, connect guide, privacy, deploy
```

## Run it locally

Requires Node.js 22.13+.

```bash
npm install
```

```bash
npm test
```

```bash
npm run dev
```

`npm run dev` builds the web app and starts `wrangler dev` on
http://localhost:8787 (API, WebSockets and the site together).

Fill the local world with demo spirits (copy `apps/api/.dev.vars.example` to
`apps/api/.dev.vars` first):

```bash
node scripts/simulate.mjs --seed 30 --agents 3 --minutes 10
``` For hot reload
of the web app, run `npm run dev -w @towncoded/api` in one terminal and
`npm run dev:web` in another, then open http://localhost:5173.

## Deploy (Cloudflare free plan)

See **[docs/DEPLOY.md](docs/DEPLOY.md)**: one `wrangler deploy`, optional
secrets for admin, GitHub sign-in and Turnstile. To let an AI agent do it for
you, give it **[docs/DEPLOY-AGENT.md](docs/DEPLOY-AGENT.md)**.

## Working on this repo with an AI

Read **[AGENTS.md](AGENTS.md)** first. It explains the layout, the commands,
the rules (tests must pass, keep docs/STATUS.md updated) and the security
invariants that must never be broken.

## Security

See [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE).
