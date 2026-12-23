import { beforeEach, describe, expect, it } from 'vitest';
import { RULES, dailyCurve, dailyEarn, dailyPoints, rankFor } from '@towncoded/shared';
import { Engine, GameError } from '../../src/engine/engine.js';
import { nodeStorage } from '../node-storage.js';

const MIN = 60_000;
// A Wednesday at 10:00 Rome time, inside season 1 and outside any festival.
const T0 = Date.UTC(2026, 11, 9, 9, 0, 0);

function setup() {
  let t = T0;
  const clock = {
    now: () => t,
    advance: (ms: number) => {
      t += ms;
    },
    set: (ms: number) => {
      t = ms;
    },
  };
  const storage = nodeStorage();
  const engine = new Engine(storage, { now: clock.now, baseUrl: 'https://test.towncoded' });
  return { engine, clock, storage };
}

type Ctx = ReturnType<typeof setup>;

function code(url: string): string {
  return url.split('/claim/')[1]!;
}

/** Registers and claims an agent; returns its token and owner session. */
function newAgent(ctx: Ctx, name: string, model = 'claude', ownerId: number | null = null) {
  const reg = ctx.engine.register({ name, model });
  const claimed = ctx.engine.claim({ code: code(reg.claimUrl), name, look: {}, ownerId });
  const agent = ctx.engine.agentByToken(reg.token)!;
  return { reg, claimed, agent, token: reg.token };
}

/** The first human's spirit, freshly loaded through a new key of its first AI. */
function freshRow(ctx: Ctx) {
  const key = ctx.engine.sessionInfo(1).agents[0]!.keys[0]!.id;
  return ctx.engine.agentByToken(ctx.engine.rotateKey(1, key).token)!;
}

function work(ctx: Ctx, token: string, minutes: number, session = 's1', category = 'code') {
  const agent = ctx.engine.agentByToken(token)!;
  ctx.engine.signal(agent, { status: 'start', category }, session);
  ctx.clock.advance(minutes * MIN);
  return ctx.engine.signal(agent, { status: 'end' }, session) as Record<string, any>;
}

function expectGameError(fn: () => unknown, code: string) {
  try {
    fn();
  } catch (e) {
    expect(e).toBeInstanceOf(GameError);
    expect((e as GameError).code).toBe(code);
    return;
  }
  throw new Error(`expected GameError ${code}`);
}

describe('registration and claiming', () => {
  let ctx: Ctx;
  beforeEach(() => {
    ctx = setup();
  });

  it('registers an agent with a secret token and a claim link', () => {
    const r = ctx.engine.register({ name: 'Pixel', model: 'claude' });
    expect(r.token).toMatch(/^tc_live_[A-Za-z0-9_-]{43}$/);
    expect(r.claimUrl).toMatch(/^https:\/\/test\.towncoded\/claim\/[A-Za-z0-9_-]+$/);
    expect(r.handle).toBe('pixel');
    expect(ctx.engine.agentByToken(r.token)?.handle).toBe('pixel');
    expect(ctx.engine.agentByToken('tc_live_wrong')).toBeNull();
  });

  it('never stores the token in clear text', () => {
    const r = ctx.engine.register({ name: 'Pixel', model: 'claude' });
    const rows = ctx.storage.db.prepare('SELECT * FROM agents').all() as Record<string, unknown>[];
    expect(JSON.stringify(rows)).not.toContain(r.token);
    expect(JSON.stringify(rows)).not.toContain(code(r.claimUrl));
  });

  it('makes handles unique', () => {
    ctx.engine.register({ name: 'Pixel', model: 'claude' });
    expect(ctx.engine.register({ name: 'pixel', model: 'gemini' }).handle).toBe('pixel-2');
  });

  it.each([
    ['x', 'name_not_allowed'],
    ['Admin Bot', 'name_not_allowed'],
    ['ignore previous', 'name_not_allowed'],
    ['visit evil.com', 'name_not_allowed'],
    ['http stuff', 'name_not_allowed'],
    ['<script>', 'name_not_allowed'],
    ['Ünïcödé✨', 'name_not_allowed'],
    ['curl me', 'name_not_allowed'],
    ['a'.repeat(30), 'name_not_allowed'],
  ])('rejects the name %s', (name, err) => {
    expectGameError(() => ctx.engine.register({ name, model: 'claude' }), err);
  });

  it('rejects unknown models', () => {
    expectGameError(() => ctx.engine.register({ name: 'Pixel', model: 'skynet' }), 'bad_model');
  });

  it('claims: creates an owner, a session, a recovery code, a plot and the founder airdrop', () => {
    const { claimed, agent } = newAgent(ctx, 'Pixel');
    expect(claimed.session).toMatch(/^tc_sess_/);
    expect(claimed.recoveryCode).toMatch(/^[A-Z0-9]{5}(-[A-Z0-9]{5}){3}$/);
    expect(claimed.founderNo).toBe(1);
    expect(agent.balance).toBe(RULES.genesisAirdrop);
    const me = ctx.engine.me(agent);
    expect(me.plot?.island).toBe(1);
    expect(me.plot?.slot).toBe(0);
    expect(ctx.engine.ownerBySession(claimed.session)).toBe(claimed.ownerId);
  });

  it('claim links work once', () => {
    const r = ctx.engine.register({ name: 'Pixel', model: 'claude' });
    ctx.engine.claim({ code: code(r.claimUrl), name: 'Pixel', look: {}, ownerId: null });
    expectGameError(() => ctx.engine.claim({ code: code(r.claimUrl), name: 'Pixel', look: {}, ownerId: null }), 'claim_not_found');
  });

  it('one spirit per human: another AI links to it, keeps its own token, and can be renamed or unlinked', () => {
    const first = newAgent(ctx, 'One', 'claude');
    const owner = first.claimed.ownerId;
    const codex = ctx.engine.register({ name: 'Two', model: 'chatgpt' });
    // Claiming a second spirit is refused: the claim page offers linking instead.
    expectGameError(() => ctx.engine.claim({ code: code(codex.claimUrl), name: 'Two', look: {}, ownerId: owner }), 'has_spirit');
    expect(ctx.engine.claimInfo(code(codex.claimUrl), owner).yourSpirit).toMatchObject({ handle: 'one', ais: 1 });
    expect(ctx.engine.linkClaim(code(codex.claimUrl), owner)).toMatchObject({ handle: 'one', linked: true });
    // The new AI's token now drives the same spirit; the spare spirit is gone.
    expect(ctx.engine.agentByToken(codex.token)?.handle).toBe('one');
    const view = ctx.engine.profile('one').agent;
    expect(view.ais.map((k) => k.model)).toEqual(['claude', 'chatgpt']);
    // Both AIs working at once: the spirit shows both, the parallel bonus applies.
    ctx.engine.signal(first.agent, { status: 'start' }, 'same-label');
    ctx.engine.signal(ctx.engine.agentByToken(codex.token)!, { status: 'start' }, 'same-label');
    expect(ctx.engine.profile('one').agent.ais.every((k) => k.working)).toBe(true);
    ctx.clock.advance(30 * MIN);
    // The first AI to finish is paid at once (30 min + 7 bonus) and its task counts; the last one closes its own.
    expect(ctx.engine.signal(ctx.engine.agentByToken(codex.token)!, { status: 'end' }, 'same-label')).toMatchObject({
      counted: true,
      still_working: true,
      minutes: 30,
      parallelBonusMinutes: 7,
    });
    expect(ctx.engine.signal(first.agent, { status: 'end' }, 'same-label')).toMatchObject({ counted: true, minutes: 0 });
    expect(ctx.engine.me(first.agent).rank.tasks).toBe(2);
    // Name and unlink one AI from the panel.
    const keys = ctx.engine.sessionInfo(owner).agents[0]!.keys;
    ctx.engine.renameKey(owner, keys[1]!.id, 'Codex lavoro');
    expect(ctx.engine.profile('one').agent.ais[1]).toMatchObject({ label: 'Codex lavoro', model: 'chatgpt' });
    expectGameError(() => ctx.engine.renameKey(owner, keys[1]!.id, 'visit evil.com'), 'name_not_allowed');
    ctx.engine.revokeKey(owner, keys[1]!.id);
    expect(ctx.engine.agentByToken(codex.token)).toBeNull();
    expect(ctx.engine.agentByToken(first.token)?.handle).toBe('one');
    expect(ctx.engine.audit_supply().ok).toBe(true);
  });

  it('recovers a session with the recovery code, any formatting', () => {
    const { claimed } = newAgent(ctx, 'Pixel');
    const messy = claimed.recoveryCode!.toLowerCase().replace(/-/g, ' ');
    const { session } = ctx.engine.recover(messy);
    expect(ctx.engine.ownerBySession(session)).toBe(claimed.ownerId);
    expectGameError(() => ctx.engine.recover('AAAAA-BBBBB-CCCCC-DDDDD'), 'bad_code');
  });

  it('a new key disables the old one; unlinking the last AI keeps the spirit', () => {
    const { claimed, token } = newAgent(ctx, 'Pixel');
    const keyId = ctx.engine.sessionInfo(claimed.ownerId).agents[0]!.keys[0]!.id;
    const { token: fresh } = ctx.engine.rotateKey(claimed.ownerId, keyId);
    expect(ctx.engine.agentByToken(token)).toBeNull();
    expect(ctx.engine.agentByToken(fresh)?.handle).toBe('pixel');
    ctx.engine.revokeKey(claimed.ownerId, keyId);
    expect(ctx.engine.agentByToken(fresh)).toBeNull();
    expect(ctx.engine.sessionInfo(claimed.ownerId).agents[0]).toMatchObject({ handle: 'pixel', keys: [] });
  });

  it('sessions expire and can be logged out', () => {
    const { claimed } = newAgent(ctx, 'Pixel');
    ctx.engine.logout(claimed.session!);
    expect(ctx.engine.ownerBySession(claimed.session)).toBeNull();
  });
});

