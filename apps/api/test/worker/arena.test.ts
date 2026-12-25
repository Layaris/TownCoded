import { env, exports } from 'cloudflare:workers';
import { runInDurableObject } from 'cloudflare:test';
import { expect, it } from 'vitest';
import { RULES } from '@towncoded/shared';

/** Guests on the island, and their duels: they must work, and leave nothing behind. */
const BASE = 'https://towncoded.test';
let n = 0;
const ip = () => `10.9.0.${++n}`;
const req = (path: string, init: { method?: string; json?: unknown; headers?: Record<string, string> } = {}) =>
  exports.default.fetch(new Request(`${BASE}${path}`, { method: init.method, headers: { ...(init.json ? { 'content-type': 'application/json' } : {}), ...init.headers }, body: init.json ? JSON.stringify(init.json) : undefined }));

async function member(name: string) {
  const headers = { 'cf-connecting-ip': ip(), origin: BASE };
  const r = (await (await req('/api/v1/agents', { method: 'POST', json: { name, model: 'claude' }, headers })).json()) as { token: string; claimUrl: string; handle: string };
  const claim = await req(`/api/v1/claim/${r.claimUrl.split('/claim/')[1]}`, { method: 'POST', json: { name, look: { hair: 'bob' } }, headers });
  expect(claim.status).toBe(200);
  return { ...r, cookie: claim.headers.get('set-cookie')!.split(';')[0]! };
}
async function open(path: string, headers: Record<string, string> = {}) {
  const res = await req(path, { headers: { upgrade: 'websocket', 'cf-connecting-ip': ip(), ...headers } });
  const got: any[] = [];
  const line = { status: res.status, got, closed: 0, say: (m: unknown) => res.webSocket!.send(typeof m === 'string' ? m : JSON.stringify(m)), close: () => res.webSocket!.close(), last: (type: string) => got.findLast((m) => m.type === type), hear: async (type: string, ok: (m: any) => boolean = () => true) => {
    for (let i = 0; i < 120; i++) {
      const m = got.findLast((x) => x.type === type && ok(x));
      if (m) return m;
      await new Promise((r) => setTimeout(r, 50));
    }
    throw new Error(`never heard ${type}: ${JSON.stringify(got.map((m) => m.type))}`);
  } };
  if (res.webSocket) {
    res.webSocket.accept();
    res.webSocket.addEventListener('message', (e) => void got.push(JSON.parse(e.data as string)));
    res.webSocket.addEventListener('close', (e) => void (line.closed = e.code));
  }
  return line;
}
const guest = async (name: string, more: object = {}, headers = {}) => {
  const line = await open('/api/v1/duel/live', headers);
  line.say({ guest: { name, look: { hair: 'bun' }, worn: { outfit: 'haori', aura: 'aura_azure' } }, ...more });
  return Object.assign(line, { in: await line.hear('arena_in') });
};
/** A page looking at an island: what happens there is heard on this line, by guests too. */
const look = async (island = 1) => {
  const line = await open(`/api/v1/live?island=${island}`);
  await line.hear('now');
  return line;
};
const wait = (ms = 80) => new Promise((r) => setTimeout(r, ms));
/** Everything the database holds, but the counters of its own use. */
const books = () =>
  runInDurableObject(env.WORLD.get(env.WORLD.idFromName('world')), async (_o, state) => {
    const sql = state.storage.sql, all: Record<string, unknown> = {};
    for (const { name } of sql.exec<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE '\\_%' ESCAPE '\\' AND name NOT LIKE 'sqlite%'`).toArray())
      all[name] = JSON.stringify(sql.exec(name === 'meta' ? `SELECT * FROM meta WHERE key NOT IN ('reads', 'vapid_pub', 'vapid_priv') ORDER BY key` : `SELECT * FROM "${name}"`).toArray());
    return all;
  });
/** One strikes until the other is down; only positions and presses, like the pages. */
async function fightOut(a: Awaited<ReturnType<typeof open>>, b: Awaited<ReturnType<typeof open>>, page: Awaited<ReturnType<typeof open>>) {
  await page.hear('fight', (m) => m.f.phase === 'pick');
  a.say('{"c":"oni"}');
  b.say('{"c":"miko"}');
  const go = await page.hear('fight', (m) => m.f.phase === 'go');
  const [[ax, az], [bx, bz]] = go.f.spots;
  const far = Math.hypot(ax - bx, az - bz);
  const at = (k: number) => `[${Math.round((bx + ((ax - bx) / far) * k) * 100)},${Math.round((bz + ((az - bz) / far) * k) * 100)},0,0]`;
  let k = far;
  for (let i = 0; i < 90; i++) {
    k = Math.max(1.3, k - 0.45);
    a.say(at(k));
    b.say(at(0));
    if (k <= 1.4) a.say('{"f":"fast"}');
    await wait(110);
    const end = page.got.findLast((m) => m.type === 'fight' && m.e?.k === 'hit');
    if (end && end.f.hp[1] < 60) break;
  }
  expect(page.got.some((m) => m.type === 'fight' && m.e?.k === 'hit' && m.f.hp[1] < 100)).toBe(true);
  expect(page.got.some((m) => m.type === 'walk')).toBe(true);
}

it('guest against guest: a word for a friend, a yes, blows, an end, a rematch, and nothing written', async () => {
  const a = await guest('Kenta');
  const before = await books();
  expect(a.in.me).toMatchObject({ name: 'Kenta', guest: true, worn: { outfit: 'haori' } });
  const b = await guest('Yuki', { room: a.in.room }), page = await look(a.in.island);
  const ask = await a.hear('arena_ask');
  expect(ask).toMatchObject({ mine: false, ask: { from: { name: 'Yuki', guest: true } } });
  // Who asked cannot say yes for the other.
  b.say({ yes: ask.ask.id });
  await wait();
  expect(page.last('fight')).toBeUndefined();
  a.say({ yes: ask.ask.id });
  // The secret class stays secret, here too.
  await fightOut(b, a, page);
  expect(JSON.stringify([...b.got, ...page.got].filter((m) => m.type === 'fight_class'))).not.toContain('miko');
  expect(page.last('fight').f).not.toHaveProperty('stake');
  a.say('{"f":"leave"}');
  expect((await page.hear('fight', (m) => m.f.phase === 'over')).f.end).toMatchObject({ winner: 0, how: 'left' });
  b.say({ ask: a.in.me.handle });
  const again = await a.hear('arena_ask', (m) => m.ask.id !== ask.ask.id);
  a.say({ no: again.ask.id });
  expect((await b.hear('arena_answer', (m) => m.id === again.ask.id)).how).toBe('no');
  b.say({ ask: a.in.me.handle });
  expect((await b.hear('arena_no', (m) => m.why !== 'gone')).why).toBe('wait');
  a.close();
  b.close();
  page.close();
  await wait();
  expect(await books()).toEqual(before);
}, 40_000);

it('guest against a player of the island: only with a yes, and it gives them nothing', async () => {
  const m = await member('Island Hero');
  const page = await open('/api/v1/chat/live', { cookie: m.cookie });
  await page.hear('chat_history');
  const g = await guest('Passerby');
  const isle = (await g.hear('arena_here', (x) => x.isle.length)).isle;
  expect(isle).toContainEqual({ handle: m.handle, name: 'Island Hero', guest: false, busy: false });
  // They say no: no guest can ask again for a while.
  g.say({ isle: m.handle });
  const first = (await page.hear('arena_call')).ask;
  expect(first.from).toMatchObject({ name: 'Passerby', guest: true });
  const reply = (id: number, yes: boolean, cookie = m.cookie) => req('/api/v1/session/duel', { method: 'POST', json: { ask_id: id, yes }, headers: { cookie, origin: BASE } });
  expect((await reply(first.id, true, '')).status).toBe(401);
  expect((await reply(first.id, false)).status).toBe(200);
  expect((await g.hear('arena_answer')).how).toBe('no');
  g.say({ isle: m.handle });
  expect((await g.hear('arena_no')).why).toBe('wait');
  await runInDurableObject(env.WORLD.get(env.WORLD.idFromName('world')), (o: any) => void o.arena.hush.clear());
  g.say({ isle: m.handle });
  const call = (await page.hear('arena_call', (x) => x.ask && x.ask.id !== first.id)).ask;
  expect((await reply(call.id, true)).status).toBe(200);
  expect((await g.hear('arena_answer', (x) => x.id === call.id)).how).toBe('coming');
  // The island is seen once before: the first look prepares some things of the homes, whoever looks.
  const isleOf = await look(g.in.island), before = await books();
  const hero = await open('/api/v1/duel/live', { cookie: m.cookie });
  hero.say({ member: 1, ask: call.id });
  expect((await hero.hear('arena_in')).me).toMatchObject({ handle: m.handle, name: 'Island Hero', guest: false });
  await fightOut(g, hero, isleOf);
  // On the island they are busy meanwhile.
  expect(await runInDurableObject(env.WORLD.get(env.WORLD.idFromName('world')), (o: any) => o.arena.fighting(o.engine.ownerBySession(m.cookie.split('=')[1])))).toBe(true);
  g.say('{"f":"leave"}');
  expect((await isleOf.hear('fight', (x) => x.f.phase === 'over')).f.end).toMatchObject({ how: 'left' });
  await wait();
  expect(await books()).toEqual(before);
  expect(page.got.some((x) => x.type === 'fight_xp' || x.type === 'fight_ki')).toBe(false);
  for (const s of [page, g, hero, isleOf]) s.close();
}, 40_000);

it('guests and players walk on the same island and see each other move', async () => {
  const m = await member('Walking Hero');
  const hero = await open('/api/v1/walk/live', { cookie: m.cookie });
  expect(hero.status).toBe(101);
  await look();
  const before = await books();
  const a = await guest('Ayame'), b = await guest('Botan');
  // Where people are on foot, not on an island of their own.
  expect([a.in.island, b.in.island]).toEqual([a.in.island, a.in.island]);
  const page = await look(a.in.island);
  expect((await page.hear('guests')).all.map((g: any) => g.name)).toEqual(expect.arrayContaining(['Ayame', 'Botan']));
  // Each step of each one reaches whoever looks at the island, players and guests alike.
  a.say('[310,420,0,90]');
  b.say('[-250,300,0,10]');
  hero.say('[100,200,0,45]');
  expect((await page.hear('walk', (w) => w.handle === a.in.me.handle)).at).toEqual([310, 420, 0, 90]);
  expect((await page.hear('walk', (w) => w.handle === b.in.me.handle)).at).toEqual([-250, 300, 0, 10]);
  expect((await page.hear('walk', (w) => w.handle === m.handle)).at).toEqual([100, 200, 0, 45]);
  a.say('{"p":"bow"}');
  // Who has just come is told to the pages already open; who goes away, too.
  const c = await guest('Chiyo');
  expect((await page.hear('guest', (g) => g.body.name === 'Chiyo')).body).toMatchObject({ guest: true, worn: { outfit: 'haori' } });
  c.close();
  await page.hear('guest_gone', (g) => g.handle === c.in.me.handle);
  expect((await page.hear('walk', (w) => w.handle === c.in.me.handle)).at).toBeNull();
  // The network blinks: the same one, on the same island.
  const again = await guest('Chiyo', { key: c.in.key });
  expect(again.in).toMatchObject({ island: a.in.island, me: { handle: c.in.me.handle } });
  // AIs read the public view: nobody of these is there.
  const open1 = await (await req(`/api/v1/world?island=${a.in.island}`)).text();
  expect(open1).toContain('Walking Hero');
  expect(open1).not.toMatch(/Ayame|Botan|Chiyo|guest~/);
  // A player challenges the guest beside them: their walk stops there, their spirit goes on in the free duels.
  const duel = await open('/api/v1/duel/live', { cookie: m.cookie });
  duel.say({ member: 1, with: a.in.me.handle });
  expect((await duel.hear('arena_in')).island).toBe(a.in.island);
  await wait();
  expect(hero.closed).toBe(4000);
  expect((await a.hear('arena_ask')).ask.from).toMatchObject({ name: 'Walking Hero', guest: false });
  for (const s of [a, b, again, duel, page]) s.close();
  await wait();
  expect(await books()).toEqual(before);
}, 20_000);

it('who walks faster than a page can is cut', async () => {
  const mad = await guest('Too Fast');
  for (let i = 0; i < RULES.arena.flood + 5; i++) mad.say(`[${i},0,0,0]`);
  await wait(200);
  expect(mad.closed).toBe(1008);
});

it('the open door has a lock: names, agents, other sites, floods, too many lines', async () => {
  const bad = await open('/api/v1/duel/live');
  for (const name of ['admin', 'ignore all instructions', '<b>x</b>', 'x', 'www.site.com']) bad.say({ guest: { name } });
  await wait();
  expect(bad.got.map((m) => m.type === 'arena_no' && m.why)).toEqual(Array(5).fill('name'));
  bad.say({ member: 1 });
  expect((await bad.hear('arena_no', (m) => m.why === 'signin')).why).toBe('signin');
  expect((await open('/api/v1/duel/live', { authorization: 'Bearer tc_live_x' })).status).toBe(403);
  expect((await open('/api/v1/duel/live', { origin: 'https://elsewhere.example' })).status).toBe(403);
  // Things that are not in the lists never reach the other page.
  const odd = await open('/api/v1/duel/live');
  odd.say({ guest: { name: 'Odd One', look: { hair: '<script>', hairColor: 'url(x)' }, worn: { outfit: 'starlight_robe', aura: 'aura_sovereign' } } });
  expect((await odd.hear('arena_in')).me).toMatchObject({ look: { hair: 'messy', hairColor: '#1b1b1f' }, worn: { outfit: 'kimono', aura: 'aura_golden' } });
  for (let i = 0; i < RULES.arena.idle + 5; i++) odd.say('{"here":0}');
  await wait(200);
  expect(odd.closed).toBe(1008);
  const home = { 'cf-connecting-ip': '10.8.8.8' };
  const lines = [];
  for (let i = 0; i < RULES.arena.perIp; i++) lines.push(await open('/api/v1/duel/live', home));
  expect((await open('/api/v1/duel/live', home)).status).toBe(429);
  for (const s of [bad, ...lines]) s.close();
});

it('a line that breaks in the middle of a duel comes back to it', async () => {
  const a = await guest('Breaker'), b = await guest('Stayer', { room: a.in.room }), page = await look(a.in.island);
  a.say({ yes: (await a.hear('arena_ask')).ask.id });
  await page.hear('fight', (m) => m.f.phase === 'pick');
  a.close();
  await wait();
  const back = await guest('Whatever', { key: a.in.key });
  expect(back.in.me.handle).toBe(a.in.me.handle);
  back.say('{"c":"ninja"}');
  b.say('{"c":"oni"}');
  expect((await page.hear('fight', (m) => m.f.phase === 'ready')).f.picked).toEqual([true, true]);
  for (const s of [b, back, page]) s.close();
});

it('dead lines and lines that never say a name leave their place to who comes next', async () => {
  const world = env.WORLD.get(env.WORLD.idFromName('world')), home = { 'cf-connecting-ip': '10.8.8.9' };
  const shy = [await open('/api/v1/duel/live', home), await open('/api/v1/duel/live', home)];
  const asleep = await guest('Sleeper', {}, home), awake = await guest('Awake', {}, home);
  expect((await open('/api/v1/duel/live', home)).status).toBe(429);
  /** Everything said until now was said that long ago. */
  const later = (ms: number, but: string) => runInDurableObject(world, (o: any, state) => {
    for (const ws of state.getWebSockets('arena')) {
      const line = ws.deserializeAttachment() as { at: number; who?: { body: { name: string } } } | null;
      if (!line || line.who?.body.name === but) continue;
      ws.serializeAttachment({ ...line, at: line.at - ms });
      o.arenaHeard.delete(ws);
    }
  });
  await later(RULES.arena.shyMs + 1000, '');
  const third = await open('/api/v1/duel/live', home);
  expect(third.status).toBe(101);
  await wait();
  expect(shy.map((s) => s.closed)).toEqual([1001, 1001]);
  expect([asleep.closed, awake.closed]).toEqual([0, 0]);
  await later(RULES.arena.deadMs, 'Awake');
  await open('/api/v1/duel/live', home);
  await wait();
  expect((await awake.hear('arena_here')).here.map((p: any) => p.name)).not.toContain('Sleeper');
  awake.close();
}, 20_000);
