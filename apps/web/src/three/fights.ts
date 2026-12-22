import { useSyncExternalStore } from 'react';
import { RULES, other, type FightEvent, type FightMessage, type FightMove, type FightStyle, type FightView, type FighterInfo, type Side } from '@towncoded/shared';

/**
 * The duels seen from this page. The server decides what lands; here we keep what it said, show the moves of our own
 * spirit the moment a key is pressed (without waiting for the answer) and share a clock that can run slower for the
 * final blow. Lives outside React, like the walkers: the scene reads it while drawing.
 */

export interface Live {
  f: FightView;
  /** performance.now() when the phase ends. */
  until: number;
  /** Side of the spirit steered from this page. */
  me: Side | null;
}
/** Whoever trades blows: the two of a duel, or everybody on the hill (king of the hill has no health, only pushes). */
export interface Bout {
  who: readonly FighterInfo[];
  /** Energy of each one, for the special. */
  ki: number[];
  me: number | null;
  /** Blows count now. */
  go: boolean;
  /** Not on the hill. */
  duel: Live | null;
}
export type FightNews = Bout & { e: FightEvent };

export interface Act {
  m: Exclude<FightMove, 'leave' | 'drop' | 'dodge'> | 'third' | 'hurt' | 'reel' | 'ko' | 'win';
  /** On the fight clock, in seconds. */
  at: number;
  n: number;
}

const lives = new Map<number, Live>();
export const acts = new Map<string, Act>();
/** Where the two spirits are drawn right now: effects start from here. */
export const seats = new Map<string, { x: number; y: number; z: number; yaw: number }>();
export const clock = { t: 0, scale: 1, slowUntil: 0, stopUntil: 0 };
/** How hard the camera trembles now; it fades by itself. */
export const shake = { power: 0 };

let version = 0;
const watchers = new Set<() => void>();
const hearers = new Set<(n: FightNews) => void>();
const changed = () => {
  version++;
  watchers.forEach((f) => f());
};
/** Every blow, move and result, as it happens. */
export function onFight(f: (n: FightNews) => void) {
  hearers.add(f);
  return () => void hearers.delete(f);
}
export const useFights = () => useSyncExternalStore((f) => (watchers.add(f), () => void watchers.delete(f)), () => version);
export const liveFights = () => [...lives.values()];
export const fightOf = (handle: string) => liveFights().find((l) => l.f.who.some((w) => w.handle === handle)) ?? null;
/** The place taken by a game: the hill. */
export const taken = { x: 0, z: 0, r: 0 };
/** The place taken by a duel or a game: residents standing there step aside until it is over. */
export function inTheWay(x: number, z: number): boolean {
  if (taken.r && Math.hypot(taken.x - x, taken.z - z) < taken.r) return true;
  for (const l of lives.values()) {
    if (l.f.phase === 'wait' || l.f.phase === 'over') continue;
    const a = seats.get(l.f.who[0].handle), b = seats.get(l.f.who[1].handle);
    if (!a || !b) continue;
    const dx = b.x - a.x, dz = b.z - a.z;
    const k = Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1)));
    if (Math.hypot(a.x + dx * k - x, a.z + dz * k - z) < ROOM) return true;
  }
  return false;
}
const ROOM = 4.2;
export const isFighting = (handle: string) => !!fightOf(handle);

let calm = false;
export const setCalm = (on: boolean) => void (calm = on);

/** Runs once a frame, before everything that moves. */
export function runClock(dt: number) {
  const now = performance.now();
  clock.scale = calm ? 1 : now < clock.stopUntil ? 0.04 : now < clock.slowUntil ? 0.22 : 1;
  clock.t += Math.min(dt, 0.1) * clock.scale;
  shake.power *= Math.exp(-dt * 6);
  if (shake.power < 0.002) shake.power = 0;
}
function jolt(power: number, stopMs = 0) {
  if (calm) return;
  shake.power = Math.max(shake.power, power);
  clock.stopUntil = Math.max(clock.stopUntil, performance.now() + stopMs);
}

// ---------------------------------------------------------------------------
// This page's own fighter

