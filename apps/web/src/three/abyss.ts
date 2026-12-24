import { useSyncExternalStore } from 'react';
import {
  FOE_POSES, FOE_SLOTS, HEROES, RULES, abyssFloor, sayAbyss,
  type AbyssBoss, type AbyssCall, type AbyssEvent, type AbyssMessage, type AbyssPrize, type AbyssView, type FighterInfo, type FloorPlan, type FoeKind, type FoePose, type HeroView, type ZoneLook, type ZoneShape,
} from '@towncoded/shared';
import { acts, clock, freshHands, gesture, hearBlow, inPit, kiLeft, sayWord, seats, setPit, steered, type Bout } from './fights';
import { clearZones, freshSkills } from './skills';
import { dropWalker, hearWalker } from './walkers';

/**
 * The descent into the pagoda as this page knows it: who stands there, what is about to land, which boards have gone. The
 * server decides everything; here it is kept for whoever draws it. Lives outside React, and never imports three.
 */

export interface FoeSeen {
  slot: number;
  handle: string;
  kind: FoeKind;
  hp: number;
  max: number;
  /** Looks like this player. */
  like?: number;
  real?: true;
  /** Where the server says it is. */
  to: { x: number; z: number; y: number; yaw: number };
  /** Where it is drawn. */
  at: { x: number; z: number; y: number; yaw: number };
  pose: FoePose;
  /** performance.now() of the pose, of the last blow taken, of its coming. */
  since: number;
  hurt: number;
  born: number;
  dead: { how: 'hit' | 'burst' | 'fall' | 'gone'; at: number } | null;
  heard: boolean;
}
export interface Danger {
  id: number;
  by: number;
  shape: ZoneShape;
  look: ZoneLook;
  /** performance.now(): told, lands, over. */
  born: number;
  lands: number;
  ends: number;
}
export interface Descent {
  v: AbyssView;
  me: number;
  plan: FloorPlan;
  /** Who waits at the bottom of these six floors. */
  boss: AbyssBoss;
  /** performance.now() when the phase ends by itself. */
  until: number;
  foes: Map<number, FoeSeen>;
  /** Fallen: drawn a moment more. */
  fallen: FoeSeen[];
  dangers: Map<number, Danger>;
  gone: Map<number, number>;
  cracks: Map<number, { at: number; falls: number }>;
  back: Map<number, number>;
  fires: Map<number, number>;
  lamp: { x: number; z: number; by: number | null } | null;
  gust: { dx: number; dz: number; force: number; until: number } | null;
  wet: number;
  thread: { a: number; b: number | null; x: number; z: number } | null;
  /** Down since, by place. */
  down: Map<number, number>;
  prize: AbyssPrize | null;
  /** Prize of a floor, shown for a moment. */
  gain: { prize: AbyssPrize; at: number } | null;
  bout: Bout;
}

let pit: Descent | null = null;
/** Waiting at the gate. */
let party: { v: AbyssView; me: number; until: number } | null = null;
let version = 0;
const watchers = new Set<() => void>();
const hearers = new Set<(e: AbyssEvent, p: Descent) => void>();
const changed = () => {
  version++;
  watchers.forEach((f) => f());
};
const watch = (f: () => void) => (watchers.add(f), () => void watchers.delete(f));
export const usePit = () => (useSyncExternalStore(watch, () => version), pit);
export const useParty = () => (useSyncExternalStore(watch, () => version), party);
export const pitNow = () => pit;
/** Down there or not: redraws only when it changes. */
export const useInPit = () => useSyncExternalStore(watch, () => !!pit);

