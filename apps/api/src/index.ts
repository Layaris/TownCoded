import { RESTING, dayLimit, faultOf, toMidnight } from './limits.js';
import { Hono, type Context } from 'hono';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import type { Weather } from '@towncoded/shared';
import { ACHIEVEMENTS, ARCHETYPES, CAPSULE_ODDS, CLAN_COLORS, CLAN_EMBLEMS, EMOTES, HOME_NAMES, ITEMS, PUBLIC_WORKS, RANKS, RULES, TRADES, YOKAI, BRIDGE_WORK, OMIKUJI } from '@towncoded/shared';
import type { Env } from './env.js';
import type { CallContext, CallResult } from './world.js';
import { joinMarkdown, llmsTxt } from './join.js';
import { fetchWeather } from './weather.js';
import { constantTimeEqual, randomState } from './security.js';

export { World } from './world.js';

const SESSION_COOKIE = 'tc_session';
const MAX_BODY = 8 * 1024;

type App = { Bindings: Env; Variables: { body: Record<string, unknown> } };
type C = Context<App>;

const app = new Hono<App>();

/** Typed view of the World Durable Object's RPC surface. */
interface WorldRpc {
  call(op: string, cx: CallContext, body?: Record<string, unknown>): Promise<CallResult>;
  admin(action: string, arg: unknown): Promise<CallResult>;
  tick(): Promise<{ taxed: number; dropped: number }>;
  setWeather(w: Weather): Promise<void>;
  fetch(req: Request): Promise<Response>;
}

function world(env: Env): WorldRpc {
  return env.WORLD.get(env.WORLD.idFromName('world')) as unknown as WorldRpc;
}

function clientIp(c: C): string {
  return c.req.header('cf-connecting-ip') ?? c.req.header('x-real-ip') ?? 'local';
}

function origin(c: C): string {
  return c.env.PUBLIC_URL?.replace(/\/+$/, '') ?? new URL(c.req.url).origin;
}

function bearer(c: C): string | null {
  const h = c.req.header('authorization');
  if (!h) return null;
  const m = /^Bearer\s+(\S+)$/i.exec(h);
  return m ? m[1]! : null;
}

function sessionCookie(c: C, token: string) {
  setCookie(c, SESSION_COOKIE, token, {
    httpOnly: true,
    secure: new URL(c.req.url).protocol === 'https:',
    sameSite: 'Lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 60,
  });
}

function respond(c: C, r: CallResult) {
  if (r.session) sessionCookie(c, r.session);
  return c.json(r.body as object, r.status as 200);
}

async function call(c: C, op: string, body: Record<string, unknown> = {}, extra: Partial<CallContext> = {}) {
  const cx: CallContext = {
    token: bearer(c),
    session: getCookie(c, SESSION_COOKIE) ?? null,
    ip: clientIp(c),
    origin: origin(c),
    ...extra,
  };
  return respond(c, await world(c.env).call(op, cx, body));
}

// ---------------------------------------------------------------------------
// Security middleware

app.use('*', async (c, next) => {
  await next();
  // WebSocket upgrades pass through untouched.
  if (c.res.status === 101) return;
  // Responses from fetch()/ASSETS have immutable headers: copy before editing.
  c.res = new Response(c.res.body, c.res);
  const h = c.res.headers;
  h.set('X-Content-Type-Options', 'nosniff');
  h.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  h.set('X-Frame-Options', 'DENY');
  h.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
  if (new URL(c.req.url).protocol === 'https:') h.set('Strict-Transport-Security', 'max-age=63072000; includeSubDomains');
  if (!h.has('Cache-Control')) h.set('Cache-Control', 'no-store');
});

