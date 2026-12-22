// npx vitest run test/indoors.test.ts (in apps/web)
import { expect, it } from 'vitest';
import { HOME_ROOMS, RULES, arrangeRoom, homeWord, readHome, type FurniturePose } from '@towncoded/shared';
import type { Interior } from '../src/api';
import { DOOR, FRONT, HALL, clearRooms, climbed, floorAt, hold, homePlan, isOut, landing, roomAt, stepAt, type HomePlan } from '../src/three/homePlan';
import { enterHome, hearIndoors, hearWalk, homeOf, leaveHome } from '../src/three/indoors';
import { RADIUS, advance, type Body } from '../src/three/walkGround';
import { walkers } from '../src/three/walkers';

const every = (ids: string[]) => HOME_ROOMS.filter((r) => ids.includes(r.id)).map(({ id, floor, firstSlot, slots }) => ({ id, floor, firstSlot, slots }));
/** Every slot taken by the largest piece there can be. */
const home = (slots: number, ids: string[], poses: Record<number, FurniturePose> = {}, floors: number[] = []) => {
  const rooms = every(ids);
  const all = [...Array.from({ length: slots }, (_, i) => i), ...rooms.flatMap((r) => Array.from({ length: r.slots }, (_, i) => r.firstSlot + i))];
  return {
    slots, rooms, floors: [...new Set([...floors, ...rooms.map((r) => r.floor).filter(Boolean)])],
    aquarium: [{ entry: 'koi', first_at: 0, island: null }], items: all.map((slot) => ({ slot, item: 'bonsai', serial: null, inventoryId: slot })),
    studio: { style: { poses } },
  } as unknown as Interior;
};
const ALL = HOME_ROOMS.map((r) => r.id);
/** Furniture pushed as far forward as the owner is allowed to. */
const forward = (h: Interior) => {
  let poses: Record<number, FurniturePose> = {};
  const push = (first: number, count: number) => {
    const taken = new Set(Array.from({ length: count }, (_, i) => first + i));
    for (const slot of [...taken].sort((a, b) => (b % 2) - (a % 2)))
      for (let z = 9; z > 0; z--) {
        const next = arrangeRoom(poses, first, count, slot, { x: 0, z, turn: 0 }, taken);
        if (next) {
          poses = next;
          break;
        }
      }
  };
  push(0, h.slots);
  h.rooms!.forEach((r) => push(r.firstSlot, r.slots));
  return poses;
};
const homes: [string, Interior][] = [
  ...RULES.interiorSlots.map((n, i): [string, Interior] => [`home ${i}, one room`, home(n, [])]),
  ...ALL.map((id): [string, Interior] => [`only ${id}`, home(8, [id])]),
  ['everything', home(10, ALL)],
  ['everything, furniture forward', home(10, ALL, forward(home(10, ALL)))],
  ['upper floors still empty', home(8, [], {}, [1, 2])],
];

const CELL = 0.1;
const free = (plan: HomePlan, i: number, x: number, z: number) => {
  const f = plan.floors[i]!;
  const p = { x, z };
  hold(p, f.walls, RADIUS);
  return Math.hypot(p.x - x, p.z - z) < 1e-6 && f.solids.every((s) => Math.hypot(s.x - x, s.z - z) >= s.r + RADIUS);
};
/** Every spot reached on foot from a point, on a fine grid. */
function reach(plan: HomePlan, i: number, from: { x: number; z: number }) {
  const f = plan.floors[i]!;
  const seen = new Set<string>();
  const queue: [number, number][] = [[0, 0]];
  const out: { x: number; z: number }[] = [];
  for (const [a, b] of queue) {
    const key = `${a},${b}`, x = from.x + a * CELL, z = from.z + b * CELL;
    if (seen.has(key) || x < f.x0 || x > f.x1 || Math.abs(z - f.z) > 9 || !free(plan, i, x, z)) continue;
    seen.add(key);
    out.push({ x, z });
    queue.push([a + 1, b], [a - 1, b], [a, b + 1], [a, b - 1]);
  }
  return out;
}

it.each(homes)('%s: every room is reached from the front door, nobody arrives inside furniture', (_, data) => {
  const plan = homePlan(data);
  expect(plan.floors.flatMap((f) => f.rooms.filter((r) => r.id).map((r) => r.id)).sort()).toEqual((data.rooms ?? []).map((r) => r.id).sort());
  expect(free(plan, 0, plan.start.x, plan.start.z)).toBe(true);
  const todo: [number, { x: number; z: number }][] = [[0, plan.start]];
  const been = new Set<number>();
  for (const [i, from] of todo) {
    if (been.has(i)) continue;
    been.add(i);
    const f = plan.floors[i]!;
    expect(free(plan, i, from.x, from.z)).toBe(true);
    const spots = reach(plan, i, from);
    f.rooms.forEach((r, n) => {
      const here = spots.filter((p) => roomAt(f, p.x, p.z) === n);
      // Not only the threshold: from one side to the other, and close to every piece of furniture.
      expect(Math.max(...here.map((p) => p.x)) - Math.min(...here.map((p) => p.x))).toBeGreaterThan(r.width * 0.6);
      for (const it of r.items) expect(here.some((p) => Math.hypot(p.x - it.x, p.z - it.z) < 1.6)).toBe(true);
    });
    if (!i) expect(spots.some((p) => isOut(plan, p.x, p.z))).toBe(true);
    for (const s of f.stairs) {
      expect(spots.some((p) => climbed(f, p.x, p.z) === s)).toBe(true);
      todo.push([s.to, landing(plan, s.to, i)]);
    }
  }
  expect(been.size).toBe(plan.floors.length);
});

