import { useSyncExternalStore } from 'react';
import { dropTail, throwTail } from './duelMotion';
import { HEROES, RULES, coverAfter, heavy, other, runsUp, specialMs, type Blow, type FightEvent, type FightMessage, type FightMove, type FightStyle, type FightView, type FighterInfo, type Side, type SkillId } from '@towncoded/shared';
import { asked, canCast, clearZones, lacks, forgive, hearSkill } from './skills';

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
  /** Down in the pagoda: shots and aura too, and its own scene. */
  pit?: true;
}
export type FightNews = Bout & { e: FightEvent };

export interface Act {
  m: Exclude<FightMove, 'leave' | 'drop' | 'relax' | 'skill' | 'art'> | 'third' | 'hurt' | 'reel' | 'ko' | 'win';
  /** On the fight clock, in seconds. */
  at: number;
  n: number;
}

const lives = new Map<number, Live>();
export const acts = new Map<string, Act>();
/** Where the two spirits are drawn right now: effects start from here. */
export const seats = new Map<string, { x: number; y: number; z: number; yaw: number }>();
export const clock = { t: 0, scale: 1, slowUntil: 0, stopUntil: 0 };
/** How hard the camera trembles now, and where the last blow pushes it; both fade by themselves. */
export const shake = { power: 0, x: 0, z: 0 };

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
    if (l.f.phase === 'wait' || l.f.phase === 'pick' || l.f.phase === 'over') continue;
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
  shake.x *= Math.exp(-dt * 8);
  shake.z *= Math.exp(-dt * 8);
  if (shake.power < 0.002) shake.power = 0;
}
export function jolt(power: number, stopMs = 0, way?: readonly [number, number, number]) {
  if (calm) return;
  const far = way ? Math.hypot(way[0], way[1]) : 0;
  if (far) Object.assign(shake, { x: shake.x + (way![0] / far) * power, z: shake.z + (way![1] / far) * power });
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
let pit: Bout | null = null;
/** The descent into the pagoda going on, told by `abyss.ts`. */
export function setPit(b: Bout | null) {
  if (!b !== !pit) hands = idle();
  pit = b;
  changed();
}
export const inPit = () => pit;
/** Hands free again: a new floor begins, or somebody got up. */
export const freshHands = () => {
  hands = idle();
  owed = [];
  doused = [];
};
/** Whether its blows count now, and its share of energy. */
export function energyOf(handle: string): { go: boolean; ki: number } | null {
  const l = fightOf(handle);
  if (l) return { go: l.f.phase === 'go', ki: l.f.ki[l.f.who[0].handle === handle ? 0 : 1] / RULES.fight.ki };
  const i = pit ? pit.who.findIndex((w) => w.handle === handle) : -1;
  return i < 0 ? null : { go: true, ki: (pit!.ki[i] ?? 0) / RULES.fight.ki };
}
/** The style a spirit is fighting with right now, for whoever draws it. Null when it is not fighting. */
export const styleIn = (handle: string): FightStyle | null =>
  (fightOf(handle)?.f.who ?? (pit ?? hill)?.who)?.find((w) => w.handle === handle)?.style ?? null;
export const useStyle = (handle: string) => useSyncExternalStore((f) => (watchers.add(f), () => void watchers.delete(f)), () => styleIn(handle));
export const onHill = () => pit ?? (hill && hill.me != null && !myFight() ? hill : null);
/** Whose handle this page steers, and a line to the server for what is not a blow. */
export const steered = () => (wire ? myHandle : null);
export const sayWord = (text: string) => wire?.(text);

const idle = () => ({ busy: 0, cover: 0, stunned: 0, guard: 0, guardRest: 0, charge: 0, lit: 0, gather: 0, heard: 0, chain: 0, chainAt: 0, next: null as null | { move: FightMove; until: number } });
export let hands = idle();
/** Presses made a moment too early are kept this long. */
const EARLY_MS = 320;
/** The key of the aura is held down: it lights up again by itself after a blow. */
export const power = { held: false };
/** Keys held down: what they ask for begins as soon as the hands are free, also after a blow. */
export const kept = { charge: false, guard: false, gather: false };
/** Presses refused because there is not enough energy: the bar says so. */
const refusals = new Set<() => void>();
export const onRefused = (f: () => void) => (refusals.add(f), () => void refusals.delete(f));
let refusedAt = 0;
function refused(): false {
  hands.next = null;
  if (performance.now() - refusedAt > 400) {
    refusedAt = performance.now();
    refusals.forEach((f) => f());
  }
  return false;
}
/** How long the page waits for the server to say that something asked has begun. */
const ANSWER_MS = 800;
/**
 * Energy spent here that the server has not taken yet: what it says in the meantime is still about before, and would give it
 * back for a moment. Never answered: it did not happen, and the energy is there again.
 */
let owed: { m: FightMove; n: number; at: number }[] = [];
function spend(live: Bout, m: FightMove, n: number) {
  owed.push({ m, n, at: performance.now() });
  live.ki[live.me!] = Math.max(0, (live.ki[live.me!] ?? 0) - n);
}
/** The energy of our own spirit as the server knows it, less what is on its way. */
export const kiLeft = (n: number) => Math.max(0, owed.reduce((k, o) => k - o.n, n));
function paid(e: FightEvent & { k: 'move' | 'skill' }) {
  const shot = e.k === 'move' && (e.m === 'bolt' || e.m === 'blast');
  const i = owed.findIndex((o) => (e.k === 'skill' ? o.m === 'skill' || o.m === 'art' : shot ? o.m === 'bolt' || o.m === 'blast' : o.m === e.m));
  if (i >= 0) owed.splice(i, 1);
}
/** When the aura was put out here: the server says it again, and that is no news. */
let doused: number[] = [];
/** What was asked and never answered did not happen. */
function doubt(live: Bout) {
  const now = performance.now(), h = hands;
  while (owed.length && now - owed[0]!.at > ANSWER_MS) live.ki[live.me!] = Math.min(RULES.fight.ki, (live.ki[live.me!] ?? 0) + owed.shift()!.n);
  // A lit aura is spoken of five times a second: a longer silence means it is out.
  if (h.gather ? h.heard >= h.gather : !h.lit) return;
  if (now - Math.max(h.lit || h.gather, h.heard) < ANSWER_MS) return;
  h.lit = h.gather = 0;
  acts.delete(live.who[live.me!]!.handle);
}

/** The server would not believe a slide now. */
export const reeling = () => performance.now() < hands.stunned;
const open = () => (hands.guard = hands.charge = hands.lit = hands.gather = 0);

/** The player pressed something. Shown at once when the rules allow it, kept for a moment when it is a little early. */
export function press(move: FightMove): boolean {
  const mine = myFight();
  const live = mine ? boutOf(mine) : onHill();
  if (!live || live.me == null) return false;
  if (move === 'leave') {
    if (live.pit) return false;
    wire?.('{"f":"leave"}');
    return true;
  }
  if (!live.go) return false;
  const F = RULES.fight;
  const now = performance.now();
  const h = hands;
  /** Hands taken by a blow. */
  const occupy = (b: Blow, late = 0) => Object.assign(h, { busy: now + F[b].busy, cover: now + coverAfter(b) + late });
  const say = (n?: number, rush = false) => {
    wire?.(`{"f":"${move}"}`);
    h.next = null;
    if (move === 'skill' || move === 'art') return true;
    tell(live, { k: 'move', who: live.me!, m: move, ...(n === undefined ? {} : { n }), ...(rush ? { rush: true as const } : {}) });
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
    open();
    return say();
  }
  if (move === 'relax') {
    if (h.next?.move === 'gather') h.next = null;
    if (!h.lit && !h.gather) return false;
    doused.push(now);
    open();
    return say();
  }
  if (now < h.stunned || (move === 'guard' ? now < Math.min(h.busy, h.cover) || now < h.guardRest : now < h.busy)) {
    if (move !== 'strike' && move !== 'charge' && move !== 'aura' && move !== 'blast') h.next = { move, until: now + EARLY_MS };
    return false;
  }
  if (move === 'guard') {
    if (h.guard) return false;
    open();
    h.guard = now;
    return say();
  }
  if (move === 'charge') {
    open();
    h.charge = now;
    return say();
  }
  if (move === 'strike') {
    if (!h.charge) return false;
    const held = now - h.charge;
    // Let go too early: it is a quick blow.
    if (held < F.strike.holdMs) return press('fast');
    h.charge = 0;
    occupy('strike');
    return say(Math.max(0.01, Math.min(1, (held - F.strike.holdMs) / (F.strike.fullMs - F.strike.holdMs))));
  }
  if (move === 'fast') {
    open();
    h.chain = now - h.chainAt <= F.chainMs ? (h.chain + 1) % 3 : 0;
    h.chainAt = now;
    const blow = h.chain === 2 ? 'third' : 'fast';
    const rush = runsUp(farFrom(live), blow) > 0;
    occupy(blow, rush ? F.lunge.windup : 0);
    return say(h.chain, rush);
  }
  // An ability shows itself when the server says it began: the first one gives the class away.
  if (move === 'skill' || move === 'art') {
    const which = move === 'art' ? 1 : 0, ki = live.ki[live.me] ?? 0;
    const id = (mine || live.pit) && canCast(which, ki, farFrom(live));
    if (!id) return (mine || live.pit) && lacks(which, ki) ? refused() : false;
    open();
    asked(which, id);
    h.busy = h.cover = now + F.skills[id].busy;
    spend(live, move, F.skills[id].ki);
    return say();
  }
  // On the hill there is only what hands can do.
  if (move !== 'special' && !mine && !live.pit) return false;
  const ki = live.ki[live.me] ?? 0;
  if (move === 'aura') {
    if (h.lit) return false;
    open();
    h.lit = now;
    return say();
  }
  if (move === 'gather') {
    if (h.gather || ki < F.blast.ki) return false;
    open();
    h.gather = now;
    return say();
  }
  if (move === 'blast' || move === 'bolt') {
    if (move === 'blast' && (!h.gather || now - h.gather < F.blast.holdMs)) return press('bolt');
    if (ki < F[move].ki) return refused();
    open();
    occupy(move);
    spend(live, move, F[move].ki);
    return say();
  }
  if (ki < F.ki) return refused();
  open();
  occupy('special');
  spend(live, move, F.ki);
  return say((mine || live.pit ? specialMs(farFrom(live)) : F.special.windup) / 1000);
}
/** Tiles to the nearest of the others, as they are drawn. */
function farFrom(live: Bout): number {
  const a = seats.get(live.who[live.me!]!.handle);
  return Math.min(...live.who.map((w, i) => {
    const b = i === live.me || !w.handle || (live.pit && i < HEROES) ? null : seats.get(w.handle);
    return a && b ? Math.hypot(a.x - b.x, a.z - b.z) : Infinity;
  }));
}
/** Tries again the press that came too early. Called every frame. */
export function pump(standing = true) {
  forgive();
  const mine = myFight(), live = mine ? boutOf(mine) : onHill();
  if (live?.me != null) doubt(live);
  if (power.held && standing && !hands.lit && !hands.next && !hands.guard && !hands.charge && !hands.gather) press('aura');
  if (!hands.next && !hands.guard && performance.now() >= hands.stunned) {
    if (kept.guard) press('guard');
    else if (!hands.charge && !hands.gather && !hands.lit && performance.now() >= hands.busy) {
      if (kept.charge) press('charge');
      else if (kept.gather) press('gather');
    }
  }
  const n = hands.next;
  if (!n) return;
  if (performance.now() > n.until) hands.next = null;
  else press(n.move);
}
/** Share of the walking speed while the hands are busy. */
export function legs(): number {
  const now = performance.now();
  if (hands.guard) return RULES.fight.slowGuard;
  if (hands.lit) return 0;
  if (hands.charge || hands.gather) return RULES.fight.slowCharge;
  const special = acts.get(myHandle);
  return special?.m === 'special' && now < hands.busy - 250 ? 0 : now < hands.busy ? RULES.fight.slowBusy : 1;
}

// ---------------------------------------------------------------------------
// What the server says

/** How much the picture trembles when a blow lands, and for how long time stops. */
const JOLT = { fast: [0.07, 0], third: [0.2, 60], strike: [0.32, 90], special: [0.5, 130], bolt: [0.09, 0], blast: [0.42, 110], paper: [0.09, 0], slash: [0.24, 70], mirror: [0.36, 120], seal: [0.16, 60], quake: [0.4, 90], bell: [0.18, 0] } as const;

/** Shown for a moment by a spirit that is not fighting: a throw, a stagger. */
export function gesture(handle: string, m: Act['m'], n: number, ms: number) {
  const act: Act = { m, at: clock.t, n };
  acts.set(handle, act);
  setTimeout(() => acts.get(handle) === act && acts.delete(handle), ms);
}

/** The body of an ability, borrowed from the moves of the duel. */
const BODY: Record<SkillId, readonly [Act['m'], number, number?]> = {
  shadow: ['bolt', 0], smoke: ['bolt', 0], slash: ['strike', 0.6], mirror: ['guard', 0, RULES.fight.skills.mirror.ms], seal: ['bolt', 0],
  paper: ['blast', 0], quake: ['strike', 1], stone: ['aura', 0, 420], bell: ['blast', 0], circle: ['bolt', 0],
};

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
    else if (e.m === 'drop' || e.m === 'relax') rest(e.who);
    else act(e.who, e.m, e.n);
  } else if (e.k === 'hit') {
    const mine = live.me === e.who;
    if (e.how === 'hit') {
      if (e.stun) act(e.who, 'hurt', e.stun / 1000);
      if (e.stun && mine) Object.assign(hands, idle(), { stunned: now + e.stun });
      // A blow of ours that landed: the next move follows at once.
      if (live.me === e.by && !e.shot && !e.breath && e.blow !== 'special') hands.busy = Math.min(hands.busy, now + RULES.fight.flowMs);
      const [power, ms] = JOLT[e.blow];
      if (stop || mine || live.me === e.by) jolt(power, stop * ms, e.push);
      if (!mine && (e.push[0] || e.push[1])) throwTail(live.who[e.who]!.handle, e.push, e.stun);
    } else if (e.how === 'block' && heavy(e.blow)) {
      act(e.who, 'reel', e.stun / 1000);
      if (!mine) throwTail(live.who[e.who]!.handle, e.push, 160);
      if (mine) Object.assign(hands, idle(), { stunned: now + e.stun, guardRest: now + RULES.fight.guard.restMs });
      jolt(0.22, stop * 60);
    } else if (e.how === 'parry' && live.me === e.who && acts.get(live.who[e.who]!.handle)?.m === 'guard' && !hands.guard) {
      // The mirror: the hands are free at once, the blow comes back by itself.
      hands.busy = Math.min(hands.busy, now + RULES.fight.flowMs);
      jolt(0.2, stop * 90);
    } else if (e.how === 'parry' && e.shot) jolt(0.2, stop * 90);
    else if (e.how === 'parry') {
      act(e.by, 'reel', e.stun / 1000);
      if (live.me === e.by) Object.assign(hands, idle(), { stunned: now + e.stun });
      jolt(0.16, stop * 110);
    }
  } else if (e.k === 'skill') {
    const [m, n, ms] = BODY[e.s], who = live.who[e.who]?.handle;
    if (who && ms) gesture(who, m, n, ms);
    else act(e.who, m, n);
  } else if (e.k === 'glow') {
    if (e.who === live.me) hands.heard = now;
    if (live.ki[e.who] !== undefined) live.ki[e.who] = e.who === live.me ? kiLeft(e.n) : e.n;
  } else if (e.k === 'end') {
    hands = idle();
    if (e.winner != null) act(e.winner, 'win');
    if (e.how === 'hp' && e.winner != null) act(other(e.winner), 'ko');
    if (e.how === 'hp' || e.how === 'fall') {
      if (!calm) clock.slowUntil = now + 1500;
      jolt(0.45, 120);
    }
  }
  hearSkill(live, e);
  hearers.forEach((f) => f({ ...live, e }));
}
/** A blow said by the server. Our own moves were already shown when the key was pressed; only a guard lowered by the server is news. */
export function hearBlow(live: Bout, e: FightEvent) {
  if (!live.duel && (e.k === 'move' || e.k === 'skill') && e.who === live.me) paid(e);
  const own = e.k === 'move' && e.who === live.me;
  // Tired arms: the key has to be pressed again.
  if (own && e.m === 'drop') kept.guard = false;
  if (own && e.m === 'drop' && hands.guard) Object.assign(hands, { guard: 0, guardRest: performance.now() + RULES.fight.guard.restMs });
  else if (own && e.m === 'relax') {
    doused = doused.filter((at) => performance.now() - at < ANSWER_MS);
    if (doused.shift() !== undefined || !(hands.lit || hands.gather)) return;
    // Put out by the server (carried too far from where it was lit): here it is out too, and held down it lights up again.
    hands.lit = hands.gather = 0;
  } else if (own) {
    if (e.m === 'aura' || e.m === 'gather') hands.heard = performance.now();
    return;
  }
  tell(live, e);
}

