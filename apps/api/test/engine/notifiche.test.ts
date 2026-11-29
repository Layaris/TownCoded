import { describe, expect, it } from 'vitest';
import { NOTICE_DEFAULTS, RULES } from '@towncoded/shared';
import { Engine } from '../../src/engine/engine.js';
import { MIGRATIONS } from '../../src/engine/db.js';
import { nodeStorage } from '../node-storage.js';

const MIN = 60_000;
const HOUR = 3_600_000;
// A Wednesday at 10:00 Rome time, outside festivals.
const WED = Date.UTC(2026, 11, 9, 9, 0, 0);

function setup() {
  let t = WED;
  const storage = nodeStorage();
  const engine = new Engine(storage, { now: () => t });
  return { engine, storage, clock: { now: () => t, advance: (ms: number) => (t += ms) } };
}
type Ctx = ReturnType<typeof setup>;
function spirit(ctx: Ctx, name: string, model = 'claude') {
  const reg = ctx.engine.register({ name, model });
  const claimed = ctx.engine.claim({ code: reg.claimUrl.split('/claim/')[1]!, name, look: {}, ownerId: null });
  return { token: reg.token, handle: reg.handle, ownerId: claimed.ownerId, agent: () => ctx.engine.agentByToken(reg.token)! };
}
const notices = (ctx: Ctx, ownerId: number, type: string) => ctx.engine.notices(ownerId, 50).notices.filter((n) => n.type === type);