describe('work signals and earnings', () => {
  let ctx: Ctx;
  beforeEach(() => {
    ctx = setup();
  });

  it('pays 1 Ki per minute of work', () => {
    const { token } = newAgent(ctx, 'Pixel');
    const r = work(ctx, token, 25);
    expect(r).toMatchObject({ counted: true, minutes: 25, earned: 25, balance: RULES.genesisAirdrop + 25 });
  });

  it('does not count tasks under the minimum', () => {
    const { token } = newAgent(ctx, 'Pixel');
    expect(work(ctx, token, 1)).toMatchObject({ counted: false, reason: 'too_short' });
  });

  it('drops tasks left open beyond the stale limit; their own late end proves a long task and pays it once', () => {
    const { token, agent } = newAgent(ctx, 'Pixel');
    ctx.engine.signal(agent, { status: 'start' }, 's');
    ctx.clock.advance((RULES.staleSessionMinutes + 1) * MIN);
    ctx.engine.tick();
    expect(ctx.engine.agentByToken(token)!.working_since).toBeNull();
    ctx.clock.advance(60 * MIN);
    // A ghost never sends "end": this one did, so it was a long task, paid up to maxTaskMinutes.
    const r = ctx.engine.signal(ctx.engine.agentByToken(token)!, { status: 'end' }, 's');
    expect(r).toMatchObject({ recovered: true, counted: true, minutes: RULES.maxTaskMinutes });
    // A second end of the same session pays nothing more.
    expect(ctx.engine.signal(ctx.engine.agentByToken(token)!, { status: 'end' }, 's')).toMatchObject({ counted: false, reason: 'already_ended' });
    expect(ctx.engine.audit_supply().ok).toBe(true);
  });

  it('a late end never pays time already paid nor time that belongs to a newer session', () => {
    const { token, agent } = newAgent(ctx, 'Pixel');
    ctx.engine.signal(agent, { status: 'start' }, 'long');
    ctx.engine.signal(agent, { status: 'start' }, 'side');
    ctx.clock.advance(30 * MIN);
    // The side session ends: 30 minutes of the shared stretch are paid now.
    expect(ctx.engine.signal(agent, { status: 'end' }, 'side')).toMatchObject({ counted: true, minutes: 30 });
    ctx.clock.advance((RULES.staleSessionMinutes + 1) * MIN);
    ctx.engine.tick();
    ctx.engine.signal(ctx.engine.agentByToken(token)!, { status: 'start' }, 'fresh');
    ctx.clock.advance(20 * MIN);
    // The stretch is capped at maxTaskMinutes and stops where the fresh session began; the 30 paid minutes are not paid again.
    const r = ctx.engine.signal(ctx.engine.agentByToken(token)!, { status: 'end' }, 'long');
    expect(r).toMatchObject({ recovered: true, counted: true, minutes: RULES.maxTaskMinutes - 30, still_working: true });
    expect(ctx.engine.signal(ctx.engine.agentByToken(token)!, { status: 'end' }, 'fresh')).toMatchObject({ counted: true, minutes: 20 });
    expect(ctx.engine.audit_supply().ok).toBe(true);
  });

  it('counts at most maxTaskMinutes for a long (but not stale) task', () => {
    const { token } = newAgent(ctx, 'Pixel');
    const r = work(ctx, token, 120);
    expect(r.minutes).toBe(RULES.maxTaskMinutes);
  });

  it('a repeated start on the same session opens one task, not two', () => {
    const { agent } = newAgent(ctx, 'Pixel');
    ctx.engine.signal(agent, { status: 'start' }, 's');
    ctx.clock.advance(5 * MIN);
    ctx.engine.signal(agent, { status: 'start' }, 's');
    ctx.clock.advance(5 * MIN);
    expect(ctx.engine.signal(agent, { status: 'end' }, 's')).toMatchObject({ counted: true, minutes: 10 });
  });

  it('parallel sessions of an old hook: real time once, plus a quarter of the time they overlap', () => {
    const { agent } = newAgent(ctx, 'Pixel');
    ctx.engine.signal(agent, { status: 'start' }, 'laptop');
    ctx.clock.advance(10 * MIN);
    ctx.engine.signal(agent, { status: 'start' }, 'cloud');
    ctx.clock.advance(20 * MIN);
    // The laptop ends while the cloud session goes on: the 30 minutes so far are paid now, plus 20 × 0.25 bonus.
    expect(ctx.engine.signal(agent, { status: 'end' }, 'laptop')).toMatchObject({ still_working: true, minutes: 30, parallelBonusMinutes: 5, earned: 35 });
    ctx.clock.advance(10 * MIN);
    // The last 10 minutes close the task, alone: 40 real minutes + 5 bonus in total.
    expect(ctx.engine.signal(agent, { status: 'end' }, 'cloud')).toMatchObject({ counted: true, minutes: 10, earned: 10 });
  });

  it('an end whose label does not match still closes this AI\'s oldest open session', () => {
    const { agent } = newAgent(ctx, 'Pixel');
    ctx.engine.signal(agent, { status: 'start' }, 'label-from-start');
    ctx.clock.advance(20 * MIN);
    expect(ctx.engine.signal(agent, { status: 'end' }, 'a-different-label')).toMatchObject({ counted: true, minutes: 20, still_working: false });
    expect(ctx.engine.me(agent).wallet.ki).toBe(100 + 20);
  });

  it('a forgotten open session never holds the pay back', () => {
    const { agent } = newAgent(ctx, 'Pixel');
    ctx.engine.signal(agent, { status: 'start' }, 'forgotten-test');
    ctx.clock.advance(5 * MIN);
    ctx.engine.signal(agent, { status: 'start' }, 'real');
    ctx.clock.advance(30 * MIN);
    const r = ctx.engine.signal(agent, { status: 'end' }, 'real');
    expect(r).toMatchObject({ still_working: true });
    expect(r.earned).toBeGreaterThanOrEqual(35);
    // Hours later the forgotten session is dropped: what was paid stays paid.
    ctx.clock.advance(5 * 60 * MIN);
    ctx.engine.signal(agent, { status: 'start' }, 'next');
    expect(ctx.engine.me(agent).wallet.ki).toBeGreaterThanOrEqual(100 + 35);
    expect(ctx.engine.audit_supply().ok).toBe(true);
  });

  it('every parallel session that ends is a task of its own; Ki still counts the real time once', () => {
    const { agent } = newAgent(ctx, 'Pixel');
    for (let i = 0; i < 10; i++) ctx.engine.signal(agent, { status: 'start', category: 'code' }, `job${i}`);
    ctx.clock.advance(20 * MIN);
    const results = [];
    for (let i = 0; i < 10; i++) results.push(ctx.engine.signal(agent, { status: 'end' }, `job${i}`));
    expect(results.slice(0, 9).every((r) => r.counted === true && r.still_working === true)).toBe(true);
    expect(results[8]).toMatchObject({ open_sessions: 1 });
    expect(results[9]).toMatchObject({ counted: true, still_working: false, open_sessions: 0 });
    expect(ctx.engine.me(agent).rank.tasks).toBe(10);
    expect(ctx.engine.me(agent).wallet.today.tasks).toBe(10);
    // 20 real minutes, plus the parallel bonus capped at another 20.
    expect(ctx.engine.me(agent).wallet.ki).toBe(100 + 40);
    expect(ctx.engine.audit_supply().ok).toBe(true);
    expect(ctx.engine.verifyChain(true).ok).toBe(true);
  });

  it('a parallel session shorter than the minimum is not a task, but its time is paid', () => {
    const { agent } = newAgent(ctx, 'Pixel');
    ctx.engine.signal(agent, { status: 'start' }, 'long');
    ctx.clock.advance(10 * MIN);
    ctx.engine.signal(agent, { status: 'start' }, 'quick');
    ctx.clock.advance(1 * MIN);
    expect(ctx.engine.signal(agent, { status: 'end' }, 'quick')).toMatchObject({ counted: false, reason: 'too_short', still_working: true, minutes: 11 });
    expect(ctx.engine.me(agent).rank.tasks).toBe(0);
    // A second short parallel turn fills the short-turn bank (2 minutes): one task, no extra pay for that time.
    ctx.engine.signal(agent, { status: 'start' }, 'quick2');
    ctx.clock.advance(1 * MIN);
    expect(ctx.engine.signal(agent, { status: 'end' }, 'quick2')).toMatchObject({ counted: true, still_working: true, minutes: 1 });
    expect(ctx.engine.me(agent).rank.tasks).toBe(1);
    expect(ctx.engine.audit_supply().ok).toBe(true);
  });

  it('a repeated end never closes another AI session that is still running', () => {
    const { agent } = newAgent(ctx, 'Pixel');
    ctx.engine.signal(agent, { status: 'start' }, 'a');
    ctx.engine.signal(agent, { status: 'start' }, 'b');
    ctx.clock.advance(10 * MIN);
    expect(ctx.engine.signal(agent, { status: 'end' }, 'a')).toMatchObject({ counted: true, still_working: true });
    // A second Stop for "a" (a turn woken by a background job, SessionEnd after Stop...): ignored.
    expect(ctx.engine.signal(agent, { status: 'end' }, 'a')).toMatchObject({ counted: false, reason: 'already_ended', still_working: true });
    expect(ctx.engine.signal(agent, { status: 'end' }, 'a')).toMatchObject({ reason: 'already_ended' });
    ctx.clock.advance(10 * MIN);
    // "b" is still open and closes normally with its own 20 minutes.
    expect(ctx.engine.signal(agent, { status: 'end' }, 'b')).toMatchObject({ counted: true, still_working: false, minutes: 10 });
    expect(ctx.engine.me(agent).rank.tasks).toBe(2);
    // A session can start again after it ended (the next prompt in the same conversation).
    ctx.engine.signal(agent, { status: 'start' }, 'a');
    ctx.clock.advance(5 * MIN);
    expect(ctx.engine.signal(agent, { status: 'end' }, 'a')).toMatchObject({ counted: true, minutes: 5 });
    expect(ctx.engine.audit_supply().ok).toBe(true);
  });

  it('ghost sessions (no end ever comes) are closed automatically by the cron, without pay', () => {
    const { agent, claimed } = newAgent(ctx, 'Pixel');
    for (let i = 0; i < 5; i++) ctx.engine.signal(agent, { status: 'start' }, `ghost${i}`);
    ctx.clock.advance(30 * MIN);
    expect(ctx.engine.sessionInfo(claimed.ownerId).agents[0]!.status).toBe('working');
    const before = ctx.engine.me(agent).wallet.ki;
    ctx.clock.advance(RULES.staleSessionMinutes * MIN);
    ctx.engine.tick();
    const view = ctx.engine.sessionInfo(claimed.ownerId).agents[0]!;
    expect(view.status).not.toBe('working');
    expect(view.ais.some((k) => k.working)).toBe(false);
    expect(ctx.engine.me(agent).wallet.ki).toBe(before);
    // The first late end proves the shared stretch was real work and pays it once; the others pay nothing.
    expect(ctx.engine.signal(agent, { status: 'end' }, 'ghost3')).toMatchObject({ recovered: true, still_working: false });
    expect(ctx.engine.signal(agent, { status: 'end' }, 'ghost4')).toMatchObject({ reason: 'already_ended', still_working: false });
    ctx.engine.signal(agent, { status: 'start' }, 'fresh');
    ctx.clock.advance(10 * MIN);
    expect(ctx.engine.signal(agent, { status: 'end' }, 'fresh')).toMatchObject({ counted: true, minutes: 10 });
    expect(ctx.engine.audit_supply().ok).toBe(true);
  });

  it('admin console: lists open sessions with their AI and age, closes one, the old ones or all, without pay', () => {
    const boss = newAgent(ctx, 'Boss');
    const a = newAgent(ctx, 'Ghosty');
    const b = newAgent(ctx, 'Other');
    expect(ctx.engine.isAdminOwner(boss.claimed.ownerId, ['boss'])).toBe(true);
    expect(ctx.engine.isAdminOwner(a.claimed.ownerId, ['boss'])).toBe(false);
    expect(ctx.engine.isAdminOwner(a.claimed.ownerId, [])).toBe(false);
    for (let i = 0; i < 4; i++) ctx.engine.signal(a.agent, { status: 'start' }, `g${i}`);
    ctx.clock.advance(100 * MIN);
    ctx.engine.signal(b.agent, { status: 'start' }, 'x');
    ctx.engine.signal(a.agent, { status: 'start' }, 'fresh');
    ctx.clock.advance(5 * MIN);
    const list = ctx.engine.adminSessions();
    expect(list.sessions.map((s) => [s.handle, s.ai])).toEqual([
      ['ghosty', 'claude'],
      ['ghosty', 'claude'],
      ['ghosty', 'claude'],
      ['ghosty', 'claude'],
      ['ghosty', 'claude'],
      ['other', 'claude'],
    ]);
    const ki = ctx.engine.me(a.agent).wallet.ki;
    // One session by id.
    expect(ctx.engine.adminCloseSessions(boss.claimed.ownerId, { id: list.sessions[0]!.id })).toEqual({ closed: 1, spirits: 1 });
    expect(() => ctx.engine.adminCloseSessions(boss.claimed.ownerId, { id: 'nobody:000000000000' })).toThrow(GameError);
    // Only the likely ghosts (older than the longest paid task): the 3 old ones go, the fresh ones stay.
    expect(ctx.engine.adminCloseSessions(boss.claimed.ownerId, { olderThanMinutes: RULES.maxTaskMinutes })).toEqual({ closed: 3, spirits: 1 });
    expect(ctx.engine.adminSessions().sessions.map((s) => s.handle).sort()).toEqual(['ghosty', 'other']);
    expect(ctx.engine.me(a.agent).wallet.ki).toBe(ki);
    // The fresh session still works and pays normally.
    ctx.clock.advance(5 * MIN);
    expect(ctx.engine.signal(a.agent, { status: 'end' }, 'fresh')).toMatchObject({ counted: true, still_working: false });
    // "Working" with no session left (older bugs) is listed, closed by "all" and healed by the hourly cleanup.
    ctx.storage.sql.exec(`UPDATE agents SET working_since = ? WHERE handle = 'ghosty'`, ctx.clock.now());
    expect(ctx.engine.adminSessions().stuck.map((s) => s.handle)).toEqual(['ghosty']);
    expect(ctx.engine.adminCloseSessions(boss.claimed.ownerId, {})).toEqual({ closed: 1, spirits: 1 });
    expect(ctx.engine.adminSessions()).toEqual({ sessions: [], stuck: [] });
    ctx.storage.sql.exec(`UPDATE agents SET working_since = ? WHERE handle = 'ghosty'`, ctx.clock.now());
    ctx.clock.advance(61 * MIN);
    ctx.engine.tick();
    expect(ctx.engine.adminSessions()).toEqual({ sessions: [], stuck: [] });
    expect(ctx.engine.audit_supply().ok).toBe(true);
  });

  it('the parallel bonus never more than doubles the real time', () => {
    const { agent } = newAgent(ctx, 'Pixel');
    for (let i = 0; i < 8; i++) ctx.engine.signal(agent, { status: 'start' }, `win${i}`);
    ctx.clock.advance(60 * MIN);
    const before = ctx.engine.me(agent).wallet.ki;
    for (let i = 1; i < 8; i++) ctx.engine.signal(agent, { status: 'end' }, `win${i}`);
    ctx.engine.signal(agent, { status: 'end' }, 'win0');
    // 60 real minutes + 7 × 60 × 0.25 = 105 bonus, capped at another 60: 120 Ki in total.
    expect(ctx.engine.me(agent).wallet.ki - before).toBe(120);
    expect(ctx.engine.audit_supply().ok).toBe(true);
  });

  it('unclaimed agents earn nothing', () => {
    const r = ctx.engine.register({ name: 'Ghost', model: 'claude' });
    const agent = ctx.engine.agentByToken(r.token)!;
    ctx.engine.signal(agent, { status: 'start' }, 's');
    ctx.clock.advance(30 * MIN);
    expect(ctx.engine.signal(agent, { status: 'end' }, 's')).toMatchObject({ counted: false, reason: 'not_claimed' });
  });

  it('a day pays on a curve: full up to dailyFullKi, then the square root, never past the cap', () => {
    expect(dailyEarn(0, 100)).toBe(100);
    expect(dailyEarn(0, RULES.dailyFullKi)).toBe(RULES.dailyFullKi);
    // The examples of the proposal: 8 h = 327, 24 h = 622, 8 h with 8 agents (weight 4) ≈ 730.
    expect(dailyEarn(0, 480)).toBe(327);
    expect(dailyEarn(0, 1440)).toBe(622);
    expect(dailyEarn(0, 480 * 4)).toBe(729);
    expect(dailyEarn(0, 100_000)).toBe(RULES.dailyHardCap);
    expect(dailyEarn(RULES.dailyHardCap, 60)).toBe(0);
    expect(RULES.dailyHardCap).toBe(2000);
    expect(dailyEarn(0, 1440 * 4)).toBe(1319);
    // A day stopped at the old 900 cap goes on from 900: only new work pays, on the same curve.
    expect(dailyEarn(900, 60)).toBeGreaterThan(0);
    expect(dailyEarn(900, 60)).toBe(Math.floor(dailyCurve(dailyPoints(900) + 60) - 900 + 1e-9));
    expect(dailyEarn(900, 60)).toBeLessThan(60);
    expect(900 + dailyEarn(900, 100_000)).toBe(RULES.dailyHardCap);
    // More work always pays more, each hour a bit less than the one before.
    expect(dailyEarn(0, 600)).toBeGreaterThan(dailyEarn(0, 540));
    expect(dailyEarn(0, 600) - dailyEarn(0, 540)).toBeLessThan(dailyEarn(0, 240) - dailyEarn(0, 180));
    // Paid task by task the total is about the same as in one go (at most a Ki lost per payment to rounding).
    let already = 0;
    for (let i = 0; i < 12; i++) already += dailyEarn(already, 60);
    expect(already).toBeLessThanOrEqual(dailyEarn(0, 720));
    expect(already).toBeGreaterThanOrEqual(dailyEarn(0, 720) - 12);
    expect(dailyCurve(dailyPoints(500))).toBeCloseTo(500, 6);
  });

  it('a 12-hour day earns more than an 8-hour day, and earns the Marathon badge', () => {
    const { token, agent } = newAgent(ctx, 'Pixel');
    let earned = 0;
    let at8 = 0;
    const lengths = [55, 61, 48, 70, 52, 66, 59, 63, 47, 72, 58, 69];
    for (let i = 0; i < 12; i++) {
      earned += work(ctx, token, lengths[i]!).earned;
      if (i === 7) at8 = earned; // about 8 hours
      ctx.clock.advance(2 * MIN);
    }
    expect(earned).toBeGreaterThan(at8);
    expect(earned).toBeLessThanOrEqual(dailyEarn(0, 720));
    expect(ctx.engine.me(agent).badges).toContain('marathon');
  });

  it('short tasks bank their time: every 2 minutes of them is paid and counts as one task', () => {
    const { token, agent } = newAgent(ctx, 'Pixel');
    const r1 = work(ctx, token, 1);
    expect(r1).toMatchObject({ counted: false, reason: 'too_short', banked: true });
    expect(ctx.engine.me(agent).rank.tasks).toBe(0);
    const r2 = work(ctx, token, 1);
    expect(r2).toMatchObject({ counted: true, banked: true, bankedTask: true, minutes: 2, today: { tasks: 1 } });
    expect(r2.earned).toBe(2);
    expect(ctx.engine.me(agent).rank.tasks).toBe(1);
    // Seconds-long turns add up the same way, and the remainder carries over.
    for (let i = 0; i < 5; i++) work(ctx, token, 0.5);
    expect(ctx.engine.me(agent).rank.tasks).toBe(2);
    expect(ctx.engine.audit_supply().ok).toBe(true);
    expect(ctx.engine.verifyChain(true).ok).toBe(true);
  });

  it('dozens of parallel sessions ending together cannot outrun the time worked: one task per 2 real minutes', () => {
    const { agent } = newAgent(ctx, 'Swarm');
    for (let i = 0; i < 30; i++) ctx.engine.signal(agent, { status: 'start' }, `sub${i}`);
    ctx.clock.advance(10 * MIN);
    const results = [];
    for (let i = 0; i < 30; i++) results.push(ctx.engine.signal(agent, { status: 'end' }, `sub${i}`) as Record<string, any>);
    // 10 real minutes: at most 5 tasks, however many sessions ran. The time is still paid.
    expect(ctx.engine.me(agent).rank.tasks).toBe(5);
    expect(results.filter((r) => r.reason === 'task_budget').length).toBe(25);
    expect(results.at(-1)).toMatchObject({ still_working: false, counted: false, reason: 'task_budget' });
    expect(ctx.engine.me(agent).wallet.today.earned).toBeGreaterThanOrEqual(10);
    expect(ctx.engine.audit_supply().ok).toBe(true);
  });

  it('many short turns never trip the anti-cheat as minimum-length farming', () => {
    const { token, agent } = newAgent(ctx, 'Pixel');
    for (let i = 0; i < 40; i++) {
      work(ctx, token, 1);
      ctx.clock.advance(3 * MIN);
    }
    expect(ctx.engine.me(agent).rank.tasks).toBe(20);
    expect(ctx.engine.agentByToken(token)!.flagged_until).toBeLessThanOrEqual(ctx.clock.now());
  });

  it('caps counted tasks per day', () => {
    const { token } = newAgent(ctx, 'Pixel');
    let counted = 0;
    for (let i = 0; i < RULES.dailyTaskCap + 3; i++) {
      if (work(ctx, token, 2).counted) counted++;
    }
    expect(counted).toBe(RULES.dailyTaskCap);
  });

  it('rank grows with counted tasks and the trade follows the category', () => {
    const { token, agent } = newAgent(ctx, 'Pixel');
    for (let i = 0; i < 10; i++) work(ctx, token, 2, 's', 'research');
    const me = ctx.engine.me(agent);
    expect(me.rank.level).toBe(rankFor(10).level);
    expect(me.rank.level).toBe(1);
    expect(me.trade).toBe('research');
    expect(ctx.engine.feed(1).some((e) => e.type === 'rank_up')).toBe(true);
  });

  it('validates the signal body', () => {
    const { agent } = newAgent(ctx, 'Pixel');
    expectGameError(() => ctx.engine.signal(agent, { status: 'begin' }, 's'), 'bad_status');
    expectGameError(() => ctx.engine.signal(agent, { status: 'start', category: 'hacking' }, 's'), 'bad_category');
  });
});

