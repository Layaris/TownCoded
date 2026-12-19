import { describe, expect, it } from 'vitest';
import { RULES, GENESIS_MS, HOSTS, raidPhase, fairLevel, voteWinner } from '@towncoded/shared';
import { Engine, GameError } from '../../src/engine/engine.js';
import { nodeStorage } from '../node-storage.js';

const DAY = 86_400_000;
const MIN = 60_000;
// Monday 2026-12-07 10:00 Rome, outside festivals.
const MON = Date.UTC(2026, 11, 7, 9, 0, 0);

function setup() {
  let t = MON;
  const storage = nodeStorage();
  const engine = new Engine(storage, { now: () => t });
  return { engine, storage, clock: { now: () => t, advance: (ms: number) => (t += ms), set: (ms: number) => (t = ms) } };
}
type Ctx = ReturnType<typeof setup>;

function spirit(ctx: Ctx, name: string, model = 'claude') {
  const reg = ctx.engine.register({ name, model });
  const c = ctx.engine.claim({ code: reg.claimUrl.split('/claim/')[1]!, name, look: {}, ownerId: null });
  return {
    token: reg.token,
    handle: reg.handle,
    ownerId: c.ownerId,
    session: c.session,
    agent: () => ctx.engine.agentByToken(reg.token)!,
  };
}
type Spirit = ReturnType<typeof spirit>;
const fund = (ctx: Ctx, s: Spirit, ki: number) => {
  const e = ctx.engine as unknown as { tx: <T>(f: () => T) => T; transfer: (...a: unknown[]) => void };
  e.tx(() => e.transfer('test', 'mint', `agent:${s.agent().id}`, ki, 'test'));
};
function code(fn: () => unknown): string {
  try {
    fn();
  } catch (e) {
    if (e instanceof GameError) return e.code;
    throw e;
  }
  return 'ok';
}
const healthy = (ctx: Ctx) => {
  expect(ctx.engine.audit_supply().ok).toBe(true);
  expect(ctx.engine.verifyChain(true).ok).toBe(true);
};

