// npm test -w @towncoded/web
import { expect, it } from 'vitest';
import { ABYSS_GATE, RULES, climbCourse, landOf, packPoint, springsOf, stepAt, treeSpots, validClimb, windPoint, windsOf } from '@towncoded/shared';
import { RADIUS, advance, landUnder, solidsOf, type Body } from '../src/three/walkGround';
import { followClimb, makeSky, moveSky, newClimb } from '../src/three/sky';
import { world } from './island';

const body = (x: number, z: number, y = 0): Body => ({ x, z, y, yaw: 0, speed: 0, vx: 0, vy: 0, vz: 0, grounded: y === 0, local: true, seen: 0 });
const MS = 1000 / 90;

/** Climbs like a careful player: waits for the step that swings, jumps near the edge, steers in the air. */
function climb(week: number, id: number, from = Date.UTC(2026, 11, 22, 12) + week * 777) {
  const w = world(id), sky = makeSky(id, week), solids = [...solidsOf(w), sky.rock], land = landUnder(w);
  const { course } = sky;
  const first = course[0]!;
  // From the side away from the tree, on the grass.
  const out = 1 + 2.6 / Math.hypot(first.x, first.z);
  const b = body(first.x * out, first.z * out);
  const c = newClimb();
  let now = from, at = -1, falls = 0;
  for (; now < from + 200_000 && c.phase !== 'done'; now += MS) {
    moveSky(sky, b, now);
    if (b.on && b.on.id < course.length) at = b.on.id;
    const to = Math.min(at + 1, course.length - 1);
    const goal = course[to]!;
    // Where it will be when the feet get there.
    const spot = goal.kind === 'top' ? { x: b.x + (goal.x - b.x) * 0.6, z: b.z + (goal.z - b.z) * 0.6 } : stepAt(goal, now + (b.grounded ? 520 : 120));
    const dx = spot.x - b.x, dz = spot.z - b.z, far = Math.hypot(dx, dz) || 1;
    const here = b.on ?? null;
    const edge = here ? here.r - ((b.x - here.x) * dx + (b.z - here.z) * dz) / far : at < 0 && far < 2.3 ? 0 : 9;
    const push = Math.min(1, far / (b.grounded ? 0.4 : 0.7));
    const event = advance(b, { x: (dx / far) * push, z: (dz / far) * push }, b.grounded && edge < 0.35 && !sky.floors[to]!.gone, solids, land, MS / 1000, undefined, sky);
    expect(event).not.toBe('lost');
    if (event === 'spring' && goal.kind === 'spring') at = to;
    if (followClimb(c, sky, b, now) === 'fall') {
      falls++;
      at = c.back;
    }
  }
  return { c, falls, course };
}

it('every week, on every island, the bell can be reached with plain sandals and the server accepts the climb', () => {
  const times: number[] = [];
  for (let week = 2900; week < 2960; week++) {
    const id = 1 + (week % 5);
    const r = climb(week, id);
    expect([week, id, r.falls, r.c.phase]).toEqual([week, id, 0, 'done']);
    expect([week, validClimb(r.course, r.c.ms, r.c.trace)]).toEqual([week, true]);
    times.push(r.c.ms);
  }
  // A perfect climb is well within the time of the gold medal, whatever the week, and longer than the least accepted.
  expect(Math.max(...times)).toBeLessThan(RULES.sky.goldMs / 2);
  expect(Math.min(...times)).toBeGreaterThan(RULES.sky.minMs);
}, 60_000);

it('the course keeps clear of what stands on the island, and climbs over the roofs', () => {
  for (let week = 2900; week < 2990; week++)
    for (const id of [1, 2, 3, 7]) {
      const solids = solidsOf(world(id));
      const course = climbCourse(week, id);
      expect(course).toHaveLength(RULES.sky.steps + 1);
      expect(course.at(-1)!.y).toBeGreaterThan(17);
      for (const s of course)
        for (const o of solids) {
          const roof = o.h ?? 1.6;
          if (o.r > 1 && s.y < roof + 0.4) expect([week, id, s.kind, Math.hypot(o.x - s.x, o.z - s.z) > o.r + (s.kind === 'swing' ? 1.1 : 0) + s.r - 0.35]).toEqual([week, id, s.kind, true]);
        }
    }
});

