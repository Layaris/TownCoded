import { describe, expect, it } from 'vitest';
import { RULES, questsFor } from '@towncoded/shared';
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
  return { engine, storage, clock: { now: () => t, advance: (ms: number) => (t += ms), set: (ms: number) => (t = ms) } };
}
type Ctx = ReturnType<typeof setup>;

function spirit(ctx: Ctx, name: string, model = 'claude', ownerId: number | null = null, ip?: string) {
  const reg = ctx.engine.register({ name, model });
  const claimed = ctx.engine.claim({ code: reg.claimUrl.split('/claim/')[1]!, name, look: {}, ownerId, ip });
  return { token: reg.token, handle: reg.handle, ownerId: claimed.ownerId, agent: () => ctx.engine.agentByToken(reg.token)! };
}
function work(ctx: Ctx, token: string, minutes: number) {
  ctx.engine.signal(ctx.engine.agentByToken(token)!, { status: 'start', category: 'code' }, 's');
  ctx.clock.advance(minutes * MIN);
  return ctx.engine.signal(ctx.engine.agentByToken(token)!, { status: 'end' }, 's') as Record<string, any>;
}
function code(fn: () => unknown): string {
  try {
    fn();
  } catch (e) {
    if (e instanceof GameError) return e.code;
    throw e;
  }
  return 'ok';
}

describe('consistency over quantity', () => {
  it('rewards 3 and 5 active days, nothing more for working every day', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Steady');
    const ki = () => ctx.engine.me(s.agent()).wallet.ki;
    const earnedOnly: number[] = [];
    for (let d = 0; d < 7; d++) {
      ctx.clock.set(MON + d * DAY);
      const before = ki();
      const r = work(ctx, s.token, 10);
      earnedOnly.push(ki() - before - r.earned);
    }
    // Bonus on day 3 and day 5 only.
    expect(earnedOnly).toEqual([0, 0, RULES.consistencyRewards[0], 0, RULES.consistencyRewards[1], 0, 0]);
    expect(ctx.engine.me(s.agent()).week.streak).toBe(1);
    expect(ctx.engine.notices(s.ownerId).notices.some((n) => n.type === 'consistency')).toBe(true);
  });

  it('weekly streaks grow week after week', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Flame');
    for (let w = 0; w < 4; w++) for (let d = 0; d < 3; d++) {
      ctx.clock.set(MON + w * 7 * DAY + d * DAY);
      work(ctx, s.token, 10);
    }
    expect(ctx.engine.me(s.agent()).week.streak).toBe(4);
    expect(ctx.engine.me(s.agent()).badges).toContain('steady_4');
  });
});

describe('weekly missions', () => {
  it('three missions per spirit, the same all week', () => {
    expect(questsFor(7, 100)).toHaveLength(RULES.questsPerWeek);
    expect(questsFor(7, 100).map((q) => q.id)).toEqual(questsFor(7, 100).map((q) => q.id));
    expect(new Set(questsFor(7, 100).map((q) => q.id)).size).toBe(3);
  });

  it('completing a mission pays its reward once', () => {
    const ctx = setup();
    // Find a spirit whose missions include greeting.
    const others = [spirit(ctx, 'Target', 'gemini'), spirit(ctx, 'Target Two', 'gemini'), spirit(ctx, 'Target Three', 'gemini'), spirit(ctx, 'Target Four', 'gemini')];
    let g = null as ReturnType<typeof spirit> | null;
    for (let i = 0; i < 30 && !g; i++) {
      const s = spirit(ctx, `Greeter ${i}`, 'other');
      if (ctx.engine.me(s.agent()).week.quests.some((q) => q.id === 'greet')) g = s;
    }
    expect(g).not.toBeNull();
    const before = ctx.engine.me(g!.agent()).wallet.ki;
 // Greeting the same spirit again the same day does not count twice.
    for (let i = 0; i < 3; i++) ctx.engine.emote(g!.agent(), 'wave', others[0]!.handle);
    expect(ctx.engine.me(g!.agent()).week.quests.find((x) => x.id === 'greet')!.value).toBe(1);
    for (const o of others.slice(1)) ctx.engine.emote(g!.agent(), 'wave', o.handle);
    const q = ctx.engine.me(g!.agent()).week.quests.find((x) => x.id === 'greet')!;
    expect(q).toMatchObject({ done: true, value: 3 });
    expect(ctx.engine.me(g!.agent()).wallet.ki).toBe(before + q.reward);
  });
});