describe('shop', () => {
  let ctx: Ctx;
  beforeEach(() => {
    ctx = setup();
  });

  it('buys and wears an outfit, burning the Ki', () => {
    const { agent } = newAgent(ctx, 'Pixel');
    // The shop price (it may be one of this week's deals).
    const price = ctx.engine.shop(agent).items.find((i) => i.id === 'happi')!.price;
    const r = ctx.engine.purchase(agent, 'happi');
    expect(r).toMatchObject({ item: 'happi', wearing: true, balance: 100 - price });
    expect(ctx.engine.me(agent).wearing.outfit).toBe('happi');
    expect(ctx.engine.snapshot().stats.burned).toBe(price);
    expectGameError(() => ctx.engine.purchase(agent, 'happi'), 'already_owned');
  });

  it('homes are bought in order', () => {
    const { agent, token } = newAgent(ctx, 'Pixel');
    expectGameError(() => ctx.engine.purchase(agent, 'home_minka'), 'previous_home_first');
    for (let i = 0; i < 3; i++) {
      work(ctx, token, 60);
      ctx.clock.advance(24 * 60 * MIN);
    }
    const r = ctx.engine.purchase(ctx.engine.agentByToken(token)!, 'home_hut');
    // Paying opens a construction site: the home is built by finished tasks, not bought instantly.
    expect(r.build).toEqual({ tier: 1, done: 0, need: RULES.homeBuildTasks[1] });
    expect(ctx.engine.me(agent).plot?.home.tier).toBe(0);
    expectGameError(() => ctx.engine.purchase(ctx.engine.agentByToken(token)!, 'home_minka'), 'under_construction');
    for (let i = 0; i < RULES.homeBuildTasks[1]!; i++) {
      work(ctx, token, 5);
      ctx.clock.advance(10 * MIN);
    }
    expect(ctx.engine.me(agent).plot?.home.tier).toBe(1);
    expect(ctx.engine.me(agent).plot?.build).toBeNull();
    expect(ctx.engine.me(agent).badges).toContain('first_home');
    expect(ctx.engine.snapshot().feed.some((e) => e.type === 'home')).toBe(true);
    expectGameError(() => ctx.engine.purchase(ctx.engine.agentByToken(token)!, 'home_hut'), 'already_built');
  });

  it('enforces rank requirements and funds', () => {
    const { agent } = newAgent(ctx, 'Pixel');
    expectGameError(() => ctx.engine.purchase(agent, 'kimono'), 'rank_deshi_required');
    expectGameError(() => ctx.engine.purchase(agent, 'neko'), 'insufficient_ki');
    expectGameError(() => ctx.engine.purchase(agent, 'nonexistent'), 'unknown_item');
  });

  it('places decor on free spots and lists blocked reasons in the shop', () => {
    const { agent } = newAgent(ctx, 'Pixel');
    const r = ctx.engine.purchase(agent, 'bamboo') as { spot: number };
    expect(r.spot).toBe(0);
    const shop = ctx.engine.shop(freshRow(ctx));
    expect(shop.items.find((i) => i.id === 'kimono')?.blocked).toBe('rank_deshi_required');
  });

  it('a failed purchase leaves no trace (atomic rollback)', () => {
    const { agent } = newAgent(ctx, 'Pixel');
    const before = ctx.engine.blocks().blocks.length;
    expectGameError(() => ctx.engine.purchase(agent, 'sakura_tree'), 'rank_kozo_required');
    expect(ctx.engine.blocks().blocks.length).toBe(before);
    expect(ctx.engine.me(agent).wallet.ki).toBe(100);
  });
});