it('positions indoors fit the walking message and never fall on an island', () => {
  for (const [, data] of homes)
    for (const [i, f] of homePlan(data).floors.entries()) {
      for (const x of [f.x0, f.x1]) for (const z of [f.z - 3.4, f.z + FRONT + HALL + 2]) {
        expect(Math.max(Math.abs(x), Math.abs(z))).toBeLessThan(60);
        expect(Math.abs(z)).toBeGreaterThan(43);
      }
      expect(floorAt(homePlan(data), (f.x0 + f.x1) / 2, f.z)).toBe(i);
    }
});

it('walls stop a running spirit, and the open door lets it out', () => {
  const plan = homePlan(home(6, ALL));
  const f = plan.floors[0]!;
  const go = (x: number, z: number, wish: { x: number; z: number }, seconds: number) => {
    const b: Body = { x, z, y: 0, yaw: 0, speed: 0, vx: 0, vz: 0, vy: 0, grounded: true, local: true, seen: 0 };
    for (let t = 0; t < seconds; t += 1 / 90) {
      advance(b, wish, false, f.solids, () => true, 1 / 90, { speed: 2.4, jump: 1, air: 0, glide: 0 });
      hold(b, f.walls, RADIUS);
      if (isOut(plan, b.x, b.z)) return 'out';
    }
    return b;
  };
  expect(go(plan.start.x, plan.start.z, { x: 0, z: 1 }, 1)).toBe('out');
  for (const [x, z] of [[1, 0], [-1, 0], [0.7, 0.7], [-0.7, -0.7], [0, 1]] as const) {
    const b = go(plan.door.x + DOOR + 1, plan.start.z, { x, z }, 6) as Body;
    expect(b.x > f.x0 && b.x < f.x1 && b.z < f.z + FRONT + HALL).toBe(true);
  }
});

it('the steps rise to the next floor, and the camera stops at walls but sees over them', () => {
  const plan = homePlan(home(6, ALL));
  const f = plan.floors[0]!, s = f.stairs[0]!;
  expect(stepAt(f, s.x, s.foot + 1)).toBe(0);
  expect(stepAt(f, s.x, s.foot - 3)).toBeGreaterThan(1.5);
  expect(stepAt(plan.floors[1]!, plan.floors[1]!.stairs.find((d) => !d.up)!.x, plan.floors[1]!.stairs[0]!.foot - 3)).toBeLessThan(-1.5);
  const main = f.rooms[0]!;
  const at = { x: main.x, y: 1.2, z: f.z + 3 };
  // From the front nothing is in the way; through the back wall the view stops; from above it is free again.
  expect(clearRooms(f, 0, at, { x: at.x, y: 3, z: at.z + 9 })).toBe(1);
  expect(clearRooms(f, 0, at, { x: at.x, y: 3, z: at.z - 9 })).toBeLessThan(0.7);
  expect(clearRooms(f, 0, at, { x: at.x, y: 12, z: at.z - 9 })).toBe(1);
  const tea = f.rooms.findIndex((r) => r.id === 'room_tea');
  const t = { x: f.rooms[tea]!.x, y: 1.2, z: f.z + 1 };
  expect(clearRooms(f, tea, t, { x: t.x, y: 3, z: t.z + 9 })).toBe(1);
  expect(clearRooms(f, 0, t, { x: t.x, y: 3, z: t.z + 9 })).toBeLessThan(0.5);
});

it('only who is in the same place is among the walkers', () => {
  expect(readHome(homeWord('prova-kon'))).toBe('prova-kon');
  expect(readHome(homeWord(null))).toBe(null);
  for (const bad of ['{"h":""}', '{"h":"A"}', ' {"h":"a"}', '{"h":"a"} ', '[0,0,0,0]', 7]) expect(readHome(bad)).toBeUndefined();
  hearWalk('ann', [100, 0, 0, 0]);
  hearIndoors({ type: 'indoors', handle: 'bob', home: 'host', at: [0, 5000, 0, 0] });
  hearIndoors({ type: 'indoors', handle: 'cat', home: 'other' });
  expect([...walkers.keys()]).toEqual(['ann']);
  const outdoors: Body = { x: 1, z: 1, y: 0, yaw: 0, speed: 0, vx: 0, vz: 0, vy: 0, grounded: true, local: true, seen: 0 };
  const body = { ...outdoors, z: 50 };
  walkers.set('me', outdoors);
  enterHome('me', 'host', body);
  expect([...walkers.keys()].sort()).toEqual(['bob', 'me']);
  expect(walkers.get('me')).toBe(body);
  hearIndoors({ type: 'indoors', handle: 'cat', home: 'host', at: [100, 5000, 0, 0] });
  hearWalk('bob', [200, 0, 0, 0]);
  expect([...walkers.keys()].sort()).toEqual(['cat', 'me']);
  leaveHome('me');
  expect([...walkers.keys()].sort()).toEqual(['ann', 'bob', 'me']);
  expect(walkers.get('me')).toBe(outdoors);
  expect([homeOf('cat'), homeOf('bob'), homeOf('me')]).toEqual(['host', null, null]);
  hearWalk('cat', null);
  expect(homeOf('cat')).toBe(null);
});
