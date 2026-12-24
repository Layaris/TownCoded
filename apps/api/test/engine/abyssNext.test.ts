import { describe, expect, it } from 'vitest';
import { AbyssRun, CHAMPIONS, HEROES, NEXT_DUNGEONS, RULES, abyssFloor, lordArrives, type AbyssEvent, type Foe, type FoeKind, type NextLord } from '@towncoded/shared';
import { SKILLS, descend } from './abyssBot.js';

const N = RULES.abyss.next, ALL = Object.values(NEXT_DUNGEONS).flat() as FoeKind[], LORDS = Object.keys(N.lords) as NextLord[];
const wave = (kinds: FoeKind[]) =>
  function* (r: AbyssRun) {
    for (const [i, k] of kinds.entries()) r.spawn(k, r.map.doors[i % r.map.doors.length]![0] + i * 0.3, r.map.doors[i % r.map.doors.length]![1]);
    while (r.standing().length) yield 200;
  };
/** Neither won nor lost after minutes. */
const endless = (t: ReturnType<typeof descend>) => (t.won || t.hp.length ? undefined : t.stuck);
const lord = (k: NextLord) =>
  function* (r: AbyssRun) {
    const f = lordArrives(r, k);
    while (r.standing().includes(f)) yield 150;
  };

/** One player who does nothing by itself, and one monster in front. */
function facing(kind: FoeKind, players = 1) {
  const said: AbyssEvent[] = [];
  let now = 1000, foe!: Foe;
  const run = new AbyssRun(200, false, Array.from({ length: players }, (_, i) => ({ handle: `p${i}`, name: `P${i}`, aura: null, style: 'fists' as const, pal: null })), now, {
    say: (e) => void said.push(e), changed: () => undefined, cleared: () => undefined, over: () => undefined, random: () => 0.5,
    *script(r) {
      foe = r.spawn(kind, r.map.start.x + Math.sin(r.map.start.yaw) * 1.4, r.map.start.z + Math.cos(r.map.start.yaw) * 1.4)!;
      while (r.standing().length) yield 200;
    },
  });
  run.begin(now);
  const wait = (ms: number, each?: () => void) => {
    for (const end = now + ms; now < end; ) {
      now += 50;
      run.tick(now);
      each?.();
    }
  };
  wait(RULES.abyss.readyMs + 300);
  const weigh = (blow: 'fast' | 'strike', damage = 10) => (run as unknown as { weigh(f: Foe, by: number, blow: string, damage: number): { damage: number; stopped?: boolean } }).weigh(foe, 0, blow, damage);
  const slay = (blow: 'fast' | 'strike') => {
    weigh(blow);
    foe.f.hp = 0;
    (run as unknown as { slain(f: Foe, by: number): void }).slain(foe, 0);
  };
  return { run, said, wait, weigh, slay, foe: () => foe, now: () => now };
}

describe('the monsters of the dungeons to come', () => {
  it('are not in the pagoda of today', () => {
    const seen = new Set<FoeKind>();
    for (let week = 2840; week < 2852; week++) for (const party of [1, 3]) for (const from of [0, 2, 4, 5]) for (const e of descend(week, party, SKILLS.great, week, false, from, true).events ?? []) if (e.k === 'foe') seen.add(e.kind);
    expect(seen.size).toBeGreaterThan(8);
    expect(ALL.filter((k) => seen.has(k))).toEqual([]);
    for (let week = 0; week < 60; week++) for (let i = 0; i < 12; i++) expect(ALL).not.toContain(abyssFloor(week, i).boss);
  }, 60_000);

  it('come to an end, whoever fights them', () => {
    for (const kind of Object.keys(N.foes) as FoeKind[])
      for (const [party, skill] of [[1, 'good'], [3, 'great']] as const) {
        const t = descend(2851, party, SKILLS[skill], 31, false, 0, false, undefined, { script: wave([kind, kind]) });
        expect(endless(t), `${kind} x${party}`).toBeUndefined();
      }
    for (const skill of ['new', 'great'] as const) for (const dungeon of Object.values(NEXT_DUNGEONS)) expect(endless(descend(2851, 2, SKILLS[skill], 5, false, 0, false, undefined, { script: wave(dungeon.filter((k) => k in N.foes)) })), dungeon.join()).toBeUndefined();
  }, 60_000);

  it('have champions that one good player can beat, with effort', () => {
    expect(Object.values(NEXT_DUNGEONS).map((d) => d.filter((k) => CHAMPIONS.includes(k)).length)).toEqual([1, 1, 1]);
    for (const k of CHAMPIONS) {
      const t = Array.from({ length: 8 }, (_, s) => descend(2851 + s, 1, SKILLS.good, 19 + s * 7, false, 2, false, undefined, { script: wave([k]) }));
      expect(t.every((x) => endless(x) === undefined), k).toBe(true);
      if (process.env.SHOW) console.log(k, t.map((x) => (x.hp.length ? x.hp[0] : 'lost')).join(' '), t.map((x) => Math.round(x.ms / 1000)).join(' '));
      expect(t.filter((x) => x.won || x.hp.length > 0).length, k).toBeGreaterThanOrEqual(5);
    }
  }, 60_000);

  it('have lords that can be beaten, and that are not given away', () => {
    for (const k of LORDS) {
      const play = (skill: keyof typeof SKILLS, party: number) => Array.from({ length: 6 }, (_, s) => descend(2851 + s, party, SKILLS[skill], 77 + s * 31, false, 5, false, undefined, { script: lord(k) }));
      const great = [...play('great', 1), ...play('great', 3)], fresh = play('new', 1);
      for (const t of [...great, ...fresh]) expect(endless(t), k).toBeUndefined();
      expect(great.filter((t) => t.won || t.hp.length > 0).length, `${k} with great players`).toBeGreaterThanOrEqual(3);
      expect(fresh.filter((t) => t.won || t.hp.length > 0).length, `${k} with new players`).toBeLessThanOrEqual(3);
    }
  }, 90_000);
});