it('mushrooms and winds have room on every island', () => {
  for (let id = 1; id <= 40; id++) {
    const solids = solidsOf(world(id)), land = landOf(id, 0);
    const springs = springsOf(id), winds = windsOf(id);
    // A tight island may have one mushroom less.
    expect([id, springs.length >= RULES.sky.springs - 1, winds.length]).toEqual([id, true, RULES.sky.winds]);
    for (const s of springs) {
      expect(land(s.x, s.z)).toBe(true);
      for (const o of solids) expect([id, Math.hypot(o.x - s.x, o.z - s.z) > o.r + 0.85]).toEqual([id, true]);
    }
    for (const w of winds) {
      for (const k of [0, 1]) expect([id, land(windPoint(w, k).x, windPoint(w, k).z)]).toEqual([id, true]);
      for (let k = 0; k <= 1; k += 0.01) {
        const p = windPoint(w, k);
        for (const o of solids) if (p.y < (o.h ?? 1.6)) expect([id, w, k, Math.hypot(o.x - p.x, o.z - p.z) > o.r + RADIUS]).toEqual([id, w, k, true]);
        for (const t of treeSpots(`isle-${id}`)) if (p.y < 3.4) expect([id, k, Math.hypot(t.x - p.x, t.z - p.z) > 0.7]).toEqual([id, k, true]);
      }
    }
  }
});

it('a mushroom throws up, higher with the key held; the wind lands on the other side; a roof bounces', () => {
  const id = 2, w = world(id), sky = makeSky(id, 2900), solids = solidsOf(w), land = landUnder(w);
  const top = (lift: boolean) => {
    const s = sky.springs[0]!;
    const b = { ...body(s.x + 2, s.z), lift };
    let high = 0, sprung = false;
    for (let i = 0; i < 400; i++) {
      if (advance(b, sprung ? { x: 0, z: 0 } : { x: -1, z: 0 }, false, [], land, MS / 1000, undefined, sky) === 'spring') sprung = true;
      high = Math.max(high, b.y);
    }
    expect(sprung).toBe(true);
    return high;
  };
  expect(top(false)).toBeGreaterThan(3);
  expect(top(true)).toBeGreaterThan(5.2);
  for (const way of sky.winds) {
    const from = windPoint(way, 0), to = windPoint(way, 1);
    const b = body(from.x, from.z);
    let high = 0;
    for (let i = 0; i < 90 * 8 && !(i > 200 && b.grounded); i++) {
      advance(b, { x: 0, z: 0 }, false, solids, land, MS / 1000, undefined, sky);
      high = Math.max(high, b.y);
    }
    expect(high).toBeGreaterThan(11.5);
    expect(b.grounded).toBe(true);
    expect(Math.hypot(b.x - to.x, b.z - to.z)).toBeLessThan(2);
  }
  const home = solids.find((s) => s.h === 9)!;
  const b = body(home.x + 0.3, home.z, 12);
  let roof = false;
  for (let i = 0; i < 90 * 6 && !b.grounded; i++) if (advance(b, { x: 0, z: 0 }, false, solids, land, MS / 1000, undefined, sky) === 'roof') roof = true;
  expect([roof, b.grounded, b.y]).toEqual([true, true, 0]);
  expect(Math.hypot(b.x - home.x, b.z - home.z)).toBeGreaterThan(home.r);
});

it('the server refuses climbs that fly, skip lanterns or start elsewhere', () => {
  const { c, course } = climb(2901, 3);
  expect(validClimb(course, c.ms, c.trace)).toBe(true);
  expect(validClimb(course, c.ms - 5000, c.trace)).toBe(false);
  expect(validClimb(course, 5000, c.trace.slice(0, 13 * 6))).toBe(false);
  expect(validClimb(climbCourse(2902, 3), c.ms, c.trace)).toBe(false);
  // Straight up from the start to the bell.
  const n = 60, first = course[0]!, top = course.at(-1)!;
  const straight = Array.from({ length: n }, (_, i) => packPoint(first.x + ((top.x - first.x) * i) / n, first.y + ((top.y - first.y) * i) / (n - 1), first.z + ((top.z - first.z) * i) / n)).join('');
  expect(validClimb(course, n * RULES.sky.sampleMs, straight)).toBe(false);
  expect(validClimb(course, n * RULES.sky.sampleMs, `${straight}!!!!!!`)).toBe(false);
});

it('no wind blows in front of the gate of the pagoda', () => {
  for (let id = 1; id <= 60; id++)
    for (const w of windsOf(id)) {
      const mouth = windPoint(w, 0);
      expect(Math.hypot(mouth.x - ABYSS_GATE.x, mouth.z - ABYSS_GATE.z), `island ${id}`).toBeGreaterThan(4.4);
    }
});
