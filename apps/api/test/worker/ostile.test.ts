/// <reference types="vite/client" />
import { env, exports } from 'cloudflare:workers';
import { runInDurableObject } from 'cloudflare:test';
import { expect, it } from 'vitest';
import { CLAN_BUILDINGS, CROPS, FISH, ITEM_BY_ID, ITEMS, LIGHTS, PHASES, PRINTS, RULES, TRADES } from '@towncoded/shared';
import { dayKey } from '../../src/engine/util.js';
import { odd } from '../../src/odd.js';
import worldText from '../../src/world.ts?raw';

/**
 * Whatever a stranger can send to the town: every operation of `dispatch` and every action of `act` (both read from the source, so a new one is
 * tried by itself), with things that exist and with nonsense (wrong types, huge numbers, names of the prototype). A request may be refused, never
 * break: no error that is not a `GameError`, no `NaN` in an answer, no secret in it, no Ki made or lost.
 *
 * `VITE_OSTILE=200000 VITE_OSTILE_SEED=7` runs a longer one, `VITE_OSTILE_SHOW=1` tells how many times each action got through.
 */
const TIMES = Number(import.meta.env.VITE_OSTILE ?? 6000), SEED = Number(import.meta.env.VITE_OSTILE_SEED ?? 1);
const BASE = 'https://towncoded.test', MIN = 60_000, DAY = 86_400_000;
const engineText = Object.values(import.meta.glob('../../src/engine/*.ts', { query: '?raw', import: 'default', eager: true }) as Record<string, string>).join('\n');

const words = (text: string, how: RegExp) => [...new Set([...text.matchAll(how)].map((m) => m[1]!))];
/** The cases of a `switch` with the fields each one reads and the words it compares them with. */
function cases(text: string): Map<string, { keys: string[]; steps: string[] }> {
  const out = new Map<string, { keys: string[]; steps: string[] }>(), parts = text.split(/\n {6}case /).slice(1);
  let same: string[] = [];
  for (const p of parts) {
    const name = /^'([^']+)':/.exec(p)![1]!;
    same.push(name);
    if (!/\bb\.|return|break|\{/.test(p.slice(name.length + 3))) continue;
    const it = { keys: words(p, /\bb\.(\w+)/g), steps: words(p, /(?:step|action) === '(\w+)'|case '(\w+)'/g).concat(words(p, /case '(\w+)'/g)).filter(Boolean) };
    for (const n of same) out.set(n, it);
    same = [];
  }
  return out;
}
const [ops, acts] = [worldText.slice(worldText.indexOf('private dispatch('), worldText.indexOf('private act(')), worldText.slice(worldText.indexOf('private act('), worldText.indexOf('// --- system calls'))].map((t) => cases(t!)) as [ReturnType<typeof cases>, ReturnType<typeof cases>];
/** Fields that some actions read by themselves from the whole request. */
const LOOSE = ['step', 'index', 'day', 'night', 'path', 'item', 'price', 'pet', 'first', 'second', 'until', 'discount', 'id', 'phase', 'value', 'option', 'kind', 'to', 'target', 'choice', 'amount', 'phrase', 'station', 'nonce'];
const STEPS = words(engineText, /(?:step|action|kind|phase|Raw) === '(\w+)'/g).concat(words(engineText, /case '(\w+)'/g));

/** What the test below found the first time (2026-12-24), each with its own refusal. */
it('names of the prototype and odd numbers are refused, not a fault of the server', async () => {
  const headers = { 'content-type': 'application/json', origin: BASE, 'cf-connecting-ip': '10.77.0.1' };
  const a = (await (await exports.default.fetch(new Request(`${BASE}/api/v1/agents`, { method: 'POST', headers, body: '{"name":"Aki","model":"claude"}' }))).json()) as { token: string; claimUrl: string };
  const claimed = await exports.default.fetch(new Request(`${BASE}/api/v1/claim/${a.claimUrl.split('/claim/')[1]}`, { method: 'POST', headers, body: '{"name":"Aki","look":{}}' }));
  const { handle } = (await claimed.json()) as { handle: string }, cx = { session: /=([^;]+)/.exec(claimed.headers.get('set-cookie')!)![1]!, token: a.token, ip: '10.77.0.1' };
  await runInDurableObject(env.WORLD.get(env.WORLD.idFromName('world')), async (world) => {
    const w = world as unknown as { call(op: string, cx: unknown, b: unknown): Promise<{ status: number; body: any }> };
    const said = async (op: string, b: Record<string, unknown>) => { const r = await w.call(op, cx, b); return `${r.status} ${r.body.error ?? ''}`; };
    expect(await said('agentAct', { action: 'greet', to: { toString: 1 } })).toBe('400 bad_request');
    expect(await said('sessionAct', { handle, action: 'workshop', trade: 'constructor' })).toBe('400 bad_trade');
    expect(await said('sessionAct', { handle, action: 'deliver', trade: 'hasOwnProperty', pieces: 1 })).toBe('400 bad_trade');
    expect(await said('expedition', { inventory_id: 1, destination: 'constructor' })).toBe('400 bad_destination');
    expect(await said('blocks', { limit: '1.5' })).toBe('200 ');
    expect(await said('agentAway', { since: '1e30' })).toBe('200 ');
  });
});

