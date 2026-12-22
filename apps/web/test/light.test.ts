import { beforeEach, describe, expect, it } from 'vitest';
import { RULES, STATUE, lapCourse, type WorldSnapshot } from '@towncoded/shared';
import { atWork, lightOver, lights, lit, moveLights, paceOf, reachOf, warm } from '../src/three/workLight';

beforeEach(() => {
  lights.length = 0;
  lit.left = lit.more = 0;
});

describe('light of the AIs at work', () => {
  it('grows with the AIs of the same spirit, up to a limit', () => {
    expect(paceOf(1)).toBe(RULES.light.pace);
    expect(paceOf(3)).toBeGreaterThan(paceOf(2));
    expect(paceOf(99)).toBe(RULES.light.top);
    expect(reachOf(99)).toBe(RULES.light.max);
  });

  it('counts only who works, with at least one AI', () => {
    const world = { agents: [
      { handle: 'a', status: 'working', ais: [{ model: 'claude', working: true }, { model: 'gemini', working: false }] },
      { handle: 'b', status: 'home', ais: [{ model: 'claude', working: true }] },
      { handle: 'c', status: 'working', ais: [] },
    ] } as unknown as WorldSnapshot;
    expect(atWork(world)).toEqual([{ handle: 'a', models: ['claude'] }, { handle: 'c', models: ['other'] }]);
  });

  it('the best light counts, and follows its spirit', () => {
    lights.push({ handle: 'a', x: 0, z: 0, r: 2, ais: 1 }, { handle: 'b', x: 1, z: 0, r: 2, ais: 3 });
    expect(lightOver(0.5, 0)).toBe(3);
    expect(lightOver(-1.5, 0)).toBe(1);
    expect(lightOver(9, 9)).toBe(0);
    moveLights(new Map([['b', { x: 9, z: 9 }]]));
    expect(lightOver(9, 9)).toBe(3);
  });

  it('lasts for a while after leaving it, starts once, and never in the air', () => {
    lights.push({ handle: 'a', x: 0, z: 0, r: 2, ais: 1 });
    expect(warm(0, 4, 0, 0.1)).toBe(false);
    expect(lit.left).toBe(0);
    expect(warm(0, 0, 0, 0.1)).toBe(true);
    expect(warm(0, 0, 0, 0.1)).toBe(false);
    expect(lit).toEqual({ left: RULES.light.seconds, more: RULES.light.pace });
    warm(9, 0, 9, RULES.light.seconds - 1);
    expect(lit.left).toBeCloseTo(1);
    warm(9, 0, 9, 2);
    expect(lit.left).toBe(0);
  });
});

it('the statue never stands on a lantern run', () => {
  for (let day = 0; day < 60; day++) for (const gate of lapCourse(`2027-01-${day}`, 1)) {
    expect(Math.hypot(gate.x - STATUE.x, gate.z - STATUE.z)).toBeGreaterThan(STATUE.r + 0.5);
  }
});
