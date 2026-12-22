// npm test -w @towncoded/web
import { expect, it } from 'vitest';
import { ITEMS, RULES, lapCourse, validLap, type WorldSnapshot } from '@towncoded/shared';
import { SPECIALS } from '../src/three/fightStyles';
import { restDoors, usableDoors } from '../src/three/places';
import { stick } from '../src/components/gamepad';
import { RADIUS, VIEW, advance, landUnder, newSteering, solidsOf, startOf, shove, startSlide, type Body, type Solid, zoomView } from '../src/three/walkGround';

// A full first ring with every public work: the most crowded an island gets.
const world = (id: number) =>
  ({
    island: { id, rings: 0, fair: {}, work: null, completed: ['well', 'notice_board', 'shrine', 'ramen_alley', 'onsen', 'arcade_hall', 'sky_pagoda'] },
    plots: Array.from({ length: RULES.plotsPerIsland }, (_, slot) => ({ slot, home: 4, ownerTag: String(slot) })),
    agents: [],
  }) as unknown as WorldSnapshot;

const CELL = 0.25, HALF = 72, SIDE = HALF * 2 + 1;
const cell = (n: number) => Math.round(n / CELL) + HALF;
const freeCells = (solids: Solid[]) =>
  Uint8Array.from({ length: SIDE * SIDE }, (_, k) => {
    const x = (Math.floor(k / SIDE) - HALF) * CELL, z = ((k % SIDE) - HALF) * CELL;
    return Number(Math.hypot(x, z) < 16.4 && solids.every((s) => Math.hypot(s.x - x, s.z - z) > s.r + RADIUS + 0.03));
  });

/** The way to a gate around everything solid, on a fine grid: from any point, where to head next. */
function wayTo(gate: { x: number; z: number }, free: Uint8Array) {
  const steps = new Int32Array(SIDE * SIDE).fill(-1);
  const near = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const;
  const queue = [[cell(gate.x), cell(gate.z)]];
  steps[queue[0]![0]! * SIDE + queue[0]![1]!] = 0;
  for (const [i, j] of queue)
    for (const [di, dj] of near) {
      const k = (i! + di) * SIDE + j! + dj;
      if (steps[k] !== -1 || !free[k]) continue;
      steps[k] = steps[i! * SIDE + j!]! + 1;
      queue.push([i! + di, j! + dj]);
    }
  return (x: number, z: number) => {
    let i = cell(x), j = cell(z);
    for (let ahead = 0; ahead < 3; ahead++) {
      let best = [i, j, Infinity];
      for (const [di, dj] of near) {
        const n = steps[(i + di) * SIDE + j + dj]!;
        if (n >= 0 && n < best[2]!) best = [i + di, j + dj, n];
      }
      if (best[2] === Infinity) break;
      [i, j] = best as [number, number];
      if (!best[2]) break;
    }
    return { x: (i - HALF) * CELL, z: (j - HALF) * CELL };
  };
}

it('the course of any day can be finished, and the server accepts the run', () => {
  const islands = [1, 2, 3, 4].map((id) => {
    const w = world(id), solids = solidsOf(w);
    return { id, solids, land: landUnder(w), free: freeCells(solids) };
  });
  for (let d = 0; d < 120; d++) {
    const { id, solids, land, free } = islands[d % 4]!;
    const gates = lapCourse(new Date(Date.UTC(2026, 11, 22) + d * 86_400_000).toISOString().slice(0, 10), id);
    const ways = gates.map((g) => wayTo(g, free));
    const from = startOf(gates, solids);
    const b: Body = { ...from, y: 0, speed: 0, vx: 0, vy: 0, vz: 0, grounded: true, local: true, seen: 0 };
    const trace: number[] = [];
    let ms = 0, next = 0;
    while (next < gates.length && ms < 90_000) {
      const g = gates[next]!;
      const far = Math.hypot(g.x - b.x, g.z - b.z);
      const to = far < 1 ? g : ways[next]!(b.x, b.z);
      const a = Math.atan2(to.x - b.x, to.z - b.z);
      const push = far < 1.4 && b.grounded && g.high ? 0.5 : 1;
      if (trace.length / 2 <= ms / RULES.stroll.sampleMs) trace.push(Math.round(b.x * 10), Math.round(b.z * 10));
      const event = advance(b, { x: Math.sin(a) * push, z: Math.cos(a) * push }, g.high && far < 1.7, solids, land, 1 / 90);
      expect(event).not.toBe('lost');
      ms += 1000 / 90;
      if (far <= RULES.stroll.gateReach && (g.high ? b.y >= 0.45 : b.y <= 1.4)) next++;
    }
    expect([d, next]).toEqual([d, gates.length]);
    expect([d, validLap(gates, Math.round(ms), trace)]).toEqual([d, true]);
  }
}, 30_000);