let myHandle = '';
let wire: ((text: string) => void) | null = null;
export function steerFighter(handle: string, send: ((text: string) => void) | null) {
  myHandle = handle;
  wire = send;
  for (const l of lives.values()) l.me = sideOf(l.f);
  if (send) changed();
}
const sideOf = (f: FightView): Side | null => (!wire ? null : f.who[0].handle === myHandle ? 0 : f.who[1].handle === myHandle ? 1 : null);
export const myFight = () => liveFights().find((l) => l.me != null) ?? null;
const boutOf = (l: Live): Bout => ({ who: l.f.who, ki: l.f.ki, me: l.me, go: l.f.phase === 'go', duel: l });
let hill: Bout | null = null;
/** The king of the hill going on, told by the games of the island. */
export function setHill(b: Bout | null) {
  if (!b && hill) hands = idle();
  const news = (b?.who.length ?? 0) !== (hill?.who.length ?? 0);
  hill = b;
  if (news) changed();
}
/** The style a spirit is fighting with right now, for whoever draws it. Null when it is not fighting. */
export const styleIn = (handle: string): FightStyle | null =>
  (fightOf(handle)?.f.who ?? hill?.who)?.find((w) => w.handle === handle)?.style ?? null;
export const useStyle = (handle: string) => useSyncExternalStore((f) => (watchers.add(f), () => void watchers.delete(f)), () => styleIn(handle));
export const onHill = () => (hill && hill.me != null && !myFight() ? hill : null);
/** Whose handle this page steers, and a line to the server for what is not a blow. */
export const steered = () => (wire ? myHandle : null);
export const sayWord = (text: string) => wire?.(text);

const idle = () => ({ busy: 0, stunned: 0, guard: 0, guardRest: 0, charge: 0, chain: 0, chainAt: 0, next: null as null | { move: FightMove; until: number } });
export let hands = idle();
/** Presses made a moment too early are kept this long. */
const EARLY_MS = 260;

/** The player pressed something. Shown at once when the rules allow it, kept for a moment when it is a little early. */
export function press(move: FightMove): boolean {
  const mine = myFight();
  const live = mine ? boutOf(mine) : onHill();
  if (!live || live.me == null) return false;
  if (move === 'leave') {
    wire?.('{"f":"leave"}');
    return true;
  }
  if (!live.go) return false;
  const F = RULES.fight;
  const now = performance.now();
  const h = hands;
  const say = (n?: number) => {
    wire?.(`{"f":"${move}"}`);
    h.next = null;
    tell(live, n === undefined ? { k: 'move', who: live.me!, m: move } : { k: 'move', who: live.me!, m: move, n });
    return true;
  };
  if (move === 'drop') {
    if (h.next?.move === 'guard') h.next = null;
    if (!h.guard) return false;
    h.guard = 0;
    h.guardRest = now + 120;
    return say();
  }
  if (move === 'dodge') {
    if (now < h.stunned) return false;
    h.guard = h.charge = 0;
    return say();
  }
  if (now < h.stunned || now < h.busy || (move === 'guard' && now < h.guardRest)) {
    if (move !== 'strike' && move !== 'charge') h.next = { move, until: now + EARLY_MS };
    return false;
  }
  if (move === 'guard') {
    if (h.guard) return false;
    h.charge = 0;
    h.guard = now;
    return say();
  }
  if (move === 'charge') {
    h.guard = 0;
    h.charge = now;
    return say();
  }
  if (move === 'strike') {
    if (!h.charge) return false;
    const held = now - h.charge;
    // Let go too early: it is a quick blow.
    if (held < F.strike.holdMs) return press('fast');
    h.charge = 0;
    h.busy = now + F.strike.busy;
    return say(Math.max(0.01, Math.min(1, (held - F.strike.holdMs) / (F.strike.fullMs - F.strike.holdMs))));
  }
  if (move === 'fast') {
    h.guard = h.charge = 0;
    h.chain = now - h.chainAt <= F.chainMs ? (h.chain + 1) % 3 : 0;
    h.chainAt = now;
    h.busy = now + (h.chain === 2 ? F.third : F.fast).busy;
    return say(h.chain);
  }
  if ((live.ki[live.me] ?? 0) < F.ki) return false;
  h.guard = h.charge = 0;
  h.busy = now + F.special.busy;
  live.ki[live.me] = 0;
  return say();
}
/** Tries again the press that came too early. Called every frame. */
export function pump() {
  const n = hands.next;
  if (!n) return;
  if (performance.now() > n.until) hands.next = null;
  else press(n.move);
}
/** Share of the walking speed while the hands are busy. */
export function legs(): number {
  const now = performance.now();
  if (hands.guard) return RULES.fight.slowGuard;
  if (hands.charge) return RULES.fight.slowCharge;
  const special = acts.get(myHandle);
  return special?.m === 'special' && now < hands.busy - 250 ? 0 : now < hands.busy ? 0.6 : 1;
}