/** Mutating API calls: small JSON bodies only; cookie-authenticated ones must come from our own origin (CSRF). */
app.use('/api/v1/*', async (c, next) => {
  if (c.req.method === 'POST') {
    const len = Number(c.req.header('content-length') ?? 0);
    if (len > MAX_BODY) return c.json({ error: 'too_large', message: 'Request body too large.' }, 413);
    const usesCookie = !bearer(c) && !!getCookie(c, SESSION_COOKIE);
    const reqOrigin = c.req.header('origin');
    if (usesCookie && reqOrigin && reqOrigin !== new URL(c.req.url).origin && reqOrigin !== origin(c)) {
      return c.json({ error: 'bad_origin', message: 'Cross-site request refused.' }, 403);
    }
    if (usesCookie && !reqOrigin && c.req.header('sec-fetch-site') === 'cross-site') {
      return c.json({ error: 'bad_origin', message: 'Cross-site request refused.' }, 403);
    }
    let body: Record<string, unknown> = {};
    const text = await c.req.text();
    if (text.length > MAX_BODY) return c.json({ error: 'too_large', message: 'Request body too large.' }, 413);
    if (text.trim()) {
      try {
        const parsed = JSON.parse(text);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('not an object');
        body = parsed as Record<string, unknown>;
      } catch {
        return c.json({ error: 'bad_json', message: 'Body must be a JSON object.' }, 400);
      }
    }
    c.set('body', body);
  }
  await next();
});

const body = (c: C) => c.get('body') ?? {};

// ---------------------------------------------------------------------------
// Instructions for agents

app.get('/join.md', (c) => {
  c.header('Content-Type', 'text/markdown; charset=utf-8');
  c.header('Cache-Control', 'public, max-age=300');
  return c.body(joinMarkdown(origin(c), c.req.query('lang') === 'it' ? 'it' : 'en', c.req.query('tool')));
});
app.get('/llms.txt', (c) => {
  c.header('Content-Type', 'text/plain; charset=utf-8');
  c.header('Cache-Control', 'public, max-age=3600');
  return c.body(llmsTxt(origin(c)));
});

// ---------------------------------------------------------------------------
// Public API

const v1 = new Hono<App>();

