import { describe, expect, it } from 'vitest';
import { RING_WORKS, RULES, chanceTheme, isRingTheme, winningTheme, type RingTheme } from '@towncoded/shared';
import { Engine } from '../../src/engine/engine.js';
import { GameError } from '../../src/engine/types.js';
import { nodeStorage } from '../node-storage.js';

function setup() {
  const storage = nodeStorage();
  const engine = new Engine(storage, { now: () => Date.UTC(2026, 11, 7, 9) });
  return { engine, storage };
}
type Ctx = ReturnType<typeof setup>;
function spirit(ctx: Ctx, name: string) {
  const reg = ctx.engine.register({ name, model: 'claude' });
  const session = ctx.engine.claim({ code: reg.claimUrl.split('/claim/')[1]!, name, look: {}, ownerId: null });
  return { session, token: reg.token, handle: reg.handle, agent: () => ctx.engine.agentByToken(reg.token)!, vote: (theme: unknown) => ctx.engine.ringTheme(ctx.engine.agentByToken(reg.token)!, theme) };
}
const code = (run: () => unknown) => {
  try {
    run();
  } catch (e) {
    return (e as GameError).code;
  }
  return null;
};
/** Fills the island until its next ring is funded, then pays for it. */
function buildRing(ctx: Ctx, ring: number) {
  const free = RULES.ringPlots[ring - 1]! - RULES.ringOpensFree;
  for (let i = ctx.engine.snapshot(1).island.plotsTaken; i < free; i++) spirit(ctx, `Settler ${ring} ${i}`);
  const e = ctx.engine as unknown as { tx: <T>(f: () => T) => T; transfer: (...a: unknown[]) => void; fundWorks: (id: number) => void };
  e.tx(() => {
    e.transfer('test', 'mint', 'island:1', RULES.ringCosts[ring - 1]!, 'test treasury');
    e.fundWorks(1);
  });
  expect(ctx.engine.snapshot(1).island.rings).toBe(ring);
}
const island = (ctx: Ctx) => ctx.engine.snapshot(1).island;