function guild(ctx: Ctx, owner: Spirit, tag: string) {
  fund(ctx, owner, 10000);
  ctx.engine.createClan(owner.agent(), { name: 'Clan ' + tag, tag, color: '#e5484d', emblem: 'fox' });
  return owner.agent().clan_id!;
}
function visit(ctx: Ctx, who: Spirit) {
  const view = () => ctx.engine.activities(who.agent()).passport!;
  const action = (step: string, value: string) => {
    const { island, day } = view();
    return ctx.engine.fairAction(who.agent(), { step, value, island, day });
  };
  return { view, action };
}
describe('Seasonal square', () => {
  it('counts a single updatable weekly ballot per owner, matches the public palette and resets', () => {
    const ctx = setup(),
      a = spirit(ctx, 'Lou'),
      b = spirit(ctx, 'Sora');
    const own = visit(ctx, a),
      pal = visit(ctx, b);
    expect(code(() => own.action('vote', 'plum'))).toBe('fair_choice');
    own.action('vote', 'iris');
    own.action('vote', 'lagoon');
    pal.action('vote', 'lagoon');
    const fair = ctx.engine.snapshot(1).island.fair!;
    expect(fair.votes).toEqual({ iris: 0, lagoon: 2, peach: 0 });
    expect(fair.palette).toBe('lagoon');
    expect(fair).not.toHaveProperty('choice');
    expect(voteWinner({ peach: 1, lagoon: 1, iris: 0 }, 1)).toBe('lagoon');
    expect(own.view().choice).toBe('lagoon');
    ctx.clock.advance(7 * DAY);
    expect(own.view().choice).toBeNull();
    expect(own.view().votes.lagoon).toBe(0);
    expect(code(() => ctx.engine.fairAction(a.agent(), { ...fair, step: 'vote', value: 'iris' }))).toBe('fair_changed');
    healthy(ctx);
  });
  it('rolls back bad contributions, fills the four stamps and keeps the larder and album separate', () => {
    const ctx = setup(),
      a = spirit(ctx, 'Miu'),
      own = visit(ctx, a);
    const e = ctx.engine;
    expect(code(() => own.action('help', 'fish'))).toBe('need_fish');
    expect(code(() => own.action('help', '__proto__'))).toBe('fair_item');
    expect(own.view().points).toBe(0);
    e.fish(a.agent());
    const album = e.activities(a.agent()).album;
    own.action('help', 'fish');
    expect(e.activities(a.agent()).album).toEqual(album);
    expect(code(() => own.action('help', 'fish'))).toBe('fair_used');
    expect(e.activities(a.agent()).coast?.fish).toBe(0);
    ctx.storage.sql.exec('UPDATE agents SET pantry = ? WHERE id=?', JSON.stringify({ daikon: 3 }), a.agent().id);
    for (let i = 0; i < 3; i++) {
      ctx.clock.advance(DAY);
      own.action('help', 'daikon');
    }
    expect(own.view().marks).toEqual(HOSTS);
    expect(own.view().days).toBe(4);
    expect(fairLevel(own.view().points)).toBe(2);
    expect(e.activities(a.agent()).coast?.portions).toBe(4 * RULES.fairRation);
    expect(e.activities(a.agent()).pantry).toEqual({});
    healthy(ctx);
  });
  it('does not grant a second ration when the summer season resets after local midnight', () => {
    const ctx = setup();
    ctx.clock.set(GENESIS_MS + 2 * RULES.seasonDays * DAY - MIN);
    const a = spirit(ctx, 'Maya');
    const own = visit(ctx, a);
    ctx.storage.sql.exec('UPDATE agents SET pantry = ? WHERE id=?', JSON.stringify({ daikon: 2 }), a.agent().id);
    own.action('help', 'daikon');
    ctx.clock.advance(2 * MIN);
    expect(own.view()).toMatchObject({ season: 3, days: 0, helped: true });
    expect(code(() => own.action('help', 'daikon'))).toBe('fair_used');
    expect(ctx.engine.activities(a.agent()).pantry).toEqual({ daikon: 1 });
    ctx.clock.advance(DAY);
    own.action('help', 'daikon');
    expect(own.view().days).toBe(1);
    healthy(ctx);
  });
  it('keeps tied leaders together and a season’s team and bracket stable', () => {
    const ctx = setup(),
      a = spirit(ctx, 'Hana'),
      b = spirit(ctx, 'Orion'),
      e = ctx.engine;
    guild(ctx, a, 'MOMO');
    guild(ctx, b, 'SORA');
    for (const who of [a, b]) {
      e.fish(who.agent());
      visit(ctx, who).action('help', 'fish');
    }
    const table = e.fairTable(a.agent(), false);
    expect(table.teams.map((t) => t.place)).toEqual([1, 1]);
    expect(table.bands[0]?.map((t) => t.place)).toEqual([1, 1]);
    ctx.storage.sql.exec('UPDATE agents SET clan_id=NULL,tasks=30000 WHERE id=?', a.agent().id);
    ctx.clock.advance(DAY);
    e.fish(a.agent());
    visit(ctx, a).action('help', 'fish');
    expect(e.fairTable(a.agent(), false).teams[0]).toEqual({ name: 'MOMO', points: 2, place: 1 });
    expect(visit(ctx, a).view().band).toBe(0);
    ctx.clock.set(GENESIS_MS + RULES.seasonDays * DAY + DAY);
    expect(e.fairTable(a.agent(), true).teams[0]?.points).toBe(2);
    expect(e.fairTable(a.agent(), false).teams).toEqual([]);
    expect(visit(ctx, a).view().days).toBe(0);
    healthy(ctx);
  });
  it('only lets the leader choose a known pattern', () => {
    const ctx = setup(),
      a = spirit(ctx, 'Rio'),
      b = spirit(ctx, 'Taro');
    guild(ctx, a, 'KIRI');
    ctx.engine.joinClan(b.agent(), 'KIRI');
    expect(code(() => ctx.engine.setClanPrint(b.agent(), 'peaks'))).toBe('fair_leader');
    expect(code(() => ctx.engine.setClanPrint(a.agent(), 'invalid'))).toBe('fair_choice');
    ctx.engine.setClanPrint(a.agent(), 'stars');
    expect(ctx.storage.sql.exec("SELECT banner_print FROM clans WHERE tag='KIRI'").one().banner_print).toBe('stars');
  });
  it('offers support once per phase and never takes the finishing hit from work', () => {
    const ctx = setup(),
      a = spirit(ctx, 'Kin'),
      e = ctx.engine;
    const clan = guild(ctx, a, 'UMI');
    const sql = ctx.storage.sql;
    sql.exec("INSERT INTO clan_yokai (clan_id,hp,dmg,kind,started_at,ends_at) VALUES (?,90,0,'raid',?,?)", clan, MON, MON + DAY);
    const id = Number(sql.exec("SELECT id FROM clan_yokai WHERE clan_id=? AND kind='raid'", clan).one().id);
    expect(code(() => e.raidSupply(a.agent(), id, 'mist'))).toBe('raid_food');
    e.fish(a.agent());
    visit(ctx, a).action('help', 'fish');
    expect(code(() => e.raidSupply(a.agent(), id, 'ember'))).toBe('fair_changed');
    expect(e.raidSupply(a.agent(), id, 'mist').amount).toBe(RULES.raidSupplies.mist);
    expect(code(() => e.raidSupply(a.agent(), id, 'mist'))).toBe('raid_used');
    expect(raidPhase(30, 90)).toBe('thunder');
    expect(raidPhase(60, 90)).toBe('ember');
    sql.exec('UPDATE clan_yokai SET dmg=88 WHERE id=?', id);
    sql.exec("UPDATE coast SET state=json_set(state,'$.portions',1) WHERE owner_id=?", a.ownerId);
    expect(e.raidSupply(a.agent(), id, 'ember').amount).toBe(1);
    expect(sql.exec('SELECT dmg,defeated_at FROM clan_yokai WHERE id=?', id).one()).toMatchObject({ dmg: 89, defeated_at: null });
    expect(e.clanMine(a.agent()).supplies).toEqual(['mist', 'ember']);
    healthy(ctx);
  });
  it('stores dated plot changes without personal identifiers', () => {
    const ctx = setup(),
      a = spirit(ctx, 'Jun');
    expect(ctx.engine.diaryOf(1).history.homes).toEqual([{ slot: ctx.engine.snapshot(1).plots[0]!.slot, tier: 0, at: MON }]);
    expect(a.ownerId).toBeTruthy();
  });
});

