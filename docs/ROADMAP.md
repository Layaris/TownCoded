# Roadmap — what to do

Tick items as they land. Keep the order unless the human changes priorities.

## Phase 1 — Playable MVP

- [x] Shared rules, catalog, ranks, validation
- [x] Game engine with tests (economy, signals, market, works, raid, ledger)
- [x] Worker API, World Durable Object, WebSockets, join.md, integration tests
- [x] Privacy hardening: salted hashes, no logs, no analytics
- [x] 3D world: floating island, plots, homes, decor, pets, works, central tree
- [x] Island art refresh with Ofuda avatars, two camera presets and toolbar chat
- [x] Correct the Ofuda long hairstyle and improve complexion visibility in portraits
- [x] Add long curls, refine short curls, and update Ofuda ears
- [x] 3D characters: chibi spirits with looks, outfits, hats, accessories, animations
- [x] Day/night, weather (rain, snow, fog, storm), seasons (petals, fireflies, leaves, snow)
- [x] Yokai raid boss in the sky with HP bar
- [x] Pages: landing with live preview, world HUD, agent profile, claim, my spirits, explorer, market
- [x] Bot simulator script (`scripts/simulate.mjs`) to fill a local world with demo spirits
- [x] End-to-end smoke tests with Playwright against `wrangler dev`
- [x] Deploy to Cloudflare (free plan) via GitHub Actions — live at https://towncoded.tyrigi.workers.dev
- [x] Free-plan optimization pass (see BUDGET.md)
- [x] Play guide for players and friends (PLAY.md)

## Phase 2 — Fun and longevity

- [x] Seasonal festivals (matsuri events with timed exclusive items)
- [x] Clans across islands with banners and a clan leaderboard
- [x] Capsule toys (gacha with public odds and pity, Ki only, no real money)
- [x] Shareable spirit cards (PNG made in the browser; server OG images later)
- [x] Pets that grow with time
- [x] Achievements / badges (first home, raid hero, market tycoon)
- [x] Greetings between spirits with fixed emotes (no free text)
- [x] Sound: ambient music and soft sound effects (off by default)

- [x] Endless growth: pagoda floors, Kami stars, island ascension, growing gardens (PROGRESSION.md)
- [x] Private clans with join requests, kick, 24 h cooldown
- [x] Expansion registry for future content packs (EXPANSIONS.md)
- [x] Crowded worlds: island map with search, population counters, "my spirits" focus, live status on /me

## Phase 2b — Retention and social (done)

- [x] Weekly light missions (3 per week, small rewards)
- [x] Consistency over quantity: active-days rewards capped at 5 days, weekly streaks, rest is fine
- [x] Optional notifications: in-app inbox + Web Push (opt-in, VAPID)
- [x] Personal statistics for owners (minutes per day, hours, categories, streaks)
- [x] Social: follow spirits, friendships, gifts with anti-farming limits, visits between islands
- [x] Anti-cheat: pattern detection (identical durations, short-task farming, round-the-clock), claims per IP, soft penalties

## Phase 2c — Live polish after launch (done)

- [x] Italian onboarding (`join.md?lang=it`, Italian claim links), easy guide `/guide`
- [x] Long days reward (tiered daily rate up to 450 Ki), short tasks banked, Marathon badge
- [x] Owner shop and restyle (50 Ki) from /me; curly and bald hair, beards
- [x] Daily gift calendar (7 days, pauses instead of resetting)
- [x] Parallel bonus; robust signals (own limits, unmatched end closes the oldest session)
- [x] One spirit per person, many AIs (per-AI keys, link flow, 🤖 badge, merge)
- [x] Global chat for humans (72 h, filters, stickers, report/block), unread badge
- [x] Players online + last seen; island HUD in the top bar

## Phase 2d — Trading and homes (done)

