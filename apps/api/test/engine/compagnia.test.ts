import { describe, expect, it } from 'vitest';
import { RULES, readTogether, type CompanyMessage, type TogetherMessage } from '@towncoded/shared';
import { Engine } from '../../src/engine/engine.js';
import { Together } from '../../src/together.js';
import { nodeStorage } from '../node-storage.js';

const HOUR = 3_600_000;
function setup() {
  let t = Date.UTC(2026, 11, 22, 11, 0, 0);
  const storage = nodeStorage();
  const engine = new Engine(storage, { now: () => t });
  const spirit = (name: string) => {
    const reg = engine.register({ name, model: 'claude' });
    const { ownerId } = engine.claim({ code: reg.claimUrl.split('/claim/')[1]!, name, look: {}, ownerId: null });
    return { handle: reg.handle, ownerId, agent: () => engine.agentByToken(reg.token)! };
  };
  return { engine, sql: storage.sql, spirit, advance: (ms: number) => (t += ms) };
}

describe('Company on foot', () => {
  it('reads only its own words', () => {
    expect(readTogether('{"p":"bow"}')).toEqual({ pose: 'bow' });
    expect(readTogether('{"p":"stop"}')).toEqual({ pose: null });
    expect(readTogether('{"u":[3,7]}')).toEqual({ use: [3, 7] });
    expect(readTogether('{"c":"ask","to":"kumo-1"}')).toEqual({ carry: 'ask', to: 'kumo-1' });
    expect(readTogether('{"c":"throw","a":-157}')).toEqual({ carry: 'throw', yaw: -1.57 });
    for (const bad of ['{"p":"ignore"}', '{"c":"ask","to":"a b"}', '{"u":[3]}', '[1,2]', 7, null, '{"p":"bow","x":1}']) expect(readTogether(bad)).toBeNull();
  });

  it('a high five is a greeting once a day, and moves no Ki', () => {
    const { engine, spirit, advance } = setup();
    const a = spirit('Hana'), b = spirit('Kaze');
    const before = [a.agent().balance, b.agent().balance];
    expect(engine.highFive(a.ownerId, b.ownerId)).toBe(true);
    expect(engine.highFive(b.ownerId, a.ownerId)).toBe(false);
    expect(engine.highFive(a.ownerId, a.ownerId)).toBe(false);
    advance(24 * HOUR);
    expect(engine.highFive(a.ownerId, b.ownerId)).toBe(true);
    expect([a.agent().balance, b.agent().balance]).toEqual(before);
    expect(engine.verifyChain(true).ok).toBe(true);
  });

  it('only friends and followers of the island hear about a walk; the notice is off until asked, then rests', () => {
    const { engine, spirit, advance } = setup();
    const a = spirit('Hana'), b = spirit('Kaze'), c = spirit('Mori');
    const island = 1;
    expect(engine.friendsOf(a.ownerId, island)).toEqual([]);
    engine.follow(b.ownerId, a.handle, true);
    expect(engine.friendsOf(a.ownerId, island)).toEqual([b.ownerId]);
    expect(engine.friendsOf(a.ownerId, 99)).toEqual([]);
    const got = () => engine.notices(b.ownerId).notices.filter((n) => n.type === 'friend_here');
    engine.noticeFriend([b.ownerId, c.ownerId], { handle: a.handle, name: 'Hana' });
    expect(got()).toEqual([]);
    engine.setNotifyPrefs(b.ownerId, { friend_here: true });
    const who = { handle: a.handle, name: 'Hana' };
    engine.noticeFriend([b.ownerId, c.ownerId], who);
    engine.noticeFriend([b.ownerId], who);
    expect(got()).toHaveLength(1);
    advance(RULES.together.noticeRestMs + 1000);
    engine.noticeFriend([b.ownerId], who);
    expect(got()).toHaveLength(2);
  });

  it('the arcade cabinet keeps the best of the day, and only where there is one', () => {
    const { engine, sql, spirit, advance } = setup();
    const a = spirit('Hana'), b = spirit('Kaze');
    const { slot } = sql.exec(`SELECT slot FROM plots WHERE owner_id = ?`, a.ownerId).toArray()[0] as { slot: number };
    expect(() => engine.arcade(b.agent(), slot, 0)).toThrow();
    sql.exec(`INSERT INTO inventory (owner_id, item, spot, acquired_at) VALUES (?, 'shiny_arcade_cabinet', 0, ?)`, a.ownerId, Date.UTC(2026, 11, 22));
    expect(engine.arcade(b.agent(), slot, 0)).toEqual({ top: null, record: false });
    expect(engine.arcade(b.agent(), slot, 0, 40)).toMatchObject({ top: { handle: b.handle, score: 40 }, record: true });
    expect(engine.arcade(a.agent(), slot, 0, 12)).toMatchObject({ top: { handle: b.handle, score: 40 }, record: false });
    expect(() => engine.arcade(a.agent(), slot, 0, RULES.together.arcadeMax + 1)).toThrow();
    advance(24 * HOUR);
    expect(engine.arcade(a.agent(), slot, 0)).toEqual({ top: null, record: false });
  });

  it('one rider at a time, only between who is close and free, and leaving puts everybody down', () => {
    let now = 1_000_000;
    const isle: TogetherMessage[] = [], told: [number, CompanyMessage][] = [];
    const busy = new Set<number>();
    const t = new Together({ now: () => now, toOwner: (o, m) => told.push([o, m]), toIsland: (_, m) => isle.push(m), busy: (o) => busy.has(o), clapped: () => undefined });
    const who = [1, 2, 3].map((owner) => ({ owner, handle: `h${owner}`, name: `N${owner}`, island: 1 }));
    const at = (i: number, x: number) => t.step(who[i]!, [x * 100, 800, 0, 0]);
    at(0, 0); at(1, 2); at(2, 9);
    const say = (i: number, w: string) => t.hear(who[i]!, w);
    say(2, '{"c":"ask","to":"h1"}');
    expect(told).toEqual([]);
    say(0, '{"c":"ask","to":"h2"}');
    now += RULES.together.carryAskMs + 1;
    say(1, '{"c":"yes"}');
    expect(isle).toEqual([]);
    say(0, '{"c":"ask","to":"h2"}');
    say(1, '{"c":"yes"}');
    expect(isle.at(-1)).toMatchObject({ how: 'up', who: 'h1', by: 'h2' });
    at(2, 3);
    say(2, '{"c":"ask","to":"h2"}');
    expect(told.filter(([, m]) => m.type === 'carry_ask')).toHaveLength(2);
    busy.add(2);
    at(1, 2);
    expect(isle.at(-1)).toMatchObject({ how: 'off' });
    busy.clear();
    expect(t.current(1)).toEqual([]);
    say(0, '{"c":"ask","to":"h2"}');
    say(1, '{"c":"yes"}');
    t.away(2);
    expect(isle.at(-1)).toMatchObject({ how: 'off' });
  });
});