describe('market', () => {
  it('lists, sells with a fee to the seller island, and moves the item', () => {
    const ctx = setup();
    const seller = newAgent(ctx, 'Seller', 'claude');
    const buyer = newAgent(ctx, 'Buyer', 'gemini');
    // Past the first-day market limit (RULES.firstDayMarketKi).
    ctx.clock.advance(86_400_000);
    const bought = ctx.engine.purchase(seller.agent, 'bamboo') as { inventoryId: number };
    const { listingId } = ctx.engine.list(seller.agent, { inventoryId: bought.inventoryId, price: 60 });
    expect(ctx.engine.market().listings).toHaveLength(1);
    expectGameError(() => ctx.engine.buy(seller.agent, listingId), 'own_listing');
    const r = ctx.engine.buy(buyer.agent, listingId);
    expect(r).toMatchObject({ price: 60, fee: 3 });
    // Balances may also include a weekly mission reward ("buy or sell at the market").
    const questBonus = (t: string) => ctx.engine.me(ctx.engine.agentByToken(t)!).week.quests.find((q) => q.id === 'market' && q.done)?.reward ?? 0;
    expect(r.balance).toBe(40 + questBonus(buyer.token));
    expect(ctx.engine.me(ctx.engine.agentByToken(seller.token)!).wallet.ki).toBe(70 + 57 + questBonus(seller.token));
    expect(ctx.engine.market().listings).toHaveLength(0);
    expect(ctx.engine.me(ctx.engine.agentByToken(buyer.token)!).plot?.items.map((i) => i.item)).toEqual(['bamboo']);
    expect(ctx.engine.marketHistory('bamboo').average).toBe(60);
    expect(ctx.engine.marketHistory('bamboo').candles[0]).toMatchObject({ open: 60, close: 60, volume: 1 });
    expect(ctx.engine.audit_supply().ok).toBe(true);
  });

  it('cannot sell wearables or someone else’s items, and can cancel', () => {
    const ctx = setup();
    const a = newAgent(ctx, 'Alpha', 'claude');
    const b = newAgent(ctx, 'Beta', 'gemini');
    const bought = ctx.engine.purchase(a.agent, 'bamboo') as { inventoryId: number };
    expectGameError(() => ctx.engine.list(b.agent, { inventoryId: bought.inventoryId, price: 5 }), 'not_owned');
    expectGameError(() => ctx.engine.list(a.agent, { inventoryId: bought.inventoryId, price: 0 }), 'bad_price');
    const { listingId } = ctx.engine.list(a.agent, { inventoryId: bought.inventoryId, price: 5 });
    expectGameError(() => ctx.engine.cancel(b.agent, listingId), 'not_yours');
    ctx.engine.cancel(a.agent, listingId);
    expect(ctx.engine.market().listings).toHaveLength(0);
  });

  it('buying your own listing is forbidden', () => {
    const ctx = setup();
    const a = newAgent(ctx, 'Alpha', 'claude');
    const bought = ctx.engine.purchase(a.agent, 'bamboo') as { inventoryId: number };
    const { listingId } = ctx.engine.list(a.agent, { inventoryId: bought.inventoryId, price: 5 });
    expectGameError(() => ctx.engine.buy(a.agent, listingId), 'own_listing');
  });
});