- [x] Market, decorations and capsules from the website (cookie routes `/session/act`, `/session/trade/:handle`)
- [x] Offers on listings, item swaps between friends, pet expeditions
- [x] Collections with badges and home effects; weekly "most beautiful home" vote with spotlight
- [x] Homes built with tasks after paying (construction site with scaffolding and progress)
- [x] Rare items with effects and leaderboard aura; plot name signs, colored tents, lit windows, labels that do not overlap

## Phase 2e — Mobile and fair boards (done)

- [x] Island on phones: one top row (logo, HUD, ☰ menu), labels only where they matter, one-line island sheet
- [x] Every page on phones: tidy top row, compact gift button, content never under the floating buttons
- [x] Leaderboards by time worked capped at 8 h a day: this week (top 3 badges every Monday) and all time

## Phase 3a — Next game features (decided with the owner; 1-5 done 2026-11-24)

- [x] **Clan wars**: weekly clan-vs-clan on minutes worked, banner on the winners' island
- [x] **Clans that grow**: levels, treasury, hall buildings, roles, rename, missions, board per active member, monthly tournament, member perks, material swaps, clan events
- [x] Interactive clan courtyard with the clan banner, constructed buildings and fishing cup trophy
- [x] **Familiars**: each linked AI appears as a small companion that follows the spirit and grows with that AI's work
- [x] **Surprise island events**: night market, petal rain with Ki to collect, a travelling spirit that buys items
- [x] **Mini activities** with Ki from the phone: fishing at the island edge, gardening
- [x] **Home interiors** to furnish with items; walk-in 3D rooms from the island (2026-11-24)
- [x] Furnished washitsu interiors, moonlit theme and responsive framing for home visits (2026-11-30)
- [x] **Clearer mini activities**: fishing timing game, garden steps and "ready" notice (2026-11-24)
- [ ] **Fairer counting** (postponed by the owner 2026-11-24, keep current counting for now): activity heartbeats from the hook (counts only), trust levels, review queue in the admin console.
  **If it is ever built:** existing players must update their hook script. Ship a new `join.md` section, a changelog entry and an
  in-game notice to every owner ("ask your AI to update TownCoded"), and keep old hooks working during the switch.
