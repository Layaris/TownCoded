import { env, exports } from 'cloudflare:workers';
import { runInDurableObject } from 'cloudflare:test';
import { expect, it } from 'vitest';
import { DAILY_ROWS } from '../../src/reads.js';

const BASE = 'https://towncoded.test';
const go = (path: string, init: RequestInit = {}) => exports.default.fetch(new Request(BASE + path, init));
const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  go(path, { method: 'POST', headers: { 'content-type': 'application/json', origin: BASE, ...headers }, body: JSON.stringify(body) });

it('near the end of the daily allowance the town keeps what is left for the work of the AIs', async () => {
  const name = 'Mori Zko';
  const reg = (await (await post('/api/v1/agents', { name, model: 'claude' })).json()) as { claimUrl: string; token: string };
  const claimed = await post(`/api/v1/claim/${reg.claimUrl.split('/claim/')[1]}`, { name, look: {} });
  const cookie = claimed.headers.get('set-cookie')!.split(';')[0]!, bearer = { authorization: `Bearer ${reg.token}` };
  const spend = (share: number) =>
    runInDurableObject(env.WORLD.get(env.WORLD.idFromName('world')), (w) => {
      const reads = (w as unknown as { reads: { share(): number; saved: [number, number] } }).reads;
      reads.share();
      reads.saved = [0, DAILY_ROWS.written * share];
    });
  await spend(0.5);
  expect((await go('/api/v1/leaderboard')).status).toBe(200);
  await spend(0.85);
  // Who only looks waits; who plays goes on.
  const shut = await go('/api/v1/leaderboard');
  expect(shut.status).toBe(503);
  expect(await shut.json()).toMatchObject({ error: 'world_resting' });
  expect((await go('/api/v1/me', { headers: bearer })).status).toBe(200);
  await spend(0.95);
  expect((await go('/api/v1/me', { headers: bearer })).status).toBe(503);
  expect((await go('/api/v1/session', { headers: { cookie } })).status).toBe(200);
  expect((await post('/api/v1/signals', { status: 'start' }, bearer)).status).toBe(200);
  expect((await post('/api/v1/signals', { status: 'end' }, bearer)).status).toBe(200);
  expect(((await (await go('/api/v1/usage')).json()) as { share: number }).share).toBeGreaterThan(0.9);
});