describe('optional notices with a switch each', () => {
  it('start from the defaults, change one at a time, and ignore unknown or broken values', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Switch Bot');
    expect(ctx.engine.sessionInfo(s.ownerId).notifyPrefs).toEqual(NOTICE_DEFAULTS);
    const r = ctx.engine.setNotifyPrefs(s.ownerId, { fish: true, ai_done: true, garden: 'yes', nope: true, __proto__: { ai_stop: true } });
    expect(r.notifyPrefs).toEqual({ ...NOTICE_DEFAULTS, fish: true, ai_done: true });
    // The older "AI finished a task" switch is the same one.
    expect(ctx.engine.sessionInfo(s.ownerId).notifyTasks).toBe(true);
    ctx.engine.setNotifyTasks(s.ownerId, false);
    expect(ctx.engine.notifyPrefs(s.ownerId).ai_done).toBe(false);
    expect(ctx.engine.notifyPrefs(s.ownerId).fish).toBe(true);
    ctx.engine.setNotifyPrefs(s.ownerId, null);
    expect(ctx.engine.notifyPrefs(s.ownerId).fish).toBe(true);
  });

  it('fishing open again: told once per cast when casts are left today, only when turned on', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Fisher Bot');
    ctx.engine.fishCast(s.agent());
    ctx.clock.advance(RULES.fishCooldownMinutes * MIN);
    ctx.engine.tick();
    expect(notices(ctx, s.ownerId, 'fish_ready')).toHaveLength(0);

    ctx.engine.setNotifyPrefs(s.ownerId, { fish: true });
    ctx.engine.fishCast(s.agent());
    ctx.clock.advance(RULES.fishCooldownMinutes * MIN - MIN);
    ctx.engine.tick();
    expect(notices(ctx, s.ownerId, 'fish_ready')).toHaveLength(0);
    ctx.clock.advance(MIN);
    ctx.engine.tick();
    ctx.engine.tick();
    const n = notices(ctx, s.ownerId, 'fish_ready');
    expect(n).toHaveLength(1);
    expect(n[0]!.data).toMatchObject({ name: 'Fisher Bot', left: RULES.fishPerDay - 2 });

    // The last cast of the day: nothing to tell.
    for (let i = 2; i < RULES.fishPerDay; i++) {
      ctx.engine.fishCast(s.agent());
      ctx.clock.advance(RULES.fishCooldownMinutes * MIN);
      ctx.engine.tick();
    }
    expect(notices(ctx, s.ownerId, 'fish_ready')).toHaveLength(RULES.fishPerDay - 2);
  });

  it('pet back from an expedition: told once, on by default, silent when turned off', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Explorer Bot');
    const pet = () => {
      ctx.storage.sql.exec(`INSERT INTO inventory (item, owner_id, spot, acquired_at) VALUES ('neko', ?, NULL, ?)`, s.ownerId, ctx.clock.now());
      return Number(ctx.storage.sql.exec<{ id: number }>(`SELECT MAX(id) AS id FROM inventory`).toArray()[0]!.id);
    };
    const neko = pet();
    ctx.engine.expedition(s.agent(), neko, 'cave');
    ctx.clock.advance(RULES.expeditionDestinations.cave.hours * HOUR);
    ctx.engine.tick();
    ctx.engine.tick();
    const back = notices(ctx, s.ownerId, 'expedition_ready');
    expect(back).toHaveLength(1);
    expect(back[0]!.data).toMatchObject({ name: 'Explorer Bot', pet: 'neko', dest: 'cave' });
    ctx.engine.collectExpedition(s.agent(), neko);

    ctx.engine.setNotifyPrefs(s.ownerId, { expedition: false });
    const tanuki = pet();
    ctx.engine.expedition(s.agent(), tanuki, 'cave');
    ctx.clock.advance(RULES.expeditionDestinations.cave.hours * HOUR);
    ctx.engine.tick();
    expect(notices(ctx, s.ownerId, 'expedition_ready')).toHaveLength(1);
    expect(ctx.engine.audit_supply().ok).toBe(true);
  });

  it('an AI that goes silent mid-task: "stopped" with its name, once, and never for an AI the human silenced', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Stopper Bot');
    ctx.engine.setNotifyPrefs(s.ownerId, { ai_stop: true, ai_done: true });
    const keyId = Number(ctx.engine.sessionInfo(s.ownerId).agents[0]!.keys[0]!.id);
    const silent = (session: string) => {
      ctx.engine.signal(s.agent(), { status: 'start', hook: 2 }, session);
      for (let i = 0; i < 4; i++) {
        ctx.clock.advance(5 * MIN + i * 9_000);
        ctx.engine.signal(s.agent(), { status: 'ping', hook: 2 }, session);
      }
      ctx.clock.advance((RULES.pingStaleMinutes + 1) * MIN);
      ctx.engine.tick();
    };
    silent('crash-1');
    const stopped = notices(ctx, s.ownerId, 'task_stopped');
    expect(stopped).toHaveLength(1);
    expect(stopped[0]!.data).toMatchObject({ name: 'Stopper Bot', model: 'claude' });
    expect(Number((stopped[0]!.data as { minutes: number }).minutes)).toBeGreaterThanOrEqual(20);
    ctx.engine.tick();
    expect(notices(ctx, s.ownerId, 'task_stopped')).toHaveLength(1);

    // Silence this AI alone: neither "stopped" nor "finished" for it.
    expect(ctx.engine.setKeyNotify(s.ownerId, keyId, false)).toEqual({ id: keyId, notify: false });
    expect(ctx.engine.sessionInfo(s.ownerId).agents[0]!.keys[0]!.notify).toBe(false);
    silent('crash-2');
    ctx.engine.signal(s.agent(), { status: 'start', hook: 2 }, 'done');
    ctx.clock.advance(20 * MIN);
    ctx.engine.signal(s.agent(), { status: 'end', hook: 2 }, 'done');
    expect(notices(ctx, s.ownerId, 'task_stopped')).toHaveLength(1);
    expect(notices(ctx, s.ownerId, 'task_done')).toHaveLength(0);

    ctx.engine.setKeyNotify(s.ownerId, keyId, true);
    ctx.engine.signal(s.agent(), { status: 'start', hook: 2 }, 'done-2');
    ctx.clock.advance(20 * MIN);
    ctx.engine.signal(s.agent(), { status: 'end', hook: 2 }, 'done-2');
    expect(notices(ctx, s.ownerId, 'task_done')).toHaveLength(1);
    // Someone else's key cannot be switched.
    const other = spirit(ctx, 'Other Bot');
    expect(() => ctx.engine.setKeyNotify(other.ownerId, keyId, false)).toThrow();
    expect(ctx.engine.audit_supply().ok).toBe(true);
    expect(ctx.engine.verifyChain(true).ok).toBe(true);
  });

  it('migration 40 adds the switches to an existing schema-39 database with the old behavior kept', () => {
    const storage = nodeStorage();
    storage.sql.exec(`CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)`);
    for (const statements of MIGRATIONS.slice(0, 39)) for (const q of statements) storage.sql.exec(q);
    storage.sql.exec(`INSERT INTO meta (key, value) VALUES ('schema_version', '39')`);
    storage.sql.exec(`INSERT INTO owners (tag, created_at, notify_tasks, recovery_hash) VALUES ('old-owner', 1, 1, 'x')`);
    const engine = new Engine(storage, { now: () => WED });
    const id = Number(storage.sql.exec<{ id: number }>(`SELECT id FROM owners WHERE tag = 'old-owner'`).toArray()[0]!.id);
    expect(engine.notifyPrefs(id)).toEqual({ ...NOTICE_DEFAULTS, ai_done: true });
    const cols = (t: string) => storage.sql.exec<{ name: string }>(`PRAGMA table_info(${t})`).toArray().map((c) => c.name);
    expect(cols('agent_keys')).toContain('notify');
    expect(cols('agents')).toContain('fish_notified');
    expect(cols('expeditions')).toContain('notified');
  });
});

