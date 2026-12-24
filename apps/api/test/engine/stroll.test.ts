import { describe, expect, it } from 'vitest';
import { RULES, lapCourse, readStep, validLap, type Gate } from '@towncoded/shared';
import { Engine } from '../../src/engine/engine.js';
import { nodeStorage } from '../node-storage.js';

const DAY = 86_400_000;
const NOON = Date.UTC(2026, 11, 22, 11, 0, 0);

function setup() {
  let t = NOON;
  const engine = new Engine(nodeStorage(), { now: () => t });
  const spirit = (name: string) => {
    const reg = engine.register({ name, model: 'claude' });
    const { ownerId } = engine.claim({ code: reg.claimUrl.split('/claim/')[1]!, name, look: {}, ownerId: null });
    return { handle: reg.handle, ownerId, agent: () => engine.agentByToken(reg.token)! };
  };
  return { engine, spirit, advance: (ms: number) => (t += ms) };
}

/** A straight run from gate to gate at a share of the full speed. */
function perfectRun(gates: Gate[], share = 0.8) {
  const step = ((RULES.stroll.speed * RULES.stroll.sampleMs) / 1000) * share;
  const trace: number[] = [];
  let { x, z } = gates[0]!;
  const put = () => trace.push(Math.round(x * 10), Math.round(z * 10));
  put();
  for (const g of gates.slice(1))
    while (Math.hypot(g.x - x, g.z - z) > 0.01) {
      const far = Math.hypot(g.x - x, g.z - z), k = Math.min(1, step / far);
      x += (g.x - x) * k;
      z += (g.z - z) * k;
      put();
    }
  return { ms: Math.max(RULES.stroll.minMs, (trace.length / 2) * RULES.stroll.sampleMs), trace };
}

describe('Lantern run', () => {
  it('draws a different, well spaced course every day, off the homes', () => {
    const seen = new Set<string>();
    for (let d = 0; d < 400; d++) {
      const day = new Date(NOON + d * DAY).toISOString().slice(0, 10);
      const gates = lapCourse(day, 1 + (d % 3));
      expect(gates).toHaveLength(RULES.stroll.gates);
      expect(gates).toEqual(lapCourse(day, 1 + (d % 3)));
      seen.add(JSON.stringify(gates));
      // No gate twice in the same place: a weak dice once drew the same small loop two times over.
      for (const [i, g] of gates.entries()) for (const o of gates.slice(0, i)) expect(Math.hypot(g.x - o.x, g.z - o.z)).toBeGreaterThan(2.4);
      gates.forEach((g, i) => {
        expect(Math.hypot(g.x, g.z)).toBeLessThan(16);
        if (i) expect(Math.hypot(g.x - gates[i - 1]!.x, g.z - gates[i - 1]!.z)).toBeGreaterThan(3.8);
      });
    }
    expect(seen.size).toBe(400);
  });

  it('refuses runs that skip gates, teleport or lie about the time', () => {
    const gates = lapCourse('2026-12-22', 1);
    const { ms, trace } = perfectRun(gates);
    expect(validLap(gates, ms, trace)).toBe(true);
    expect(validLap([...gates].reverse(), ms, trace)).toBe(false);
    expect(validLap(gates, ms - 3000, trace)).toBe(false);
    expect(validLap(gates, RULES.stroll.minMs - 1, trace)).toBe(false);
    expect(validLap(gates, ms, trace.map((n) => n + 0.5))).toBe(false);
    const fast = perfectRun(gates, 2.6);
    expect(validLap(gates, fast.ms, fast.trace)).toBe(false);
    expect(validLap(gates, ms, 'x')).toBe(false);
  });

  it('keeps each spirit’s best of the day, replays the fastest and moves the flag', () => {
    const { engine, spirit, advance } = setup();
    const a = spirit('Aki'), b = spirit('Botan');
    const { day, island } = engine.lapView(a.agent());
    const gates = lapCourse(day, island);
    const slow = perfectRun(gates, 0.6), quick = perfectRun(gates, 0.9);
    const flag = () => engine.snapshot(island).agents.filter((x) => x.fastest).map((x) => x.handle);
    expect(flag()).toEqual([]);
    expect(engine.lapFinish(a.agent(), day, slow.ms, slow.trace)).toMatchObject({ best: true, me: { ms: slow.ms } });
    expect(flag()).toEqual([a.handle]);
    expect(engine.lapFinish(b.agent(), day, quick.ms, quick.trace).ghosts.map((g) => g.handle)).toEqual([b.handle, a.handle]);
    expect(flag()).toEqual([b.handle]);
    expect(engine.snapshot(island).feed.filter((e) => e.type === 'lap_record')).toMatchObject([{ agent: b.handle, data: { from: 'Aki' } }]);
    // A slower second try changes nothing.
    expect(engine.lapFinish(b.agent(), day, slow.ms, slow.trace)).toMatchObject({ best: false, me: { ms: quick.ms } });
    advance(DAY);
    expect(() => engine.lapFinish(a.agent(), day, quick.ms, quick.trace)).toThrow(/new day/);
    expect(engine.lapView(a.agent())).toMatchObject({ board: [], me: null, ghosts: [] });
    expect(flag()).toEqual([]);
  });
});

it('reads only four small whole numbers as a step', () => {
  expect(readStep('[120,-340,0,157]')).toEqual([120, -340, 0, 157]);
  expect(readStep('[120,-340,0,157,1]')).toEqual([120, -340, 0, 157, 1]);
  expect(readStep('[120,-340,0,157,2]')?.[4]).toBe(2);
  // Round and round an opponent the turns add up: after ten of them every step was thrown away, and the spirit stood still for everybody.
  expect(readStep('[120,-340,0,6440]')).toEqual([120, -340, 0, 157]);
  expect(readStep('[120,-340,0,-62832,2]')).toEqual([120, -340, 0, 0, 2]);
  for (const bad of ['[1,2,3]', '[1,2,3,4,0]', '[1,2,3,4,10]', '[1,2,3,4,1,1]', '[1.5,2,3,4]', '[1,2,3,"x"]', '[99999,0,0,0]', '{"a":1}', 'nope', '[1,2,3,4]' + ' '.repeat(40)]) expect(readStep(bad)).toBeNull();
});