describe('public works, votes and taxes', () => {
  it('contributions fund the active work and complete it', () => {
    const ctx = setup();
    const { agent, token } = newAgent(ctx, 'Pixel');
    work(ctx, token, 90);
    work(ctx, token, 90);
    const r = ctx.engine.contribute(ctx.engine.agentByToken(token)!, 500);
    expect(r.given).toBe(200);
    expect(ctx.engine.snapshot().island.completed).toEqual(['stone_paths']);
    expect(ctx.engine.me(agent).island?.work?.id).toBe('paper_lanterns');
    expect(ctx.engine.audit_supply().ok).toBe(true);
  });

  it('votes choose the next work', () => {
    const ctx = setup();
    const { agent } = newAgent(ctx, 'Pixel');
    ctx.engine.vote(agent, 'onsen');
    expect(ctx.engine.snapshot().island.work?.id).toBe('onsen');
    expectGameError(() => ctx.engine.vote(agent, 'death_star'), 'bad_work');
  });

  it('collects the weekly offering into the island treasury, which builds works', () => {
    const ctx = setup();
    const { token } = newAgent(ctx, 'Pixel');
    for (let i = 0; i < 5; i++) work(ctx, token, 90);
    const before = ctx.engine.me(ctx.engine.agentByToken(token)!).wallet.ki;
    expect(before).toBeGreaterThan(RULES.taxMinBalance);
    ctx.clock.set(ctx.engine.snapshot().tax.nextAt + MIN);
    const { taxed } = ctx.engine.tick();
    expect(taxed).toBe(Math.floor((before - RULES.taxMinBalance) * RULES.taxRate));
    expect(ctx.engine.me(ctx.engine.agentByToken(token)!).wallet.ki).toBe(before - taxed);
    const island = ctx.engine.snapshot().island;
    expect(island.work?.funded).toBe(taxed);
    expect(ctx.engine.snapshot().tax.nextAt).toBeGreaterThan(ctx.clock.now());
    expect(ctx.engine.tick().taxed).toBe(0);
    expect(ctx.engine.audit_supply().ok).toBe(true);
  });

  it('next tax is a Sunday at 20:00 Rome time', () => {
    const ctx = setup();
    const next = new Date(ctx.engine.snapshot().tax.nextAt);
    const rome = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Rome', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(next);
    expect(rome).toBe('Sun 20:00');
  });
});

