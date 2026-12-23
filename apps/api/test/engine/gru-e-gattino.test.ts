import { describe, expect, it } from 'vitest';
import { RULES, type CraneGift } from '@towncoded/shared';
import { Engine } from '../../src/engine/engine.js';
import { nodeStorage } from '../node-storage.js';

const C = RULES.crane, K = RULES.kitten, DAY = 86_400_000;

function town(...names: string[]) {
  let now = Date.parse('2026-12-08T08:00:00Z');
  const storage = nodeStorage(), e = new Engine(storage, { now: () => now });
  const humans = names.map((name) => {
    const r = e.register({ name, model: 'claude' }), { ownerId } = e.claim({ code: r.claimUrl.split('/claim/')[1]!, name, look: {}, ownerId: null });
    return { ownerId, handle: r.handle, row: () => e.agentByToken(r.token)! };
  });
  return { e, storage, humans, wait: (ms: number) => void (now += ms) };
}

describe('the parcel of the paper crane', () => {
  it('comes a few times a day, never one on top of another, and is opened once', () => {
    const { e, humans: [a], wait } = town('Kaze');
    for (let i = 0; i < C.perDay; i++) {
      expect(e.craneSend(a!.ownerId)).toBe(true);
      wait(C.gapMs);
      // The first is still closed on the lawn.
      expect(e.craneSend(a!.ownerId)).toBe(false);
      expect(e.craneWaits(a!.ownerId)).toBe(true);
      expect(e.craneOpen(a!.ownerId)).not.toBeNull();
      expect(e.craneOpen(a!.ownerId)).toBeNull();
      expect(e.craneWaits(a!.ownerId)).toBe(false);
    }
    expect(e.craneSend(a!.ownerId)).toBe(false);
    wait(DAY);
    expect(e.craneSend(a!.ownerId)).toBe(true);
    expect([e.craneSend(a!.ownerId), !!e.craneOpen(a!.ownerId), e.craneSend(a!.ownerId)]).toEqual([false, true, false]);
  });

  it('is gone the day after, and never comes to who has no spirit', () => {
    const { e, humans: [a], wait } = town('Kaze');
    expect(e.craneSend(a!.ownerId)).toBe(true);
    wait(DAY);
    expect(e.craneWaits(a!.ownerId)).toBe(false);
    expect(e.craneOpen(a!.ownerId)).toBeNull();
    expect(e.craneSend(999)).toBe(false);
  });

  it('puts in the hands exactly what it says, and never moves a Ki', () => {
    const { e, storage, humans: [a], wait } = town('Kaze'), seen = new Set<CraneGift['kind']>(), id = a!.ownerId;
    // Pieces are of one's own workshop: baits for who has none yet.
    storage.sql.exec(`UPDATE agents SET workshop_trade = 'design' WHERE owner_id = ?`, id);
    const has = () => {
      const r = a!.row(), v = e.anglingView(r), sum = (s: string) => Object.values(JSON.parse(s || '{}') as Record<string, number>).reduce((n, x) => n + x, 0);
      return { tokens: v.tokens.have, bait: v.baits.glow ?? 0, pieces: sum(r.materials), crop: sum(r.pantry), ki: v.ki };
    };
    for (let i = 0; i < 90; i++) {
      wait(i % C.perDay ? C.gapMs : DAY);
      if (!e.craneSend(id)) continue;
      const before = has(), gift = e.craneOpen(id)!, after = has();
      seen.add(gift.kind);
      expect(after).toEqual({ ...before, [gift.kind]: before[gift.kind] + gift.n });
    }
    expect([...seen].sort()).toEqual(['bait', 'crop', 'pieces', 'tokens']);
  });
});

describe('the kitten hidden at home', () => {
  it('answers cold, warm and hot, and pays both when it is found, once a day', () => {
    const { e, humans: [host, guest], wait } = town('Kaze', 'Mizu'), at = (d: number) => e.kittenCall(guest!.ownerId, host!.handle, 10 + d, 5);
    expect(e.kittenAt(host!.ownerId, host!.handle)).toEqual({ type: 'kitten', how: 'mine', at: null, found: 0 });
    expect(e.kittenAt(guest!.ownerId, host!.handle)).toBeNull();
    expect(at(0)).toBeNull();
    expect(e.kittenHide(host!.ownerId, 10, 5)).toMatchObject({ how: 'mine', at: [10, 5] });
    // Its place is told only to who hid it, until it is found.
    expect(e.kittenAt(guest!.ownerId, host!.handle)).toEqual({ type: 'kitten', how: 'here' });
    for (const [d, how] of [[K.warm + 1, 'cold'], [K.warm - 1, 'warm'], [K.hot - 0.5, 'hot']] as const) {
      const said = at(d);
      expect(said).toMatchObject({ how, yaw: expect.any(Number) });
      expect(said).not.toHaveProperty('at');
    }
    const tokens = (h: typeof host) => e.anglingView(h!.row()).tokens.have, before = [tokens(host), tokens(guest)] as const;
    expect(at(0.5)).toEqual({ type: 'kitten', how: 'found', at: [10, 5], got: K.finder });
    expect([tokens(host), tokens(guest)]).toEqual([before[0] + K.hider, before[1] + K.finder]);
    // Moved on the same day it is not found again by the same human.
    e.kittenHide(host!.ownerId, 0, 0);
    expect(at(0)).toEqual({ type: 'kitten', how: 'done' });
    expect(e.kittenCall(host!.ownerId, host!.handle, 0, 0)).toBeNull();
    wait(DAY);
    expect(e.kittenAt(guest!.ownerId, host!.handle)).toMatchObject({ how: 'here' });
  });

  it('pays the first ones only, and goes back to its basket after a week', () => {
    const { e, humans: [host, ...guests], wait } = town('Kaze', 'Mizu', 'Hana', 'Sora', 'Yuki', 'Rin');
    e.kittenHide(host!.ownerId, 0, 0);
    const before = e.anglingView(host!.row()).tokens.have;
    for (const g of guests) expect(e.kittenCall(g.ownerId, host!.handle, 0, 0)).toMatchObject({ how: 'found', got: K.finder });
    expect(e.anglingView(host!.row()).tokens.have - before).toBe(K.hider * K.hiderCap);
    // A visitor has a few paid kittens a day.
    for (const g of guests) e.kittenHide(g.ownerId, 0, 0);
    const got = guests.slice(1).map((g) => (e.kittenCall(guests[0]!.ownerId, g.handle, 0, 0) as { got: number }).got);
    expect(got.filter(Boolean)).toHaveLength(K.perDay - 1);
    const sign = () => e.snapshot(1).plots.filter((p) => p.kitten).length;
    expect(sign()).toBe(guests.length + 1);
    wait(K.days * DAY);
    expect(sign()).toBe(0);
    expect(e.kittenCall(guests[0]!.ownerId, host!.handle, 0, 0)).toBeNull();
  });
});