it('stepping off the shore falls, standing on the grass does not', () => {
  const w = world(1);
  const land = landUnder(w);
  expect(land(10, 10)).toBe(true);
  expect(land(21, 0)).toBe(false);
  const b: Body = { x: 21, z: 0, y: 0, yaw: 0, speed: 0, vx: 0, vy: 0, vz: 0, grounded: true, local: true, seen: 0 };
  let event = null;
  for (let i = 0; i < 400 && event !== 'lost'; i++) event = advance(b, { x: 0, z: 0 }, false, [], land, 1 / 90);
  expect(event).toBe('lost');
});

it('a crouched spirit is slow and never steps off the edge, a standing one falls', () => {
  const w = world(1), land = landUnder(w);
  const walk = (crouch: boolean, heading: number) => {
    const b: Body = { x: 0, y: 0, z: 0, yaw: 0, speed: 0, vx: 0, vy: 0, vz: 0, grounded: true, local: true, seen: 0, crouch };
    let top = 0;
    for (let i = 0; i < 90 * 14; i++) {
      advance(b, { x: Math.cos(heading), z: Math.sin(heading) }, false, [], land, 1 / 90);
      top = Math.max(top, b.speed);
      if (!b.grounded) break;
    }
    return { b, top };
  };
  for (let a = 0; a < 24; a++) {
    const heading = (a / 24) * Math.PI * 2;
    expect(walk(false, heading).b.grounded).toBe(false);
    const { b, top } = walk(true, heading);
    expect(b.grounded && land(b.x, b.z)).toBe(true);
    expect(Math.hypot(b.x, b.z)).toBeGreaterThan(14);
    expect(top).toBeLessThanOrEqual(RULES.stroll.speed * RULES.stroll.crouch + 0.01);
  }
});

it('a slide goes fast for a moment, then has to rest', () => {
  const b: Body = { x: 0, y: 0, z: 0, yaw: 0, speed: 0, vx: 0, vy: 0, vz: 0, grounded: true, local: true, seen: 0 };
  const go = (seconds: number) => {
    for (let i = 0; i < seconds * 90; i++) advance(b, { x: 0, z: 0 }, false, [], () => true, 1 / 90);
  };
  expect(startSlide(b, { x: 1, z: 0 })).toBe(true);
  go(0.6);
  expect(b.x).toBeGreaterThan(4);
  expect(Math.abs(b.z)).toBeLessThan(0.01);
  go(1);
  expect(b.speed).toBeLessThan(0.1);
  expect(startSlide(b, { x: 1, z: 0 })).toBe(false);
  go(1.5);
  expect(startSlide(b, { x: 1, z: 0 })).toBe(true);
});

it('a blow throws the spirit: no steering while it flies, and a strong one near the edge sends it off', () => {
  const land = landUnder(world(1));
  const thrown = (x: number, push: readonly [number, number, number], stun: number) => {
    const b: Body = { ...fresh(), x };
    shove(b, push, stun / 1000);
    // The human pushes back with all their might.
    for (let i = 0; i < 90 * 2; i++) advance(b, { x: b.hurt ? -1 : 0, z: 0 }, false, [], land, 1 / 90);
    return b;
  };
  const F = RULES.fight;
  const small = thrown(15, [F.fast.push, 0, 0], F.fast.stun);
  expect(small.x).toBeGreaterThan(15);
  expect(small.x).toBeLessThan(16.5);
  expect(small.grounded).toBe(true);
  const special = thrown(15, [F.special.push, 0, F.special.lift], F.special.stun);
  expect(special.x).toBeGreaterThan(20);
  expect(special.y).toBeLessThan(F.fallen);
});

it('every aura has its own special move, in both languages', () => {
  for (const i of ITEMS.filter((x) => x.slot === 'aura')) expect(SPECIALS[i.id]?.name.it && SPECIALS[i.id]?.name.en, i.id).toBeTruthy();
});

const fresh = (): Body => ({ x: 0, y: 0, z: 0, yaw: 0, speed: 0, vx: 0, vy: 0, vz: 0, grounded: true, local: true, seen: 0 });
const still = { x: 0, z: 0 };