describe('the weak point of each', () => {
  it('the shell shuts itself in: only a heavy blow opens it, and then it is naked', () => {
    const t = facing('shell');
    t.foe().mind.shut = 1;
    expect(t.weigh('fast')).toMatchObject({ damage: 0, stopped: true });
    expect(t.weigh('strike').damage).toBeGreaterThan(0);
    expect(t.foe().mind.shut).toBe(0);
    expect(t.foe().exposed).toBeGreaterThan(t.now());
    expect(t.weigh('fast').damage).toBeGreaterThan(10);
  });

  it('the bones get up once, unless a heavy blow scatters them', () => {
    const light = facing('bones');
    light.slay('fast');
    expect(light.run.standing()).toHaveLength(1);
    expect(light.foe().f.hp).toBeLessThan(N.foes.bones.hp / 2);
    light.wait(4500);
    expect(light.foe().f.hp).toBeGreaterThan(N.foes.bones.hp * 0.25);
    light.slay('fast');
    expect(light.run.standing()).toHaveLength(0);
    const heavy = facing('bones');
    heavy.slay('strike');
    expect(heavy.run.standing()).toHaveLength(0);
  });

  it('the statue laughs at light blows until it is hollow', () => {
    const t = facing('statue');
    expect(t.weigh('fast').damage).toBeLessThan(5);
    expect(t.weigh('strike').damage).toBe(10);
    t.run.expose(t.foe(), 1000);
    expect(t.weigh('fast').damage).toBeGreaterThan(10);
  });

  it('the fish full of air laughs at light blows; a heavy one empties it', () => {
    const t = facing('fugu');
    expect(t.weigh('fast').damage).toBe(10);
    t.foe().mind.shut = 1;
    expect(t.weigh('fast')).toMatchObject({ damage: 0, stopped: true });
    expect(t.weigh('strike').damage).toBeGreaterThan(0);
    expect(t.foe().mind.shut).toBe(0);
    expect(t.foe().exposed).toBeGreaterThan(t.now());
  });

  it('the maid of the well loses the count under a heavy blow, and does not get to nine', () => {
    const t = facing('well');
    t.foe().mind.count = 6;
    t.weigh('fast');
    expect(t.foe().mind.count).toBe(6);
    t.weigh('strike');
    expect(t.foe().mind.count).toBe(0);
    expect(t.foe().exposed).toBeGreaterThan(t.now());
  });

  it('nobody stays wrapped by the cloth when it is gone', () => {
    const t = facing('cloth', 2);
    t.wait(8_000, () => t.run.heroes.forEach((h) => (h.f.hp = h.max)));
    const cloth = t.foe();
    expect(t.run.standing()).toContain(cloth);
    t.slay('strike');
    t.wait(1500);
    expect(t.run.heroes.every((h) => h.state === 'up')).toBe(true);
    expect(t.run.standing()).toHaveLength(0);
  });

  it('a wave with all of them never overflows the places there are', () => {
    const t = facing('jelly');
    for (let i = 0; i < 60; i++) t.run.spawn(ALL[i % ALL.length]!, 0, 0);
    expect(t.run.standing().length).toBeLessThanOrEqual(60);
    expect(t.run.standing().every((f) => f.slot >= HEROES)).toBe(true);
    t.wait(1000);
  });
});