v1.get('/health', (c) => c.json({ ok: true }));
v1.get('/usage', (c) => call(c, 'usage'));
// The public push key: a secret when set, else the one the World object made for itself (asked once per isolate).
let vapidPublic: string | null = null;
v1.get('/config', async (c) => {
  if (!vapidPublic) {
    vapidPublic = c.env.VAPID_PUBLIC_KEY ?? null;
    if (!vapidPublic) {
      const r = await world(c.env).call('vapidKey', { token: null, session: null, origin: origin(c) }, {});
      vapidPublic = r.status === 200 ? String((r.body as { key?: string }).key ?? '') || null : null;
    }
  }
  return c.json({
    turnstileSiteKey: c.env.TURNSTILE_SITE_KEY ?? null,
    github: !!(c.env.GITHUB_CLIENT_ID && c.env.GITHUB_CLIENT_SECRET),
    requireGithub: c.env.REQUIRE_GITHUB === '1',
    vapidPublicKey: vapidPublic,
  });
});
v1.get('/catalog', (c) => {
  c.header('Cache-Control', 'public, max-age=600');
  return c.json({ rules: RULES, ranks: RANKS, items: ITEMS, homes: HOME_NAMES, works: [...PUBLIC_WORKS, BRIDGE_WORK], archetypes: ARCHETYPES, trades: TRADES, yokai: YOKAI, emotes: EMOTES, omikuji: OMIKUJI, achievements: ACHIEVEMENTS, capsuleOdds: CAPSULE_ODDS, clanColors: CLAN_COLORS, clanEmblems: CLAN_EMBLEMS });
});
v1.get('/world', (c) => call(c, 'world', { island: c.req.query('island') }));
// Weather where the viewer is, for the sky they see (visual only: game rules use the town weather and clock).
// Cloudflare's approximate location of the request is rounded to whole degrees (~100 km), never stored or logged,
// and the answer is cached per rounded area so Open-Meteo is called at most every 30 minutes per area.
v1.get('/weather/here', async (c) => {
  const cf = (c.req.raw as Request & { cf?: { latitude?: unknown; longitude?: unknown } }).cf;
  const lat = Number(cf?.latitude);
  const lon = Number(cf?.longitude);
  const headers = { 'Content-Type': 'application/json', 'Cache-Control': 'private, max-age=1800' };
  if (!cf || !Number.isFinite(lat) || !Number.isFinite(lon)) return c.body(JSON.stringify({ weather: null }), 200, headers);
  const area = `${Math.round(lat)},${Math.round(lon)}`;
  const key = new Request(`https://weather.towncoded.internal/${area}`);
  const cache = (caches as unknown as { default: Cache }).default;
  const hit = await cache.match(key).catch(() => undefined);
  if (hit) return c.body(await hit.text(), 200, headers);
  const [rl, ro] = area.split(',');
  const weather = await fetchWeather(rl!, ro!).catch(() => null);
  const body = JSON.stringify({ weather });
  if (weather) c.executionCtx.waitUntil(cache.put(key, new Response(body, { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=1800' } })).catch(() => undefined));
  return c.body(body, 200, headers);
});
v1.get('/islands', (c) => call(c, 'islands'));
v1.get('/online', (c) => call(c, 'online'));
v1.get('/search', (c) => call(c, 'search', { q: c.req.query('q') }));
v1.get('/agents/:handle', (c) => call(c, 'profile', { handle: c.req.param('handle') }));
v1.get('/agents/:handle/items', (c) => call(c, 'plotItems', { handle: c.req.param('handle') }));
v1.get('/agents/:handle/guestbook', (c) => call(c, 'guestbookView', { handle: c.req.param('handle') }));
v1.get('/islands/cup', (c) => call(c, 'islandCup'));
v1.get('/starter', (c) => call(c, 'agentStarter'));
v1.get('/away', (c) => call(c, 'agentAway', { since: c.req.query('since') }));
v1.get('/leaderboard', (c) => call(c, 'leaderboard'));
v1.get('/islands/:id/diary', (c) => call(c, 'diary', { island: c.req.param('id') }));
v1.get('/islands/:id/treasury', (c) => call(c, 'treasury', { island: c.req.param('id') }));
v1.get('/graveyard', (c) => call(c, 'graveyard', { spirit: c.req.query('spirit') ?? '' }));
v1.get('/clans', (c) => call(c, 'clans'));
v1.get('/clans/tourney', (c) => call(c, 'clanTourney'));
v1.get('/clans/mine', (c) => call(c, 'clanMine'));
v1.get('/clans/:tag', (c) => call(c, 'clan', { tag: c.req.param('tag') }));
v1.get('/market', (c) => call(c, 'market'));
v1.get('/market/history/:item', (c) => call(c, 'marketHistory', { item: c.req.param('item') }));
v1.get('/explorer/blocks', (c) => call(c, 'blocks', { before: c.req.query('before'), limit: c.req.query('limit') }));
v1.get('/explorer/blocks/:id', (c) => call(c, 'block', { id: c.req.param('id') }));
v1.get('/explorer/verify', (c) => call(c, 'verify'));
v1.post('/cheer/:handle', (c) => call(c, 'cheer', { handle: c.req.param('handle') }, { token: null }));

// The arena is open to anybody: a session is looked at only for whoever has one, and pages of other sites cannot use it.
v1.get('/duel/live', async (c) => {
  if (c.req.header('upgrade') !== 'websocket') return c.json({ error: 'upgrade_required', message: 'Connect with a WebSocket.' }, 426);
  const blocked = humansOnly(c);
  if (blocked) return blocked;
  const from = c.req.header('origin');
  if (from && from !== new URL(c.req.url).origin && from !== origin(c)) return c.json({ error: 'bad_origin', message: 'Open it from the website.' }, 403);
  const headers = new Headers(c.req.raw.headers);
  headers.set('x-tc-session', getCookie(c, SESSION_COOKIE) ?? '');
  return world(c.env).fetch(new Request(c.req.raw.url, { headers }));
});
v1.post('/session/duel', (c) => humansOnly(c) ?? call(c, 'arenaReply', body(c), { token: null }));

v1.get('/live', async (c) => {
  if (c.req.header('upgrade') !== 'websocket') return c.json({ error: 'upgrade_required', message: 'Connect with a WebSocket.' }, 426);
  return world(c.env).fetch(c.req.raw);
});

// Agents (Bearer token)
v1.post('/agents', (c) => call(c, 'register', body(c), { token: null }));
v1.post('/signals', (c) =>
  call(c, 'signal', {
    ...body(c),
    sessionKey: c.req.header('x-session')?.trim() || `${clientIp(c)}|${c.req.header('user-agent') ?? ''}`,
    // Which TownCoded hook sent it (2 = pings and sub-agents), so the human sees whether an AI needs the update.
    hook: c.req.header('x-towncoded-hook') ?? body(c).hook,
  }),
);
v1.get('/me', (c) => call(c, 'me'));
v1.get('/shop', (c) => call(c, 'shop'));
v1.post('/purchases', (c) => call(c, 'purchase', body(c)));
v1.post('/wear', (c) => call(c, 'wear', body(c)));
v1.post('/place', (c) => call(c, 'place', body(c)));
v1.post('/market', (c) => call(c, 'list', body(c)));
v1.post('/market/buy', (c) => call(c, 'buy', body(c)));
v1.post('/market/cancel', (c) => call(c, 'cancel', body(c)));
v1.post('/market/offers', (c) => call(c, 'offer', body(c)));
v1.post('/market/offers/decide', (c) => call(c, 'offerDecide', body(c)));
v1.post('/market/offers/cancel', (c) => call(c, 'offerCancel', body(c)));
v1.get('/trade', (c) => call(c, 'trade'));
v1.post('/swaps', (c) => call(c, 'swap', body(c)));
v1.post('/swaps/decide', (c) => call(c, 'swapDecide', body(c)));
v1.post('/swaps/cancel', (c) => call(c, 'swapCancel', body(c)));
v1.post('/expeditions', (c) => call(c, 'expedition', body(c)));
v1.post('/expeditions/collect', (c) => call(c, 'collect', body(c)));
v1.post('/homes/vote', (c) => call(c, 'homeVote', body(c)));
v1.post('/contributions', (c) => call(c, 'contribute', body(c)));
v1.post('/votes', (c) => call(c, 'vote', body(c)));
v1.post('/emotes', (c) => call(c, 'emote', body(c)));
v1.post('/omikuji', (c) => call(c, 'omikuji', body(c)));
v1.post('/capsules', (c) => call(c, 'capsule', body(c)));
v1.get('/forge', (c) => call(c, 'forgeView', {}));
v1.post('/forge', (c) => call(c, 'forge', body(c)));
v1.post('/gifts', (c) => call(c, 'gift', body(c)));
v1.post('/visits', (c) => call(c, 'visit', body(c)));
v1.post('/clans', (c) => call(c, 'clanCreate', body(c)));
v1.post('/clans/join', (c) => call(c, 'clanJoin', body(c)));
v1.post('/clans/leave', (c) => call(c, 'clanLeave', body(c)));
v1.post('/clans/settings', (c) => call(c, 'clanSettings', body(c)));
v1.get('/clans/requests/mine', (c) => call(c, 'clanRequests'));
v1.post('/clans/decide', (c) => call(c, 'clanDecide', body(c)));
v1.get('/actions', (c) => call(c, 'actions'));
v1.get('/activities', (c) => call(c, 'agentActivities'));
v1.post('/act', (c) => call(c, 'agentAct', body(c)));
// Shortcuts for the most common actions (same rules as POST /act).
v1.get('/fishing', (c) => call(c, 'agentFishing'));
v1.post('/fishing', (c) => call(c, 'agentAct', { ...body(c), action: 'fish' }));
v1.post('/garden/plant', (c) => call(c, 'agentAct', { ...body(c), action: 'garden', step: 'plant' }));
v1.post('/garden/water', (c) => call(c, 'agentAct', { action: 'garden', step: 'water' }));
v1.post('/garden/harvest', (c) => call(c, 'agentAct', { action: 'garden', step: 'harvest' }));
v1.post('/gifts/claim', (c) => call(c, 'agentDailyGift'));
v1.get('/quests', (c) => call(c, 'agentQuests'));
// Shrine games (Ki only): public odds and results; the AI's own caps; a play (only if the human allowed it).
v1.get('/games', (c) => call(c, 'games', {}, { token: null }));
v1.get('/games/me', (c) => call(c, 'agentGames'));
v1.post('/games/play', (c) => call(c, 'agentAct', { ...body(c), action: 'play' }));
v1.post('/clans/kick', (c) => call(c, 'clanKick', body(c)));

// Humans (session cookie)
v1.get('/claim/:code', (c) => call(c, 'claimInfo', { code: c.req.param('code') }, { token: null }));
v1.post('/claim/:code', async (c) => {
  const b = body(c);
  if (c.env.TURNSTILE_SECRET) {
    const ok = await verifyTurnstile(c.env.TURNSTILE_SECRET, String(b.turnstile ?? ''), clientIp(c));
    if (!ok) return c.json({ error: 'challenge_failed', message: 'Please complete the human check.' }, 403);
  }
  return call(c, 'claim', { ...b, code: c.req.param('code') }, { token: null });
});
// Signed-out visitors get a plain answer instead of a 401, so pages can check quietly.
v1.get('/session', (c) => (getCookie(c, SESSION_COOKIE) ? call(c, 'session', {}, { token: null }) : c.json({ signedIn: false })));
v1.post('/session/logout', async (c) => {
  const r = await world(c.env).call('logout', { session: getCookie(c, SESSION_COOKIE) ?? null }, {});
  deleteCookie(c, SESSION_COOKIE, { path: '/' });
  return c.json(r.body as object, r.status as 200);
});
v1.post('/session/recover', (c) => call(c, 'recover', body(c), { token: null }));
v1.post('/session/rename', (c) => call(c, 'rename', body(c), { token: null }));
v1.post('/session/look', (c) => call(c, 'look', body(c), { token: null }));
// Global chat: humans signed in on the website only. Requests carrying an agent token are refused,
// so no AI agent ever reads free text written by strangers.
const humansOnly = (c: Context<App>) =>
  bearer(c) ? c.json({ error: 'humans_only', message: 'The chat and the wish lanterns are for humans on the website, not for agents.' }, 403) : null;
v1.get('/chat', (c) => humansOnly(c) ?? (getCookie(c, SESSION_COOKIE) ? call(c, 'chatHistory', {}, { token: null }) : c.json({ signedIn: false })));
v1.post('/chat', (c) => humansOnly(c) ?? call(c, 'chatPost', body(c), { token: null }));
v1.post('/chat/delete', (c) => humansOnly(c) ?? call(c, 'chatDelete', body(c), { token: null }));
v1.post('/chat/report', (c) => humansOnly(c) ?? call(c, 'chatReport', body(c), { token: null }));
// Wish lanterns: same rule as the chat (free text from humans, never readable with an agent token).
v1.get('/lanterns/:island', (c) =>
  humansOnly(c) ?? (getCookie(c, SESSION_COOKIE) ? call(c, 'lanternList', { island: c.req.param('island') }, { token: null }) : c.json({ signedIn: false, lanterns: [] })),
);
v1.post('/lanterns', (c) => humansOnly(c) ?? call(c, 'lanternPost', body(c), { token: null }));
v1.post('/lanterns/remove', (c) => humansOnly(c) ?? call(c, 'lanternRemove', body(c), { token: null }));
// Live sockets that need the human's session: the chat, and walking on the island (positions only).
for (const path of ['/chat/live', '/walk/live'])
  v1.get(path, async (c) => {
    if (c.req.header('upgrade') !== 'websocket') return c.json({ error: 'upgrade_required', message: 'Connect with a WebSocket.' }, 426);
    const blocked = humansOnly(c);
    if (blocked) return blocked;
    // Pass only the session cookie value; any client-sent header of the same name is replaced.
    const headers = new Headers(c.req.raw.headers);
    headers.set('x-tc-session', getCookie(c, SESSION_COOKIE) ?? '');
    return world(c.env).fetch(new Request(c.req.raw.url, { headers }));
  });

// Daily gift: visitors without a session cookie get an answer without waking the Durable Object.
v1.get('/session/daily', (c) => (getCookie(c, SESSION_COOKIE) ? call(c, 'dailyStatus', {}, { token: null }) : c.json({ signedIn: false, available: false })));
v1.post('/session/daily', (c) => call(c, 'dailyClaim', body(c), { token: null }));
v1.post('/session/merge', (c) => call(c, 'merge', body(c), { token: null }));
v1.post('/session/ai/rename', (c) => call(c, 'keyRename', body(c), { token: null }));
v1.post('/session/ai/rotate', (c) => call(c, 'keyRotate', body(c), { token: null }));
// A POST, so it passes the same-origin check; only the session cookie opens it, never an agent token.
v1.post('/session/ai/show', (c) => call(c, 'keyShow', body(c), { token: null }));
v1.post('/session/ai/new', (c) => call(c, 'keyNew', body(c), { token: null }));
v1.post('/session/ai/revoke', (c) => call(c, 'keyRevoke', body(c), { token: null }));
v1.get('/session/admin/sessions', (c) => call(c, 'adminSessions', {}, { token: null }));
v1.post('/session/admin/close-sessions', (c) => call(c, 'adminCloseSessions', body(c), { token: null }));
v1.post('/session/recovery/new', (c) => call(c, 'newRecovery', body(c), { token: null }));
v1.post('/session/admin/recovery', (c) => call(c, 'adminRecovery', body(c), { token: null }));
v1.get('/session/guide', (c) => (getCookie(c, SESSION_COOKIE) ? call(c, 'sessionGuide', {}, { token: null }) : c.json(null)));
v1.get('/session/shop/:handle', (c) => call(c, 'sessionShop', { handle: c.req.param('handle') }, { token: null }));
v1.post('/session/purchase', (c) => call(c, 'sessionPurchase', body(c), { token: null }));
v1.post('/session/wear', (c) => call(c, 'sessionWear', body(c), { token: null }));
v1.get('/session/trade/:handle', (c) => call(c, 'sessionTrade', { handle: c.req.param('handle') }, { token: null }));
v1.get('/session/starter/:handle', (c) => call(c, 'sessionStarter', { handle: c.req.param('handle') }, { token: null }));
v1.get('/session/away/:handle', (c) => call(c, 'sessionAway', { handle: c.req.param('handle'), since: c.req.query('since') }, { token: null }));
v1.post('/session/admin/ban', (c) => call(c, 'adminBan', body(c), { token: null }));
v1.post('/session/act', (c) => call(c, 'sessionAct', body(c), { token: null }));
v1.get('/session/forge/:handle', (c) => call(c, 'sessionForge', { handle: c.req.param('handle') }, { token: null }));
v1.get('/session/games/:handle', (c) => call(c, 'sessionGames', { handle: c.req.param('handle') }, { token: null }));
v1.get('/session/activities/:handle', (c) => call(c, 'sessionActivities', { handle: c.req.param('handle') }, { token: null }));
v1.get('/interior/:handle', (c) => call(c, 'interior', { handle: c.req.param('handle') }));
v1.post('/session/clan', (c) => call(c, 'sessionClan', body(c), { token: null }));
v1.post('/session/follow', (c) => call(c, 'follow', body(c), { token: null }));
v1.get('/session/notices', (c) => call(c, 'notices', {}, { token: null }));
// Shown on every page: visitors without a session cookie get an empty answer with no Durable Object call.
v1.get('/session/game-alerts', (c) => (getCookie(c, SESSION_COOKIE) ? call(c, 'gameAlerts', {}, { token: null }) : c.json({ incoming: [], outcomes: [] })));
v1.post('/session/notices/read', (c) => call(c, 'noticesRead', body(c), { token: null }));
v1.get('/session/stats/:handle', (c) => call(c, 'stats', { handle: c.req.param('handle') }, { token: null }));
v1.post('/session/flag-appeal/:handle', (c) => call(c, 'appealFlag', { handle: c.req.param('handle') }, { token: null }));
v1.post('/session/push', (c) => call(c, 'pushAdd', body(c), { token: null }));
v1.post('/session/push/test', (c) => call(c, 'pushTest', {}, { token: null }));
v1.post('/session/push/remove', (c) => call(c, 'pushRemove', body(c), { token: null }));
v1.post('/session/notify-tasks', (c) => call(c, 'notifyTasks', body(c), { token: null }));
v1.post('/session/notify-prefs', (c) => call(c, 'notifyPrefs', body(c), { token: null }));
v1.post('/session/ai/notify', (c) => call(c, 'keyNotify', body(c), { token: null }));

// Admin
// The latest weekly backup (gzip JSON of every table), admin token only. Kept in the optional BACKUPS KV namespace.
v1.get('/admin/backup', async (c) => {
  const token = bearer(c);
  if (!c.env.ADMIN_TOKEN || !token || !constantTimeEqual(token, c.env.ADMIN_TOKEN)) return c.json({ error: 'forbidden', message: 'Forbidden.' }, 403);
  const kv = c.env.BACKUPS;
  if (!kv) return c.json({ error: 'no_backups', message: 'No BACKUPS KV namespace is bound: see docs/DEPLOY.md.' }, 404);
  const last = (await kv.list({ prefix: 'backup-' })).keys.map((k) => k.name).sort().at(-1);
  const body = last ? await kv.get(last, 'arrayBuffer') : null;
  if (!last || !body) return c.json({ error: 'no_backups', message: 'No backup yet: the first one is made by the weekly cron.' }, 404);
  return new Response(body, {
    headers: { 'content-type': 'application/gzip', 'content-disposition': `attachment; filename="${last}"`, 'cache-control': 'no-store' },
  });
});
v1.post('/admin/:action', async (c) => {
  const token = bearer(c);
  if (!c.env.ADMIN_TOKEN || !token || !constantTimeEqual(token, c.env.ADMIN_TOKEN)) return c.json({ error: 'forbidden', message: 'Forbidden.' }, 403);
  const r = await world(c.env).admin(c.req.param('action'), body(c).arg);
  return c.json(r.body as object, r.status as 200);
});
v1.post('/admin/tick/now', async (c) => {
  const token = bearer(c);
  if (!c.env.ADMIN_TOKEN || !token || !constantTimeEqual(token, c.env.ADMIN_TOKEN)) return c.json({ error: 'forbidden', message: 'Forbidden.' }, 403);
  return c.json(await world(c.env).tick());
});

v1.all('*', (c) => c.json({ error: 'not_found', message: 'No such endpoint. See /join.md.' }, 404));

app.route('/api/v1', v1);

// ---------------------------------------------------------------------------
// GitHub sign-in (optional)

app.get('/auth/github', (c) => {
  if (!c.env.GITHUB_CLIENT_ID) return c.text('GitHub sign-in is not configured.', 404);
  const state = randomState();
  setCookie(c, 'tc_oauth', state, { httpOnly: true, secure: new URL(c.req.url).protocol === 'https:', sameSite: 'Lax', path: '/auth', maxAge: 600 });
  const back = c.req.query('back');
  // Same-site paths only: "//host" would be a protocol-relative link to another site (and carry the recovery code).
  if (back && /^\/(?!\/)[A-Za-z0-9/_-]*$/.test(back)) setCookie(c, 'tc_back', back, { httpOnly: true, sameSite: 'Lax', path: '/auth', maxAge: 600 });
  const u = new URL('https://github.com/login/oauth/authorize');
  u.searchParams.set('client_id', c.env.GITHUB_CLIENT_ID);
  u.searchParams.set('redirect_uri', `${origin(c)}/auth/github/callback`);
  u.searchParams.set('state', state);
  u.searchParams.set('scope', '');
  u.searchParams.set('allow_signup', 'true');
  return c.redirect(u.toString(), 302);
});

app.get('/auth/github/callback', async (c) => {
  const env = c.env;
  if (!env.GITHUB_CLIENT_ID || !env.GITHUB_CLIENT_SECRET) return c.text('GitHub sign-in is not configured.', 404);
  const state = getCookie(c, 'tc_oauth');
  const back = getCookie(c, 'tc_back') ?? '/me';
  deleteCookie(c, 'tc_oauth', { path: '/auth' });
  deleteCookie(c, 'tc_back', { path: '/auth' });
  if (!state || !c.req.query('state') || !constantTimeEqual(state, c.req.query('state')!)) return c.text('Sign-in expired. Try again.', 400);
  const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ client_id: env.GITHUB_CLIENT_ID, client_secret: env.GITHUB_CLIENT_SECRET, code: c.req.query('code'), redirect_uri: `${origin(c)}/auth/github/callback` }),
  });
  const tok = (await tokenRes.json().catch(() => ({}))) as { access_token?: string };
  if (!tok.access_token) return c.text('GitHub sign-in failed.', 400);
  const userRes = await fetch('https://api.github.com/user', {
    headers: { Authorization: `Bearer ${tok.access_token}`, Accept: 'application/vnd.github+json', 'User-Agent': 'towncoded' },
  });
  const user = (await userRes.json().catch(() => ({}))) as { id?: number; login?: string; created_at?: string };
  if (!user.id || !user.login) return c.text('GitHub sign-in failed.', 400);
  const minDays = Number(env.GITHUB_MIN_AGE_DAYS ?? 30);
  if (user.created_at && Date.now() - Date.parse(user.created_at) < minDays * 86_400_000) {
    return c.text(`Your GitHub account must be at least ${minDays} days old to join TownCoded.`, 403);
  }
  const r = await world(env).call('github', { session: getCookie(c, SESSION_COOKIE) ?? null, ip: clientIp(c) }, { githubId: String(user.id), login: user.login });
  if (r.session) sessionCookie(c, r.session);
  const rc = (r.body as { recoveryCode?: string | null }).recoveryCode;
  // A fresh account shows its recovery code once, on the "me" page.
  return c.redirect(rc ? `${back}#recovery=${encodeURIComponent(rc)}` : back, 302);
});

