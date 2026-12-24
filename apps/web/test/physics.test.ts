// The physics of the walk: the same on every screen, solid things with their real shape, a body with a weight.
import { expect, it } from 'vitest';
import { GRAVITY, ITEMS, JUMP, strollGear, type WorldSnapshot } from '@towncoded/shared';
import { world } from './island';
import { Heard, Weight } from '../src/three/bodyWeight';
import { fly } from '../src/three/flight';
import { plotToWorld } from '../src/three/layout';
import { restDoors, usableDoors } from '../src/three/places';
import { boxOf, touch, type Solid } from '../src/three/solids';
import { RADIUS, SLICE, advance, landUnder, solidsOf, thingsOf, type Body } from '../src/three/walkGround';

const fresh = (at: Partial<Body> = {}): Body => ({ x: 0, y: 0, z: 0, yaw: 0, speed: 0, vx: 0, vy: 0, vz: 0, grounded: true, local: true, seen: 0, ...at });
const everywhere = () => true;
const sky = { floors: [], winds: [] };
/** Frames of a screen, cut in slices as WalkRig does. */
const frames = (hz: number, seconds: number, step: (dt: number, t: number) => void) => {
  for (let i = 0; i < Math.round(hz * seconds); i++) for (let left = 1 / hz; left > 1e-9; ) {
    const dt = Math.min(left, SLICE);
    left -= dt;
    step(dt, i / hz);
  }
};

it('a run and a jump are the same at 30, 60, 90, 120 and 144 frames a second', () => {
  const seen = [30, 60, 90, 120, 144].map((hz) => {
    const b = fresh();
    let top = 0, jumped = false;
    frames(hz, 1, (dt) => {
      advance(b, { x: 1, z: 0 }, !jumped, [], everywhere, dt);
      jumped = true;
      top = Math.max(top, b.y);
    });
    return { top, far: b.x };
  });
  for (const s of seen) {
    expect(Math.abs(s.top - seen[2]!.top)).toBeLessThan(0.012);
    expect(Math.abs(s.far - seen[2]!.far)).toBeLessThan(0.06);
  }
  // As high as it has always been.
  expect(seen[2]!.top).toBeCloseTo((JUMP * JUMP) / (2 * GRAVITY) - (JUMP * SLICE) / 2, 2);
});

it('the walls of a home are where they are drawn, corners included', () => {
  const home: Solid = { x: 3, z: 2, r: 1.5, h: 2.6, box: boxOf(1.5, 1, 0.7) };
  for (let a = 0; a < 6.28; a += 0.1) {
    const b = fresh({ x: 3 + Math.sin(a) * 6, z: 2 + Math.cos(a) * 6 });
    for (let i = 0; i < 300; i++) {
      advance(b, { x: -Math.sin(a), z: -Math.cos(a) }, false, [home], everywhere, SLICE);
      const out = touch(home, b.x, b.z, RADIUS);
      expect(out?.deep ?? 0).toBeLessThan(1e-6);
    }
  }
});

it('against a wall the body stops, between two things it does not tremble', () => {
  const b = fresh();
  const wall: Solid = { x: 0, z: 3, r: 1, box: boxOf(4, 0.5, 0) };
  for (let i = 0; i < 180; i++) advance(b, { x: 0, z: 1 }, false, [wall], everywhere, SLICE);
  expect(b.speed).toBeLessThan(0.05);
  const c = fresh(), pair: Solid[] = [{ x: -0.9, z: 2, r: 0.8 }, { x: 0.9, z: 2, r: 0.8 }];
  for (let i = 0; i < 180; i++) advance(c, { x: 0, z: 1 }, false, pair, everywhere, SLICE);
  const { x, z } = c;
  for (let i = 0; i < 90; i++) {
    advance(c, { x: 0, z: 1 }, false, pair, everywhere, SLICE);
    expect(Math.hypot(c.x - x, c.z - z)).toBeLessThan(0.002);
  }
});

