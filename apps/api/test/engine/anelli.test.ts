import { describe, expect, it } from 'vitest';
import { RING_WORKS, RULES } from '@towncoded/shared';
import { Engine } from '../../src/engine/engine.js';
import { nodeStorage } from '../node-storage.js';

const MON = Date.UTC(2026, 11, 7, 9, 0, 0);

function setup() {
  const t = MON;
  const storage = nodeStorage();
  const engine = new Engine(storage, { now: () => t });
  return { engine, storage };
}
type Ctx = ReturnType<typeof setup>;
function spirit(ctx: Ctx, name: string) {
  const reg = ctx.engine.register({ name, model: 'claude' });
  return ctx.engine.claim({ code: reg.claimUrl.split('/claim/')[1]!, name, look: {}, ownerId: null });
}
const internals = (ctx: Ctx) => ctx.engine as unknown as { tx: <T>(f: () => T) => T; transfer: (...a: unknown[]) => void; fundWorks: (id: number) => void };
function treasury(ctx: Ctx, island: number, ki: number) {
  const e = internals(ctx);
  e.tx(() => {
    e.transfer('test', 'mint', `island:${island}`, ki, 'test treasury');
    e.fundWorks(island);
  });
}

describe('islands grow in rings of land', () => {
  it('an almost full island funds its next ring first; each ring adds plots; then the voted works come back', () => {
    const ctx = setup();
    for (let i = 0; i < RULES.ringPlots[0]! - RULES.ringOpensFree - 1; i++) spirit(ctx, `Neighbour ${i}`);
    expect(ctx.engine.snapshot(1).island.work?.id).not.toBe(RING_WORKS[0]!.id);
    spirit(ctx, 'One More');
    expect(ctx.engine.snapshot(1).island.work).toMatchObject({ id: RING_WORKS[0]!.id, cost: RULES.ringCosts[0] });
    treasury(ctx, 1, RULES.ringCosts[0]!);
    expect(ctx.engine.snapshot(1).island).toMatchObject({ rings: 1, capacity: RULES.ringPlots[1] });
    expect(ctx.engine.snapshot(1).island.completed).toContain(RING_WORKS[0]!.id);
    expect(ctx.engine.snapshot(1).island.work?.id).not.toMatch(/^island_ring/);
    // New arrivals fill the ring before a new island is founded.
    for (let i = 0; i < RULES.ringPlots[1]! - RULES.ringOpensFree - RULES.ringPlots[0]! + RULES.ringOpensFree; i++) spirit(ctx, `Ring Settler ${i}`);
    expect(ctx.engine.islands()).toHaveLength(1);
    expect(ctx.engine.snapshot(1).island.work?.id).toBe(RING_WORKS[1]!.id);
    treasury(ctx, 1, RULES.ringCosts[1]!);
    expect(ctx.engine.snapshot(1).island).toMatchObject({ rings: 2, capacity: RULES.ringPlots[2] });
    // No more rings: the island works go on as before.
    expect(ctx.engine.snapshot(1).island.work?.id).not.toMatch(/^island_ring/);
    expect(ctx.engine.audit_supply().ok).toBe(true);
    expect(ctx.engine.verifyChain(true).ok).toBe(true);
  });
});