/** Who waits at the gate of this island. */
let calls: (AbyssCall & { until: number })[] = [];
export function hearCall(m: AbyssCall) {
  calls = [...calls.filter((c) => c.id !== m.id), ...(m.who.length ? [{ ...m, until: performance.now() + m.left }] : [])];
  watchers.forEach((f) => f());
}
export const useCalls = () => useSyncExternalStore(watch, () => calls);
export function forgetCalls() {
  if (!calls.length) return;
  calls = [];
  watchers.forEach((f) => f());
}
/** Asked before the walk began: said as soon as the way is open. */
let wish: number | null = null;
export function joinGate(id: number) {
  if (steered()) sayWord(sayAbyss('join', id));
  else wish = id;
}
export function takeWish(): string | null {
  const id = wish;
  wish = null;
  return id == null ? null : sayAbyss('join', id);
}
/** Everything that happens down there, blows left out (those go through `onFight`). */
export const onPit = (f: (e: AbyssEvent, p: Descent) => void) => (hearers.add(f), () => void hearers.delete(f));

const NOBODY: FighterInfo = { handle: '', name: '', aura: null, style: 'fists' };
/** What colour flies out of their hands. */
const SHOTS: Partial<Record<FoeKind, string>> = { crow: 'aura_thunder', kappa: 'aura_azure', bakeneko: 'aura_kitsunebi', tengu: 'aura_fireflies', umibozu: 'aura_azure', heike: 'aura_azure', thunder: 'aura_thunder', well: 'aura_azure' };
/** Wider than this it is one of the big ones. */
export { isSmallFoe as isSmall } from '@towncoded/shared';
export const mine = () => (pit ? pit.v.who[pit.me] ?? null : null);

/** Whether our blows count now. */
function ready() {
  if (!pit) return;
  const h = mine();
  pit.bout.go = pit.v.phase === 'play' && h?.state === 'up' && !(pit.lamp && pit.lamp.by === pit.me);
}
function lie(p: Descent, i: number, on: boolean) {
  const h = p.v.who[i];
  if (!h) return;
  if (on) acts.set(h.handle, { m: 'ko', at: -1e3, n: 0 });
  else if (acts.get(h.handle)?.m === 'ko') acts.delete(h.handle);
}

function enter(m: Extract<AbyssMessage, { type: 'abyss' }>) {
  const now = performance.now(), { v, me } = m;
  const fresh = !pit || pit.v.id !== v.id || pit.v.floor !== v.floor;
  const { plan, boss } = fresh ? abyssFloor(v.week, v.floor - 1) : pit!;
  if (fresh) {
    if (pit) leaveFloor(pit);
    const who = Array.from({ length: HEROES + FOE_SLOTS }, (_, i) => v.who[i] ?? NOBODY);
    pit = {
      v, me, plan, boss, until: 0, foes: new Map(), fallen: [], dangers: new Map(), gone: new Map(v.gone.map((id) => [id, -1e6])), cracks: new Map(), back: new Map(), fires: new Map(v.fires.map((n) => [n, -1e6])),
      lamp: v.lamp, gust: null, wet: 0, thread: null, down: new Map(), prize: null, gain: pit?.v.id === v.id ? pit.gain : null,
      bout: { who, ki: who.map(() => 0), me, go: false, duel: null, pit: true },
    };
    for (const h of v.who) {
      if (h.state !== 'out') seats.set(h.handle, seats.get(h.handle) ?? { x: plan.start.x, y: 0, z: plan.start.z, yaw: plan.start.yaw });
      acts.delete(h.handle);
    }
    setPit(pit.bout);
    freshHands();
    freshSkills();
  }
  const p = pit!;
  Object.assign(p, { v, me, until: now + v.left, lamp: v.lamp });
  v.who.forEach((h, i) => {
    (p.bout.who as FighterInfo[])[i] = h;
    p.bout.ki[i] = i === me ? kiLeft(h.ki) : h.ki;
    if (h.state === 'down') {
      if (!p.down.has(i)) p.down.set(i, now);
    } else p.down.delete(i);
    lie(p, i, h.state !== 'up');
  });
  for (const f of m.foes ?? []) if (!p.foes.has(f.slot)) come(p, f, false);
  ready();
}
function leaveFloor(p: Descent) {
  for (const f of p.foes.values()) forget(f.handle);
  for (const h of p.v.who) {
    acts.delete(h.handle);
    if (h.handle !== steered()) dropWalker(h.handle);
  }
  clearZones(0);
}
const forget = (handle: string) => {
  seats.delete(handle);
  acts.delete(handle);
};
function end() {
  if (!pit) return;
  leaveFloor(pit);
  for (const h of pit.v.who) seats.delete(h.handle);
  pit = null;
  setPit(null);
}