/** Every garden with something in each place, a different thing at every turn. */
const gardens = (turn: number) => {
  const decor = ITEMS.filter((i) => i.slot === 'decor');
  const w = world(1 + (turn % 4)) as unknown as { island: Record<string, unknown>; plots: Record<string, unknown>[] };
  (w.island.completed as string[]).push('paper_lanterns');
  w.plots.forEach((p, slot) => (p.decor = Array.from({ length: 8 }, (_, spot) => ({ item: decor[(turn * 96 + slot * 8 + spot) % decor.length]!.id, spot, age: 60 }))));
  return w as unknown as WorldSnapshot;
};

it('with full gardens, homes, benches and decorations in use can still be reached, and nobody is ever locked in', () => {
  const size = 0.2, half = 95, side = half * 2 + 1;
  for (const turn of [0, 1]) {
    const w = gardens(turn), land = landUnder(w), all = [...solidsOf(w), ...thingsOf(w)];
    expect(all.length).toBeGreaterThan(80);
    const free = Uint8Array.from({ length: side * side }, (_, k) => {
      const x = (Math.floor(k / side) - half) * size, z = ((k % side) - half) * size;
      return Number(land(x, z) && !all.some((s) => touch(s, x, z, RADIUS)));
    });
    const from = (half + Math.round(3 / size)) * side + half + Math.round(3 / size);
    expect(free[from]).toBe(1);
    const seen = new Uint8Array(side * side), queue = [from];
    seen[from] = 1;
    for (const k of queue) for (const d of [1, -1, side, -side, side + 1, side - 1, 1 - side, -side - 1]) if (free[k + d] && !seen[k + d]) {
      seen[k + d] = 1;
      queue.push(k + d);
    }
    const doors = [...restDoors(w), ...usableDoors(w), ...w.plots.map((p) => ({ id: `home-${p.slot}`, ...(({ x, z }) => ({ x, z }))(plotToWorld(p.slot, 0, 0.9)), r: 1.5 }))];
    for (const d of doors) {
      const near = queue.some((k) => Math.hypot((Math.floor(k / side) - half) * size - d.x, ((k % side) - half) * size - d.z) < d.r - 0.1);
      expect([turn, d.id, near]).toEqual([turn, d.id, true]);
    }
  }
});

it('one can jump over what is low, and who is inside something when a game ends is moved out gently', () => {
  const w = gardens(0), low = thingsOf(w).filter((s) => s.h! < 1);
  expect(low.length).toBeGreaterThan(5);
  const daruma: Solid = { x: 0, z: 2, r: 0.23, h: 0.55, soft: true };
  const b = fresh();
  let t = 0, bounced = false;
  while (b.z < 4 && t < 400) bounced ||= advance(b, { x: 0, z: 1 }, t++ === 14, [daruma], everywhere, SLICE, undefined, sky) === 'roof';
  expect(b.z).toBeGreaterThan(3.9);
  expect(Math.abs(b.x)).toBeLessThan(0.05);
  expect(bounced).toBe(false);
  const c = fresh({ z: 2.05 });
  let most = 0;
  for (let i = 0; i < 60; i++) {
    const { x, z } = c;
    advance(c, { x: 0, z: 0 }, false, [daruma], everywhere, SLICE, undefined, sky);
    most = Math.max(most, Math.hypot(c.x - x, c.z - z));
  }
  expect(touch(daruma, c.x, c.z, RADIUS - 0.001)).toBe(null);
  expect(most).toBeLessThan(0.2);
});

it('a flyer slows down before the end of its range', () => {
  const b = fresh({ y: 3, grounded: false, lift: true });
  let last = 0;
  for (let i = 0; i < 90 * 8; i++) {
    fly(b, { x: 1, z: 0 }, { high: 7, rise: 3, reach: 16 }, { speed: 1.7, jump: 1, air: 0, glide: 0 }, { solids: [], land: everywhere, reach: 30, falls: [] }, SLICE);
    if (i > 30) expect(b.vx - last).toBeGreaterThan(-1.2);
    last = b.vx;
  }
  expect(b.x).toBeGreaterThan(29.5);
  expect(b.x).toBeLessThanOrEqual(30);
});

