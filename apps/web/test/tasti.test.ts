import { RULES, abyssWeek, type AbyssEvent, type AbyssView, type FightEvent, type FightView } from '@towncoded/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fightKey } from '../src/components/FightHud';
import { forgetAbyss, hearAbyss } from '../src/three/abyss';
import { forgetFights, freshHands, hands, hearFight, inPit, keepFights, kept, myFight, onRefused, power, press, pump, seats, steerFighter } from '../src/three/fights';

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
    power.held = false;
    forgetAbyss();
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

  const energy = () => myFight()!.f.ki[0];
  it('an aura put out by the server is out here too, and lights up again while the key is held', () => {
    power.held = true;
    press('aura');
    say({ k: 'move', who: 0, m: 'aura' });
    pass(100);
    expect(sent).toHaveLength(1);
    say({ k: 'move', who: 0, m: 'relax' });
    expect(hands.lit).toBe(0);
    pass(32);
    expect(sent).toEqual(['{"f":"aura"}', '{"f":"aura"}']);
  });

  it('letting go and pressing again at once is not taken for an aura put out by the server', () => {
    press('aura');
    say({ k: 'move', who: 0, m: 'aura' });
    press('relax');
    press('aura');
    say({ k: 'move', who: 0, m: 'relax' });
    expect(hands.lit).toBeGreaterThan(0);
  });

  it('an aura the server says nothing about does not stay lit for show', () => {
    press('aura');
    say({ k: 'move', who: 0, m: 'aura' });
    for (let i = 0; i < 10; i++) {
      pass(200);
      say({ k: 'glow', who: 0, n: 30 });
    }
    expect(hands.lit).toBeGreaterThan(0);
    pass(900);
    expect(hands.lit).toBe(0);
  });

  it('energy just spent does not come back for a moment, and is given back when nothing happened', () => {
    ki = 50;
    say();
    press('bolt');
    expect(energy()).toBe(50 - F.bolt.ki);
    // Said before the server heard of the shot.
    say();
    expect(energy()).toBe(50 - F.bolt.ki);
    ki = 50 - F.bolt.ki;
    say({ k: 'move', who: 0, m: 'bolt' });
    expect(energy()).toBe(50 - F.bolt.ki);
    pass(F.bolt.busy + 20);
    press('bolt');
    pass(900);
    expect(energy()).toBe(50 - F.bolt.ki);
  });

  it('down in the pagoda the energy of the blows arrives at once, and the lantern empties the hands', () => {
    forgetFights();
    const hero = { ...who('a'), cls: 'miko', hp: 100, max: 100, ki: 0, state: 'up', lifts: 2, charm: true, ofuda: [], picked: false };
    const v = { id: 3, week: 200, hard: false, phase: 'play', left: 0, floor: 1, who: [hero], foes: 1, gone: [], fires: [], lamp: null, ms: 0 } as unknown as AbyssView;
    expect(abyssWeek(200).floors.length).toBeGreaterThan(0);
    hearAbyss({ type: 'abyss', me: 0, v });
    press('skill');
    expect(sent).toEqual([]);
    hearAbyss({ type: 'abyss_at', f: [], p: [], k: [60] });
    press('skill');
    expect(sent).toEqual(['{"f":"skill"}']);
    expect(inPit()!.ki[0]).toBe(60 - F.skills.bell.ki);
    hearAbyss({ type: 'abyss_at', f: [], p: [], k: [60] });
    expect(inPit()!.ki[0]).toBe(60 - F.skills.bell.ki);
    pass(F.skills.bell.busy + 20);
    press('aura');
    hearAbyss({ type: 'abyss_fx', e: [{ k: 'lamp', x: 0, z: 0, by: 0 } as AbyssEvent] });
    expect(hands.lit).toBe(0);
    expect(press('aura')).toBe(false);
  });

  it('1 and 2 are the abilities, 3 the shot and 4 the special', () => {
    forgetFights();
    const hero = { ...who('a'), cls: 'miko', hp: 100, max: 100, ki: 100, state: 'up', lifts: 2, charm: true, ofuda: [], picked: false };
    const v = { id: 4, week: 200, hard: false, phase: 'play', left: 0, floor: 1, who: [hero], foes: 1, gone: [], fires: [], lamp: null, ms: 0 } as unknown as AbyssView;
    for (const [code, move] of [['Digit1', 'skill'], ['Digit2', 'art'], ['Digit3', 'bolt'], ['Digit4', 'special']] as const) {
      hearAbyss({ type: 'abyss', me: 0, v: { ...v, id: v.id + sent.length } });
      expect(fightKey(code, true, false)).toBe(true);
      expect(fightKey(code, true, true)).toBe(true);
      fightKey(code, false, false);
      expect(sent.at(-1)).toBe(`{"f":"${move}"}`);
    }
    expect(sent).toHaveLength(4);
    expect(fightKey('Digit5', true, false)).toBe(false);
  });

  it('back on line after a restart of the server: what is not told again is over, and it is said once', () => {
    const page = new EventTarget();
    vi.stubGlobal('window', page);
    let cuts = 0;
    page.addEventListener('tc-cut', () => cuts++);
    keepFights([7]);
    expect(myFight()?.f.id).toBe(7);
    keepFights([]);
    expect([myFight(), cuts]).toEqual([null, 1]);
    const v = { id: 9, week: 200, hard: false, phase: 'play', left: 0, floor: 1, who: [{ ...who('a'), hp: 100, max: 100, ki: 0, state: 'up', lifts: 2, charm: true, ofuda: [], picked: false }], foes: 1, gone: [], fires: [], lamp: null, ms: 0 } as unknown as AbyssView;
    hearAbyss({ type: 'abyss', me: 0, v });
    expect(inPit()).not.toBe(null);
    hearAbyss({ type: 'abyss_off', lost: true });
    hearAbyss({ type: 'abyss_off', lost: true });
    expect([inPit(), cuts]).toEqual([null, 2]);
    // Climbing out by oneself is no news.
    hearAbyss({ type: 'abyss', me: 0, v: { ...v, id: 10 } });
    hearAbyss({ type: 'abyss_off' });
    expect([inPit(), cuts]).toEqual([null, 2]);
    vi.unstubAllGlobals();
  });
});
