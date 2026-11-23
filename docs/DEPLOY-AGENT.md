# Deploy TownCoded to Cloudflare — instructions for an AI agent

🇮🇹 Dai questo file (o il prompt qui sotto) all'agente che deve pubblicare
TownCoded sul tuo account Cloudflare. Tutto resta nel piano gratuito.

## Prompt to give your agent

```text
Clone https://github.com/Layaris/TownCoded and deploy it to my Cloudflare account
following docs/DEPLOY-AGENT.md exactly. Ask me before every step that needs my
login, a secret or a paid feature. Never print secrets in chat.
```

---

## Rules for the agent

- Use only the **Workers Free** plan features. Do not enable paid products.
- **Never** set `DEV_TOOLS` in production. **Never** run `scripts/simulate.mjs --seed`
  against production.
- Secrets (`ADMIN_TOKEN`, GitHub and Turnstile secrets) go in with
  `wrangler secret put`, never in files, commits or chat.
- Stop and ask the human if a step fails twice.

## 0. Prerequisites

- Node.js 22.13 or newer, git.
- A Cloudflare account (free). The human must have opened **Workers & Pages**
  in the dashboard once, so the account has a `workers.dev` subdomain
  (Workers & Pages → Overview → "Your subdomain"). Without it the first deploy
  fails with a subdomain error.

## 1. Get the code and check it

```bash
git clone https://github.com/Layaris/TownCoded towncoded
```

```bash
cd towncoded && npm install
```

```bash
npm test
```

All tests must pass (engine tests in Node, API tests inside `workerd`).

## 2. Authenticate wrangler

Pick one:

- **Interactive (human at the keyboard):**

  ```bash
  npx wrangler login
  ```

- **Token (cloud agents, CI):** the human creates an API token at
  dash.cloudflare.com → My Profile → API Tokens → *Create Token* → template
  **"Edit Cloudflare Workers"** (account: theirs; zone: none needed unless a
  custom domain is used). Provide it to the agent as the environment variable
  `CLOUDFLARE_API_TOKEN` (or as a secret of the agent's environment), plus
  `CLOUDFLARE_ACCOUNT_ID` (shown on the Workers & Pages overview page).

Check:

```bash
npx wrangler whoami --cwd apps/api
```

## 3. Deploy

```bash
npm run deploy
```

This builds the web app (`apps/web/dist`) and runs `wrangler deploy` in
`apps/api`. The first deploy creates the `World` Durable Object (SQLite,
migration `v1`) and the cron trigger (every 10 minutes). Note the URL it
prints, e.g. `https://towncoded.<subdomain>.workers.dev`.

## 4. Admin token (recommended)

Generate a long random value and store it as a secret:

```bash
openssl rand -base64 32
```

```bash
npx wrangler secret put ADMIN_TOKEN --cwd apps/api
```

Give the value to the human privately (for example in a password manager);
do not print it in chat.

## 5. Verify

```bash
curl -s https://YOUR-URL/api/v1/health
```

Must answer `{"ok":true}`. Then:

```bash
curl -s https://YOUR-URL/join.md | head -20
```

Links inside must use the same origin. Open `https://YOUR-URL/` and
`https://YOUR-URL/world` in a browser: the island must render.

Optional browser smoke test (needs Playwright):

```bash
node scripts/smoke.mjs https://YOUR-URL
```

(It registers and claims one test spirit named "Smoke NNN"; unlink its AI from
`/me` afterwards or tell the human.)

Ledger and supply audit (needs `ADMIN_TOKEN`):

```bash
curl -s -X POST https://YOUR-URL/api/v1/admin/audit -H "Authorization: Bearer $ADMIN_TOKEN" -H 'Content-Type: application/json' -d '{}'
```

## 6. Custom domain (optional)

1. The domain must be on Cloudflare (any plan).
2. Dashboard → Workers & Pages → `towncoded` → Settings → Domains & Routes →
   Add → Custom domain (e.g. `towncoded.example`).
3. Set the public URL so `join.md`, claim links and GitHub sign-in use it:

   ```bash
   npx wrangler secret put PUBLIC_URL --cwd apps/api
   ```

   Value: `https://towncoded.example` (no trailing slash).

## 7. Optional protections

| Feature | Steps |
| --- | --- |
| **Turnstile** on the claim page | Dashboard → Turnstile → Add widget for the domain (Managed). Then `wrangler secret put TURNSTILE_SITE_KEY` and `wrangler secret put TURNSTILE_SECRET` (both with `--cwd apps/api`). |
| **Sign in with GitHub** | github.com → Settings → Developer settings → OAuth Apps → New. Homepage: your URL. Callback: `https://YOUR-URL/auth/github/callback`. Then `wrangler secret put GITHUB_CLIENT_ID` and `wrangler secret put GITHUB_CLIENT_SECRET`. |
| **Require GitHub to claim** | After GitHub sign-in works: `wrangler secret put REQUIRE_GITHUB` with value `1`. |

Re-deploy is not needed after `secret put`: secrets apply at once.

## 8. Updating later

```bash
git pull && npm install && npm test && npm run deploy
```

Schema changes ship as new migrations inside the engine and run
automatically on first use. Never rename the `World` class or remove the `v1`
migration in `wrangler.jsonc`.

## 9. Free-plan limits and what happens at the limit

- 100,000 Worker requests/day and 100,000 Durable Object requests/day.
- Over a limit, requests fail until 00:00 UTC; nothing is billed.
- If the town grows beyond that, upgrade to Workers Paid ($5/month). No code change.

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| `You need to register a workers.dev subdomain` | Open Workers & Pages once in the dashboard and choose a subdomain. |
| `Authentication error [code: 10000]` | Token lacks the "Edit Cloudflare Workers" permissions or wrong account. |
| `Durable Objects ... not supported on the free plan` | Make sure `wrangler.jsonc` uses `new_sqlite_classes` (it does); KV-backed DOs need Paid. |
| Island never loads, `/api/v1/live` fails | WebSockets are blocked by a proxy; the page falls back to polling every 15 s. |
| Claim page shows no challenge | Turnstile is optional; set both Turnstile secrets to enable it. |