function come(p: Descent, e: Extract<AbyssEvent, { k: 'foe' }>, fresh: boolean) {
  const now = performance.now(), handle = `~${e.kind}-${e.slot}`;
  const spot = { x: e.x, z: e.z, y: 0, yaw: Math.atan2(p.plan.start.x - e.x, p.plan.start.z - e.z) };
  p.foes.set(e.slot, { slot: e.slot, handle, kind: e.kind, hp: e.hp, max: e.max, like: e.like, real: e.real, to: { ...spot }, at: { ...spot }, pose: fresh ? 'rise' : 'idle', since: now, hurt: 0, born: fresh ? now : now - 5000, dead: null, heard: false });
  const like = e.like === undefined ? null : p.v.who[e.like];
  (p.bout.who as FighterInfo[])[e.slot] = { handle, name: e.kind, aura: like?.aura ?? SHOTS[e.kind] ?? null, style: like?.style ?? 'fists' };
  seats.set(handle, { ...spot });
}

/** Health told by the blows between one view and the next. */
function health(p: Descent, i: number, by: number, to?: number) {
  const h = p.v.who[i] as HeroView | undefined;
  if (h) h.hp = Math.max(0, Math.min(h.max, Math.round(to ?? h.hp + by)));
}

const ABYSSAL = new Set(['danger', 'safe', 'foe', 'dead', 'hp', 'crack', 'floor', 'down', 'lift', 'out', 'charm', 'heal', 'unison', 'gust', 'wet', 'thread', 'fire', 'pal', 'lamp', 'phase', 'word']);

function hear(p: Descent, e: AbyssEvent) {
  const now = performance.now();
  if (!ABYSSAL.has(e.k)) {
    const b = e as Parameters<typeof hearBlow>[1];
    if (b.k === 'hit') {
      if (b.who < HEROES) health(p, b.who, -b.damage);
      const f = p.foes.get(b.who);
      if (f && b.how === 'hit') f.hurt = now;
    } else if (b.k === 'warp' && b.who === p.me) freshHands();
    else if (b.k === 'mend') health(p, b.who, b.n);
    hearBlow(p.bout, b);
    return;
  }
  switch (e.k) {
    case 'danger':
      p.dangers.set(e.id, { id: e.id, by: e.by, shape: e.shape, look: e.look, born: now, lands: now + e.ms, ends: now + e.ms + e.stay });
      break;
    case 'safe':
      p.dangers.delete(e.id);
      break;
    case 'foe':
      come(p, e, true);
      break;
    case 'dead': {
      const f = p.foes.get(e.slot);
      if (!f) break;
      p.foes.delete(e.slot);
      f.dead = { how: e.how, at: now };
      p.fallen = [...p.fallen.filter((o) => now - o.dead!.at < 1600), f];
      forget(f.handle);
      (p.bout.who as FighterInfo[])[e.slot] = NOBODY;
      break;
    }
    case 'hp': {
      const f = p.foes.get(e.slot);
      if (f) f.hp = e.hp;
      break;
    }
    case 'crack':
      for (const id of e.ids) p.cracks.set(id, { at: now, falls: now + e.ms });
      break;
    case 'floor':
      for (const id of e.ids) {
        p.cracks.delete(id);
        if (e.gone) p.gone.set(id, now);
        else {
          p.gone.delete(id);
          p.back.set(id, now);
        }
      }
      break;
    case 'down':
    case 'out':
    case 'lift': {
      const h = p.v.who[e.who];
      if (!h) break;
      h.state = e.k === 'lift' ? 'up' : e.k;
      if (e.k === 'lift') health(p, e.who, 0, RULES.abyss.down.back);
      else h.hp = 0;
      if (e.k === 'down') p.down.set(e.who, now);
      else p.down.delete(e.who);
      if (e.k === 'lift') lie(p, e.who, false);
      else acts.set(h.handle, { m: 'ko', at: clock.t, n: 0 });
      if (e.who === p.me) freshHands();
      if (e.k === 'out' && e.who !== p.me) setTimeout(() => pit === p && p.v.who[e.who]?.state === 'out' && dropWalker(h.handle), 1400);
      break;
    }
    case 'charm': {
      const h = p.v.who[e.who];
      if (h) h.charm = false;
      health(p, e.who, 0, RULES.abyss.charm);
      break;
    }
    case 'heal':
      health(p, e.who, e.n);
      break;
    case 'gust':
      p.gust = { dx: e.dx, dz: e.dz, force: e.force, until: now + e.ms };
      break;
    case 'wet':
      p.wet = now + e.ms;
      break;
    case 'thread':
      p.thread = e.on ? { a: e.a, b: e.b, x: e.x, z: e.z } : null;
      break;
    case 'fire':
      p.fires.set(e.n, now);
      break;
    case 'lamp':
      // Both hands hold it: whatever they were doing is over.
      if (e.by === p.me) freshHands();
      p.lamp = e.by == null && p.fires.size >= (p.plan.fires?.length ?? 0) ? null : { x: e.x, z: e.z, by: e.by };
      break;
  }
  ready();
  hearers.forEach((f) => f(e, p));
}

