import { describe, expect, it } from 'vitest';
import { Engine, GameError } from '../../src/engine/engine.js';
import { nodeStorage } from '../node-storage.js';

const MIN = 60_000;
const DAY = 86_400_000;
// Monday 2026-12-07 10:00 Rome, outside festivals.
const MON = Date.UTC(2026, 11, 7, 9, 0, 0);

function setup(start = MON) {
  let t = start;
  const storage = nodeStorage();
  const engine = new Engine(storage, { now: () => t });
  return { engine, storage, clock: { now: () => t, advance: (ms: number) => (t += ms) } };
}
type Ctx = ReturnType<typeof setup>;

function spirit(ctx: Ctx, name: string, model = 'claude') {
  const reg = ctx.engine.register({ name, model });
  const claimed = ctx.engine.claim({ code: reg.claimUrl.split('/claim/')[1]!, name, look: {}, ownerId: null });
  return { token: reg.token, handle: reg.handle, ownerId: claimed.ownerId };
}
function work(ctx: Ctx, token: string, minutes: number) {
  ctx.engine.signal(ctx.engine.agentByToken(token)!, { status: 'start', category: 'code' }, 's');
  ctx.clock.advance(minutes * MIN);
  ctx.engine.signal(ctx.engine.agentByToken(token)!, { status: 'end' }, 's');
}

describe('familiar graveyard', () => {
  it('an unlinked AI leaves the spirit and its familiar rests in the graveyard with its age and work', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Tamer');
    const codex = ctx.engine.register({ name: 'Codex', model: 'chatgpt' });
    ctx.engine.linkClaim(codex.claimUrl.split('/claim/')[1]!, s.ownerId);
    const born = ctx.clock.now();
    work(ctx, codex.token, 30);
    ctx.clock.advance(3 * DAY);
    const keys = ctx.engine.sessionInfo(s.ownerId).agents[0]!.keys;
    ctx.engine.renameKey(s.ownerId, keys[1]!.id, 'Codex lavoro');
    expect(ctx.engine.graveyard().total).toBe(0);
    ctx.engine.revokeKey(s.ownerId, keys[1]!.id);

    // The familiar is gone from the spirit...
    expect(ctx.engine.profile(s.handle).agent.ais.map((k) => k.model)).toEqual(['claude']);
    // ...and rests in the graveyard, world-wide and on the spirit's own page.
    const g = ctx.engine.graveyard();
    expect(g.total).toBe(1);
    expect(g.tombs[0]).toMatchObject({ label: 'Codex lavoro', model: 'chatgpt', minutes: 30, bornAt: born, diedAt: ctx.clock.now() });
    expect(g.tombs[0]!.spirit.handle).toBe(s.handle);
    expect(ctx.engine.graveyard(s.handle)).toMatchObject({ total: 1, spirit: { handle: s.handle } });
    const other = spirit(ctx, 'Other');
    expect(ctx.engine.graveyard(other.handle).total).toBe(0);
    expect(() => ctx.engine.graveyard('nobody-here')).toThrow(GameError);
    expect(ctx.engine.audit_supply().ok).toBe(true);
  });

  it('newest rests first; a rotated key is not a death', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Keeper');
    for (const name of ['One', 'Two']) {
      const r = ctx.engine.register({ name, model: 'gemini' });
      ctx.engine.linkClaim(r.claimUrl.split('/claim/')[1]!, s.ownerId);
    }
    const keys = ctx.engine.sessionInfo(s.ownerId).agents[0]!.keys;
    ctx.engine.rotateKey(s.ownerId, keys[0]!.id);
    expect(ctx.engine.graveyard().total).toBe(0);
    ctx.engine.revokeKey(s.ownerId, keys[1]!.id);
    ctx.clock.advance(MIN);
    ctx.engine.revokeKey(s.ownerId, keys[2]!.id);
    expect(ctx.engine.graveyard().tombs.map((t) => t.id)).toEqual([keys[2]!.id, keys[1]!.id]);
  });
});
