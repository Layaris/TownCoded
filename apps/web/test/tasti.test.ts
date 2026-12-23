import { RULES, type FightEvent, type FightView } from '@towncoded/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetFights, freshHands, hands, hearFight, kept, onRefused, press, pump, seats, steerFighter } from '../src/three/fights';

const F = RULES.fight;
let now = 0, sent: string[] = [], ki = 0;
const who = (handle: string) => ({ handle, name: handle, aura: null, style: 'fists' }) as FightView['who'][0];
const say = (e?: FightEvent) =>
  hearFight({ type: 'fight', f: { id: 7, who: [who('a'), who('b')], phase: 'go', round: 1, left: 50_000, hp: [100, 100], ki: [ki, 0], wins: [0, 0], picked: [true, true], spots: [[0, 0], [2, 0]], end: null }, ...(e ? { e } : {}) });
const struck = (stun: number): FightEvent => ({ k: 'hit', who: 0, by: 1, blow: 'strike', how: 'hit', damage: 10, push: [0, 0, 0], stun });
/** Lets time pass as the page does, a frame at a time. */
const pass = (ms: number) => {
  for (const to = now + ms; now < to; ) {
    now += 16;
    pump();
  }
};

describe('Keys of a duel', () => {
  beforeEach(() => {
    now += 10_000;
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    sent = [];
    ki = 0;
    steerFighter('a', (m) => sent.push(m));
    say();
    Object.assign(seats.get('b')!, { x: 2 });
    freshHands();
  });
  afterEach(() => {
    Object.assign(kept, { charge: false, guard: false, gather: false });
    forgetFights();
    steerFighter('a', null);
    vi.restoreAllMocks();
  });

  it('a guard held during a long stun goes up when it ends, a tired one waits for a new press', () => {
    say(struck(900));
    kept.guard = true;
    press('guard');
    pass(800);
    expect(sent).toEqual([]);
    pass(150);
    expect(sent).toEqual(['{"f":"guard"}']);
    say({ k: 'move', who: 0, m: 'drop' });
    pass(2000);
    expect(sent).toHaveLength(1);
  });

  it('a charged blow held while the hands are busy begins when they are free', () => {
    press('fast');
    kept.charge = true;
    expect(press('charge')).toBe(false);
    pass(F.fast.busy + F.lunge.windup + 40);
    expect(sent.at(-1)).toBe('{"f":"charge"}');
    expect(hands.charge).toBeGreaterThan(0);
    expect(sent.filter((m) => m.includes('charge'))).toHaveLength(1);
  });

  it('without the energy nothing is sent, and the page says so once', () => {
    const no = vi.fn(), off = onRefused(no);
    press('special');
    press('bolt');
    expect([sent.length, no.mock.calls.length]).toEqual([0, 1]);
    off();
  });

  it('after a blow too many in a row the hands of who strikes stay busy, those of who is struck stay free', () => {
    press('fast');
    const busy = hands.busy;
    say({ k: 'hit', who: 1, by: 0, blow: 'fast', how: 'hit', damage: 4, push: [0, 0, 0], stun: 0, breath: true });
    expect(hands.busy).toBe(busy);
    say({ ...struck(0), breath: true } as FightEvent);
    expect(hands.stunned).toBe(0);
  });
});
