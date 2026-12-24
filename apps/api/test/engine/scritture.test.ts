import { describe, expect, it } from 'vitest';
import { RULES } from '@towncoded/shared';
import { MIGRATIONS } from '../../src/engine/db.js';
import { Engine, blockHash } from '../../src/engine/engine.js';
import { weekNumber } from '../../src/engine/util.js';
import { nodeStorage } from '../node-storage.js';

const NOW = Date.UTC(2026, 11, 23, 12, 0, 0), MIN = 60_000, DAY = 86_400_000;

/** Migration 81: what a finished task counts moved onto rows that it writes anyway (totals of the Ki, damage to the yokai, numbers of the clans). */
describe('fewer rows written by a finished task', () => {
  const town = () => {
    const storage = nodeStorage();
    let t = NOW;
    const engine = new Engine(storage, { now: () => t });
    const spirit = (name: string) => {
      const reg = engine.register({ name, model: 'claude' });
      engine.claim({ code: reg.claimUrl.split('/claim/')[1]!, name, look: {}, ownerId: null });
      return { handle: reg.handle, agent: () => engine.agentByToken(reg.token)! };
    };
    const signal = (who: ReturnType<typeof spirit>, status: string, key: string, more = {}) => engine.signal(who.agent(), { status, category: 'code', ...more }, key) as Record<string, any>;
    return { storage, engine, spirit, signal, pass: (minutes: number) => (t += minutes * MIN), now: () => t };
  };

  it('a town from before goes on from the same numbers', () => {
    const storage = nodeStorage(), { sql } = storage;
    sql.exec(`CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)`);
    for (const statements of MIGRATIONS.slice(0, 80)) for (const s of statements) sql.exec(s);
    let head = 'genesis';
    const blocks: [string, string, string, number][] = [['work', 'mint', 'agent:1', 900], ['work', 'mint', 'agent:2', 100], ['purchase', 'agent:1', 'burn', 300], ['contribute', 'agent:1', 'work:1:onsen', 50]];
    for (const [i, [kind, from, to, amount]] of blocks.entries()) {
      const hash = blockHash(head, i + 1, NOW - DAY, kind, from, to, amount, '');
      sql.exec(`INSERT INTO ledger VALUES (?, ?, ?, ?, ?, ?, '', ?, ?)`, i + 1, NOW - DAY, kind, from, to, amount, head, hash);
      head = hash;
    }
    for (const [key, value] of Object.entries({ schema_version: 80, genesis_hash: 'genesis', salt: 's', ledger_head: head, minted: 1000, burned: 300, built: 50, frozen: 0, next_tax_at: NOW + DAY, clan_growth_v1: 1 }))
      sql.exec(`INSERT INTO meta (key, value) VALUES (?, ?)`, key, String(value));
    sql.exec(`INSERT INTO islands (id, name, founded_at) VALUES (1, 'Uno', 0)`);
    for (const [id, ki] of [[1, 550], [2, 100]] as const) {
      sql.exec(`INSERT INTO owners (id, recovery_hash, created_at, tag) VALUES (?, ?, 0, ?)`, id, `r${id}`, `T${id}`);
      sql.exec(`INSERT INTO agents (id, handle, name, model, archetype, token_hash, token_hint, look, owner_id, balance, created_at, claimed_at, clan_id) VALUES (?, ?, ?, 'claude', 'maker', ?, '', '{}', ?, ?, 0, 1, 1)`, id, `s-${id}`, `S ${id}`, `t${id}`, id, ki);
      sql.exec(`INSERT INTO plots (island_id, slot, owner_id, taken_at) VALUES (1, ?, ?, 0)`, id, id);
    }
    const week = weekNumber(NOW, 'Europe/Rome');
    sql.exec(`INSERT INTO clans (id, tag, name, color, emblem, leader_agent, members, created_at, level, refunded, minutes_total) VALUES (1, 'UNO', 'Uno', '#3e63dd', 'fox', 1, 2, 0, 3, 1, 20000)`);
    sql.exec(`INSERT INTO clan_progress (clan_id, period, key, value, done) VALUES (1, ?, 'k:minutes', 120, 0), (1, ?, 'w_raid', 2000, 1)`, `w:${week}`, `w:${week}`);
    sql.exec(`INSERT INTO clan_help (clan_id, period, key, agent_id, value) VALUES (1, ?, 'w_raid', 1, 1500), (1, ?, 'w_raid', 2, 500), (1, 'm:2026-12', 'story', 2, 7)`, `w:${week}`, `w:${week}`);
    sql.exec(`INSERT INTO raids (id, yokai, hp, damage, starts_at, ends_at) VALUES (4, 'kappa', 9000, 40, 0, 1), (5, 'tengu', 9000, 300, ?, ?)`, NOW - DAY, NOW + DAY);
    sql.exec(`INSERT INTO raid_hits (raid_id, agent_id, damage) VALUES (4, 1, 40), (5, 1, 100), (5, 2, 200)`);

    const engine = new Engine(storage, { now: () => NOW });
    expect(engine.audit_supply()).toEqual({ ok: true, held: 650, expected: 650 });
    expect(engine.verifyChain(true)).toMatchObject({ ok: true, blocks: 4, head });
    expect(JSON.parse(sql.exec<{ book: string }>(`SELECT book FROM clans`).one().book)).toEqual({
      [`w:${week}`]: { 'k:minutes': { v: 120, d: 0, h: {} }, w_raid: { v: 2000, d: 1, h: { 1: 1500, 2: 500 } } },
      'm:2026-12': { story: { v: 0, d: 0, h: { 2: 7 } } },
    });
    expect(engine.clans().clans[0]).toMatchObject({ tag: 'UNO', minutes: 120 });
    expect((engine.snapshot(1) as any).raid).toMatchObject({ yokai: 'tengu', damage: 300, top: [{ handle: 's-2', damage: 200 }, { handle: 's-1', damage: 100 }] });
    // The tables from before are not touched: they hold what players did.
    expect(sql.exec(`SELECT COUNT(*) AS n FROM raid_hits`).one()).toEqual({ n: 3 });
  });

  it('blocks taken away or totals changed by hand are found', () => {
    const { storage, engine, spirit, signal, pass } = town();
    const a = spirit('Aki');
    for (let i = 0; i < 4; i++) {
      signal(a, 'start', `s${i}`);
      pass(10);
      signal(a, 'end', `s${i}`);
    }
    expect(engine.verifyChain()).toMatchObject({ ok: true });
    const last = Number(storage.sql.exec<{ n: number }>(`SELECT MAX(id) AS n FROM ledger`).one().n);
    storage.sql.exec(`UPDATE ledger SET minted = minted + 5 WHERE id = ?`, last);
    expect(engine.verifyChain(true)).toMatchObject({ ok: false, brokenAt: last });
    expect(engine.audit_supply().ok).toBe(false);
    storage.sql.exec(`UPDATE ledger SET minted = minted - 5 WHERE id = ?`, last);
    expect(engine.verifyChain(true).ok).toBe(true);
    storage.sql.exec(`DELETE FROM ledger WHERE id = ?`, last);
    expect(engine.verifyChain()).toMatchObject({ ok: false, brokenAt: last });
  });

  it('the yokai keeps the strongest ten and pays everybody who hit it', () => {
    const { storage, engine, spirit, signal, pass } = town();
    const all = Array.from({ length: 12 }, (_, i) => spirit(`Mori ${'abcdefghilmn'[i]}ko`));
    signal(all[0]!, 'start', 'x');
    pass(3);
    signal(all[0]!, 'end', 'x');
    storage.sql.exec(`UPDATE raids SET hp = 300`);
    all.forEach((s) => signal(s, 'start', 's'));
    for (const s of all) {
      pass(5);
      signal(s, 'end', 's');
    }
    const raid = (engine.snapshot(1) as any).raid;
    expect(raid.defeatedAt).toBeGreaterThan(0);
    expect(raid.top).toHaveLength(5);
    expect(raid.top.map((t: any) => t.damage)).toEqual([...raid.top.map((t: any) => t.damage)].sort((x, y) => y - x));
    const hit = storage.sql.exec<{ id: number }>(`SELECT id FROM agents WHERE raid_dmg > 0`).toArray().length;
    expect(storage.sql.exec(`SELECT COUNT(*) AS n FROM ledger WHERE kind = 'raid'`).one()).toEqual({ n: hit });
    expect(engine.audit_supply().ok).toBe(true);
  });

  it('a mission of the week already done writes no more', () => {
    const { storage, engine, spirit, signal, pass } = town();
    const a = spirit('Aki');
    const e = engine as unknown as { questBump(id: number, field: string, by: number): void };
    const week = weekNumber(NOW, 'Europe/Rome'), id = a.agent().id;
    storage.sql.exec(`INSERT INTO weekly (agent_id, week, raid, done) VALUES (?, ?, 500, '["raid"]')`, id, week);
    e.questBump(id, 'raid', 9);
    e.questBump(id, 'greet', 1);
    expect(storage.sql.exec(`SELECT raid, greet FROM weekly WHERE agent_id = ?`, id).one()).toEqual({ raid: 500, greet: 1 });
    signal(a, 'start', 's');
    pass(5);
    expect(signal(a, 'end', 's').counted).toBe(true);
  });

  it('a stretch proven alive by an AI that has already finished is still paid whole', () => {
    const { spirit, signal, pass } = town();
    const a = spirit('Aki');
    signal(a, 'start', 'long');
    signal(a, 'start', 'pinged');
    pass(5);
    signal(a, 'ping', 'pinged');
    expect(a.agent().stretch_pinged).toBe(0);
    signal(a, 'end', 'pinged');
    expect(a.agent().stretch_pinged).toBe(1);
    pass(RULES.maxTaskMinutes + 10);
    const end = signal(a, 'end', 'long');
    expect(end.counted).toBe(true);
    expect(end.minutes).toBe(RULES.maxTaskMinutes + 10);
    expect(a.agent().stretch_pinged).toBe(0);
  });
});
