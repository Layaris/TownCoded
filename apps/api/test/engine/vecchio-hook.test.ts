import { describe, expect, it } from 'vitest';
import { CLAUDE_HOOK_VERSION, RULES } from '@towncoded/shared';
import { Engine } from '../../src/engine/engine.js';
import { nodeStorage } from '../node-storage.js';

const MIN = 60_000;
const DAY = 86_400_000;
const MON = Date.UTC(2026, 11, 7, 9, 0, 0);

function setup() {
  let t = MON;
  const engine = new Engine(nodeStorage(), { now: () => t });
  return { engine, clock: { advance: (ms: number) => (t += ms) } };
}
type Ctx = ReturnType<typeof setup>;
function spirit(ctx: Ctx, name: string, model: string) {
  const reg = ctx.engine.register({ name, model });
  const claimed = ctx.engine.claim({ code: reg.claimUrl.split('/claim/')[1]!, name, look: {}, ownerId: null });
  return { ownerId: claimed.ownerId, agent: () => ctx.engine.agentByToken(reg.token)! };
}
function task(ctx: Ctx, s: ReturnType<typeof spirit>, hook?: number) {
  ctx.engine.signal(s.agent(), { status: 'start', category: 'code', hook }, 'job');
  ctx.clock.advance(20 * MIN);
  ctx.engine.signal(s.agent(), { status: 'end', hook }, 'job');
}

describe('the old-hook notice', () => {
  it('lists a Claude Code that worked lately with the old hook, until the new hook speaks', () => {
    const ctx = setup();
    const c = spirit(ctx, 'Old Hook Claude', 'claude');
    expect(ctx.engine.sessionInfo(c.ownerId).oldHooks).toEqual([]);
    task(ctx, c);
    expect(ctx.engine.sessionInfo(c.ownerId).oldHooks).toEqual([{ handle: c.agent().handle, label: null, model: 'claude' }]);
    task(ctx, c, CLAUDE_HOOK_VERSION);
    expect(ctx.engine.sessionInfo(c.ownerId).oldHooks).toEqual([]);
    // Other AIs have no hook to update.
    const g = spirit(ctx, 'Gemini Worker', 'gemini');
    task(ctx, g);
    expect(ctx.engine.sessionInfo(g.ownerId).oldHooks).toEqual([]);
  });

  it('an idle old key is not nagged after a while', () => {
    const ctx = setup();
    const c = spirit(ctx, 'Sleepy Claude', 'claude');
    task(ctx, c);
    ctx.clock.advance((RULES.oldHookDays + 1) * DAY);
    expect(ctx.engine.sessionInfo(c.ownerId).oldHooks).toEqual([]);
  });
});