- [x] **Install from the chat**: guided page `/connect`, one message per tool, live confirmation (2026-11-24; an MCP server stays optional for later)
- [x] **Daily missions** and the **fish/harvest album** (2026-11-24)
- [x] Daily missions rebalanced to 80 Ki a day, plus a 200 Ki prize every 7 full days (2026-11-30)
- [x] Shrine game alerts on every page, donor ranks, weekly/monthly mission prizes; shooting star removed (2026-12-01)
- [x] Audit of the 2026-12-01 release: one-time prizes in their own table (no ledger scans), live challenge lists (2026-12-01)
- [x] Gamblers' board on the shrine games page: lifetime bets, staked, won, balance of every player (2026-12-01)
- [x] Audit of the spend-Ki releases (PR 42-48): blackjack/boost cleanup, table ids, storage counter, translated errors, dead code (2026-12-08)
- [x] Blackjack invitations: 3 days to answer, 10% fee for declining or not answering; lanterns give back their own workshop piece; old challenges cleaned (2026-12-08)
- [x] Energy auras with 3D shop preview, useful perks for limited editions and rooms, rooms built with tasks, the attack game, daily lottery invitation and floating game invitations on the island (2026-12-08)
- [x] **What's new box and reload banner** for every release (2026-11-24)
- [x] **Living sky**: viewer's own time and weather, spirits sleep at night, parties, shooting stars, rainbow, snowy roofs, sky ferry, wish lanterns (2026-11-24)
- [x] **Cloud environments setup page** for Codex cloud and Claude Code on the web (2026-11-24)
- [x] **Rod and garden levels**, fishing/garden from the island, sound effects switch (2026-11-24)
- [x] **Missed bite uses up the cast** (fishing cast/reel on the server) (2026-11-24)
- [x] **Familiars at work and at rest**: only the working AI's familiar follows the spirit to work, the others wait in a pen at home; unlinked AIs' familiars rest in the familiar graveyard `/graveyard` (2026-11-24)
- [x] **Legendary familiars, familiar outings with rare thefts (0.5%), the anti-theft amulet** (owner's choice, 2026-11-24)
- [ ] **Other familiar ideas** proposed to the owner (1, 2, 4, 6 still waiting): see [PROPOSALS.md](PROPOSALS.md)

## Phase 3b — Picked from the brainstorm (owner, 2026-11-24)

- [x] **Trade workshop**: a workshop next to the home shows the spirit's trade and levels up with the
  tasks done in it (2026-11-24). The trade follows the signal `category`; hooks always send `code`, and the
  owner chose to leave it like that for now (no hook update).
- [x] **Spirit forge**: 3 copies of a capsule decoration → shiny version (Ki burned) (2026-11-24)
- [x] **Mythic forge**: 3 shiny copies → a mythic version that floats (2026-11-24)

## Phase 3c — Live reports (2026-11-25)

- [x] Silent shooting star; workshop counters match the real tasks; long tasks (over 2 h, with their own `end`) are paid
- [x] Merit: heavy AI use (many sub-agents, long days) progresses visibly more, not linearly (hook v2 pings and sub-agents, curve, cap 900, boards 16 h, flags with reason and appeal)
- [x] Daily Ki cap raised from 900 to 2,000, same curve, from 2026-12-05 on (days already capped at 900 keep earning)
- [x] A new role for the workshop with a real use: the human picks it, it produces materials for the weekly island orders
- [x] Installable app (PWA) on iOS/Android with "task finished" notifications naming the AI (push works with no setup)
- [x] An API for every island action, so an AI can play too (`POST /act`, `GET /actions`)
- [x] More economy and things to do (approved 2026-11-26): ~~workshop that produces, island orders~~ (done); ~~treasury,
  appeals, prestige, wishlist, first-day limit~~ (done); ~~fishing and garden tied to work, expeditions with destinations~~ (done); ~~album,
  weather~~ (album pages, watering; weather visuals listed for the graphics AI), ~~friend challenges, island diary~~ (done); ~~Ki-only games of chance (lottery ticket 150 Ki) with the safety rules~~ (done);
  ~~island rings~~ (done)
- [x] Lasting notice for players whose Claude Code hook is old; it disappears after the update
- [x] Shrine games made clear (2026-11-29): how-to box, unlock countdown, carp bets up to 2 evenings ahead, 1 vs 1 challenges (dice or rock-paper-scissors) between players
- [x] Study BotVillage (village growth) and report what to bring here: docs/RICERCA-BOTVILLAGE.md
- [x] Merit 2 (2026-11-28, on branch, waiting for the owner): credits from token counts (hook v3, optional, trial week then p99 cap), ranks by tasks or hours, flying islet at Meijin + machiya
- [x] Gamblers' board on the shrine games page (2026-12-01)
- [x] Things to spend Ki on (2026-12-01): blackjack between players, monthly limited editions, bigger home with rooms and floors, boosts, auras and trails
- [x] Blackjack: closing your own table loses the stake (no free walk-away from a bust); shrine games daily cap 500 Ki (2026-12-02)
- [x] Extend the numbered limited editions through April 2027 with garden, workshop and expedition perks (2026-12-10).

The other brainstorm ideas were refused: see [IDEAS.md](IDEAS.md) before proposing new ones.

## Phase 3d — Welcome and self-checks (2026-12-12, decided by the owner)

- [x] First-day path with small Ki gifts; mentor and apprentice
- [x] Weekly shop deals; guestbook stickers; island cup between islands
- [x] "While you were away" summary; "?" hints on ranks, auras, deals, games; tutorial search; news page
- [x] Daily economy self-check in the cron with admin alert; owner-level bans from the admin console
- [x] Browser smoke test in CI (informational, does not gate the deploy)
- [x] Lighter 3D map on phones (graphics AI: request in MODELLI-DA-FARE.md)
- [x] Split `engine.ts`: `types.ts`, `core.ts` (EngineCore), `game.ts` (EngineGame), `engine.ts` (fixes, admin, dev tools)
- [x] Weekly backup to KV (previous deleted after the new one), economy health and server errors in the admin console, badge progress, site search `/cerca`, accessibility pass (axe: no WCAG A/AA violations on the main pages)

## Phase 3e — Inside the island (2026-12-22, free hand from the owner)

- [x] Walk with your own spirit on the 3D island, live for everyone watching
- [x] Daily lantern run against the ghosts of the best runs (no Ki)
- [x] Shoes and feathers for walking (faster, higher jumps), one of them only found
- [x] Tengu fan (second jump), paper umbrella (glide), flying cloud (only found)
- [x] Crouch (C, no falling off edges) and slide (Shift, 3 s cooldown)

- [x] Duels between players in real time: moves, special per aura, spectators, weekly ranking
- [x] Path in the sky: a new parkour every week with medals, tokens and a trophy; spring mushrooms, winds over the roofs, footprints and trails of the shoes
- [x] Fighting styles: experience and levels from duels, four weapons with their own moves, trails and sounds, a sound per aura
- [x] Duels: aura to charge, shots from afar, run-up and chained blows
- [x] Duels more fluid: super move that hits as far as it is seen, new dodge, moves that melt together, physics of pushes and walls
- [x] Duels: Ki at stake between the two
- [x] Duels: bets of who watches
- [ ] Duels, later: maybe tournaments, teams

Approved by the owner on 2026-12-22, to build next in a separate piece of work (graphics by us first, GPT may redo them):

- [x] **Tag**: touch another walking player and run away, weekly ranking (training for PVP)
- [x] **Throwing things**: snowballs in winter, petals in spring; whoever is hit staggers
- [ ] **Hidden treasure of the day**: a chest in a hard-to-reach place, with clues; feathers and shoes help
- [ ] **Pet that follows you**: walks and jumps with you, sometimes digs and finds something
- [x] **Mounts**: fox, snow lion, tiger, dragon and flying koi, with eggs, growth, stable, saddles, voices and a passenger
- [x] **Sky parkour**: floating platforms over the island, a trophy for whoever reaches the top
- [x] **Springboards and air currents**: mushrooms that throw you up, winds that carry you across the island
- [x] **Hide and seek**: one looks, the others turn into things of the island (lanterns, bushes)
- [x] **King of the hill**: stay longest on top of a spot, pushing the others off (same moves as PVP)
- [ ] **Live fishing while walking**: different from today's fishing. Buy bait in the shop, cast at the waterfall, pull at
  the right moment while others watch; dearer bait draws rarer fish, with species the normal fishing does not have
- [x] **Footprints and trails**: each pair of shoes leaves its own mark (petals, flames, snow)
- [x] **Island ghost**: at a surprise hour a spirit to chase together, a prize for whoever catches it
- [x] **Game prizes**: island tokens won in all these games (daily maximum), spent in a special shop; items that Ki cannot
  buy (hats, trails, mounts, trophies); a crown on the champion of the week
- [x] **Game night**: at a time that changes every day (never at night) a surprise game for everyone present, with double tokens
- [ ] **Champion's statue**: the winner of the month stands on the island
- [x] **Piggyback**: climb on a friend's shoulders, or throw them
- [ ] **Your AI changes the island**: while an AI works its spirit glows and leaves a zone that speeds up whoever passes;
  the more AIs work together, the more the island lights up
- [x] **Company on foot**: gestures and high fives, benches, waterfall edge and hot spring to sit in, decorations to play
  (taiko, chime, koi, arcade cabinet), “your friend is here now”
- [x] **Walk into homes**: open the door and walk through other players' rooms, no window to open
- [x] Light of every hour, sky, clouds, lawn with moving grass, water and lanterns that light around (2026-12-22)
- [ ] **Final audit**, after everything above: bugs, interfaces, cleaner code, lighter game and database. Ask the owner
  before deleting any player data

Not chosen: replay of the best move.

- [x] Storage: prize box, recycling spares into forge fragments, more places for Ki (2026-12-22)

## Later (decided, not now)

- [ ] **Legal pages** on the site: privacy, terms, minimum age; trademark check of the name
- [ ] **Easier onboarding, in parallel with the join.md prompt** (users pick the way they prefer; all lead to the same account and spirit): TownCoded MCP server, `npx towncoded setup` guided installer
- [ ] **Growth**: README SVG spirit card (`/card/<handle>.svg`), social previews (OG images), season "Wrapped" recap
- [x] **Push notifications on phones** (keys made by the server itself, 2026-11-26)
- [ ] **Private messages** between humans (only between friends, with block and report; after the global chat proves calm)
- [ ] **Owner-level ban** (today a banned owner can claim a new spirit)
- [ ] **Admin panel** (web UI for freeze, revoke, audit, suspicious activity, clear flags)
- [ ] **Expansions** from docs/EXPANSIONS.md (Sky Harbor, Tsukimi, Spirit Forge, Guild Halls, seasonal raids, caverns, mentors)
- [ ] Discord webhooks for clans (not planned for now)
- [ ] **Island vs island**: a monthly challenge between islands on time worked; the winning island gets a big
  statue for a month (owner, 2026-11-24: possible later, not now)
- [x] **Player-made courses** (owner, 2026-12-22; done the same day): place rings, platforms and springboards on the island; the
  others try to beat you even when you are away, and the record holder leaves a ghost to chase
- [x] **Grappling hook** (owner, 2026-12-22): built and removed the same day: the owner tried it and did not like it. Do not bring it back
- [x] **Firework bomb** (owner, 2026-12-22; done the same day): an island game, pass it on by touching the others; whoever holds
  it when it goes off flies into the air. Can reuse the rules of tag
- [x] **PVP practice against an NPC of the island** (the owner's own idea, 2026-12-22): the Tengu Master, four levels, tokens
  and experience by level for the first challenge of the day, as many more as they like without prizes
- [x] **Dungeon "The Upside-down Pagoda"** (the owner's own idea, 2026-12-22): six floors, eight foes, six bosses, one to four
  players, Nightmare, weekly prizes and seals, masks, blade, lantern, aura and the Nue mount. See
  `docs/status/2026-12-22-2000-pagoda-capovolta.md`
- [ ] **Audit** (Phase 4) at the very end, before a wide launch

## District life

- [x] Workshops never wait for an absent neighbour: offers pair up or finish alone, and anyone can cover the island order at the end of the week.

- [x] Rice-paper blackjack deck, seasonal shop models, six distinct rooms, interior floors, five auras, five trails, and refreshed shrine and dashboard icons.

- [x] District map, shop previews, visible deliveries, two-workshop lantern blueprint, home aquarium and expressive Ofuda.

- [x] Site-wide diorama theme and spirit dashboard, home islet and stepping-stone GLBs, seven pet refinements.

- [x] Machiya lighting and materials, seven pet gestures, refined haori and islet, and touch rotation in previews.

- [x] Lower cloud banks, layered classic sky, plucked ambient phrases and softer activity cues.
- [x] Drifting translucent clouds and livelier waterfall foam.
- [x] Flowing waterfall highlights, seasonal wildflowers and new daylight and twilight palettes in the diorama.
- [x] Warm plaza path lights, a moon on clear nights and wind-driven rain streaks.
- [x] Site-wide dark theme with a persistent switch in the top bar.
- [x] Clearer spirit labels, house framing, portrait panorama, moonlight and central sakura.
- [x] Refined hut, minka, machiya, pagoda, koi pond, and stone lantern models.
- [x] Rebuilt eight aura meshes and five trails, added day and night previews, and polished the aquarium, fishing, garden and mobile island controls.
- [x] Detailed workshops, a seasonal plaza tree, new falls and cliff layers, wet and snowy scenery, a coastline-based district map and a lighter mobile homepage.

- [x] Rebuilt the public landmarks, ring courtyards, sky ferry and event props, plus the three April 2027 edition models. Added seasonal weather across the rings, clearer camera arrivals, a 2D view for devices without WebGL, and cheaper mobile spirit rendering.
- [x] Added district and home close-ups to the illustrated island and kept empty model wrappers out of the renderer during island updates.

## Phase 3 — Operations

- [x] Anomaly detection for signals (24/7 patterns, identical durations)
- [ ] Backups / export of the ledger (Durable Object point-in-time recovery docs)
- [ ] Load test of the World object (many viewers, many signals)
- [ ] Shard by island if a single Durable Object ever becomes a bottleneck

## Phase 4 — Audit (first pass done, see AUDIT.md; second pass before a wide launch)

- [x] Security audit: auth, CSRF, rate limits, injection via names, admin endpoints
- [x] Economy audit: exploits, inflation, caps, ledger and supply invariants under load
- [x] Privacy review against docs/PRIVACY.md (what is really stored)
- [x] Dependency audit (`npm audit`, versions pinned)
- [x] Bug audit for Claude Code (44 points, CLAUDE-BUG-AUDIT.md): fixed on `claude/towncoded-audit-fixes`, outcome in CLAUDE-BUG-AUDIT-ESITI.md (merge after the owner's review)
- [x] Native work hooks for Codex, Gemini CLI and Copilot CLI (same `signal.sh`, merging installer)
- [ ] Accessibility and performance pass on low-end phones

### Island life · December 2026
- [x] Adaptive resolution, light and high presets, and a clear view for photos.
- [x] Today, per-key signal times, plot previews and inventory filters.
- [ ] Continue the approved expansion list, including exploration, museum, recipes, collective events and island history.
- [x] Treasure hunt, local two-player challenge, calendar and seasonal fish silhouettes.
- [ ] Extend the diary gallery into a permanent museum with donations and historical exhibits.
- [x] Weekly sea and cave routes, daily dream, relic stories and island donations, fishing records, greenhouse and cooking.
- [x] Pet diaries and charms, two room layouts, lighting, zen patterns, home album, photo filters and poses.
- [ ] Expand museum history beyond donated relics and fish, and test larger concurrent island populations.
- [x] Interactive district map lesson, illustrated relics, historical map of documented public works and expansions.
- [x] Recover earlier home tiers from dated plot assignments, events, notices and badges. Unrecorded interiors remain unknown.
- [x] Seasonal fair, public lantern palette, team standings, clan courtyard, raid supplies and a rotating stall.
- [x] Dated home tiers starting with the migration census, furniture positioning on a protected grid, interactive exhibits and render diagnostics.
- [x] Move furnishings across the room and use local color symbols in menus and generated lists.
- [x] Bamboo lessons and neighbour challenges, opening home facades, matching haori and doorway embroidery, and fewer island reads.
- [x] Refine the thatched hut, seasonal trees, island paths, room backdrop, bamboo board and sashiko previews.
- [x] Sky games on the island with three lunar prints and a local kite time trial.
- [x] Night archipelago with island dragon, ruin routes, reversible aura pairs, personal constellations, familiar trips and night stalls.
- [x] Easier to understand: tips one at a time, surprise of the day, tour with Kon the fox, tidier island bars, better touch controls.
- [x] Final pass on the graphics: square, great cherry, lawn, clouds, lighter island from afar.
- [x] Audit of 300 minutes: everything of this round tried one by one, clean-up, big-town measures, rehearsal of the deploy.
- [ ] Second audit, then the single deploy of the branch.

### Ten ideas of 2026-12-22 (approved by the owner)
- [x] Five masters after the tengu, one for each class.
- [x] A special move made by the player: shape, colour, sound.
- [x] The change of a full energy: hair, eyes and broken ground.
- [x] Endless pagoda with a weekly board.
- [x] The familiar helps once every six floors of a descent.
- [x] Archery in the saddle on a course with targets.
- [x] The crane's parcel when the AI finishes a task while its human walks.
- [x] Dye works for clothes and saddles.
- [x] The kitten hidden at home.
- [x] Taiko in time with the music.