it('nothing a stranger sends can break the town', { timeout: 900_000 }, async () => {
  let s = (SEED * 2654435761) >>> 0;
  const r = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32), one = <T,>(xs: readonly T[]) => xs[Math.floor(r() * xs.length)]!;
  const post = (path: string, body: unknown, headers: Record<string, string>) =>
    exports.default.fetch(new Request(BASE + path, { method: 'POST', headers: { 'content-type': 'application/json', origin: BASE, ...headers }, body: JSON.stringify(body) }));
  const people: { session: string; handle: string; token: string }[] = [];
  for (const [i, l] of [...'abcdefgh'].entries()) {
    const headers = { 'cf-connecting-ip': `10.79.0.${i}` }, name = `Mori ${l}ko`;
    const a = (await (await post('/api/v1/agents', { name, model: 'claude' }, headers)).json()) as { claimUrl: string; token: string };
    const c = await post(`/api/v1/claim/${a.claimUrl.split('/claim/')[1]}`, { name, look: {} }, headers);
    people.push({ session: /=([^;]+)/.exec(c.headers.get('set-cookie')!)![1]!, handle: ((await c.json()) as { handle: string }).handle, token: a.token });
  }
  const broken = new Map<string, string>(), done = new Map<string, number>(), refused = new Map<string, number>();
  await runInDurableObject(env.WORLD.get(env.WORLD.idFromName('world')), (world, state) => {
    const w = world as unknown as { engine: any; dispatch(op: string, cx: unknown, b: unknown): { body: unknown }; limits: { allow: unknown }; reads: { greedy: unknown }; contenders: unknown; onlineOwners: unknown };
    const sql = state.storage.sql, rows = (q: string) => sql.exec(q).toArray();
    let t = Date.now();
    w.engine.now = () => t;
    w.limits.allow = () => true;
    w.reads.greedy = () => false;
    w.onlineOwners = () => [1, 2, 3, 4, 5];
    sql.exec(`UPDATE agents SET claimed_at = ${t - 60 * DAY}, tasks = 200 + 300 * id, minutes = 9000, board_minutes = 9000 WHERE owner_id IS NOT NULL`);
    sql.exec(`UPDATE plots SET home_tier = owner_id % 5`);
    const rich = () => w.engine.tx(() => {
      for (const a of rows(`SELECT id, balance FROM agents WHERE owner_id IS NOT NULL AND merged_into IS NULL AND id % 7 <> 0`)) if (Number(a.balance) < 3000) w.engine.transfer('test', 'mint', `agent:${a.id}`, 20_000, 'ostile');
    });
    rich();
    const trades = Object.keys(TRADES), handles = people.map((p) => p.handle), items = ITEMS.map((i) => i.id), pets = items.filter((i) => ITEM_BY_ID.get(i)!.slot === 'pet');
    const id = (table: string) => Number(one(rows(`SELECT id FROM ${table} ORDER BY id DESC LIMIT 40`).concat([{ id: 1 }]))!.id);
    const numbers = [0, 1, 2, 3, 5, 10, 50, 100, 1000];
    const good: Record<string, () => unknown> = {
      handle: () => one(handles), to: () => one(handles), target: () => one(handles), partner: () => one(handles), vote_for: () => one(handles), spirit: () => one(handles), as: () => one(handles),
      item: () => one(items), items: () => [one(items), one(items)], stake: () => one([5, 10, 20, 50, 100]), price: () => one([1, 10, 100, 500, 1500]), amount: () => one([1, 50, 500]), n: () => 1, pieces: () => one([1, 3]), share: () => one([5, 10, 25]),
      inventory_id: () => id('inventory'), give_inventory_id: () => id('inventory'), want_inventory_id: () => id('inventory'), inventory: () => id('inventory'), listing_id: () => id('listings'), offer_id: () => id('offers'), swap_id: () => one([id('swaps'), id('clan_swaps')]), duel_id: () => id('duels'), table_id: () => id('bj_tables'), event_id: () => id('island_events'),
      spot: () => one([null, 0, 1, 2, 3, 4, 5]), slot: () => one(['outfit', 'head', 'accessory', 'aura', 'trail', 'shoes', 0, 1, 2]), island: () => one([1, 2]), day: () => w.engine.sql.exec(`SELECT 1`) && new Date(t).toISOString().slice(0, 10), week: () => Math.floor(t / (7 * DAY)), season: () => one([0, 1, 2]),
      status: () => one(['start', 'end', 'ping', 'end']), category: () => one(['code', 'docs', 'test']), sessionKey: () => one(['s1', 's2', 's3']), parent: () => one([undefined, 's1']), hook: () => 4, accept: () => r() < 0.7, link: () => r() < 0.5, open: () => r() < 0.8, stamp: () => true, human: () => true,
      game: () => one(words(engineText, /game(?:Raw)? === '(\w+)'/g)), pick: () => one([0, 1, 2, 'rock', 'paper', 'red', 'even', 'heads']), tickets: () => 1, theme: () => one(['bamboo', 'sea', 'snow', 'volcano']), work: () => one(['onsen', 'well', 'shrine']), emote: () => one(['wave', 'bow', 'dance']), sticker: () => one(['nya', 'yay', 'love']),
      trade: () => one(trades), with: () => one(trades), give: () => one(trades), want: () => one(trades), seed: () => one([...RULES.gardenSeedIds, 1]), fish: () => one([[one(FISH).id], one(FISH).id]),
      copies: () => one([0, 1, 2]), destination: () => one(['forest', 'mountain', 'sea']), part: () => one(['room_engawa', 'room_tea', 'floor_1', 'room_study']), building: () => one(['dojo', 'onsen', 'pond']), role: () => one(['vice', 'treasurer', 'member']), name: () => `Kumo ${one(['ka', 'ki', 'ku'])}`, tag: () => one(['KA', 'KI', 'KU']), color: () => '#3e63dd', emblem: () => 'moon', cap: () => 100, model: () => 'claude', q: () => 'mo', text: () => 'ciao a tutti',
      kind: () => one(['aimed', 'random', 'koi', 'dragon', 'fish', 'garden', 'expedition']), value: () => one([0, 1, 2, true, 'on']), index: () => one([0, 1, 2]), option: () => one([0, 1, 2]), id: () => one([1, 2, 3, id('agent_keys')]), limit: () => 20, before: () => 50, since: () => t - DAY, look: () => ({}), label: () => 'Casa', fragments: () => true, previous: () => true, ms: () => 60_000, trace: () => [[0, 0, 0], [1, 1, 1]], path: () => [0, 1, 0], arrows: () => [], strokes: () => [], raceAt: () => t,
    };
    const NONSENSE: unknown[] = [null, undefined, -1, 0, 1.5, 1e308, -1e21, 2 ** 53, '', ' ', 'x', 'x'.repeat(5000), '0x1f', '1e3', "'; DROP TABLE agents; --", '__proto__', 'constructor', 'toString', 'hasOwnProperty', [], [[]], [null], {}, { length: 3 }, { toString: 1 }, true, false, '\u0000', '٣', 'è🦊', Array(400).fill(1), { a: { b: [] } }];
    const value = (key: string, steps: string[]) => {
      if (r() < 0.18) return one(NONSENSE);
      if (key === 'step') return one(steps.length && r() < 0.8 ? steps : STEPS);
      return good[key] ? good[key]!() : r() < 0.5 ? one(numbers) : one(STEPS);
    };
    // The things of who asks: without these most actions stop at the first "not yours" and what comes after is never tried.
    const mine = (q: string) => Number(one(rows(q).concat([{ id: 1 }]))!.id), today = () => dayKey(t, w.engine.tz);
    const own: Record<string, (me: { id: number; owner: number }) => Record<string, unknown>> = {
      place: (m) => ({ inventory_id: mine(`SELECT id FROM inventory WHERE owner_id = ${m.owner} AND listed = 0`) }),
      list: (m) => ({ inventory_id: mine(`SELECT id FROM inventory WHERE owner_id = ${m.owner} AND listed = 0`) }),
      inside: (m) => ({ inventory_id: mine(`SELECT id FROM inventory WHERE owner_id = ${m.owner}`), slot: one([0, 1, 2, 3, 9]) }),
      cancel: (m) => ({ listing_id: mine(`SELECT id FROM listings WHERE seller_agent = ${m.id}`) }),
      offerDecide: (m) => ({ offer_id: mine(`SELECT o.id FROM offers o JOIN listings l ON l.id = o.listing_id WHERE l.seller_agent = ${m.id}`) }),
      swap: (m) => ({ give_inventory_id: mine(`SELECT id FROM inventory WHERE owner_id = ${m.owner}`) }),
      swapDecide: (m) => ({ swap_id: mine(`SELECT id FROM swaps WHERE to_agent = ${m.id}`) }),
      swapCancel: (m) => ({ swap_id: mine(`SELECT id FROM swaps WHERE from_agent = ${m.id}`) }),
      expedition: (m) => ({ inventory_id: mine(`SELECT id FROM inventory WHERE owner_id = ${m.owner} AND (item LIKE '%cat' OR item LIKE '%fox' OR item LIKE '%tanuki')`) }),
      collect: (m) => ({ inventory_id: mine(`SELECT inventory_id AS id FROM expeditions WHERE owner_id = ${m.owner}`) }),
      petCare: (m) => ({ inventory_id: mine(`SELECT id FROM inventory WHERE owner_id = ${m.owner} AND (item LIKE '%cat' OR item LIKE '%fox' OR item LIKE '%tanuki')`), charm: one([null, null, 'bell']) }),
      recycle: (m) => ({ inventory_id: mine(`SELECT id FROM inventory WHERE owner_id = ${m.owner}`) }),
      duelAnswer: (m) => ({ duel_id: mine(`SELECT id FROM duels WHERE to_agent = ${m.id} AND status = 'open'`) }),
      duelCancel: (m) => ({ duel_id: mine(`SELECT id FROM duels WHERE from_agent = ${m.id} AND status = 'open'`) }),
      boost: () => ({ kind: one(['garden', 'fish', 'expedition']), price: undefined }),
      commission: () => ({ step: one(['open', 'join', 'cancel', 'craft', 'dismantle']) }),
      deliver: () => ({ pieces: one([1, 2, 5]), with: undefined }),
      appeal: () => ({ share: one(RULES.appealShares) }),
      fair: () => ({ step: one(['vote', 'help']), island: 1, day: today(), value: one([...LIGHTS, 'fish', ...CROPS.map((c) => c.id)]) }),
      raidSupply: () => ({ id: mine(`SELECT id FROM raids`), phase: one(PHASES) }),
      clanPrint: () => ({ value: one(PRINTS) }),
      coast: () => ({ step: one(['cross', 'pick', 'cook']), first: one([...CROPS.map((c) => c.id), ...Object.keys(RULES.recipes)]), second: one(CROPS).id }),
      event: () => ({ event_id: mine(`SELECT id FROM island_events WHERE ends_at > ${t}`) }),
      clanBuild: () => ({ building: one(CLAN_BUILDINGS) }),
      clanSwap: () => ({ pieces: one([1, 2]) }),
      clanSwapDecide: (m) => ({ swap_id: mine(`SELECT id FROM clan_swaps WHERE to_agent = ${m.id}`) }),
      clanSwapCancel: (m) => ({ swap_id: mine(`SELECT id FROM clan_swaps WHERE from_agent = ${m.id}`) }),
      dusk: () => ({ step: one(['view', 'fuse', 'split', 'send', 'return', 'explore', 'haggle', 'buy']), index: one([0, 1, 2]), discount: one([...RULES.dusk.discounts]), night: today(), day: today() }),
      stable: () => ({ step: one(['view', 'make', 'wear']) }),
      dyes: () => ({ step: one(['view', 'make', 'wear']) }),
      lap: () => ({ step: one(['view', 'finish']), day: today() }),
      climb: () => ({ step: one(['view', 'finish']) }),
      ride: () => ({ step: one(['view', 'finish']) }),
      studio: () => ({ step: one(['publish', 'takeDown', 'challenge', 'replay', 'style', 'save', 'restore']) }),
      guide: () => ({ step: one(['seen', 'off', 'on', 'tried', 'reached', 'collect']) }),
      bj: (m) => (r() < 0.4 ? { step: 'create' } : { step: one(['hit', 'stand', 'join', 'decline', 'cancel']), table_id: mine(`SELECT id FROM bj_tables WHERE status IN ('open', 'dealing', 'playing') OR from_agent = ${m.id}`) }),
      path: () => ({ season: undefined, step: one([1, 2, 3, 4]) }),
    };
    /** Clans, animals, presents to open: a town where something is going on. */
    const life = () => {
      for (const p of people) {
        const a = rows(`SELECT id, owner_id FROM agents WHERE handle = '${p.handle}'`)[0]!;
        if (!a.owner_id) continue;
        if (!rows(`SELECT 1 FROM inventory WHERE owner_id = ${a.owner_id} AND item LIKE '%cat' LIMIT 1`).length) sql.exec(`INSERT INTO inventory (item, owner_id, acquired_at) VALUES ('${one(pets)}', ${a.owner_id}, ${t})`);
        sql.exec(`UPDATE agents SET materials = '${JSON.stringify(Object.fromEntries(trades.map((k) => [k, 40])))}', pantry = '${JSON.stringify(Object.fromEntries(CROPS.map((c) => [c.id, 4])))}' WHERE id = ${a.id}`);
      }
      sql.exec(`UPDATE clans SET level = 6`);
    };
    const wrong = (x: unknown, deep = 0): string | null => {
      if (typeof x === 'number') return Number.isFinite(x) ? null : String(x);
      if (typeof x === 'string') return /\[object |\bNaN\b|\bundefined\b/.test(x) ? x.slice(0, 80) : null;
      if (x == null || typeof x !== 'object' || deep > 9) return null;
      for (const [k, v] of Object.entries(x)) {
        if (/_hash$|^sealed$|^salt$|_priv$/.test(k) && k !== 'prev_hash') return `secret ${k}`;
        const bad = wrong(v, deep + 1);
        if (bad) return `${k}: ${bad}`;
      }
      return null;
    };
    const opNames = [...ops.keys()].filter((o) => !['adminBan', 'keyRevoke', 'keyRotate', 'logout', 'github', 'merge', 'act', 'sessionAct', 'agentAct'].includes(o)), actNames = [...acts.keys()];
    // Two clans of three, so that the actions of a clan have somebody to work with.
    const all = rows(`SELECT id, handle, owner_id FROM agents WHERE owner_id IS NOT NULL ORDER BY id`) as { id: number; owner_id: number }[];
    for (const [i, tag] of ['KUMO', 'SORA'].entries()) {
      const team = all.slice(i * 3, i * 3 + 3);
      sql.exec(`INSERT INTO clans (tag, name, color, emblem, leader_agent, members, created_at) VALUES ('${tag}', 'Clan ${tag}', 'gold', 'crane', ${team[0]!.id}, 3, ${t})`);
      const clan = Number(rows(`SELECT id FROM clans WHERE tag = '${tag}'`)[0]!.id);
      for (const m of team) sql.exec(`UPDATE agents SET clan_id = ${clan} WHERE id = ${m.id}`);
    }
    const clanNow = () => {
      sql.exec(`UPDATE clans SET merchant_item = 'bamboo', merchant_until = ${t + DAY} WHERE merchant_until IS NULL OR merchant_until < ${t}`);
      for (const c of rows(`SELECT id, treasury, leader_agent FROM clans`)) if (Number(c.treasury) < 2000 && r() < 0.5) w.engine.tx(() => w.engine.transfer('test', 'mint', `clan:${c.id}`, 3000, 'ostile'));
    };
    life();
    clanNow();
    for (let n = 0; n < TIMES; n++) {
      const who = one(people), human = r() < 0.7;
      const act = r() < 0.75, name = one(act ? actNames : opNames), shape = (act ? acts : ops).get(name)!;
      const body: Record<string, unknown> = {};
      for (const k of shape.keys) if (r() < 0.92) body[k] = value(k, shape.steps);
      if (act && ['fair', 'dusk'].includes(name)) for (const k of LOOSE) if (r() < 0.7) body[k] = value(k, shape.steps);
      if (act && own[name] && r() < 0.75) {
        const me = rows(`SELECT id, owner_id AS owner FROM agents WHERE handle = '${who.handle}'`)[0] as { id: number; owner: number };
        for (const [k, v] of Object.entries(own[name]!(me))) if (r() < 0.95) body[k] = v;
      }
      if (act) body.action = name;
      if (act || r() < 0.8) body.handle = act || shape.keys.includes('as') ? who.handle : (body.handle ?? who.handle);
      if (shape.keys.includes('as')) body.as = who.handle;
      const op = act ? (human ? 'sessionAct' : 'agentAct') : name, label = `${act ? 'act ' : ''}${name}${typeof body.step === 'string' && body.step.length < 20 ? `/${body.step}` : ''}`;
      try {
        // The way it comes from outside: only what JSON can say.
        const sent = JSON.parse(JSON.stringify(body));
        if (odd(sent)) continue;
        const out = w.dispatch(op, { session: who.session, token: who.token, ip: `1.1.1.${n % 9}` }, sent);
        done.set(label, (done.get(label) ?? 0) + 1);
        const bad = wrong(out.body);
        if (bad && !broken.has(label)) broken.set(label, `${bad} <- ${JSON.stringify(sent).slice(0, 300)}`);
      } catch (e) {
        const code = (e as { code?: string }).code;
        if (code) refused.set(`${label}:${code}`, (refused.get(`${label}:${code}`) ?? 0) + 1);
        if (!code && !broken.has(label)) broken.set(label, `${String((e as Error).stack).slice(0, 500)} <- ${JSON.stringify(body).slice(0, 300)}`);
      }
      if (r() < 0.05) t += Math.floor(r() * 90 * MIN);
      if (n % 400 === 0) {
        t += Math.floor(r() * 9 * 3_600_000);
        try {
          w.engine.tick();
          for (const i of rows(`SELECT id FROM islands`)) {
            const bad = wrong(w.engine.snapshot(Number(i.id)));
            if (bad) broken.set('snapshot', bad);
          }
        } catch (e) {
          broken.set('tick', String((e as Error).stack).slice(0, 700));
        }
        rich();
        life();
        clanNow();
        const supply = w.engine.audit_supply();
        if (!supply.ok && !broken.has('supply')) broken.set('supply', `${JSON.stringify(supply)} after ${label}`);
        const check = (what: string, q: string) => {
          const got = rows(q);
          if (got.length && !broken.has(what)) broken.set(what, `${JSON.stringify(got.slice(0, 3))} by step ${n}`);
        };
        check('below zero', `SELECT id, balance FROM agents WHERE balance < 0 OR balance <> CAST(balance AS INTEGER)`);
        check('two things on a spot', `SELECT owner_id, spot, COUNT(*) AS n FROM inventory WHERE spot IS NOT NULL GROUP BY owner_id, spot HAVING n > 1`);
        check('two things inside', `SELECT owner_id, inside, COUNT(*) AS n FROM inventory WHERE inside IS NOT NULL AND owner_id IS NOT NULL GROUP BY owner_id, inside HAVING n > 1`);
        check('in and out', `SELECT id, item FROM inventory WHERE inside IS NOT NULL AND spot IS NOT NULL`);
        check('on sale without a listing', `SELECT id, item FROM inventory WHERE listed = 1 AND id NOT IN (SELECT inventory_id FROM listings)`);
        check('a listing of nothing', `SELECT id FROM listings WHERE inventory_id NOT IN (SELECT id FROM inventory WHERE listed = 1)`);
        check('an expedition of nobody', `SELECT inventory_id FROM expeditions WHERE inventory_id NOT IN (SELECT id FROM inventory)`);
        check('odd numbers', `SELECT id, spot, inside FROM inventory WHERE typeof(spot) NOT IN ('null', 'integer') OR typeof(inside) NOT IN ('null', 'integer') OR typeof(owner_id) NOT IN ('null', 'integer')`);
        check('members', `SELECT c.id, c.members, (SELECT COUNT(*) FROM agents a WHERE a.clan_id = c.id) AS n FROM clans c WHERE n <> c.members`);
      }
    }
    if (!w.engine.verifyChain(true).ok) broken.set('chain', 'broken');
  });
  // How deep it went: which actions got through, and what stopped the others.
  if (import.meta.env.VITE_OSTILE_SHOW) broken.set('SHOW', JSON.stringify([Object.fromEntries(done), Object.fromEntries(refused)]));
  expect([...broken].map(([k, v]) => `${k}: ${v}`).join('\n\n')).toBe('');
});