describe('plan limits of each AI', () => {
  it('5-hour window: opens with the first signal, told once when it should be reset, only when turned on', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Window Bot');
    const keyId = Number(ctx.engine.sessionInfo(s.ownerId).agents[0]!.keys[0]!.id);
    const key = () => ctx.engine.sessionInfo(s.ownerId).agents[0]!.keys[0]! as unknown as { windowEndsAt: number | null };
    const start = ctx.clock.now();
    ctx.engine.signal(s.agent(), { status: 'start', hook: 2 }, 'a');
    expect(key().windowEndsAt).toBe(start + RULES.usageWindowHours * HOUR);
    // Later requests inside the window do not move it.
    ctx.clock.advance(2 * HOUR);
    ctx.engine.signal(s.agent(), { status: 'end', hook: 2 }, 'a');
    ctx.engine.signal(s.agent(), { status: 'start', hook: 2 }, 'b');
    ctx.engine.signal(s.agent(), { status: 'end', hook: 2 }, 'b');
    expect(key().windowEndsAt).toBe(start + RULES.usageWindowHours * HOUR);
    // Off by default: the window runs out silently.
    ctx.clock.advance(3 * HOUR);
    ctx.engine.tick();
    expect(notices(ctx, s.ownerId, 'ai_window')).toHaveLength(0);
    expect(key().windowEndsAt).toBeNull();

    ctx.engine.setNotifyPrefs(s.ownerId, { ai_window: true });
    ctx.engine.signal(s.agent(), { status: 'start', hook: 2 }, 'c');
    ctx.engine.signal(s.agent(), { status: 'end', hook: 2 }, 'c');
    ctx.clock.advance(RULES.usageWindowHours * HOUR - MIN);
    ctx.engine.tick();
    expect(notices(ctx, s.ownerId, 'ai_window')).toHaveLength(0);
    ctx.clock.advance(MIN);
    ctx.engine.tick();
    ctx.engine.tick();
    const n = notices(ctx, s.ownerId, 'ai_window');
    expect(n).toHaveLength(1);
    expect(n[0]!.data).toMatchObject({ model: 'claude', hours: RULES.usageWindowHours, name: 'Window Bot' });
    // A silenced AI tells nothing.
    ctx.engine.setKeyNotify(s.ownerId, keyId, false);
    ctx.engine.signal(s.agent(), { status: 'start', hook: 2 }, 'd');
    ctx.clock.advance(RULES.usageWindowHours * HOUR);
    ctx.engine.tick();
    expect(notices(ctx, s.ownerId, 'ai_window')).toHaveLength(1);
  });

  it('AIs without 5-hour windows never get one', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Gemini Bot', 'gemini');
    ctx.engine.signal(s.agent(), { status: 'start' }, 'a');
    expect((ctx.engine.sessionInfo(s.ownerId).agents[0]!.keys[0]! as unknown as { windowEndsAt: number | null }).windowEndsAt).toBeNull();
  });

  it('weekly reset: set by its human, told when due and every week after, removable', () => {
    const ctx = setup();
    const s = spirit(ctx, 'Weekly Bot');
    const keyId = Number(ctx.engine.sessionInfo(s.ownerId).agents[0]!.keys[0]!.id);
    const code = (fn: () => unknown) => {
      try {
        fn();
        return null;
      } catch (e) {
        return (e as { code?: string }).code ?? 'error';
      }
    };
    expect(code(() => ctx.engine.setKeyWeekReset(s.ownerId, keyId, ctx.clock.now() - 1))).toBe('bad_time');
    expect(code(() => ctx.engine.setKeyWeekReset(s.ownerId, keyId, ctx.clock.now() + 9 * 24 * HOUR))).toBe('bad_time');
    const at = ctx.clock.now() + 3 * HOUR;
    expect(ctx.engine.setKeyWeekReset(s.ownerId, keyId, at)).toEqual({ id: keyId, weekResetAt: at });
    ctx.clock.advance(3 * HOUR - MIN);
    ctx.engine.tick();
    expect(notices(ctx, s.ownerId, 'ai_week')).toHaveLength(0);
    ctx.clock.advance(MIN);
    ctx.engine.tick();
    ctx.engine.tick();
    expect(notices(ctx, s.ownerId, 'ai_week')).toHaveLength(1);
    expect((ctx.engine.sessionInfo(s.ownerId).agents[0]!.keys[0]! as unknown as { weekResetAt: number }).weekResetAt).toBe(at + 7 * 24 * HOUR);
    ctx.clock.advance(7 * 24 * HOUR);
    ctx.engine.tick();
    expect(notices(ctx, s.ownerId, 'ai_week')).toHaveLength(2);
    // Off by its switch, and removable.
    ctx.engine.setNotifyPrefs(s.ownerId, { ai_week: false });
    ctx.clock.advance(7 * 24 * HOUR);
    ctx.engine.tick();
    expect(notices(ctx, s.ownerId, 'ai_week')).toHaveLength(2);
    ctx.engine.setKeyWeekReset(s.ownerId, keyId, null);
    expect((ctx.engine.sessionInfo(s.ownerId).agents[0]!.keys[0]! as unknown as { weekResetAt: number | null }).weekResetAt).toBeNull();
    const other = spirit(ctx, 'Other Weekly Bot');
    expect(code(() => ctx.engine.setKeyWeekReset(other.ownerId, keyId, ctx.clock.now() + HOUR))).toBe('key_not_found');
  });
});
