import { describe, expect, it, vi } from 'vitest';
import { LESSONS, bendsOf, traceSpark, trackOf, type Bends } from '@towncoded/shared';
import { Engine } from '../../src/engine/engine.js';
import { nodeStorage } from '../node-storage.js';

function setup() {
  const storage = nodeStorage();
  const engine = new Engine(storage);
  function join(name: string) {
    const reg = engine.register({ name, model: 'other' });
    engine.claim({ code: reg.claimUrl.split('/claim/')[1]!, name, look: {}, ownerId: null });
    return engine.agentByToken(reg.token)!;
  }
  return { storage, engine, host: join('Hana'), guest: join('Momo') };
}
const track = LESSONS[0]!;
const short = { 9: -1, 1: 1 };
const long = { 11: -1, 7: -1, 4: 1, 0: 1 };

describe('bamboo', () => {
  it('each lesson can be completed with the same rules as publication', () => {
    const answers: Bends[] = [short, { 10: -1, 2: 1 }, { 10: -1, 6: -1, 4: 1, 0: 1 }];
    for (const [i, layout] of LESSONS.entries()) {
      const valid = trackOf(layout)!;
      expect(traceSpark(valid, bendsOf(valid, answers[i])!).won).toBe(true);
    }
    expect(traceSpark({ bells: [1, 5], rocks: [] }, short).won).toBe(false);
    expect(traceSpark({ bells: [5], rocks: [9] }, short).won).toBe(false);
    expect(traceSpark(track, { 9: 1, 13: 1, 12: 1 }).path).toEqual([8, 9, 13, 12]);
    for (const bells of [[], [5, 5], [8], [3], [4.5], [18], ['2'], [1, 2, 4, 6]]) expect(trackOf({ bells, rocks: [] })).toBeNull();
    for (const bends of [{ 8: 1 }, { 5: 1 }, { 7: 0 }, { '01': 1 }, [1], null]) expect(bendsOf(track, bends)).toBeNull();
  });
  it('only exposes a solved track, never publishes private paths or rewrites duplicate results', () => {
    const { storage, engine: e, host, guest } = setup();
    const version = e.version();
    expect(() => e.circuitAction(host, 'publish', null, { track, bends: {} })).toThrow();
    e.circuitAction(host, 'publish', null, { track, bends: long });
    const publicBoard = e.interior(host.handle).studio!.exhibit!;
    const { id } = publicBoard;
    expect(publicBoard).toEqual({ ...track, id, best: 4 });
    expect(JSON.stringify(e.interior(host.handle))).not.toMatch(/"(original|reply|bends)":/);
    expect(() => e.circuitAction(host, 'challenge', host.handle, { id, bends: short })).toThrow();
    expect(e.circuitAction(guest, 'replay', host.handle, null)).toMatchObject({ reply: null });
    const solve = () => e.circuitAction(guest, 'challenge', host.handle, { id, bends: short });
    expect(solve()).toMatchObject({ saved: true, board: { best: 2 } });
    const spy = vi.spyOn(storage.sql, 'exec');
    expect(solve()).toMatchObject({ saved: false });
    expect(e.circuitAction(host, 'replay', null, null)).toMatchObject({ reply: short });
    expect(spy.mock.calls.every(([q]) => /^\s*SELECT/i.test(q))).toBe(true);
    e.circuitAction(host, 'takeDown', null, { id });
    expect(e.interior(host.handle).studio?.exhibit).toBeUndefined();
    e.circuitAction(host, 'publish', null, { track, bends: long });
    expect(solve).toThrow();
    expect(e.version()).toBe(version);
    expect(e.agentView(host).ki).toBe(host.balance);
  });
  it('invalidates the local snapshot after a stitch, only decorates haori, survives restart', () => {
    const { storage, engine: e, host } = setup();
    const set = (v: unknown) => e.studioAction(host, 'stitch', null, null, v);
    const stitch = { motif: 'wave', color: 2, placement: 'obi', curtain: true };
    expect(() => set({ ...stitch, color: 6 })).toThrow();
    const before = e.snapshotRevision;
    set({ ...stitch, ignored: 'not stored' });
    expect(e.snapshotRevision).toBeGreaterThan(before);
    expect(e.snapshot().plots.find((p) => p.stitch)?.stitch).toEqual(stitch);
    expect(e.agentView(host).stitch).toBeUndefined();
    storage.sql.exec("UPDATE agents SET outfit='haori' WHERE id=?", host.id);
    const fresh = new Engine(storage);
    expect(fresh.snapshot().agents.find((a) => a.handle === host.handle)?.stitch).toEqual(stitch);
    const spy = vi.spyOn(storage.sql, 'exec');
    for (let i = 0; i < 100; i++) expect(fresh.snapshotRevision).toBe(fresh.snapshotRevision);
    expect(spy).not.toHaveBeenCalled();
    set(null);
    expect(e.interior(host.handle).studio?.stitch).toBeUndefined();
  });
});
