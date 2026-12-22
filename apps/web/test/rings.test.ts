import { expect, it } from 'vitest';
import { RING_THEMES, RULES, type WorldSnapshot } from '@towncoded/shared';
import { plotToWorld } from '../src/three/layout';
import { restDoors } from '../src/three/places';
import { RADIUS, landUnder, solidsOf } from '../src/three/walkGround';

const CELL = 0.3, HALF = 150, SIDE = HALF * 2 + 1;
const cell = (n: number) => Math.round(n / CELL) + HALF;

// Two rings of the same theme, a palace on every plot: the most crowded they get.
for (const [i, theme] of RING_THEMES.entries())
  it(`${theme}: every home and every seat can be reached on foot, whatever stands on the ring`, () => {
    const world = {
      island: { id: i + 1, rings: 2, ringThemes: [theme, theme], fair: null, work: null, completed: [] },
      plots: Array.from({ length: RULES.ringPlots[2]! }, (_, slot) => ({ slot, home: 4, ownerTag: String(slot), decor: [] })),
      agents: [],
    } as unknown as WorldSnapshot;
    const plain = { ...world, island: { ...world.island, ringThemes: [null, null] } } as WorldSnapshot;
    const solids = solidsOf(world), land = landUnder(world);
    expect(solids.length).toBeGreaterThan(solidsOf(plain).length + 30);
    const seen = new Uint8Array(SIDE * SIDE), queue = [[cell(4), cell(4)]];
    for (const [a, b] of queue) for (const [da, db] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const m = a! + da, n = b! + db, x = (m - HALF) * CELL, z = (n - HALF) * CELL;
      if (seen[m * SIDE + n] || !land(x, z) || solids.some((s) => Math.hypot(s.x - x, s.z - z) < s.r + RADIUS)) continue;
      seen[m * SIDE + n] = 1;
      queue.push([m, n]);
    }
    const near = (x: number, z: number, r: number) => queue.some(([a, b]) => Math.hypot((a! - HALF) * CELL - x, (b! - HALF) * CELL - z) < r);
    for (const p of world.plots) {
      const door = plotToWorld(p.slot, 0, 0.9);
      expect([p.slot, near(door.x, door.z, 1.2)]).toEqual([p.slot, true]);
    }
    for (const seat of restDoors(world).flatMap((d) => d.seats ?? [])) expect(near(seat.x, seat.z, 0.6)).toBe(true);
  });
