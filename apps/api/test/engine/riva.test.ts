import { describe, expect, it } from 'vitest';
import { BAITS, RULES, SKY_FISH, SKY_FISH_BY_ID, WORK_PLACES, anglingSpot, isDig, landOf, polar, quietBank, readAngling, springsOf, treasureSpot, windsOf, type AnglingNews, type LineMessage } from '@towncoded/shared';
import { Angling } from '../../src/angling.js';
import { Engine } from '../../src/engine/engine.js';
import { nodeStorage } from '../node-storage.js';

const DAY = 86_400_000;
function setup() {
  let t = Date.UTC(2026, 11, 22, 11, 0, 0);
  const storage = nodeStorage();
  const engine = new Engine(storage, { now: () => t });
  const spirit = (name: string) => {
    const reg = engine.register({ name, model: 'claude' });
    const { ownerId } = engine.claim({ code: reg.claimUrl.split('/claim/')[1]!, name, look: {}, ownerId: null });
    return { handle: reg.handle, ownerId, agent: () => engine.agentByToken(reg.token)! };
  };
  const give = (ownerId: number, item: string, spot: number | null = null) =>
    Number(storage.sql.exec(`INSERT INTO inventory (owner_id, item, spot, acquired_at) VALUES (?, ?, ?, ?) RETURNING id`, ownerId, item, spot, t).toArray()[0]!.id);
  return { engine, sql: storage.sql, spirit, give, advance: (ms: number) => (t += ms) };
}
/** Where today's treasure is: found by digging everywhere, as a cheater would. */
function treasure(engine: Engine, sql: ReturnType<typeof setup>['sql'], ownerId: number) {
  for (let x = -16; x <= 16; x += 1.5)
    for (let z = -16; z <= 16; z += 1.5) {
      const r = engine.dig(ownerId, x, z)!;
      if (r.news.how !== 'found') continue;
      sql.exec(`UPDATE owners SET treasure_day = NULL WHERE id = ?`, ownerId);
      return { x: r.at![0], z: r.at![1] };
    }
  throw new Error('no treasure');
}

describe('Baits and the fish of the waterfall', () => {
  it('baits cost Ki that burns, and the numbers asked for are checked', () => {
    const { engine, spirit } = setup();
    const a = spirit('Hana');
    const before = a.agent().balance;
    const view = engine.baitBuy(a.agent(), 'rice', 2);
    expect(view.baits).toEqual({ rice: 2, glow: 0, gold: 0 });
    expect(view.ki).toBe(before - 2 * RULES.angling.baits.rice!.price);
    for (const [bait, n] of [['worm', 1], ['rice', 0], ['rice', 1.5], ['rice', RULES.angling.buyAtOnce + 1], ['rice', '3']] as const) expect(() => engine.baitBuy(a.agent(), bait, n)).toThrow();
    expect(() => engine.baitBuy(a.agent(), 'gold', 20)).toThrow();
    expect(engine.baitsOf(a.ownerId).gold).toBe(0);
    expect(engine.verifyChain(true).ok).toBe(true);
    expect(engine.audit_supply().ok).toBe(true);
  });

  it('a bite uses one bait; the dearer the bait, the rarer the fish', () => {
    const { engine, sql, spirit } = setup();
    const a = spirit('Hana');
    expect(engine.bite(a.ownerId, 'rice')).toBeNull();
    const mean = BAITS.map((b) => {
      let sum = 0;
      for (let i = 0; i < 300; i++) {
        sql.exec(`UPDATE owners SET baits = ? WHERE id = ?`, JSON.stringify({ [b]: 1 }), a.ownerId);
        sum += engine.bite(a.ownerId, b)!.tier;
        expect(engine.baitsOf(a.ownerId)[b]).toBe(0);
      }
      return sum / 300;
    });
    expect(mean[0]!).toBeLessThan(mean[1]!);
    expect(mean[1]!).toBeLessThan(mean[2]!);
  });

  it('a catch gives tokens within the cap, keeps the best size, and the whole table a trophy, once', () => {
    const { engine, sql, spirit } = setup();
    const a = spirit('Hana');
    const first = engine.landLive(a.ownerId, 'awa', 12)!;
    expect(first).toMatchObject({ fresh: true, best: true, record: true, trophy: false, tokens: RULES.angling.tokens[0]! + RULES.angling.fresh });
    expect(engine.landLive(a.ownerId, 'awa', 10)).toMatchObject({ fresh: false, best: false, record: false, tokens: RULES.angling.tokens[0] });
    expect(engine.landLive(a.ownerId, 'dragon', 10)).toBeNull();
    for (const f of SKY_FISH.slice(1)) engine.landLive(a.ownerId, f.id, f.size[0]);
    const trophies = () => Number(sql.exec(`SELECT COUNT(*) AS n FROM inventory WHERE owner_id = ? AND item = 'gyotaku_board'`, a.ownerId).toArray()[0]!.n);
    expect(trophies()).toBe(1);
    for (let i = 0; i < 20; i++) engine.landLive(a.ownerId, 'ryugu', 300);
    expect(trophies()).toBe(1);
    const view = engine.anglingView(a.agent());
    expect(view.tokens.today).toBe(view.tokens.cap);
    expect(view.fish.find((f) => f.id === 'awa')).toMatchObject({ n: 2, best: 12, top: { handle: a.handle, size: 12 } });
  });
});

