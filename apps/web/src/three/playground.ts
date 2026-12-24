import { useSyncExternalStore } from 'react';
import { RULES, type GameEvent, type GameMessage, type GameView, type GhostMessage, type Shape, type SplatMessage, type TossMessage } from '@towncoded/shared';
import { acts, gesture, hearBlow, isFighting, myFight, seats, setHill, steered, taken, type Bout } from './fights';
import { hillRise } from './hill';

/**
 * The games on foot (tag, hide and seek, king of the hill, the ghost) as this page hears them, and what flies through the
 * air. Like the duels it lives outside React: the scene reads it while drawing, the screen listens for changes.
 */
export interface Play {
  g: GameView;
  /** performance.now() when the phase ends. */
  until: number;
}
export type PlayNews = { k: 'game'; play: Play; e?: GameEvent } | { k: 'toss'; m: TossMessage } | { k: 'splat'; m: SplatMessage };

let play: Play | null = null;
let bout: Bout | null = null;
/** Where the ghost was heard last; it is drawn gliding there. */
export const ghost = { x: 0, z: 0, yaw: 0, jumped: 0 };
/** Hills coming up and going down. */
export const mounds: { x: number; z: number; born: number; gone: number }[] = [];

let version = 0;
const watchers = new Set<() => void>();
const hearers = new Set<(n: PlayNews) => void>();
const changed = () => {
  version++;
  watchers.forEach((f) => f());
};
const watch = (f: () => void) => (watchers.add(f), () => void watchers.delete(f));
export function onPlay(f: (n: PlayNews) => void) {
  hearers.add(f);
  return () => void hearers.delete(f);
}
export function useGame(): Play | null {
  useSyncExternalStore(watch, () => version);
  return play;
}

const active = (g: GameView) => g.phase === 'ready' || g.phase === 'hide' || g.phase === 'go';
/** The game this page's spirit is playing right now, and its place in it. */
export function myGame(): (Play & { me: number }) | null {
  const who = steered();
  if (!play || !who || !active(play.g)) return null;
  const me = play.g.who.findIndex((p) => p.handle === who && !p.out);
  return me < 0 ? null : { ...play, me };
}
/** Whether this spirit is in the game that is being played here. */
export const inGame = (handle: string) => !!play && active(play.g) && play.g.who.some((p) => p.handle === handle && !p.out);
/** Who has it, who seeks, who looks like a lantern: read by each spirit, that draws itself again only when it changes. */
function roleOf(handle: string): string {
  const g = play?.g;
  if (!g || !active(g)) return '';
  const i = g.who.findIndex((p) => p.handle === handle);
  const p = g.who[i];
  if (!p || p.out) return '';
  if (g.it === i) return g.kind === 'hide' ? 'seek' : g.kind === 'bomb' ? 'bomb' : 'it';
  return p.shape ? `as:${p.shape}` : '';
}
export const useRole = (handle: string) => useSyncExternalStore(watch, () => roleOf(handle));
export const shapeOf = (role: string) => (role.startsWith('as:') ? (role.slice(3) as Shape) : null);
export const isPlaying = (handle: string) => !!play && active(play.g) && play.g.who.some((p) => p.handle === handle && !p.out);

let lastToss = 0;
/** May this page's spirit throw something now? */
export function canToss(): boolean {
  const mine = myGame();
  return !myFight() && !(mine && (mine.g.kind === 'hide' || mine.g.kind === 'hill')) && performance.now() - lastToss > RULES.isle.toss.restMs;
}
export const tossed = () => void (lastToss = performance.now());

const GROW = 700;
/** How much the ground is raised here, for the eyes only: the rules see a flat island. */
export function rise(x: number, z: number): number {
  let up = 0;
  const now = performance.now();
  for (const m of mounds) up = Math.max(up, hillRise(Math.hypot(x - m.x, z - m.z), RULES.isle.hill.r) * moundScale(m, now));
  return up;
}
export function moundScale(m: (typeof mounds)[number], now: number): number {
  const k = Math.min(1, (now - m.born) / GROW) * (m.gone ? Math.max(0, 1 - (now - m.gone) / GROW) : 1);
  return k * k * (3 - 2 * k);
}

function closeHill() {
  if (!bout) return;
  for (const w of bout.who)
    if (!isFighting(w.handle)) {
      acts.delete(w.handle);
      seats.delete(w.handle);
    }
  bout = null;
  setHill(null);
  taken.r = 0;
  const now = performance.now();
  for (const m of mounds) m.gone ||= now;
}
function openHill(g: GameView) {
  const now = performance.now();
  const me = g.who.findIndex((p) => p.handle === steered() && !p.out);
  bout = { who: g.who, ki: [...g.ki], me: me < 0 ? null : me, go: g.phase === 'go', duel: null };
  setHill(bout);
  g.who.forEach((p) => {
    if (p.out && !isFighting(p.handle)) seats.delete(p.handle);
    else if (!p.out && !seats.has(p.handle)) seats.set(p.handle, { x: 0, y: 0, z: 0, yaw: 0 });
  });
  const h = g.hill!;
  const top = mounds.at(-1);
  if (!top || top.gone || top.x !== h.x || top.z !== h.z) {
    for (const m of mounds) m.gone ||= now;
    for (let i = mounds.length - 1; i >= 0; i--) if (now - mounds[i]!.gone > GROW && mounds[i]!.gone) mounds.splice(i, 1);
    mounds.push({ x: h.x, z: h.z, born: now, gone: 0 });
  }
  Object.assign(taken, { x: h.x, z: h.z, r: 4.6 });
}

let ending: ReturnType<typeof setTimeout> | undefined;
export function hearGame({ g, e }: GameMessage) {
  play = { g, until: performance.now() + g.left };
  clearTimeout(ending);
  if (g.ghost && (!e || e.k === 'veil' || g.phase === 'ready')) {
    const far = Math.hypot(g.ghost.x - ghost.x, g.ghost.z - ghost.z);
    if (far > 3) ghost.jumped = performance.now();
    Object.assign(ghost, { x: g.ghost.x, z: g.ghost.z, yaw: g.ghost.yaw });
  }
  if (g.kind === 'hill' && active(g)) openHill(g);
  else closeHill();
  if (e?.k === 'blow' && bout) hearBlow(bout, e.e);
  hearers.forEach((f) => f({ k: 'game', play: play!, e }));
  window.dispatchEvent(new CustomEvent('tc-play', { detail: g }));
  if (g.phase === 'over') ending = setTimeout(() => forgetGame(), RULES.isle.overMs);
  changed();
}
export function hearGhost({ at }: GhostMessage) {
  Object.assign(ghost, { x: at[0] / 100, z: at[1] / 100, yaw: at[2] / 100 });
}
export function hearToss(m: TossMessage) {
  if (m.from !== steered()) gesture(m.from, 'fast', 0, 380);
  hearers.forEach((f) => f({ k: 'toss', m }));
}
export function hearSplat(m: SplatMessage) {
  gesture(m.who, 'reel', m.stun / 1000, m.stun + 160);
  hearers.forEach((f) => f({ k: 'splat', m }));
}
/** The page has its line back: a game that is not going on any more never told its end. */
export function keepGame(id: number | null) {
  if (!play || play.g.id === id || play.g.phase === 'over') return;
  if (myGame()) window.dispatchEvent(new Event('tc-cut'));
  forgetGame();
}
export function forgetGame() {
  clearTimeout(ending);
  if (!play) return;
  play = null;
  closeHill();
  changed();
}