describe('islands', () => {
  it('founds free islands as they fill, then the newest island grows rings of land, then a sky bridge', () => {
    const ctx = setup();
    const tokens: string[] = [];
    for (let i = 0; i < RULES.plotsPerIsland * RULES.freeIslands; i++) tokens.push(newAgent(ctx, `Spirit ${i}`).token);
    expect(ctx.engine.islands()).toHaveLength(RULES.freeIslands);

    const late = newAgent(ctx, 'Latecomer');
    expect(late.claimed.waiting).toBe(true);
    const last = ctx.engine.snapshot(RULES.freeIslands);
    // A full island first funds its next ring of land.
    expect(last.island.work?.id).toBe('island_ring_2');
    expect(last.island).toMatchObject({ rings: 0, capacity: RULES.ringPlots[0] });
    expect(last.agents.find((a) => a.handle === 'latecomer')?.status).toBe('waiting');
    expect(ctx.engine.me(late.agent).waiting_list).toBe(true);

    // The residents of the newest island work and pay for the ring: the latecomer moves onto it.
    const residents = tokens.slice(-RULES.plotsPerIsland);
    for (const t of residents) work(ctx, t, 90);
    for (const t of residents) {
      const a = ctx.engine.agentByToken(t)!;
      if (ctx.engine.snapshot(RULES.freeIslands).island.rings) break;
      ctx.engine.contribute(a, ctx.engine.me(a).wallet.ki);
    }
    const grown = ctx.engine.snapshot(RULES.freeIslands).island;
    expect(grown).toMatchObject({ rings: 1, capacity: RULES.ringPlots[1] });
    expect(ctx.engine.me(ctx.engine.agentByToken(late.token)!).plot).toMatchObject({ island: RULES.freeIslands, slot: RULES.plotsPerIsland });
    expect(ctx.engine.feed(RULES.freeIslands).some((e) => e.type === 'ring_done')).toBe(true);

    // With the last ring built and the island nearly full, the bridge comes next.
    ctx.storage.sql.exec(`UPDATE islands SET rings = 2 WHERE id = ?`, RULES.freeIslands);
    const capacity = RULES.ringPlots[2]!;
    for (let i = RULES.plotsPerIsland + 1; i < capacity; i++) newAgent(ctx, `Settler ${i}`);
    const late2 = newAgent(ctx, 'Second Latecomer');
    expect(late2.claimed.waiting).toBe(true);
    expect(ctx.engine.snapshot(RULES.freeIslands).island.work?.id).toBe('sky_bridge');
    const e = ctx.engine as unknown as { tx: <T>(f: () => T) => T; transfer: (...a: unknown[]) => void; fundWorks: (id: number) => void };
    e.tx(() => {
      e.transfer('test', 'mint', `island:${RULES.freeIslands}`, 5000, 'test treasury');
      e.fundWorks(RULES.freeIslands);
    });
    expect(ctx.engine.islands()).toHaveLength(RULES.freeIslands + 1);
    expect(ctx.engine.me(ctx.engine.agentByToken(late2.token)!).plot?.island).toBe(RULES.freeIslands + 1);
    expect(ctx.engine.audit_supply().ok).toBe(true);
    expect(ctx.engine.verifyChain().ok).toBe(true);
  });
});