describe('The line in the water', () => {
  const who = { owner: 1, handle: 'hana', name: 'Hana', island: 1 };
  function hall(fish = 'awa') {
    let now = 1_000_000;
    let baits = 3;
    const said: LineMessage[] = [], own: AnglingNews[] = [];
    const landed: string[] = [];
    let busy = false;
    const h = new Angling({
      now: () => now, random: () => 0.5, busy: () => busy, rings: () => 0, has: () => baits > 0,
      toOwner: (_, m) => own.push(m), toIsland: (_, m) => said.push(m),
      bite: () => (baits-- > 0 ? SKY_FISH_BY_ID.get(fish)! : null),
      land: (_, id, size) => (landed.push(`${id}:${size}`), null),
    });
    const { stand } = anglingSpot(1, 0);
    h.step(who, [Math.round(stand.x * 100), Math.round(stand.z * 100), 0, 0]);
    const go = (ms: number) => {
      for (let i = 0; i < ms; i += 50) (now += 50), h.tick();
    };
    const until = (how: LineMessage['how'], most = 20_000) => {
      for (let i = 0; i < most; i += 50) if ((go(50), said.at(-1)?.how === how)) return true;
      return false;
    };
    return { h, said, own, landed, go, until, stand, last: () => said.at(-1)!, play: () => (busy = true) };
  }
  const cast = '{"f":"cast","b":"rice"}', pull = '{"f":"pull"}';

  it('reads only its own words', () => {
    expect(readAngling(cast)).toEqual({ rod: 'cast', bait: 'rice' });
    expect(readAngling(pull)).toEqual({ rod: 'pull' });
    for (const bad of ['{"f":"cast"}', '{"f":"cast","b":"steak"}', '{"f":"land"}', 3, null]) expect(readAngling(bad)).toBeNull();
    expect(isDig('{"dig":1}')).toBe(true);
    expect(isDig('{"dig":2}')).toBe(false);
  });

  it('cast, bite, one pull for each tug: the fish is caught', () => {
    for (const f of ['awa', 'raigyo', 'yukidama', 'ryugu']) {
      const { h, landed, until, last } = hall(f);
      h.hear(who, cast);
      expect(until('bite')).toBe(true);
      h.hear(who, pull);
      // The page hears at once that it is hooked: nobody pulls again by mistake.
      expect(last().how).toBe('ok');
      const tugs = RULES.angling.tugs[SKY_FISH_BY_ID.get(f)!.tier]!;
      for (let i = 0; i < tugs; i++) {
        expect(until('tug')).toBe(true);
        h.hear(who, pull);
      }
      expect(last().how).toBe('catch');
      expect(landed).toHaveLength(1);
      expect(h.busy).toBe(false);
    }
  });

  it('a bite left alone is lost, and so is a fish after too many mistakes', () => {
    const a = hall();
    a.h.hear(who, cast);
    a.until('bite');
    expect(a.until('lost')).toBe(true);
    const b = hall('ryugu');
    b.h.hear(who, cast);
    b.until('bite');
    b.h.hear(who, pull);
    for (let i = 0; i <= RULES.angling.slack; i++) {
      b.go(RULES.angling.calmMs + 50);
      b.h.hear(who, pull);
    }
    expect(b.last().how).toBe('lost');
    expect(b.landed).toEqual([]);
  });

  it('pressing all the time catches nothing: before the bite each press starts the wait again', () => {
    const { h, go, said } = hall();
    h.hear(who, cast);
    for (let i = 0; i < 60; i++) {
      go(500);
      h.hear(who, pull);
    }
    expect(said.some((m) => m.how === 'bite')).toBe(false);
  });

  it('only at the pool, with a bait, and not in the middle of a game; walking off takes the line out', () => {
    const { h, own, said, stand, play, go } = hall();
    h.step(who, [0, 300, 0, 0]);
    h.hear(who, cast);
    expect(own).toEqual([{ type: 'line_no', why: 'far' }]);
    h.step(who, [Math.round(stand.x * 100), Math.round(stand.z * 100), 0, 0]);
    h.hear(who, cast);
    expect(h.fishing(1)).toBe(true);
    expect(h.current(1)).toHaveLength(1);
    expect(h.current(2)).toHaveLength(0);
    h.step(who, [Math.round(stand.x * 100) - 300, Math.round(stand.z * 100), 0, 0]);
    expect(said.at(-1)!.how).toBe('in');
    h.step(who, [Math.round(stand.x * 100), Math.round(stand.z * 100), 0, 0]);
    h.hear(who, cast);
    play();
    go(50);
    expect(h.busy).toBe(false);
  });
});

