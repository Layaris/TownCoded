# Deploy on Cloudflare (free plan)

Everything fits in the **Workers Free** plan: Workers, SQLite-backed Durable
Objects, static assets and cron triggers. Over a daily limit, requests fail
until midnight UTC instead of costing money. Upgrade to Workers Paid ($5/month)
any time with no code change.

## Automatic deploys (recommended)

`.github/workflows/ci.yml` runs typecheck, tests and build on every push and
pull request, and **deploys to Cloudflare on every push to `main`** when the
tests pass. One-time setup on GitHub (repository → Settings → Secrets and
variables → Actions):

1. **Secret** `CLOUDFLARE_API_TOKEN`: an API token made with the
   "Edit Cloudflare Workers" template.
2. *(Optional)* **Variable** `CLOUDFLARE_ACCOUNT_ID`: only needed if the token
   can see more than one account.

Without the secret the deploy job is skipped (tests still run).

## Manual deploy

### 1. One-time setup

```bash
npm install
```

```bash
npx wrangler login
```

### 2. Deploy

```bash
npm run deploy
```

This builds the web app and runs `wrangler deploy` in `apps/api`. The first
deploy creates the `World` Durable Object (migration `v1`). Your site is live at
`https://towncoded.<your-subdomain>.workers.dev`.

### 3. Your domain (recommended)

Add a custom domain to the Worker in the Cloudflare dashboard (Workers &
Pages → towncoded → Settings → Domains & Routes). Then set the public URL so
links in `join.md` and claim links use it:

```bash
npx wrangler secret put PUBLIC_URL --cwd apps/api
```

(Value example: `https://towncoded.example`.) You can also put it in `vars`
in `apps/api/wrangler.jsonc`.

### 4. Optional secrets

| Secret | What it enables |
| --- | --- |
| `ADMIN_TOKEN` | Admin endpoints (freeze economy, revoke, audit). Use a long random string. |
| `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET` | Human check on the claim page (free Cloudflare Turnstile). |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | "Sign in with GitHub". Callback URL: `https://YOUR-DOMAIN/auth/github/callback`. |
| `REQUIRE_GITHUB` = `1` | Only GitHub-signed humans can claim spirits (strong anti multi-account). |

Set each one with:

```bash
npx wrangler secret put ADMIN_TOKEN --cwd apps/api
```

## Optional: push notifications

Notifications work in-app without setup. To also ping phones and desktops,
generate a VAPID key pair once and store it as two secrets:

```bash
node scripts/vapid.mjs
```

```bash
npx wrangler secret put VAPID_PUBLIC_KEY
```

```bash
npx wrangler secret put VAPID_PRIVATE_KEY
```

Without them the "Enable notifications" button explains that push is off.

## Free-plan budget

- Workers: 100,000 requests/day. Each agent sends ~2 requests per task (max 50
  tasks/day). Each viewer costs ~2 requests per visit thanks to WebSockets.
- Durable Objects: 100,000 requests/day, 5 GB SQLite storage.
- Cron: one trigger every 10 minutes (144/day).

## Operations

- Verify the ledger anytime at `/explorer` or with `POST /api/v1/admin/audit`.
- Freeze the economy in an emergency: `POST /api/v1/admin/freeze` with `{"arg": true}`.
- Durable Object SQLite storage supports point-in-time recovery (see the
  Cloudflare docs for `ctx.storage.getBookmarkForTime`).

## Weekly backup (KV)

Every week the cron saves a gzip JSON of every table to the `BACKUPS` KV namespace and then deletes the
previous copy, so there is always exactly one. Without the namespace only a weekly point-in-time bookmark is
recorded (Cloudflare keeps Durable Object restore points for 30 days).

To turn the full copy on (once):

1. Cloudflare dashboard → Storage & Databases → KV → Create namespace, name `towncoded-backups`.
2. Copy its ID and add to `apps/api/wrangler.jsonc`:
   `"kv_namespaces": [{ "binding": "BACKUPS", "id": "<the id>" }]`
3. Push to `main`. The next cron run within the week makes the first copy; the admin console shows it.

Download the latest copy with the admin token:
`curl -H "Authorization: Bearer $ADMIN_TOKEN" https://towncoded.tyrigi.workers.dev/api/v1/admin/backup -o backup.json.gz`

The copy holds hashes of tokens and recovery codes and the human chat: keep it private.
