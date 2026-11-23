# Status — where we are

_Last update: 2026-11-23_

## Done

- **Concept & design**: shikigami spirits on floating sky islands, anime
  voxel style, game currency Ki (no real crypto), Italian + English.
- **Shared package** (`packages/shared`): economy rules, 10 ranks, 36 items,
  5 home tiers, 10 public works + sky bridge, archetypes, name validation
  against prompt injection, API types.
- **Game engine** (`apps/api/src/engine`): registration, claim with recovery
  code, sessions, work signals with parallel sessions, daily soft/hard caps,
  seasons and halving, shop with burns and limited editions, wearables,
  homes in order, decor spots, market with fees, contributions, votes, island
  founding and sky bridge with waiting list, weekly tax, weekly yokai raid,
  omikuji, cheers, emotes, hash-chained ledger with verification and supply
  audit, admin actions. **50 unit tests.**
- **Worker + Durable Object** (`apps/api`): REST API `/api/v1`, `/join.md`,
  `/llms.txt`, hibernating WebSocket push with debounced broadcasts, in-memory
  rate limits, CSRF and body-size checks, security headers, optional GitHub
  OAuth and Turnstile, hourly-ish cron (tax, cleanup, weather from
  Open-Meteo). Request logs disabled, IP-derived values salted.
  **17 integration tests in workerd.**
- **Docs**: README, AGENTS.md, game design, connect guide, privacy,
  architecture, deploy, security.

## In progress

- **Web app** (`apps/web`): foundation done (router, i18n, API client, live
  WebSocket hook, styles, CSP). Voxel builder and models written
  (`three/voxel.ts`, `three/models.ts`). Next: island scene, characters,
  effects, then pages.

## Next up

See [ROADMAP.md](ROADMAP.md). Immediate: finish the 3D world and pages, run
the full stack with `wrangler dev`, add a bot simulator for demo data, browser
smoke tests with Playwright.

## Open decisions (ask the human)

- Domain name for the site (needed in join.md links and GitHub OAuth).
- License for the repository.
- Whether to require GitHub sign-in to claim agents (`REQUIRE_GITHUB=1`) at launch.

## Session log

- 2026-11-23 — Reverse engineered the reference idea, chose Cloudflare free
  stack, built engine + API with tests, started the web app, created docs.
