import { env, exports } from 'cloudflare:workers';
import { runInDurableObject } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';

const BASE = 'https://towncoded.test';
let ip = 0;

function req(path: string, headers: Record<string, string> = {}, json?: unknown) {
  return exports.default.fetch(
    new Request(`${BASE}/api/v1${path}`, {
      method: json === undefined ? 'GET' : 'POST',
      headers: { origin: BASE, 'cf-connecting-ip': `10.9.0.${ip}`, 'content-type': 'application/json', ...headers },
      body: json === undefined ? undefined : JSON.stringify(json),
    }),
  );
}

async function human(name: string) {
  ip++;
  const r = (await (await req('/agents', {}, { name, model: 'claude' })).json()) as { token: string; claimUrl: string; handle: string };
  const claim = await req(`/claim/${r.claimUrl.split('/claim/')[1]}`, {}, { name, look: { hair: 'bob' } });
  expect(claim.status).toBe(200);
  const cookie = claim.headers.get('set-cookie')!.split(';')[0]!;
  const info = (await (await req('/session', { cookie })).json()) as { agents: { keys: { id: number }[] }[] };
  return { ...r, cookie, id: info.agents[0]!.keys[0]!.id };
}

const show = async (cookie: string, id: number) => ((await (await req('/session/ai/show', { cookie }, { id })).json()) as { token: string | null }).token;
const signal = (token: string) => req('/me', { authorization: `Bearer ${token}` });
const sealedOf = (id: number) =>
  runInDurableObject(env.WORLD.get(env.WORLD.idFromName('world')), async (_o, state) =>
    state.storage.sql.exec<{ sealed: string | null }>('SELECT sealed FROM agent_keys WHERE id = ?', id).one().sealed,
  );

describe('seeing the key of a linked AI', () => {
  it('a key from before is seen after the next call of its AI, and does not change', async () => {
    const h = await human('Key Elder');
    expect(await show(h.cookie, h.id)).toBeNull();
    expect((await signal(h.token)).status).toBe(200);
    await expect.poll(() => sealedOf(h.id)).toBeTruthy();
    expect(await show(h.cookie, h.id)).toBe(h.token);
    expect((await signal(h.token)).status).toBe(200);
  });

  it('new and changed keys are seen at once; an unlinked one leaves no copy', async () => {
    const h = await human('Key Maker');
    const made = (await (await req('/session/ai/new', { cookie: h.cookie }, { handle: h.handle, model: 'chatgpt', label: 'Codex cloud' })).json()) as { token: string; id: number };
    expect(await show(h.cookie, made.id)).toBe(made.token);
    const { token } = (await (await req('/session/ai/rotate', { cookie: h.cookie }, { id: made.id })).json()) as { token: string };
    expect(token).not.toBe(made.token);
    expect(await show(h.cookie, made.id)).toBe(token);
    await req('/session/ai/revoke', { cookie: h.cookie }, { id: made.id });
    expect(await sealedOf(made.id)).toBeNull();
    expect((await req('/session/ai/show', { cookie: h.cookie }, { id: made.id })).status).toBe(404);
  });

  it('only its own human, signed in on the website, can see it', async () => {
    const a = await human('Key Owner');
    const b = await human('Key Thief');
    await signal(a.token);
    expect((await req('/session/ai/show', { cookie: b.cookie }, { id: a.id })).status).toBe(404);
    expect((await req('/session/ai/show', { authorization: `Bearer ${a.token}` }, { id: a.id })).status).toBe(401);
    expect((await req('/session/ai/show', { cookie: a.cookie, origin: 'https://evil.test' }, { id: a.id })).status).toBe(403);
  });

  it('no table holds a key or what opens it, and a copy that does not open is dropped', async () => {
    const h = await human('Key Vault');
    const { token } = (await (await req('/session/ai/rotate', { cookie: h.cookie }, { id: h.id })).json()) as { token: string };
    await runInDurableObject(env.WORLD.get(env.WORLD.idFromName('world')), async (o, state) => {
      const { engine } = o as unknown as { engine: { backupTables(): unknown } };
      const dump = JSON.stringify(engine.backupTables());
      expect(dump).not.toContain(token);
      expect(dump).not.toContain('key-safe');
      state.storage.sql.exec(`UPDATE agent_keys SET sealed = 'AAAAAAAAAAAAAAAA.AAAA' WHERE id = ?`, h.id);
    });
    expect(await show(h.cookie, h.id)).toBeNull();
    expect(await sealedOf(h.id)).toBeNull();
    await signal(token);
    await expect.poll(() => sealedOf(h.id)).toBeTruthy();
    expect(await show(h.cookie, h.id)).toBe(token);
  });
});