export function hearFight({ f, e }: FightMessage) {
  const side = sideOf(f);
  // What the server says next already counts this one.
  if (side != null && (e?.k === 'move' || e?.k === 'skill') && e.who === side) paid(e);
  if (side != null && f.phase === 'go') f.ki[side] = kiLeft(f.ki[side]);
  else if (side != null) owed = [];
  const old = lives.get(f.id);
  const live: Live = old ?? { f, until: 0, me: null };
  if (old && old.f.phase === 'over') return;
  const phase = old?.f.phase;
  live.f = f;
  live.until = performance.now() + f.left;
  live.me = side;
  lives.set(f.id, live);
  for (const w of f.who) if (!seats.has(w.handle)) seats.set(w.handle, { x: 0, y: 0, z: 0, yaw: 0 });
  if (f.phase === 'ready' && phase !== 'ready') {
    for (const w of f.who) acts.delete(w.handle);
    hands = idle();
    clearZones(f.id);
  }
  if (e) hearBlow(boutOf(live), e);
  if (f.phase === 'over') setTimeout(() => forgetFight(f.id), 9000);
  changed();
}
export function forgetFight(id: number) {
  const l = lives.get(id);
  if (!l || !lives.delete(id)) return;
  clearZones(id);
  for (const w of l.f.who)
    if (!fightOf(w.handle)) {
      acts.delete(w.handle);
      seats.delete(w.handle);
      dropTail(w.handle);
    }
  changed();
}
/** The page has its line back: the duels that are not going on any more never told their end. */
export function keepFights(ids: readonly number[]) {
  for (const [id, l] of lives) {
    if (ids.includes(id) || l.f.phase === 'over') continue;
    if (l.me != null) window.dispatchEvent(new Event('tc-cut'));
    forgetFight(id);
  }
}
export function forgetFights() {
  for (const id of [...lives.keys()]) forgetFight(id);
}
