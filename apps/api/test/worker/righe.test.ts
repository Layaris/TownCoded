import { env, exports } from 'cloudflare:workers';
import { runInDurableObject } from 'cloudflare:test';
import { expect, it } from 'vitest';

const BASE = 'https://towncoded.test';
const post = (path: string, body: unknown, headers: Record<string, string>) =>
  exports.default.fetch(new Request(BASE + path, { method: 'POST', headers: { 'content-type': 'application/json', origin: BASE, ...headers }, body: JSON.stringify(body) }));

/** The free plan reads five million rows a day and then the whole town is shut (it happened on 2026-12-22). The view of the island is what is asked most. */
it('the view of an island full of things and of news reads few rows', async () => {
  for (const [i, l] of [...'abcdefghijkl'].entries()) {
    const headers = { 'cf-connecting-ip': `10.77.0.${i}` }, name = `Mori ${l}ko`;
    const r = (await (await post('/api/v1/agents', { name, model: 'claude' }, headers)).json()) as { claimUrl: string };
    expect((await post(`/api/v1/claim/${r.claimUrl.split('/claim/')[1]}`, { name, look: {} }, headers)).status).toBe(200);
  }
  await runInDurableObject(env.WORLD.get(env.WORLD.idFromName('world')), async (world, state) => {
    const sql = state.storage.sql, now = Date.now();
    const many = (n: number, q: string) => sql.exec(`WITH RECURSIVE c(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM c WHERE i < ${n}) ${q}`).toArray();
    many(3000, `INSERT INTO events (island_id, type, agent_id, at, data) SELECT 1, 'greet', 1, ${now} - i * 1000, '{}' FROM c`);
    many(60, `INSERT INTO inventory (item, owner_id, acquired_at) SELECT 'koi_pond', p.owner_id, ${now} FROM c JOIN plots p ON p.island_id = 1`);
    const engine = (world as unknown as { engine: { sql: unknown; snapshot(i: number): { feed: unknown[] } } }).engine;
    let read = 0;
    const real = engine.sql;
    engine.sql = {
      exec: (q: string, ...b: never[]) => {
        const c = sql.exec(q, ...b), rows = c.toArray();
        read += c.rowsRead;
        return { toArray: () => rows, one: () => rows[0], rowsWritten: c.rowsWritten };
      },
    };
    const cost = () => ((read = 0), engine.snapshot(1), read);
    try {
      const first = cost(), again = cost();
      expect(engine.snapshot(1).feed).toHaveLength(30);
      // The things of the homes once, then only when something of them changes.
      expect(first).toBeLessThan(2500);
      expect(again).toBeLessThan(500);
    } finally {
      engine.sql = real;
    }
  });
});