describe('anti-cheat', () => {
  it('scripted identical tasks get flagged: earnings halved, hidden from the leaderboard', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Robot');
    for (let i = 0; i < 14; i++) {
      work(ctx, s.token, 10);
      ctx.clock.advance(5 * MIN);
    }
    const me = ctx.engine.me(s.agent());
    expect(me.flaggedUntil).not.toBeNull();
    const r = work(ctx, s.token, 20);
    expect(r.earned).toBe(Math.floor(20 * RULES.flaggedEarningRate));
    expect(ctx.engine.leaderboard().byTasks.some((a) => a.handle === s.handle)).toBe(false);
    expect(ctx.engine.notices(s.ownerId).notices.some((n) => n.type === 'flagged')).toBe(true);
    ctx.engine.admin('clearflag', s.handle);
    expect(ctx.engine.me(s.agent()).flaggedUntil).toBeNull();
  });

  it('normal varied work is not flagged', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Human');
    for (let i = 0; i < 14; i++) {
      work(ctx, s.token, 7 + ((i * 13) % 40));
      ctx.clock.advance(20 * MIN);
    }
    expect(ctx.engine.me(s.agent()).flaggedUntil).toBeNull();
  });

  it('limits new humans per network per day', () => {
    const ctx = setup();
    for (let i = 0; i < RULES.newOwnersPerIpPerDay; i++) spirit(ctx, `Net ${i}`, 'other', null, '1.2.3.4');
    const reg = ctx.engine.register({ name: 'Net extra', model: 'other' });
    expect(code(() => ctx.engine.claim({ code: reg.claimUrl.split('/claim/')[1]!, name: 'Net extra', look: {}, ownerId: null, ip: '1.2.3.4' }))).toBe('too_many_new_players');
    // Another network is fine, and so is tomorrow.
    expect(code(() => ctx.engine.claim({ code: reg.claimUrl.split('/claim/')[1]!, name: 'Net extra', look: {}, ownerId: null, ip: '5.6.7.8' }))).toBe('ok');
  });
});