it('keeps plans per owner, reserves passages and restores coordinates atomically', () => {
  const ctx = setup(),
    a = spirit(ctx, 'Nora'),
    b = spirit(ctx, 'Luna'),
    e = ctx.engine;
  const move = (value: unknown, index = 0) => e.studioAction(a.agent(), 'place', index, null, value);
  const pose = { x: 2, z: 1, turn: 3 };
  e.studioAction(a.agent(), 'style', 1, 'lamp', 'moon');
  move(pose);
  expect(e.interior(b.handle).studio.style).toEqual({ paint: 'original', lamp: 'auto', zen: 'off' });
  e.studioAction(a.agent(), 'save', 1, null, null);
  for (const invalid of [{ ...pose, turn: 4 }, { ...pose, z: 4 }, { ...pose, x: -6 }, { ...pose, x: 5 }, null, { ...pose, x: '2' }])
    expect(code(() => move(invalid))).toBe('furniture_collision');
  expect(code(() => move(pose, 99))).toBe('bad_layout');
  expect(code(() => move({ ...pose, z: 3 }, 1))).toBe('furniture_collision');
  move({ ...pose, x: 1 });
  e.studioAction(a.agent(), 'restore', 1, null, null);
  expect(e.interior(a.handle).studio.style.poses?.[0]).toEqual(pose);
});

it('keeps festival standings and the public map consistent across a full district of visitors', () => {
  const ctx = setup(),
    e = ctx.engine;
  const people = Array.from({ length: 12 }, (_, i) => spirit(ctx, 'Haru ' + (i + 10)));
  const laps = process.env.TC_LOAD === '1' ? 50 : 1;
  const times: number[] = [];
  for (let day = 0; day < laps; day++) {
    for (const who of people) {
      const start = performance.now();
      const guest = visit(ctx, who);
      e.fish(who.agent());
      guest.action('help', 'fish');
      guest.action('vote', 'peach');
      guest.action('vote', 'iris');
      e.snapshot(1);
      e.fairTable(who.agent(), false);
      times.push(performance.now() - start);
    }
    const fair = e.snapshot(1).island.fair!;
    expect(fair.points).toBe(people.length * (day + 1));
    expect(fair.votes).toEqual({ peach: 0, iris: people.length, lagoon: 0 });
    ctx.clock.advance(DAY);
  }
  healthy(ctx);
  if (laps > 1) {
    times.sort((a, b) => a - b);
    console.log(
      'Local festival cycles',
      times.length,
      'p50 ms',
      times[Math.floor(times.length * 0.5)],
      'p95 ms',
      times[Math.floor(times.length * 0.95)],
    );
  }
});