/** What the walking socket brings for the pagoda. */
export function hearAbyss(m: AbyssMessage) {
  const now = performance.now();
  if (m.type === 'abyss_at') {
    if (!pit) return;
    m.k?.forEach((n, i) => void (pit!.bout.ki[i] = i === pit!.me ? kiLeft(n) : n));
    for (const [slot, x, z, y, yaw, pose] of m.f) {
      const f = pit.foes.get(slot);
      if (!f) continue;
      f.to = { x: x / 100, z: z / 100, y: y / 100, yaw: yaw / 100 };
      if (!f.heard) Object.assign(f, { heard: true, at: { ...f.to } });
      const now0 = FOE_POSES[pose] ?? 'idle';
      if (now0 !== f.pose) {
        f.pose = now0;
        f.since = now;
        // Those who look like a player strike like one.
        if (f.kind === 'double' && (now0 === 'wind' || now0 === 'hit')) gesture(f.handle, now0 === 'wind' ? 'charge' : 'fast', 0, 430);
      }
      if (f.kind === 'double') hearWalker(f.handle, [x, z, y, yaw]);
    }
    for (const [i, ...step] of m.p) {
      const h = pit.v.who[i];
      if (h && i !== pit.me && step.length >= 4) hearWalker(h.handle, step as [number, number, number, number, number?] as never);
    }
    return;
  }
  if (m.type === 'abyss') {
    if (m.v.phase === 'gather') {
      party = { v: m.v, me: m.me, until: now + m.v.left };
    } else {
      party = null;
      enter(m);
    }
  } else if (m.type === 'abyss_fx') {
    const p = pit;
    if (!p) return;
    for (const e of m.e) hear(p, e);
  } else if (m.type === 'abyss_off') {
    if (!pit && !party) return;
    if (m.lost && pit && pit.v.phase !== 'over') window.dispatchEvent(new Event('tc-cut'));
    party = null;
    end();
  } else if (m.type === 'abyss_prize') {
    if (!pit) return;
    if (pit.v.phase === 'over' || m.prize.ms !== undefined) pit.prize = m.prize;
    else pit.gain = { prize: m.prize, at: now };
  } else if (m.type === 'abyss_no') window.dispatchEvent(new CustomEvent('tc-abyss-no', { detail: m.code }));
  changed();
}
/** The walk is over, or the page went to another island. */
export function forgetAbyss() {
  if (!pit && !party) return;
  party = null;
  end();
  changed();
}

export const heroSpot = (p: Descent, i: number) => seats.get(p.v.who[i]?.handle ?? '') ?? null;
export const inDescent = () => !!inPit();
export const say = (text: string) => sayWord(text);