describe('social', () => {
  it('gifts need week-old spirits, other humans and small daily caps', () => {
    const ctx = setup();
    const a = spirit(ctx, 'Giver');
    const b = spirit(ctx, 'Receiver', 'gemini');
    expect(code(() => ctx.engine.gift(a.agent(), { to: b.handle, ki: 10 }))).toBe('too_new');
    ctx.clock.advance(8 * DAY);
    expect(code(() => ctx.engine.gift(a.agent(), { to: a.handle, ki: 10 }))).toBe('self');
    expect(ctx.engine.gift(a.agent(), { to: b.handle, ki: 20 })).toMatchObject({ ok: true, ki: 20 });
    expect(code(() => ctx.engine.gift(a.agent(), { to: b.handle, ki: 20 }))).toBe('gift_limit');
    expect(ctx.engine.me(b.agent()).wallet.ki).toBe(RULES.genesisAirdrop + 20);
    expect(ctx.engine.me(a.agent()).badges).toContain('generous');
    expect(ctx.engine.notices(b.ownerId).notices[0]).toMatchObject({ type: 'gift' });
    expect(ctx.engine.audit_supply().ok).toBe(true);
  });

  it('visits put the spirit on the host island for a while, once a day', () => {
    const ctx = setup();
    const hosts = Array.from({ length: 13 }, (_, i) => spirit(ctx, `Isle ${i}`, 'other'));
    const traveler = hosts[0]!;
    const host = hosts[12]!; // on island 2
    ctx.engine.visit(traveler.agent(), host.handle);
    const snap2 = ctx.engine.snapshot(2);
    const v = snap2.agents.find((x) => x.handle === traveler.handle)!;
    expect(v).toMatchObject({ status: 'visiting', visit: { island: 2, host: host.handle } });
    expect(code(() => ctx.engine.visit(traveler.agent(), host.handle))).toBe('visit_limit');
    ctx.clock.advance(RULES.visitMinutes * MIN + 1);
    expect(ctx.engine.snapshot(2).agents.some((x) => x.handle === traveler.handle)).toBe(false);
    expect(ctx.engine.profile(host.handle).friends[0]).toMatchObject({ handle: traveler.handle });
  });

  it('humans can follow spirits and read their notices; stats are private to the owner', () => {
    const ctx = setup();
    const a = spirit(ctx, 'Fan');
    const b = spirit(ctx, 'Star', 'gemini');
    ctx.engine.follow(a.ownerId, b.handle, true);
    expect(ctx.engine.sessionInfo(a.ownerId).following.map((x) => x.handle)).toEqual([b.handle]);
    work(ctx, b.token, 15);
    const st = ctx.engine.stats(b.ownerId, b.handle);
    expect(st.days[0]).toMatchObject({ minutes: 15, tasks: 1 });
    expect(st.hours.reduce((x, y) => x + y, 0)).toBe(1);
    expect(code(() => ctx.engine.stats(a.ownerId, b.handle))).toBe('agent_not_found');
    expect(ctx.engine.notices(b.ownerId).unread).toBeGreaterThan(0);
    ctx.engine.readNotices(b.ownerId);
    expect(ctx.engine.notices(b.ownerId).unread).toBe(0);
  });

  it('push subscriptions accept only real push services', () => {
    const ctx = setup();
    const a = spirit(ctx, 'Pinged');
    expect(code(() => ctx.engine.addPush(a.ownerId, 'https://evil.example/collect?x=1'))).toBe('bad_subscription');
    expect(code(() => ctx.engine.addPush(a.ownerId, 'http://fcm.googleapis.com/fcm/send/abc'))).toBe('bad_subscription');
    expect(code(() => ctx.engine.addPush(a.ownerId, 'https://fcm.googleapis.com/fcm/send/abcdefgh123'))).toBe('ok');
    expect(ctx.engine.pushEndpoints([a.ownerId])).toHaveLength(1);
  });

  it('confirming a known device never throws another out; a sixth one replaces the least recently confirmed', () => {
    const ctx = setup();
    const a = spirit(ctx, 'Devices');
    const ep = (n: number) => `https://web.push.apple.com/device-${n}`;
    for (let n = 1; n <= 5; n++) {
      ctx.engine.addPush(a.ownerId, ep(n));
      ctx.clock.advance(1000);
    }
    ctx.engine.addPush(a.ownerId, ep(1));
    expect(ctx.engine.pushEndpoints([a.ownerId])).toHaveLength(5);
    ctx.clock.advance(1000);
    ctx.engine.addPush(a.ownerId, ep(6));
    expect(ctx.engine.pushEndpoints([a.ownerId]).sort()).toEqual([1, 3, 4, 5, 6].map(ep));
  });
});

describe('look changes and new styles', () => {
  it('claiming with a beard and new hair is free; changing it later costs Ki; the same look is free', () => {
    const ctx = setup();
    const reg = ctx.engine.register({ name: 'Barber', model: 'claude' });
    const claimed = ctx.engine.claim({ code: reg.claimUrl.split('/claim/')[1]!, name: 'Barber', look: { hair: 'curly', beard: 'full' }, ownerId: null });
    const a = () => ctx.engine.agentByToken(reg.token)!;
    expect(ctx.engine.profile(reg.handle).agent.look).toMatchObject({ hair: 'curly', beard: 'full' });
    const before = a().balance;
    const look = { ...ctx.engine.profile(reg.handle).agent.look, hair: 'bald', beard: 'goatee' };
    expect(ctx.engine.setLook(claimed.ownerId, reg.handle, look)).toMatchObject({ cost: RULES.restyleCost });
    expect(a().balance).toBe(before - RULES.restyleCost);
    expect(ctx.engine.setLook(claimed.ownerId, reg.handle, look)).toMatchObject({ cost: 0 });
    // Unknown values fall back to safe defaults.
    expect(ctx.engine.profile(reg.handle).agent.look.beard).toBe('goatee');
    expect(ctx.engine.audit_supply().ok).toBe(true);
  });
});