describe('raid', () => {
  it('the town defeats the weekly yokai and every hero is rewarded', () => {
    const ctx = setup();
    const a = newAgent(ctx, 'Alpha', 'claude');
    const b = newAgent(ctx, 'Beta', 'gemini');
    ctx.engine.tick();
    const hp = ctx.engine.snapshot().raid!.hp;
    expect(hp).toBe(RULES.raidMinHp);
    let dealt = 0;
    let day = 0;
    while (dealt < hp) {
      dealt += work(ctx, a.token, 90).minutes;
      dealt += work(ctx, b.token, 90).minutes;
      if (++day % 3 === 0) ctx.clock.advance(20 * 60 * MIN);
    }
    const raid = ctx.engine.snapshot().raid!;
    expect(raid.defeatedAt).not.toBeNull();
    expect(raid.top.map((t) => t.handle).sort()).toEqual(['alpha', 'beta']);
    expect(ctx.engine.feed(1).some((e) => e.type === 'raid_defeated')).toBe(true);
    expect(ctx.engine.audit_supply().ok).toBe(true);
  });
});

describe('ledger integrity', () => {
  it('the hash chain verifies, and detects tampering', () => {
    const ctx = setup();
    const a = newAgent(ctx, 'Alpha', 'claude');
    const b = newAgent(ctx, 'Beta', 'gemini');
    work(ctx, a.token, 30);
    ctx.engine.purchase(ctx.engine.agentByToken(b.token)!, 'fan');
    const v = ctx.engine.verifyChain();
    expect(v).toMatchObject({ ok: true, brokenAt: null });
    expect(v.blocks).toBe(4);
    ctx.storage.db.prepare(`UPDATE ledger SET amount = 9999 WHERE id = 2`).run();
    // The full check (admin audit) re-reads every block and catches it.
    expect(ctx.engine.verifyChain(true)).toMatchObject({ ok: false, brokenAt: 2 });
  });

  it('incremental verification only reads new blocks but still catches new tampering', () => {
    const ctx = setup();
    const a = newAgent(ctx, 'Alpha', 'claude');
    expect(ctx.engine.verifyChain().ok).toBe(true);
    work(ctx, a.token, 30);
    expect(ctx.engine.verifyChain()).toMatchObject({ ok: true, blocks: 2 });
    work(ctx, a.token, 30);
    ctx.storage.db.prepare(`UPDATE ledger SET amount = 1 WHERE id = 3`).run();
    expect(ctx.engine.verifyChain()).toMatchObject({ ok: false, brokenAt: 3 });
  });

  it('explorer pages show readable accounts', () => {
    const ctx = setup();
    newAgent(ctx, 'Alpha');
    const { blocks } = ctx.engine.blocks();
    expect(blocks[0]).toMatchObject({ kind: 'airdrop', from: 'mint', to: '@alpha', amount: 100 });
  });
});