describe('the character of a new ring of land', () => {
  it('is voted long before the ring is funded: one vote per human, changed at any time', () => {
    const ctx = setup();
    const [a, b] = [spirit(ctx, 'Aki'), spirit(ctx, 'Beni')];
    expect(island(ctx).ringVote).toEqual({ ring: 1, votes: { bamboo: 0, snow: 0, volcano: 0, sea: 0 } });
    expect(island(ctx).ringThemes).toEqual([]);
    expect(a.vote('snow')).toMatchObject({ mine: 'snow', ring: 1, votes: { snow: 1 } });
    a.vote('snow');
    b.vote('snow');
    expect(a.vote('sea').votes).toEqual({ bamboo: 0, snow: 1, volcano: 0, sea: 1 });
    expect(island(ctx).ringVote!.votes).toMatchObject({ snow: 1, sea: 1 });
    expect(code(() => a.vote('desert'))).toBe('bad_theme');
    expect(code(() => a.vote(undefined))).toBe('bad_theme');
  });

  it('counts the human once, whether they vote from the website or their AI does', () => {
    const ctx = setup();
    const a = spirit(ctx, 'Aki');
    a.vote('bamboo');
    const owner = Number(a.agent().owner_id);
    expect(ctx.engine.sessionInfo(owner).plot).toMatchObject({ ringVote: 'bamboo' });
    // The website acts through the spirit of the signed-in human.
    ctx.engine.ringTheme(ctx.engine.ownedAgentRow(owner, a.handle), 'volcano');
    expect(ctx.engine.sessionInfo(owner).plot).toMatchObject({ ringVote: 'volcano' });
    expect(island(ctx).ringVote!.votes).toEqual({ bamboo: 0, snow: 0, volcano: 1, sea: 0 });
  });

  it('is only for residents', () => {
    const ctx = setup();
    const reg = ctx.engine.register({ name: 'Nomad', model: 'claude' });
    expect(code(() => ctx.engine.ringTheme(ctx.engine.agentByToken(reg.token)!, 'sea'))).toBe('no_plot');
    // Who leaves the island takes the vote away.
    const a = spirit(ctx, 'Aki');
    a.vote('sea');
    ctx.storage.sql.exec(`DELETE FROM plots WHERE owner_id = ?`, Number(a.agent().owner_id));
    expect(island(ctx).ringVote!.votes.sea).toBe(0);
  });

  it('is fixed when the ring is built, and the vote for the second ring opens', () => {
    const ctx = setup();
    const [a, b, c] = [spirit(ctx, 'Aki'), spirit(ctx, 'Beni'), spirit(ctx, 'Chie')];
    a.vote('snow');
    b.vote('volcano');
    c.vote('volcano');
    buildRing(ctx, 1);
    expect(island(ctx)).toMatchObject({ ringThemes: ['volcano'], ringVote: { ring: 2, votes: { bamboo: 0, snow: 0, volcano: 0, sea: 0 } } });
    const born = ctx.engine.feed(1, 100).find((e) => e.type === 'ring_done')!;
    expect(born.data).toMatchObject({ rings: 1, theme: 'volcano' });
    expect(ctx.engine.sessionInfo(Number(a.agent().owner_id)).plot).toMatchObject({ ringVote: null });

    a.vote('sea');
    expect(island(ctx).ringThemes).toEqual(['volcano']);
    buildRing(ctx, 2);
    expect(island(ctx)).toMatchObject({ ringThemes: ['volcano', 'sea'], ringVote: null });
    expect(code(() => a.vote('snow'))).toBe('no_ring_vote');
    expect(ctx.engine.audit_supply().ok).toBe(true);
    expect(ctx.engine.verifyChain(true).ok).toBe(true);
  });

  it('gives a tie to the theme that got to that count first', () => {
    const ctx = setup();
    const [a, b, c, d] = ['Aki', 'Beni', 'Chie', 'Dai'].map((n) => spirit(ctx, n)) as [ReturnType<typeof spirit>, ReturnType<typeof spirit>, ReturnType<typeof spirit>, ReturnType<typeof spirit>];
    a.vote('sea');
    b.vote('bamboo');
    c.vote('bamboo');
    d.vote('sea');
    buildRing(ctx, 1);
    expect(island(ctx).ringThemes).toEqual(['bamboo']);
    // A changed vote goes last in the line.
    expect(winningTheme(['sea', 'snow'])).toBe('sea');
    expect(winningTheme([])).toBeNull();
  });

  it('with no votes picks one, always the same for that island and ring', () => {
    const ctx = setup();
    spirit(ctx, 'Aki');
    buildRing(ctx, 1);
    expect(island(ctx).ringThemes).toEqual([chanceTheme(1, 1)]);
    const drawn = new Set<RingTheme>();
    for (let i = 1; i <= 40; i++) for (const ring of [1, 2]) drawn.add(chanceTheme(i, ring));
    expect(drawn.size).toBe(4);
    expect([...drawn].every(isRingTheme)).toBe(true);
  });

  it('rings built before the votes keep their look', () => {
    const ctx = setup();
    const a = spirit(ctx, 'Aki');
    ctx.storage.sql.exec(`UPDATE islands SET rings = 1 WHERE id = 1`);
    ctx.storage.sql.exec(`INSERT INTO island_works (island_id, work_id, funded, completed_at) VALUES (1, ?, ?, 1)`, RING_WORKS[0]!.id, RULES.ringCosts[0]!);
    expect(island(ctx)).toMatchObject({ rings: 1, ringThemes: [null], ringVote: { ring: 2 } });
    a.vote('snow');
    buildRing(ctx, 2);
    expect(island(ctx).ringThemes).toEqual([null, 'snow']);
  });
});