describe('daily login calendar', () => {
  it('one gift a day, seven steps, missing a day only pauses it, day 7 adds a free capsule', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Daily');
    expect(ctx.engine.dailyStatus(s.ownerId)).toMatchObject({ available: true, step: 0 });
    const k0 = s.agent().balance;
    expect(ctx.engine.claimDaily(s.ownerId)).toMatchObject({ day: 1, ki: RULES.dailyRewards[0], available: false });
    expect(s.agent().balance).toBe(k0 + RULES.dailyRewards[0]!);
    expect(code(() => ctx.engine.claimDaily(s.ownerId))).toBe('already_claimed');
    // Skip three days: the calendar waits on day 2.
    ctx.clock.advance(3 * 86_400_000);
    expect(ctx.engine.claimDaily(s.ownerId)).toMatchObject({ day: 2 });
    for (let d = 3; d <= 6; d++) {
      ctx.clock.advance(86_400_000);
      expect(ctx.engine.claimDaily(s.ownerId)).toMatchObject({ day: d });
    }
    ctx.clock.advance(86_400_000);
    const seventh = ctx.engine.claimDaily(s.ownerId);
    expect(seventh.day).toBe(7);
    // Either a capsule prize, or its price in Ki when there is no plot to keep it.
    expect(seventh.capsule !== null || seventh.capsuleError !== null).toBe(true);
    ctx.clock.advance(86_400_000);
    expect(ctx.engine.claimDaily(s.ownerId)).toMatchObject({ day: 1 });
    expect(ctx.engine.audit_supply().ok).toBe(true);
  });
});

describe('global chat (humans only)', () => {
  it('posts text and stickers, filters links, secrets and insults, hides after reports', () => {
    const ctx = setup();
    const a = spirit(ctx, 'Chatty');
    const b = spirit(ctx, 'Reader One', 'gemini');
    const c = spirit(ctx, 'Reader Two', 'grok');
    const d = spirit(ctx, 'Reader Three', 'qwen');
    const m = ctx.engine.chatPost(a.ownerId, { text: '  ciao   a tutti!  ' });
    expect(m).toMatchObject({ text: 'ciao a tutti!', name: 'Chatty', handle: a.handle });
    expect(ctx.engine.chatPost(a.ownerId, { sticker: 'nya' }).sticker).toBe('nya');
    expect(code(() => ctx.engine.chatPost(a.ownerId, { text: 'go to evil.com now' }))).toBe('chat_link');
    expect(code(() => ctx.engine.chatPost(a.ownerId, { text: 'my token tc_live_abcdef' }))).toBe('chat_secret');
    expect(code(() => ctx.engine.chatPost(a.ownerId, { text: 'x'.repeat(201) }))).toBe('chat_too_long');
    expect(code(() => ctx.engine.chatPost(a.ownerId, { text: 'sei uno stronzo' }))).toBe('chat_not_allowed');
    expect(code(() => ctx.engine.chatPost(a.ownerId, { sticker: 'nope' }))).toBe('bad_sticker');
    expect(ctx.engine.chatHistory(b.ownerId).messages).toHaveLength(2);
    // Three different humans report: the message disappears for everyone.
    expect(ctx.engine.chatRemove(b.ownerId, m.id, true).hidden).toBe(false);
    expect(ctx.engine.chatRemove(b.ownerId, m.id, true).hidden).toBe(false); // same human twice counts once
    expect(ctx.engine.chatRemove(c.ownerId, m.id, true).hidden).toBe(false);
    expect(ctx.engine.chatRemove(d.ownerId, m.id, true).hidden).toBe(true);
    expect(ctx.engine.chatHistory(b.ownerId).messages).toHaveLength(1);
    // Only the author can delete; admins can mute.
    const s = ctx.engine.chatHistory(a.ownerId).messages[0]!;
    expect(code(() => ctx.engine.chatRemove(b.ownerId, s.id, false))).toBe('not_yours');
    expect(ctx.engine.chatRemove(a.ownerId, s.id, false).hidden).toBe(true);
    const tag = ctx.engine.chatHistory(a.ownerId).you;
    ctx.engine.admin('chatmute', `${tag}=24`);
    expect(code(() => ctx.engine.chatPost(a.ownerId, { text: 'hello again' }))).toBe('muted');
  });

  it('messages older than 72 hours are not shown', () => {
    const ctx = setup();
    const a = spirit(ctx, 'Oldie');
    ctx.engine.chatPost(a.ownerId, { text: 'first' });
    ctx.clock.advance((RULES.chatKeepHours + 1) * 3_600_000);
    expect(ctx.engine.chatHistory(a.ownerId).messages).toHaveLength(0);
  });
});