it('the body bends its knees more after a longer fall, leans into a bend, and comes back upright', () => {
  const joint = () => ({ rotation: { x: 0, y: 0, z: 0 }, position: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } });
  const pose = (w: Weight) => {
    const r = { b: joint(), armL: joint(), armR: joint(), legL: joint(), legR: joint() };
    w.apply(r as never, null, 1 / 60);
    return r.b;
  };
  const fall = (from: number) => {
    const w = new Weight();
    let y = from, vy = 0, low = 0, end = 0;
    for (let i = 0; i < 240; i++) {
      vy -= GRAVITY / 60;
      y = Math.max(0, y + vy / 60);
      if (!y) vy = 0;
      w.step(0, y, 0, 0, y > 0.12, 1 / 60);
      low = Math.min(low, (end = pose(w).position.y));
    }
    expect(Math.abs(end)).toBeLessThan(0.003);
    return low;
  };
  expect(fall(1.2)).toBeLessThan(-0.04);
  expect(fall(5)).toBeLessThan(fall(1.2) - 0.03);
  const w = new Weight();
  let lean = 0, x = 0, z = 0;
  for (let i = 0; i < 180; i++) {
    // Straight on, then a bend to its left (+x), then straight again.
    const yaw = Math.min(1.57, Math.max(0, (i - 60) * 0.06));
    x += (Math.sin(yaw) * 5.6) / 60;
    z += (Math.cos(yaw) * 5.6) / 60;
    w.step(x, 0, z, yaw, false, 1 / 60);
    const b = pose(w);
    if (i > 60 && i < 90) lean = Math.min(lean, b.rotation.z);
    if (i === 179) expect(Math.abs(b.rotation.z)).toBeLessThan(0.01);
  }
  expect(lean).toBeLessThan(-0.05);
});

it('the others move at an even pace between the places heard, and stop where they stopped', () => {
  const at = { x: 0, y: 0, z: 0 }, h = new Heard();
  let spot = { x: 0, y: 0, z: 0 };
  const paces: number[] = [];
  for (let i = 0; i < 300; i++) {
    const t = i / 60;
    // Eight times a second, never exactly on time; still after three seconds.
    if (i % 8 === (i % 3 ? 0 : 1) || i % 8 === 0) spot = { x: Math.min(t, 3) * 5.6, y: 0, z: 0 };
    h.to(at, spot, t, 1 / 60);
    if (t > 1 && t < 2.9) paces.push(h.pace);
  }
  expect(Math.min(...paces)).toBeGreaterThan(5.6 * 0.6);
  expect(Math.max(...paces)).toBeLessThan(5.6 * 1.45);
  expect(at.x).toBeCloseTo(5.6 * 3, 1);
  expect(h.pace).toBeLessThan(0.05);
});


it('the blue lion leaps once more in the air, and only once; the longest leap is still the one of the tiger', () => {
  const top = (mount: string) => {
    const b = fresh({ cloud: true });
    let high = 0, leaps = 0;
    // The key is pressed again at every top.
    for (let i = 0; i < 400 && (i === 0 || !b.grounded); i++) {
      if (advance(b, { x: 1, z: 0 }, i === 0 || (b.vy < 0.2 && b.vy > -0.5), [], everywhere, SLICE, strollGear({ mount }, true)) === 'jump') leaps++;
      high = Math.max(high, b.y);
    }
    return { high, leaps };
  };
  const lion = top('lion_azure'), snow = top('lion_snow'), tiger = top('tiger_royal');
  expect([lion.leaps, snow.leaps, tiger.leaps]).toEqual([2, 1, 1]);
  expect(lion.high).toBeGreaterThan(snow.high * 1.5);
  expect(lion.high).toBeLessThan(tiger.high * 1.05);
});