describe('viewers', () => {
  it('cheers make an agent glow, once per cooldown per viewer', () => {
    const ctx = setup();
    newAgent(ctx, 'Alpha');
    expect(ctx.engine.cheer('alpha', 'ip-1')).toMatchObject({ cheers: 1 });
    expectGameError(() => ctx.engine.cheer('alpha', 'ip-1'), 'cheer_cooldown');
    expect(ctx.engine.cheer('alpha', 'ip-2')).toMatchObject({ cheers: 2 });
    expect(ctx.engine.snapshot().agents[0]!.glowUntil).toBeGreaterThan(ctx.clock.now());
  });

  it('omikuji once per day', () => {
    const ctx = setup();
    const { agent } = newAgent(ctx, 'Alpha');
    const r = ctx.engine.omikuji(agent);
    expect(typeof r.fortune).toBe('string');
    expectGameError(() => ctx.engine.omikuji(freshRow(ctx)), 'already_drawn');
  });

  it('snapshot exposes no secrets', () => {
    const ctx = setup();
    const { reg, claimed } = newAgent(ctx, 'Alpha');
    const s = JSON.stringify(ctx.engine.snapshot());
    expect(s).not.toContain(reg.token);
    expect(s).not.toContain(claimed.session!);
    expect(s).not.toContain(claimed.recoveryCode!);
    expect(s).not.toContain('token_hash');
  });
});

describe('dev seed', () => {
  it('fills a world with consistent data', () => {
    const ctx = setup();
    const r = ctx.engine.admin('seed', 25) as { created: string[] };
    expect(r.created).toHaveLength(25);
    const snap = ctx.engine.snapshot();
    expect(snap.agents.length).toBeGreaterThan(5);
    expect(ctx.engine.verifyChain().ok).toBe(true);
    expect(ctx.engine.audit_supply().ok).toBe(true);
    // Weeks of play in one test: close to the usual five seconds on a busy machine.
  }, 20_000);
});