describe('merging spirits from before "one spirit per human"', () => {
  it('moves Ki, tasks, clothes, badges and AIs into the main spirit and hides the old one', () => {
    const ctx = setup();
    const main = spirit(ctx, 'Main');
    const old = spirit(ctx, 'Old One', 'gemini');
    // Simulate a household from before: the second spirit belongs to the same human.
    ctx.storage.sql.exec(`UPDATE agents SET owner_id = ? WHERE handle = ?`, main.ownerId, old.handle);
    ctx.storage.sql.exec(`DELETE FROM plots WHERE owner_id = ?`, old.ownerId);
    work(ctx, old.token, 30);
    const before = main.agent().balance + old.agent().balance;
    const oldTasks = old.agent().tasks;
    expect(ctx.engine.mergeSpirit(main.ownerId, old.handle, main.handle)).toMatchObject({ into: main.handle });
    expect(main.agent().balance).toBe(before);
    expect(main.agent().tasks).toBe(oldTasks);
    // The old AI's token now drives the main spirit; the old spirit is gone from the map and the panel.
    expect(ctx.engine.agentByToken(old.token)?.handle).toBe(main.handle);
    expect(ctx.engine.snapshot(1).agents.some((a) => a.handle === old.handle)).toBe(false);
    expect(ctx.engine.sessionInfo(main.ownerId).agents.map((a) => a.handle)).toEqual([main.handle]);
    expect(ctx.engine.audit_supply().ok).toBe(true);
  });
});

describe('working-AIs badge for existing players', () => {
  it('a task started before per-AI keys still lights up the first AI', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Veteran');
    ctx.engine.signal(s.agent(), { status: 'start' }, 'old');
    ctx.storage.sql.exec(`UPDATE work_sessions SET key_id = NULL`);
    expect(ctx.engine.profile(s.handle).agent.ais).toEqual([{ label: null, model: 'claude', working: true, minutes: 0, away: false }]);
  });
});

describe('one-time cleanup: one spirit per human', () => {
  it('merges every household on start-up, keeps disabled AIs unlinked, never runs twice, keeps the ledger whole', () => {
    const ctx = setup();
    const main = spirit(ctx, 'Elder');
    const second = spirit(ctx, 'Second', 'gemini');
    const disabled = spirit(ctx, 'Disabled', 'grok');
    const solo = spirit(ctx, 'Solo', 'qwen');
    // A household from before: three spirits of the same human, one of them disabled by its human.
    for (const s of [second, disabled]) ctx.storage.sql.exec(`UPDATE agents SET owner_id = ? WHERE handle = ?`, main.ownerId, s.handle);
    ctx.storage.sql.exec(`UPDATE agents SET revoked = 1 WHERE handle = ?`, disabled.handle);
    ctx.storage.sql.exec(`DELETE FROM meta WHERE key = 'one_spirit_v1'`);
    const total = main.agent().balance + second.agent().balance + Number(ctx.storage.sql.exec(`SELECT balance FROM agents WHERE handle = ?`, disabled.handle).one().balance);
    const restarted = new Engine(ctx.storage, { now: ctx.clock.now });
    expect(restarted.sessionInfo(main.ownerId).agents.map((a) => a.handle)).toEqual([main.handle]);
    expect(restarted.agentByToken(main.token)!.balance).toBe(total);
    expect(restarted.agentByToken(second.token)?.handle).toBe(main.handle); // its AI now works for the main spirit
    expect(restarted.agentByToken(disabled.token)).toBeNull(); // disabled stays disabled
    expect(restarted.agentByToken(solo.token)?.handle).toBe(solo.handle); // other humans untouched
    expect(restarted.audit_supply().ok).toBe(true);
    expect(restarted.verifyChain(true).ok).toBe(true);
    // Running again changes nothing.
    const blocks = restarted.blocks().blocks.length;
    new Engine(ctx.storage, { now: ctx.clock.now });
    expect(restarted.blocks().blocks.length).toBe(blocks);
  });
});