it('detaches dissolved clans without losing personal contributions', () => {
  const ctx = setup(),
    e = ctx.engine,
    a = spirit(ctx, 'Nora'),
    b = spirit(ctx, 'Mako');
  const former = guild(ctx, a, 'KIRI');
  e.fish(a.agent());
  visit(ctx, a).action('help', 'fish');
  e.leaveClan(a.agent());
  expect(guild(ctx, b, 'MOMO')).toBeGreaterThan(former);
  expect(ctx.storage.sql.exec('SELECT clan_id FROM fair_entries').one().clan_id).toBeNull();
  expect(e.fairTable(b.agent(), false).teams).toEqual([]);
  expect(visit(ctx, a).view().days).toBe(1);
  healthy(ctx);
});

it('moves across the entire floor, keeps occupied anchors clear and restores the exact plan', () => {
  const ctx = setup();
  const a = spirit(ctx, 'Nara');
  const e = ctx.engine;
  const sql = ctx.storage.sql;
  sql.exec('UPDATE plots SET home_tier=2 WHERE owner_id=?', a.ownerId);
  for (const slot of [0, 1]) {
    sql.exec('INSERT INTO inventory (owner_id,item,inside,acquired_at) VALUES (?,?,?,?)', a.ownerId, 'bonsai', slot, MON);
  }
  const set = (value: unknown) => e.studioAction(a.agent(), 'arrange', 0, null, value);
  const pos = { x: 28.125, z: 0.25, turn: 2 };
  set(pos);
  const placed = () => e.interior(a.handle).studio.style.poses!;
  expect(placed()[0]).toEqual(pos);
  expect(placed()[4]).toEqual({ x: -28, z: 0, turn: 0 });
  for (const invalid of [null, { ...pos, x: Infinity }, { ...pos, x: '1' }, { ...pos, turn: 1.5 },
    { ...pos, z: 14 }, { ...pos, x: 0, z: 12 }, { ...pos, x: 33 }]) {
    expect(code(() => set(invalid))).toBe('furniture_collision');
  }
  expect(placed()[0]).toEqual(pos);
  e.studioAction(a.agent(), 'save', 1, null, null);
  set({ x: 0, z: 0, turn: 0 });
  e.studioAction(a.agent(), 'restore', 1, null, null);
  expect(placed()[0]).toEqual(pos);
  expect(placed()[4]?.x).toBe(-28);
  healthy(ctx);
});

it('recovers only dated, matching plot records and retains earlier dates on a second pass', async () => {
  const { MIGRATIONS } = await import('../../src/engine/db.js');
  const ctx = setup();
  const a = spirit(ctx, 'Kiri');
  const sql = ctx.storage.sql;
  const slot = ctx.engine.snapshot(1).plots[0]!.slot;
  sql.exec('UPDATE plots SET home_tier=4 WHERE owner_id=?', a.ownerId);
  sql.exec('DELETE FROM village_homes');
  sql.exec('INSERT INTO village_homes VALUES(1,?,4,?)', slot, MON+1000);
  sql.exec("INSERT INTO badges VALUES(?, 'first_home', ?)", a.agent().id, MON+10);
  for (const [island, at, tier] of [[2, MON+20, 3], [1, MON-1, 3], [1, MON+30, 2]]) {
    sql.exec("INSERT INTO events(island_id,agent_id,type,at,data) VALUES(?,?,'home',?,?)", island!, a.agent().id, at!, JSON.stringify({tier}));
  }
  for (const data of ['{', '{"tier":9}', '{"tier":4}']) {
    sql.exec("INSERT INTO notices(owner_id,at,type,data) VALUES(?,?,'home_built',?)", a.ownerId, MON+50, data);
  }
  for (let i=0; i<2; i++) {
    for (const statement of MIGRATIONS[53]!) sql.exec(statement);
    expect(ctx.engine.diaryOf(1).history.homes).toEqual([
      {slot,tier:0,at:MON}, {slot,tier:1,at:MON+10}, {slot,tier:2,at:MON+30}, {slot,tier:4,at:MON+50},
    ]);
  }
});