describe('The treasure of the day', () => {
  it('is on free ground of the first ring, with a clue, and different every day', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const s = treasureSpot(`seed-${i}`, 1 + (i % 4), i % 3, [0, 2]);
      const land = landOf(1 + (i % 4), i % 3);
      expect(land(s.x, s.z)).toBe(true);
      expect(Math.hypot(s.x - WORK_PLACES.well!.x, s.z - WORK_PLACES.well!.z)).toBeGreaterThan(0.5);
      if (s.clue.by.startsWith('home:')) expect(['home:0', 'home:2']).toContain(s.clue.by);
      seen.add(`${s.x}:${s.z}`);
    }
    expect(seen.size).toBeGreaterThan(190);
  });

  it('each human finds it once a day; the first of the island gets more; far digs only say how far', () => {
    const { engine, sql, spirit, advance } = setup();
    const a = spirit('Hana'), b = spirit('Kaze');
    const at = treasure(engine, sql, a.ownerId);
    sql.exec(`DELETE FROM meta WHERE key LIKE 'treasure:%'`);
    sql.exec(`UPDATE owners SET baits = '{}', tokens_today = 0`);
    const away = (d: number) => engine.dig(b.ownerId, at.x + d, at.z)!.news.how;
    expect([away(2.5), away(5), away(12)]).toEqual(['hot', 'warm', 'cold']);
    expect(engine.dig(b.ownerId, at.x, at.z)).toMatchObject({ news: { how: 'found', first: true, tokens: RULES.treasure.first, bait: 'gold' }, at: [at.x, at.z] });
    expect(engine.dig(b.ownerId, at.x, at.z)!.news.how).toBe('done');
    expect(engine.dig(a.ownerId, at.x, at.z)).toMatchObject({ news: { how: 'found', first: false, tokens: RULES.treasure.tokens, bait: 'glow' } });
    expect(engine.treasureView(a.agent())).toMatchObject({ found: true, first: { handle: b.handle } });
    expect(JSON.stringify(engine.treasureView(a.agent()))).not.toContain(String(at.x));
    advance(DAY);
    expect(engine.treasureView(a.agent())).toMatchObject({ found: false, first: null });
  });

  it('a pet that follows smells it from afar and helps to dig', () => {
    const { engine, sql, spirit, give } = setup();
    const a = spirit('Hana');
    const at = treasure(engine, sql, a.ownerId);
    const near = [at.x + RULES.treasure.pet - 0.1, at.z] as const;
    expect(engine.sniff(a.ownerId, 1, ...near)).toBeNull();
    expect(engine.dig(a.ownerId, ...near)!.news.how).toBe('hot');
    const pet = give(a.ownerId, 'shiba', 0);
    expect(engine.petFollow(a.agent(), pet).along).toBe(pet);
    expect(engine.sniff(a.ownerId, 1, at.x + 5, at.z)).toEqual({ yaw: -1.57, near: false });
    expect(engine.sniff(a.ownerId, 1, ...near)!.near).toBe(true);
    expect(engine.sniff(a.ownerId, 1, at.x + 20, at.z)).toBeNull();
    expect(engine.dig(a.ownerId, ...near)!.news.how).toBe('found');
    expect(engine.sniff(a.ownerId, 1, at.x + 5, at.z)).toBeNull();
  });
});

describe('The pet that comes along', () => {
  it('is one of yours, at home and not for sale; the island sees it and its empty place', () => {
    const { engine, sql, spirit, give } = setup();
    const a = spirit('Hana'), b = spirit('Kaze');
    const pet = give(a.ownerId, 'neko', 1), lamp = give(a.ownerId, 'stone_lantern', 2), other = give(b.ownerId, 'shiba', 0);
    for (const bad of [lamp, other, 'x', 9999]) expect(() => engine.petFollow(a.agent(), bad)).toThrow();
    engine.petFollow(a.agent(), `inv_${pet}`);
    const along = () => engine.snapshot(1).plots.find((p) => p.decor.some((d) => d.item === 'neko'))!.along;
    expect(along()).toMatchObject({ item: 'neko', spot: 1 });
    sql.exec(`UPDATE inventory SET listed = 1 WHERE id = ?`, pet);
    expect(engine.petChoices(a.agent())).toMatchObject({ along: null, pets: [{ id: pet, busy: true }] });
    expect(() => engine.petFollow(a.agent(), pet)).toThrow();
    sql.exec(`UPDATE inventory SET listed = 0 WHERE id = ?`, pet);
    expect(engine.petFollow(a.agent(), null).along).toBeNull();
    expect(along()).toBeUndefined();
  });

  it('no mushroom and no wind where people fish, and every island keeps its own', () => {
    for (let island = 1; island <= 300; island++) {
      const winds = windsOf(island), springs = springsOf(island);
      expect(springs.length).toBeGreaterThanOrEqual(RULES.sky.springs - 1);
      expect(winds.length).toBeGreaterThan(0);
      // A wind may land there, never pick somebody up.
      const ways = [...springs, ...winds.map((w) => polar(w.from, w.r))];
      for (const q of quietBank(island)) for (const at of ways) expect(Math.hypot(at.x - q.x, at.z - q.z)).toBeGreaterThanOrEqual(q.r - 0.01);
    }
  });
});
