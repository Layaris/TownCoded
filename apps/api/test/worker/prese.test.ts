/// <reference types="vite/client" />
import { env, exports } from 'cloudflare:workers';
import { runInDurableObject } from 'cloudflare:test';
import { expect, it } from 'vitest';
import { ABYSS_GATE, ABYSS_WORDS, anglingSpot, BAITS, CRANE_OPEN, FIGHT_CLASSES, FIGHT_MOVES, KITTEN_CALL, KITTEN_HIDE, POSES } from '@towncoded/shared';

/**
 * Whatever a page (or a script) can say on the lines of the walk and of the arena: duels, games on the island, the pagoda, fishing, company, homes,
 * all at once and mixed with nonsense, while people come and go. Time is made here, so an hour of play lasts a second. Nothing may break, no number
 * may be lost, no Ki made or left on a duel, and when everybody has gone every hall must be empty (otherwise the town never sleeps).
 *
 * `VITE_OSTILE=100000 VITE_OSTILE_SEED=7` runs a longer one.
 */
const TIMES = Number(import.meta.env.VITE_OSTILE ?? 8000), SEED = Number(import.meta.env.VITE_OSTILE_SEED ?? 1), BASE = 'https://towncoded.test';

it('nothing said on the lines can break the halls', { timeout: 900_000 }, async () => {
  let s = (SEED * 2654435761) >>> 0;
  const r = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32), one = <T,>(xs: readonly T[]) => xs[Math.floor(r() * xs.length)]!;
  const post = (path: string, body: unknown, headers: Record<string, string>) =>
    exports.default.fetch(new Request(BASE + path, { method: 'POST', headers: { 'content-type': 'application/json', origin: BASE, ...headers }, body: JSON.stringify(body) }));
  const people: { session: string; handle: string }[] = [];
  for (const [i, l] of [...'abcdef'].entries()) {
    const headers = { 'cf-connecting-ip': `10.78.0.${i}` }, name = `Umi ${l}ko`;
    const a = (await (await post('/api/v1/agents', { name, model: 'claude' }, headers)).json()) as { claimUrl: string };
    const c = await post(`/api/v1/claim/${a.claimUrl.split('/claim/')[1]}`, { name, look: {} }, headers);
    people.push({ session: /=([^;]+)/.exec(c.headers.get('set-cookie')!)![1]!, handle: ((await c.json()) as { handle: string }).handle });
  }
  const broken = new Map<string, string>(), said = new Map<string, number>();
  await runInDurableObject(env.WORLD.get(env.WORLD.idFromName('world')), async (world, state) => {
    const w = world as unknown as Record<'engine' | 'fights' | 'ground' | 'abyss' | 'arena' | 'angling' | 'together' | 'reads' | 'limits' | 'fencers', any> & {
      open(q: Request): Promise<Response>; heard(ws: WebSocket, m: string): void;
      dispatch(op: string, cx: unknown, b: unknown): { body: any }; runFights(): void; steps: WeakMap<WebSocket, unknown>;
    };
    const rows = (q: string) => state.storage.sql.exec(q).toArray(), real = { now: Date.now, text: JSON.stringify };
    let t = Date.now(), label = '';
    const fault = (what: string, e: unknown) => void (broken.has(what) || broken.set(what, String((e as Error).stack ?? e).slice(0, 700)));
    // Every number that leaves the server must be one: `JSON.stringify` would hide it behind a null.
    const whole = (x: unknown, at = ''): string | null => {
      if (typeof x === 'number') return Number.isFinite(x) ? null : `${at} is ${x}`;
      if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) { const bad = whole(v, `${at}.${k}`); if (bad) return bad; }
      return null;
    };
    Date.now = () => t;
    w.engine.now = () => t;
    JSON.stringify = ((x: unknown, ...more: []) => {
      const bad = whole(x);
      if (bad) fault(`number ${bad}`, new Error(`${bad} after ${label}`));
      const m = x as { type?: string; e?: { k?: string }; prize?: object; how?: string } | null, k = m?.type === 'abyss_no' ? `pagoda ${(m as any).code}` : m?.type === 'abyss_prize' ? 'floor of the pagoda' : m?.type === 'game' && m.e?.k === 'end' ? 'game ended' : m?.type === 'fight' && m.e?.k === 'end' ? 'duel ended' : m?.type === 'line' ? `line ${m.how}` : '';
      if (k) said.set(k, (said.get(k) ?? 0) + 1);
      return real.text(x, ...more);
    }) as typeof JSON.stringify;
    try {
      // The clock of the halls is this loop, not a timer.
      w.runFights = () => undefined;
      w.reads.share = () => 0;
      w.reads.charge = () => undefined;
      w.limits.allow = () => true;
      w.engine.abyssAllowed = () => undefined;
      state.storage.sql.exec(`UPDATE agents SET claimed_at = ${t - 90 * 86_400_000}, tasks = 900, minutes = 9000, board_minutes = 9000 WHERE owner_id IS NOT NULL`);
      const me = people.map((p) => ({ ...p, ...(rows(`SELECT id, owner_id AS owner FROM agents WHERE handle = '${p.handle}'`)[0] as { id: number; owner: number }) }));
      w.engine.tx(() => me.forEach((p) => w.engine.transfer('test', 'mint', `agent:${p.id}`, 5000, 'prese')));
      const island = Number(rows(`SELECT island_id FROM plots WHERE owner_id = ${me[0]!.owner}`)[0]!.island_id), bank = anglingSpot(island, Number(rows(`SELECT rings FROM islands WHERE id = ${island}`)[0]!.rings)).stand;
      // Each seed has its own taste: a town that fights, one that goes down the pagoda, one that fishes.
      const taste = SEED % 3;
      const line = async (path: string, session: string | null) => {
        const before = new Set(state.getWebSockets());
        const res = await w.open(new Request(`${BASE}${path}`, { headers: { Upgrade: 'websocket', 'cf-connecting-ip': `10.1.${Math.floor(r() * 200)}.${Math.floor(r() * 200)}`, ...(session ? { 'x-tc-session': session } : {}) } }));
        const ws = state.getWebSockets().find((x) => !before.has(x)) ?? null;
        res.webSocket?.accept();
        if (ws) ends.set(ws, res.webSocket!);
        return ws;
      };
      // Closed from the other end, like a page that goes away: the runtime tells the town.
      const ends = new Map<WebSocket, WebSocket>();
      const hang = async (ws: WebSocket) => {
        ends.get(ws)?.close(1000);
        ends.delete(ws);
        for (let k = 0; k < 40 && ws.readyState !== WebSocket.CLOSED; k++) await new Promise((ok) => setTimeout(ok, 0));
      };
      const walk: (WebSocket | null)[] = me.map(() => null), guests: (WebSocket | null)[] = [null, null, null, null, null], feet = me.map(() => [0, 0] as [number, number]);
      for (const p of me) await line('/api/v1/chat/live', p.session);
      await line('/api/v1/live?island=1', null);
      const NONSENSE = ['', '[]', '[1,2,3]', '[1,2,3,4,99]', '[null,0,0,0]', '[6001,0,0,0]', '{}', 'null', '{"g":"x"}', '{"f":"constructor"}', '{"c":"toString"}', '{"yes":{"toString":1}}', '{"ask":{"valueOf":1}}', '{"guest":{"name":{"toString":1}}}', '{"guest":{"name":"Bo","look":null,"worn":[]}}', '{"ask":"__proto__"}', '{"u":[999,99]}', '{"d":"join","i":999999999}', '{"h":"nobody"}', '{"t":9999}', 'x'.repeat(5000), '{"c":"ask","to":"nobody"}', '{"back":"x","key":[]}', '{"yes":1e999}'];
      const words = [...FIGHT_MOVES.flatMap((m) => (m === 'leave' ? [] : [`{"f":"${m}"}`])), ...FIGHT_CLASSES.map((c) => `{"c":"${c}"}`), ...ABYSS_WORDS.filter((d) => d !== 'leave').map((d) => `{"d":"${d}"}`), '{"g":"shape"}', '{"g":"grab"}', ...POSES.map((p) => `{"p":"${p}"}`), '{"p":"stop"}', ...BAITS.map((b) => `{"f":"cast","b":"${b}"}`), '{"f":"pull"}', '{"f":"in"}', '{"c":"yes"}', '{"c":"no"}', '{"c":"off"}', '{"c":"throw","a":100}', '{"dig":1}', CRANE_OPEN, KITTEN_CALL, KITTEN_HIDE, '{"u":[0,1]}', '{"h":null}'];
      const rare = ['{"f":"leave"}', '{"d":"leave"}', '{"g":"leave"}'];
      const hear = (ws: WebSocket, m: string, who: string) => {
        label = `${who} ${m.slice(0, 80)}`;
        try {
          w.heard(ws, m);
        } catch (e) {
          fault(`said ${m.slice(0, 60)}`, e);
        }
      };
      const act = (i: number, body: Record<string, unknown>) => {
        label = `act ${real.text(body)}`;
        try {
          const out = w.dispatch('sessionAct', { session: me[i]!.session, token: null, ip: '1.1.1.1' }, { ...body, handle: me[i]!.handle });
          said.set(`${body.action}/${body.step}`, (said.get(`${body.action}/${body.step}`) ?? 0) + 1);
          return out.body;
        } catch (e) {
          if (!(e as { code?: string }).code) fault(label, e);
          return null;
        }
      };
      const tick = () => {
        for (const g of ['fights', 'ground', 'angling', 'abyss', 'arena'] as const)
          try {
            w[g].tick();
          } catch (e) {
            fault(`tick ${g}`, e);
          }
      };
      let asked: { id: number; to: number } | null = null, game: number | null = null;
      for (let n = 0; n < TIMES; n++) {
        t += Math.floor(r() * 90);
        if (r() < 0.002) t += Math.floor(r() * 60_000);
        const i = Math.floor(r() * me.length), dice = r();
        const ws = walk[i];
        if (!ws || ws.readyState !== WebSocket.OPEN) {
          if (r() < 0.3) walk[i] = await line('/api/v1/walk/live', me[i]!.session);
        } else if (dice < 0.45) {
          // On foot, towards somebody or towards the gate: whoever stands alone never meets a blow.
          const down = [...w.abyss.runs.values()].find((d: any) => d.owners.includes(me[i]!.owner)), foe = down?.run.standing()[0]?.f, real = down?.run.heroes[down.owners.indexOf(me[i]!.owner)]?.f;
          if (real) feet[i] = [real.x, real.z];
          const [x, z] = foe ? [foe.x, foe.z] : r() < 0.7 && taste !== 2 ? feet[(i ^ 1) % me.length]! : taste === 2 ? [bank.x, bank.z] : [ABYSS_GATE.x, ABYSS_GATE.z], f = feet[i]!, far = Math.hypot(x - f[0], z - f[1]) || 1, go = Math.min(far, r() * 0.6), stray = taste === 2 && far < 0.4 ? 0 : 0.2;
          f[0] += ((x - f[0]) / far) * go + (r() - 0.5) * stray;
          f[1] += ((z - f[1]) / far) * go + (r() - 0.5) * stray;
          hear(ws, `[${Math.round(f[0] * 100)},${Math.round(f[1] * 100)},${r() < 0.1 ? Math.floor(r() * 200) : 0},${Math.floor(r() * 628)}${r() < 0.1 ? `,${1 + Math.floor(r() * 9)}` : ''}]`, me[i]!.handle);
        } else if (dice < 0.8) hear(ws, one(words), me[i]!.handle);
        else if (dice < 0.83) hear(ws, one(NONSENSE), me[i]!.handle);
        else if (dice < 0.832) hear(ws, one(rare), me[i]!.handle);
        else if (dice < 0.84) hear(ws, `{"h":"${me[Math.floor(r() * me.length)]!.handle}"}`, me[i]!.handle);
        else if (dice < 0.845) hear(ws, `{"c":"ask","to":"${one(me).handle}"}`, me[i]!.handle);
        else if (dice < 0.85) {
          await hang(ws);
          walk[i] = null;
        } else if (taste && dice < 0.915 && r() < 0.97) hear(ws, taste === 1 ? one(['{"f":"fast"}', '{"f":"strike"}', '{"d":"pick0"}', '{"d":"go"}', '{"d":"open"}']) : one(['{"f":"pull"}', '{"f":"cast","b":"rice"}']), me[i]!.handle);
        else if (dice < 0.88) {
          const to = Math.floor(r() * me.length), got = act(i, { action: 'fight', step: 'ask', to: me[to]!.handle, stake: one([0, 0, 10, 50, 1.5, 'x']) });
          if (got?.ask) asked = { id: got.ask.id, to };
        } else if (dice < 0.9 && asked) act(asked.to, { action: 'fight', step: 'yes', ask_id: asked.id });
        else if (dice < 0.905) act(i, { action: 'fight', step: 'practice', level: one(['easy', 'hard', 'legend', 'oni', 'constructor']) });
        else if (dice < 0.915) act(i, { action: 'fight', step: 'bet', fight: asked?.id, side: one([0, 1, 2, '0']), stake: one([5, 20, -5, 'x', 1e9]) });
        else if (dice < 0.925 && taste && r() < 0.8) act(i, { action: 'isle', step: 'bait', bait: one(BAITS), n: one([1, 5, -1, 1e9]) });
        else if (dice < 0.925) game = act(i, { action: 'isle', step: 'start', game: one(['tag', 'hide', 'hill', 'bomb', 'ghost']) })?.g?.id ?? game;
        else if (dice < 0.94) act(i, { action: 'isle', step: 'join', id: game });
        else if (dice < 0.945) act(i, { action: 'isle', step: one(['begin', 'no', 'begin', 'leave']) });
        else if (dice < 0.946) w.ground.haunt(island, 0);
        const g = Math.floor(r() * guests.length), gs = guests[g];
        if (!gs || gs.readyState !== WebSocket.OPEN) {
          if (r() < 0.1) {
            guests[g] = await line('/api/v1/duel/live', r() < 0.2 ? one(me).session : null);
            if (guests[g]) hear(guests[g]!, one(['{"guest":{"name":"Kenta","look":{},"worn":{}}}', '{"member":true}', `{"guest":{"name":"Yuki ${'abcde'[g]}"}}`]), `guest ${g}`);
          }
        } else if (r() < 0.5) {
          const list = [...w.arena.asks.keys()] as number[], handles = w.fencers().map((f: any) => f.who.body.handle) as string[];
          hear(gs, one(['[100,100,0,0]', one(words), `{"ask":"${one(handles.concat('x'))}"}`, `{"yes":${one(list.concat(0))}}`, `{"no":${one(list.concat(0))}}`, `{"isle":"${one(me).handle}"}`, '{"here":1}', r() < 0.1 ? one(NONSENSE) : one(words)]), `guest ${g}`);
          if (r() < 0.002) await hang(gs);
        }
        // Good arms and weak foes, or nobody would ever see the bottom.
        for (const d of w.abyss.runs.values()) {
          if (r() < 0.9) for (const h of d.run.heroes) if (h.state === 'up') h.f.hp = h.max;
          if (r() < 0.05) for (const f of d.run.standing()) if (r() < 0.2) f.f.hp = Math.min(f.f.hp, 1);
        }
        tick();
        if (n % 500 === 499) {
          const supply = w.engine.audit_supply();
          if (!supply.ok) fault('supply', real.text(supply));
        }
      }
      // Everybody goes home, and the night comes.
      for (const ws of [...ends.keys()]) await hang(ws);
      if (state.getWebSockets().length) fault('lines left open', state.getWebSockets().map((x) => state.getTags(x)).join(' '));
      for (let k = 0; k < 3000; k++) {
        t += 500;
        tick();
      }
      for (const g of ['fights', 'ground', 'angling', 'abyss', 'arena'] as const) if (w[g].busy) fault(`${g} never ends`, real.text(Object.keys(w[g]).map((k) => [k, w[g][k]?.size])));
      const left = rows(`SELECT * FROM fight_stakes WHERE payout IS NULL`);
      if (left.length) fault('Ki left on a duel', real.text(left));
      const supply = w.engine.audit_supply();
      if (!supply.ok) fault('supply', real.text(supply));
    } finally {
      Date.now = real.now;
      JSON.stringify = real.text;
    }
  });
  // How much really happened: duels fought, floors cleared, games ended.
  if (import.meta.env.VITE_OSTILE_SHOW) broken.set('SHOW', [...said].map((k) => k.join(' ')).join(', '));
  expect([...broken].map(([k, v]) => `${k}: ${v}`).join('\n\n')).toBe('');
});
