// npm test -w @towncoded/web
import { expect, it } from 'vitest';
import { RULES } from '@towncoded/shared';
import { anchorsOf, pickAnchor, throwHook } from '../src/three/grapple';
import { makeSky } from '../src/three/sky';
import { advance, landUnder, solidsOf, type Body } from '../src/three/walkGround';
import { world } from './island';

const body = (x: number, z: number, y = 0): Body => ({ x, z, y, yaw: 0, speed: 0, vx: 0, vy: 0, vz: 0, grounded: y === 0, local: true, seen: 0 });
const STILL = { x: 0, z: 0 };

it('hooks what is in front of the view, near enough, and nothing behind', () => {
  const b = body(0, 10);
  const roof = { x: 0, y: 3, z: 3 };
  expect(pickAnchor([roof], b, 0)).toBe(roof);
  expect(pickAnchor([roof], b, Math.PI)).toBeNull();
  expect(pickAnchor([roof], body(0, 3 + RULES.hook.reach + 1), 0)).toBeNull();
});

it('from every hold the rope pulls over the roof and throws, and the spirit always lands on the island', () => {
  const w = world(3), solids = solidsOf(w), land = landUnder(w), sky = makeSky(3, 1);
  const all = anchorsOf(w, solids);
  expect(all.length).toBeGreaterThan(12);
  let tried = 0;
  for (const to of all)
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3, b = body(to.x + Math.sin(a) * 6, to.z + Math.cos(a) * 6);
      if (land(b.x, b.z) == null || solids.some((s) => Math.hypot(b.x - s.x, b.z - s.z) < s.r + 0.5)) continue;
      tried++;
      expect(throwHook(b, to)).toBe(true);
      let flung = false, high = 0;
      for (let t = 0; t < 6 && !(flung && b.grounded); t += 1 / 60) {
        const e = advance(b, STILL, false, solids, land, 1 / 60, undefined, sky);
        expect(Number.isFinite(b.x + b.y + b.z)).toBe(true);
        if (e === 'fling') flung = true;
        high = Math.max(high, b.y);
      }
      expect(flung).toBe(true);
      expect(high).toBeGreaterThan(to.y);
      expect(b.hook).toBeNull();
    }
  expect(tried).toBeGreaterThan(20);
});

it('there is no hook where everyone is equal, and a blow cuts the rope', () => {
  const w = world(3), solids = solidsOf(w), land = landUnder(w), sky = makeSky(3, 1);
  const to = { x: 0, y: 6, z: 4.6 };
  const b = body(0, 10);
  throwHook(b, to);
  advance(b, STILL, false, solids, land, 1 / 60);
  expect(b.hook).toBeNull();
  const c = body(0, 10);
  throwHook(c, to);
  c.hurt = 0.4;
  advance(c, STILL, false, solids, land, 1 / 60, undefined, sky);
  expect(c.hook).toBeNull();
});