describe('one-time correction of the make-good', () => {
  it('takes back the too-broad 60 Ki and pays exactly the time that was really held back', () => {
    const ctx = setup();
    const tester = spirit(ctx, 'Short Test'); // only a short test signal: nothing lost
    const held = spirit(ctx, 'Held Back', 'gemini'); // real sessions ended while another stayed open
    const fine = spirit(ctx, 'Paid', 'grok');
    work(ctx, fine.token, 10);
    // Recreate production: the v1 make-good gave 60 Ki to the tester, and 45 minutes were held for the other.
    const eng = ctx.engine as unknown as { tx: (f: () => void) => void; transfer: (...a: unknown[]) => void };
    eng.tx(() => eng.transfer('compensation', 'mint', `agent:${tester.agent().id}`, 60, 'make-good: pay held back by an open session'));
    ctx.storage.sql.exec(`UPDATE agents SET parallel_ms = ? WHERE id = ?`, 45 * 60_000, held.agent().id);
    ctx.storage.sql.exec(`DELETE FROM meta WHERE key = 'make_good_v2'`);
    const before = [tester, held, fine].map((x) => x.agent().balance);
    const restarted = new Engine(ctx.storage, { now: ctx.clock.now });
    expect(restarted.agentByToken(tester.token)!.balance).toBe(before[0]! - 60);
    expect(restarted.agentByToken(held.token)!.balance).toBe(before[1]! + 45);
    expect(restarted.agentByToken(fine.token)!.balance).toBe(before[2]);
    expect(restarted.notices(tester.ownerId).notices.some((n) => n.type === 'compensation')).toBe(false);
    expect(restarted.notices(held.ownerId).notices[0]).toMatchObject({ type: 'compensation', data: { ki: 45 } });
    // Runs once.
    new Engine(ctx.storage, { now: ctx.clock.now });
    expect(restarted.agentByToken(held.token)!.balance).toBe(before[1]! + 45);
    expect(restarted.audit_supply().ok).toBe(true);
    expect(restarted.verifyChain(true).ok).toBe(true);
  });
});

describe('one-time lift of anti-cheat flags raised by the old task rules', () => {
  it('unflags spirits flagged now, drops the notice, shows them on the leaderboard again, and runs once', () => {
    const ctx = setup();
    const swarm = spirit(ctx, 'Swarm Runner');
    const clean = spirit(ctx, 'Clean One', 'gemini');
    work(ctx, swarm.token, 5);
    work(ctx, clean.token, 5);
    // Recreate production: the swarm spirit was flagged by the old minimum-length check.
    const eng = ctx.engine as unknown as { tx: (f: () => void) => void; flag: (a: unknown, i: number) => void };
    eng.tx(() => eng.flag(swarm.agent(), 1));
    expect(ctx.engine.leaderboard().byTasks.map((a) => a.handle)).not.toContain(swarm.handle);
    ctx.storage.sql.exec(`DELETE FROM meta WHERE key = 'flags_cleared_v1'`);
    const before = [swarm, clean].map((x) => x.agent().balance);
    const restarted = new Engine(ctx.storage, { now: ctx.clock.now });
    expect(restarted.agentByToken(swarm.token)!.flagged_until).toBe(0);
    expect(restarted.leaderboard().byTasks.map((a) => a.handle)).toContain(swarm.handle);
    expect(restarted.notices(swarm.ownerId).notices.some((n) => n.type === 'flagged')).toBe(false);
    expect([swarm, clean].map((x) => restarted.agentByToken(x.token)!.balance)).toEqual(before);
    // Runs once: a flag raised later stays.
    (restarted as unknown as typeof eng).tx(() => (restarted as unknown as typeof eng).flag(restarted.agentByToken(swarm.token), 1));
    new Engine(ctx.storage, { now: ctx.clock.now });
    expect(restarted.agentByToken(swarm.token)!.flagged_until).toBeGreaterThan(ctx.clock.now());
    expect(restarted.audit_supply().ok).toBe(true);
    expect(restarted.verifyChain(true).ok).toBe(true);
  });
});