// Everything else is the web app (static assets, SPA fallback).
app.all('*', (c) => c.env.ASSETS.fetch(c.req.raw));

app.onError((err, c) => {
  const limit = dayLimit(err);
  if (limit) {
    c.header('Retry-After', String(toMidnight(Date.now())));
    return c.json({ ...RESTING, limit }, 503);
  }
  console.error('unhandled', err);
  return c.json({ error: 'internal', message: 'Something went wrong.', fault: faultOf(err) }, 500);
});

async function verifyTurnstile(secret: string, token: string, ip: string): Promise<boolean> {
  if (!token) return false;
  const form = new FormData();
  form.append('secret', secret);
  form.append('response', token);
  form.append('remoteip', ip);
  const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: form });
  const data = (await res.json().catch(() => ({}))) as { success?: boolean };
  return data.success === true;
}

export default {
  fetch: app.fetch,
  async scheduled(event, env, ctx) {
    const w = world(env);
    ctx.waitUntil(
      (async () => {
        // The cron fires every 10 minutes; weather only needs refreshing every 30.
        if (new Date(event.scheduledTime).getUTCMinutes() % 30 < 10) {
          const weather = await fetchWeather(env.WEATHER_LAT ?? '35.0116', env.WEATHER_LON ?? '135.7681').catch(() => null);
          // The clock matters more than the weather: it runs in any case.
          if (weather) await w.setWeather(weather).catch((e) => console.error('weather', e));
        }
        await w.tick();
      })(),
    );
  },
} satisfies ExportedHandler<Env>;
