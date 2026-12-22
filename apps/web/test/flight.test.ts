import { describe, expect, it } from 'vitest';
import { RULES } from '@towncoded/shared';
import { FALLS, fly, type Air } from '../src/three/flight';
import type { Body } from '../src/three/walkGround';

const gear = { speed: 1.75, jump: 1, air: 0, glide: 0 };
const { dragon_sky: dragon, koi_sky: koi } = RULES.mounts.skill;
const air: Air = { solids: [{ x: 0, z: 5, r: 1.5, h: 3 }, { x: 6, z: 0, r: 0.3 }], land: (x, z) => Math.hypot(x, z) < 17, reach: 33, falls: [{ x: 0, z: 18.3 }] };
const body = (at: Partial<Body> = {}): Body => ({ x: 0, y: 0, z: 0, yaw: 0, speed: 0, vx: 0, vy: 0, vz: 0, grounded: true, local: true, seen: 0, cloud: true, ...at });
const go = (b: Body, skill: typeof dragon, seconds: number, wish = { x: 0, z: 0 }) => {
  const seen: (string | null)[] = [];
  for (let t = 0; t < seconds; t += 1 / 90) seen.push(fly(b, wish, skill!, gear, air, 1 / 90));
  return seen.filter(Boolean);
};

describe('flying mounts', () => {
  it('goes up while the jump is held, no higher than it can, and comes down by itself', () => {
    const b = body({ x: -8, lift: true });
    expect(go(b, dragon, 4)).toEqual(['jump']);
    expect(b.y).toBeCloseTo(dragon!.high!, 1);
    b.lift = false;
    expect(go(b, dragon, 9)).toEqual(['land']);
    expect(b.y).toBe(0);
    expect(b.grounded).toBe(true);
  });
  it('passes over a home and rests on its roof, but not through its walls', () => {
    const low = body();
    go(low, dragon, 2, { x: 0, z: 1 });
    expect(Math.hypot(low.x, low.z - 5)).toBeGreaterThan(1.7);
    const high = body({ z: 5, y: 5, grounded: false });
    go(high, dragon, 6);
    expect(high.y).toBeCloseTo(3, 1);
    expect(high.grounded).toBe(true);
  });
  it('stops at the end of its range, over the void', () => {
    const b = body({ x: -20 });
    go(b, dragon, 5, { x: -1, z: 0 });
    expect(Math.hypot(b.x, b.z)).toBeLessThanOrEqual(33.01);
    expect(b.y).toBe(0);
  });
  it('picks up who calls it during a fall', () => {
    const b = body({ x: 20, y: -6, vy: -9, grounded: false });
    go(b, dragon, 2);
    expect(b.y).toBe(0);
  });
  it('only the koi goes down along the waterfall, and swims back up', () => {
    const k = body({ z: 18.3, crouch: true });
    go(k, koi, 5);
    expect(k.y).toBeCloseTo(FALLS.deep, 0);
    go(k, koi, 2, { x: 0, z: -1 });
    expect(air.land(k.x, k.z)).toBe(false);
    Object.assign(k, { crouch: false, lift: true });
    go(k, koi, 5);
    expect(k.y).toBeCloseTo(koi!.high!, 1);
    const d = body({ z: 18.3, crouch: true });
    go(d, dragon, 3);
    expect(d.y).toBeGreaterThanOrEqual(-0.01);
  });
});