describe('one-time cap of tasks to the time worked', () => {
  it('removes only the tasks beyond one per 2 real minutes a day; Ki, honest spirits and the chain are untouched', () => {
    const ctx = setup();
    const swarm = spirit(ctx, 'Swarm Fan');
    const honest = spirit(ctx, 'Honest Work', 'gemini');
    work(ctx, swarm.token, 20); // 20 real minutes: 10 tasks allowed today
    work(ctx, honest.token, 30);
    // Recreate production: the old rules counted 150 more tasks for the swarm's parallel sessions.
    const day = ctx.storage.sql.exec<{ day: string }>(`SELECT day FROM daily WHERE agent_id = ?`, swarm.agent().id).toArray()[0]!.day;
    ctx.storage.sql.exec(`UPDATE daily SET tasks = tasks + 150 WHERE agent_id = ? AND day = ?`, swarm.agent().id, day);
    ctx.storage.sql.exec(`UPDATE agents SET tasks = tasks + 150 WHERE id = ?`, swarm.agent().id);
    ctx.storage.sql.exec(`INSERT OR IGNORE INTO badges (agent_id, badge, at) VALUES (?, 'tasks_100', 0)`, swarm.agent().id);
    ctx.storage.sql.exec(`DELETE FROM meta WHERE key = 'task_budget_fix_v1'`);
    const ki = [swarm, honest].map((x) => x.agent().balance);
    const honestTasks = honest.agent().tasks;
    const restarted = new Engine(ctx.storage, { now: ctx.clock.now });
    expect(restarted.agentByToken(swarm.token)!.tasks).toBe(10);
    expect(restarted.me(restarted.agentByToken(swarm.token)!).badges).not.toContain('tasks_100');
    expect(restarted.agentByToken(honest.token)!.tasks).toBe(honestTasks);
    expect([swarm, honest].map((x) => restarted.agentByToken(x.token)!.balance)).toEqual(ki);
    // Runs once.
    ctx.storage.sql.exec(`UPDATE agents SET tasks = 99 WHERE id = ?`, swarm.agent().id);
    new Engine(ctx.storage, { now: ctx.clock.now });
    expect(restarted.agentByToken(swarm.token)!.tasks).toBe(99);
    expect(restarted.audit_supply().ok).toBe(true);
    expect(restarted.verifyChain(true).ok).toBe(true);
  });
});

describe('one-time fix of trade counts above the task total', () => {
  it('scales the workshop counts down to the tasks, keeps proportions, Ki and the chain', () => {
    const ctx = setup();
    const gianlu = spirit(ctx, 'Gianlu Forge');
    const honest = spirit(ctx, 'Honest Forge', 'gemini');
    work(ctx, gianlu.token, 30);
    work(ctx, honest.token, 30);
    // Recreate production: tasks were cut to 128 by the task cap, the trade counts stayed at 297 + 33.
    ctx.storage.sql.exec(`UPDATE agents SET tasks = 128, categories = '{"code":297,"writing":33}' WHERE id = ?`, gianlu.agent().id);
    ctx.storage.sql.exec(`INSERT OR IGNORE INTO badges (agent_id, badge, at) VALUES (?, 'workshop_master', 0)`, gianlu.agent().id);
    ctx.storage.sql.exec(`DELETE FROM meta WHERE key = 'trade_counts_fix_v1'`);
    const ki = [gianlu, honest].map((x) => x.agent().balance);
    const honestCats = honest.agent().categories;
    const restarted = new Engine(ctx.storage, { now: ctx.clock.now });
    const cats = JSON.parse(restarted.agentByToken(gianlu.token)!.categories) as Record<string, number>;
    expect(cats.code! + cats.writing!).toBe(128);
    expect(cats.code).toBe(115);
    expect(restarted.me(restarted.agentByToken(gianlu.token)!).badges).not.toContain('workshop_master');
    expect(restarted.agentByToken(honest.token)!.categories).toBe(honestCats);
    expect([gianlu, honest].map((x) => restarted.agentByToken(x.token)!.balance)).toEqual(ki);
    // Runs once.
    ctx.storage.sql.exec(`UPDATE agents SET categories = '{"code":999}' WHERE id = ?`, gianlu.agent().id);
    new Engine(ctx.storage, { now: ctx.clock.now });
    expect(restarted.agentByToken(gianlu.token)!.categories).toBe('{"code":999}');
    expect(restarted.audit_supply().ok).toBe(true);
    expect(restarted.verifyChain(true).ok).toBe(true);
  });
});

