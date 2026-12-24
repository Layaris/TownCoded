import { useSyncExternalStore } from 'react';
import type { Object3D } from 'three';
import { RULES, type AnglingNews, type Bait, type DigMessage, type LineMessage, type TreasureNews } from '@towncoded/shared';
import { sayWord, steered } from './fights';
import { setPose, setRest } from './together';

/**
 * The lines in the water and the digs, as this page knows them. Outside React like the walkers: the effects read them
 * while drawing, the screen follows only its own line.
 */
export interface Line {
  handle: string;
  bait: Bait;
  at: { x: number; z: number };
  /** Seconds of performance.now(). */
  born: number;
  /** `wait` nothing yet, `bite` and `tug` pull now, `rest` hooked and quiet, `up` the fish is in the hands. */
  state: 'wait' | 'bite' | 'rest' | 'tug' | 'up';
  since: number;
  /** Seconds to pull back. */
  ms: number;
  n: number;
  of: number;
  /** Mistakes left. */
  left: number;
  /** The last pull came at the wrong moment, or not at all. */
  missed?: boolean;
  fish?: { id: string; size: number };
}
export const lines = new Map<string, Line>();
/** The arm that holds each rod, told by the characters while they draw themselves. */
export const hands = new Map<string, Object3D>();

export type ShoreEvent = LineMessage | DigMessage;
const hearers = new Set<(m: ShoreEvent) => void>();
export function onShore(f: (m: ShoreEvent) => void) {
  hearers.add(f);
  return () => void hearers.delete(f);
}
let version = 0;
const watchers = new Set<() => void>();
const changed = () => {
  version++;
  watchers.forEach((f) => f());
};
export const useShore = () => useSyncExternalStore((f) => (watchers.add(f), () => void watchers.delete(f)), () => version);

const seconds = () => performance.now() / 1000;
/** Seconds a fish is held up for everybody to see. */
export const SHOWN = 3.6;

function close(handle: string) {
  if (!lines.delete(handle)) return;
  hands.delete(handle);
  setRest(handle, null);
  setPose(handle, null);
}
export function hearLine(m: LineMessage) {
  const l = lines.get(m.handle);
  const now = seconds();
  if (m.how === 'cast') {
    lines.set(m.handle, { handle: m.handle, bait: m.bait, at: { x: m.at[0], z: m.at[1] }, born: now, state: 'wait', since: now, ms: 0, n: 0, of: 0, left: RULES.angling.slack });
    setRest(m.handle, 'rod');
    setPose(m.handle, 'cast');
  } else if (!l) return;
  else if (m.how === 'bite') Object.assign(l, { state: 'bite', since: now, ms: m.ms / 1000, missed: false });
  else if (m.how === 'tug') Object.assign(l, { state: 'tug', since: now, ms: m.ms / 1000, n: m.n, of: m.of, missed: false });
  else if (m.how === 'ok') Object.assign(l, { state: 'rest', since: now, missed: false });
  else if (m.how === 'slip') Object.assign(l, { state: l.state === 'wait' ? 'wait' : 'rest', since: now, left: m.left, missed: true });
  else if (m.how === 'catch') {
    Object.assign(l, { state: 'up', since: now, fish: { id: m.fish, size: m.size } });
    setRest(m.handle, null);
    setPose(m.handle, 'show');
    setTimeout(() => {
      if (lines.get(m.handle) !== l) return;
      close(m.handle);
      changed();
    }, SHOWN * 1000);
  } else close(m.handle);
  if ((m.how === 'ok' || m.how === 'slip') && m.handle !== steered()) setPose(m.handle, 'pull');
  changed();
  hearers.forEach((f) => f(m));
}
export function hearDig(m: DigMessage) {
  if (m.handle !== steered()) setPose(m.handle, 'dig');
  hearers.forEach((f) => f(m));
}
/** The page has its line back: the rods that are not told again came out of the water meanwhile. */
export function keepLines(handles: readonly string[]) {
  const over = [...lines.values()].filter((l) => l.state !== 'up' && !handles.includes(l.handle));
  for (const l of over) close(l.handle);
  if (over.length) changed();
}
/** Somebody stopped walking, or everybody did. */
export function forgetShore(handle?: string) {
  for (const h of handle ? [handle] : [...lines.keys()]) close(h);
  changed();
}

// ---------------------------------------------------------------------------
// This page's own spirit

export const myLine = () => lines.get(steered() ?? '') ?? null;
/** The rod is in the water: the spirit stands still. */
export const angling = (handle: string) => {
  const l = lines.get(handle);
  return !!l && l.state !== 'up';
};
export const cast = (bait: Bait) => sayWord(`{"f":"cast","b":"${bait}"}`);
export function pull() {
  const l = myLine();
  if (!l || l.state === 'up') return;
  setPose(l.handle, 'pull');
  sayWord('{"f":"pull"}');
}
export function reelIn() {
  const l = myLine();
  if (!l) return;
  if (l.state !== 'up') sayWord('{"f":"in"}');
  close(l.handle);
  changed();
}
let dug = 0;
/** One hole at a time: the server counts the same seconds. False while the last one is still being dug. */
export function dig(): boolean {
  const me = steered();
  if (!me || performance.now() - dug < RULES.treasure.restMs + 100) return false;
  dug = performance.now();
  setPose(me, 'dig');
  sayWord('{"dig":1}');
  return true;
}

/** What only this human hears: the catch, the clue of a hole, the nose of the pet. */
export type ShoreNews = AnglingNews | TreasureNews;
export function onShoreNews(f: (m: ShoreNews) => void) {
  const hear = (e: Event) => f((e as CustomEvent<ShoreNews>).detail);
  window.addEventListener('tc-shore', hear);
  return () => window.removeEventListener('tc-shore', hear);
}