// ---------------------------------------------------------------------------
// What the server says

/** Shown for a moment by a spirit that is not fighting: a throw, a stagger. */
export function gesture(handle: string, m: Act['m'], n: number, ms: number) {
  const act: Act = { m, at: clock.t, n };
  acts.set(handle, act);
  setTimeout(() => acts.get(handle) === act && acts.delete(handle), ms);
}

export function tell(live: Bout, e: FightEvent) {
  const now = performance.now();
  const act = (side: number, m: Act['m'], n = 0) => {
    const who = live.who[side];
    if (who) acts.set(who.handle, { m, at: clock.t, n });
  };
  const rest = (side: number) => void (live.who[side] && acts.delete(live.who[side].handle));
  // Time stops only for the two of a duel: on the hill the others are still running.
  const stop = live.duel ? 1 : 0;
  if (e.k === 'move') {
    if (e.m === 'fast') act(e.who, e.n === 2 ? 'third' : 'fast', e.n);
    else if (e.m === 'strike' && !e.n) rest(e.who);
    else if (e.m === 'dodge' || e.m === 'drop') rest(e.who);
    else act(e.who, e.m, e.n);
  } else if (e.k === 'hit') {
    const mine = live.me === e.who;
    if (e.how === 'hit') {
      if (e.stun) act(e.who, 'hurt', e.stun / 1000);
      if (e.stun && mine) Object.assign(hands, idle(), { stunned: now + e.stun });
      if (stop || mine || live.me === e.by) jolt(e.blow === 'special' ? 0.5 : e.blow === 'strike' ? 0.32 : e.blow === 'third' ? 0.2 : 0.07, stop * (e.blow === 'special' ? 130 : e.blow === 'strike' ? 90 : e.blow === 'third' ? 60 : 0));
    } else if (e.how === 'block' && e.blow !== 'fast' && e.blow !== 'third') {
      act(e.who, 'reel', e.stun / 1000);
      if (mine) Object.assign(hands, idle(), { stunned: now + e.stun, guardRest: now + RULES.fight.guard.restMs });
      jolt(0.22, stop * 60);
    } else if (e.how === 'parry') {
      act(e.by, 'reel', e.stun / 1000);
      if (live.me === e.by) Object.assign(hands, idle(), { stunned: now + e.stun });
      jolt(0.16, stop * 110);
    }
  } else if (e.k === 'end') {
    hands = idle();
    if (e.winner != null) act(e.winner, 'win');
    if (e.how === 'hp' && e.winner != null) act(other(e.winner), 'ko');
    if (e.how === 'hp' || e.how === 'fall') {
      if (!calm) clock.slowUntil = now + 1500;
      jolt(0.45, 120);
    }
  }
  hearers.forEach((f) => f({ ...live, e }));
}
/** A blow said by the server. Our own moves were already shown when the key was pressed; only a guard lowered by the server is news. */
export function hearBlow(live: Bout, e: FightEvent) {
  const own = e.k === 'move' && e.who === live.me;
  if (own && e.m === 'drop' && hands.guard) Object.assign(hands, { guard: 0, guardRest: performance.now() + RULES.fight.guard.restMs });
  else if (own) return;
  tell(live, e);
}

export function hearFight({ f, e }: FightMessage) {
  const old = lives.get(f.id);
  const live: Live = old ?? { f, until: 0, me: null };
  if (old && old.f.phase === 'over') return;
  const phase = old?.f.phase;
  live.f = f;
  live.until = performance.now() + f.left;
  live.me = sideOf(f);
  lives.set(f.id, live);
  for (const w of f.who) if (!seats.has(w.handle)) seats.set(w.handle, { x: 0, y: 0, z: 0, yaw: 0 });
  if (f.phase === 'ready' && phase !== 'ready') {
    for (const w of f.who) acts.delete(w.handle);
    hands = idle();
  }
  if (e) hearBlow(boutOf(live), e);
  if (f.phase === 'over') setTimeout(() => forgetFight(f.id), 9000);
  changed();
}
export function forgetFight(id: number) {
  const l = lives.get(id);
  if (!l || !lives.delete(id)) return;
  for (const w of l.f.who)
    if (!fightOf(w.handle)) {
      acts.delete(w.handle);
      seats.delete(w.handle);
    }
  changed();
}
export function forgetFights() {
  for (const id of [...lives.keys()]) forgetFight(id);
}