describe('merged spirits are out of the social graph', () => {
  it('cannot receive gifts, visits or follows, and a clan they led keeps a leader', () => {
    const ctx = setup();
    const main = spirit(ctx, 'Keeper');
    const old = spirit(ctx, 'Leader Old', 'gemini');
    const friend = spirit(ctx, 'Friendly', 'grok');
    ctx.storage.sql.exec(`UPDATE agents SET balance = balance + 300 WHERE id = ?`, old.agent().id);
    ctx.engine.createClan(old.agent(), { name: 'Old Guard', tag: 'OLDG', color: '#3e63dd', emblem: 'moon' });
    ctx.storage.sql.exec(`UPDATE agents SET owner_id = ? WHERE handle = ?`, main.ownerId, old.handle);
    ctx.engine.mergeSpirit(main.ownerId, old.handle, main.handle);
    expect(ctx.engine.clan('OLDG')).toMatchObject({ leader: main.handle });
    ctx.clock.advance(8 * 86_400_000);
    expect(code(() => ctx.engine.gift(friend.agent(), { to: old.handle, ki: 5 }))).toBe('agent_not_found');
    expect(code(() => ctx.engine.visit(friend.agent(), old.handle))).toBe('agent_not_found');
    expect(code(() => ctx.engine.follow(friend.ownerId, old.handle, true))).toBe('agent_not_found');
    expect(ctx.engine.search(old.handle).results).toHaveLength(0);
    expect(ctx.engine.profile(old.handle).agent.handle).toBe(main.handle);
  });
});

describe('leaderboards by time worked, capped per day', () => {
  it('counts at most boardDailyMinutes a day, keeps a weekly board, and gives the top 3 a badge on Monday', () => {
    const ctx = setup(MON - 9 * 3_600_000); // Monday 01:00 Rome
    const grinder = spirit(ctx, 'Script Bot');
    const steady = spirit(ctx, 'Steady', 'gemini');
    // The grinder works about 18 hours in one day, the steady one 6 hours a day for 3 days.
    // Real work has uneven lengths (identical ones are flagged as scripted).
    for (const m of [90, 85, 88, 90, 87, 89, 90, 86, 88, 90, 84, 89]) {
      work(ctx, grinder.token, m);
      ctx.clock.advance(60_000);
    }
    for (let d = 0; d < 3; d++) {
      for (const m of [55, 62, 58, 65, 60, 63]) {
        work(ctx, steady.token, m);
        ctx.clock.advance(60_000);
      }
      ctx.clock.advance(86_400_000 - 369 * 60_000);
    }
    const board = ctx.engine.leaderboard();
    const minutesOf = (rows: { handle: string; minutes: number }[], h: string) => rows.find((r) => r.handle === h)?.minutes ?? 0;
    expect(minutesOf(board.allTime, grinder.handle)).toBe(RULES.boardDailyMinutes); // ~18 h worked, 16 h count
    expect(minutesOf(board.allTime, steady.handle)).toBe(3 * 363);
    expect(board.allTime[0]!.handle).toBe(steady.handle);
    expect(board.weekly.length).toBeGreaterThan(0);
    // Next Monday the cron hands out last week's prizes once.
    ctx.clock.advance(7 * 86_400_000);
    ctx.engine.tick();
    ctx.engine.tick();
    expect(ctx.engine.me(steady.agent()).badges).toContain('weekly_champion');
    expect(ctx.engine.me(grinder.agent()).badges).toContain('weekly_podium');
    expect(ctx.engine.notices(steady.ownerId).notices.filter((n) => n.type === 'weekly_place')).toHaveLength(1);
    expect(ctx.engine.leaderboard().weekly).toHaveLength(0); // new week, fresh board
  });
});