it('the fan jumps once more in the air, the umbrella falls slowly', () => {
  const flight = (gear: { speed: number; jump: number; air: number; glide: number }, lift: boolean) => {
    const b = { ...fresh(), lift };
    let top = 0, steps = 0;
    advance(b, still, true, [], () => true, 1 / 90, gear);
    while (!b.grounded && steps++ < 2000) {
      // Pressing jump again and again: only one more counts.
      advance(b, still, steps % 20 === 0, [], () => true, 1 / 90, gear);
      top = Math.max(top, b.y);
    }
    return { top, steps, b };
  };
  const plain = flight({ speed: 1, jump: 1, air: 0, glide: 0 }, true);
  const fan = flight({ speed: 1, jump: 1, air: 0.9, glide: 0 }, true);
  expect(fan.top).toBeGreaterThan(plain.top * 1.4);
  expect(fan.top).toBeLessThan(plain.top * 2);
  expect(fan.b.spent).toBe(false);
  expect(flight({ speed: 1, jump: 1, air: 0, glide: 1.7 }, true).steps).toBeGreaterThan(plain.steps * 1.3);
  expect(flight({ speed: 1, jump: 1, air: 0, glide: 1.7 }, false).steps).toBe(plain.steps);
});

it('the cloud stops at the end of its range and picks up a falling spirit', () => {
  const sky = (x: number, z: number) => Math.hypot(x, z) < 20;
  const b = { ...fresh(), cloud: true };
  for (let i = 0; i < 90 * 8; i++) advance(b, { x: 1, z: 0.2 }, false, [], sky, 1 / 90);
  expect(b.grounded && sky(b.x, b.z)).toBe(true);
  Object.assign(b, { x: 18, z: 0, y: -8, vy: -9, vx: 0, vz: 0, grounded: false });
  for (let i = 0; i < 180; i++) advance(b, still, false, [], sky, 1 / 90);
  expect(b.y).toBe(0);
  expect(b.grounded).toBe(true);
});

it('the walk starts far from the spirit and the zoom stays in its limits', () => {
  const s = newSteering();
  expect(s.distance).toBe(VIEW.start);
  expect(VIEW.start).toBeGreaterThan((VIEW.min + VIEW.max) / 3);
  for (let i = 0; i < 40; i++) zoomView(s, 0.8);
  expect(s.distance).toBe(VIEW.min);
  for (let i = 0; i < 40; i++) zoomView(s, 1.25);
  expect(s.distance).toBe(VIEW.max);
});

it('every seat is on the island and its place can be reached on foot', () => {
  for (const id of [1, 2, 3, 4, 5, 6]) {
    const w = world(id), land = landUnder(w), solids = solidsOf(w);
    const doors = restDoors(w);
    expect(doors.map((d) => d.id)).toEqual(['bench-0', 'bench-1', 'brink-2', 'brink-3', 'onsen']);
    for (const d of doors) {
      for (const s of d.seats!) expect([id, d.id, land(s.x, s.z)]).toEqual([id, d.id, true]);
      let reach = false;
      for (let a = 0; a < 6.3; a += 0.2)
        for (let r = 0.1; r < d.r; r += 0.15) {
          const x = d.x + Math.sin(a) * r, z = d.z + Math.cos(a) * r;
          reach ||= land(x, z) && solids.every((s) => Math.hypot(s.x - x, s.z - z) > s.r + RADIUS);
        }
      expect([id, d.id, reach]).toEqual([id, d.id, true]);
    }
  }
});

it('only decorations that do something can be used, shiny ones too, never the ones on the islet', () => {
  const w = world(1);
  (w.plots[2] as { decor: unknown }).decor = [{ item: 'taiko_drum', spot: 1 }, { item: 'shiny_wind_chime', spot: 0 }, { item: 'stone_lantern', spot: 2 }, { item: 'koi_pond', spot: RULES.islet.firstSpot }];
  const doors = usableDoors({ ...w, plots: [w.plots[2]!] } as WorldSnapshot);
  expect(doors.map((d) => d.use)).toEqual([{ what: 'taiko_drum', slot: 2, spot: 1 }, { what: 'wind_chime', slot: 2, spot: 0 }]);
});

it('a joypad stick rests in the middle and pushes to the full, never beyond', () => {
  expect(stick(0.1, -0.1)).toEqual([0, 0]);
  expect(Math.hypot(...stick(0.8, 0.8))).toBeCloseTo(1);
  const [x, y] = stick(0.4, 0);
  expect(x).toBeGreaterThan(0.2);
  expect(x).toBeLessThan(0.4);
  expect(y).toBe(0);
});
