import { useSyncExternalStore } from 'react';
import type * as THREE from 'three';
import { POSE_SECONDS, type SpiritPose, type TogetherMessage, type Usable } from '@towncoded/shared';
import { sayWord, steered } from './fights';
import type { Ride } from './mountMotion';

/**
 * Gestures, seats, decorations played and rides on the shoulders, as this page knows them. Outside React like the
 * walkers: the characters read it while drawing, the effects and the screen listen for what happens.
 */
export type BodyPose = SpiritPose | 'clap' | 'drum' | 'ring' | 'feed' | 'play' | 'cast' | 'rod' | 'pull' | 'show' | 'dig';
/** `at` in seconds of performance.now(). `n` counts repetitions, so two hands can take turns. */
export interface Held {
  pose: BodyPose;
  at: number;
  until: number;
  n: number;
}
const poses = new Map<string, Held>();
/** What the body goes back to when a short move ends: the rod in the hands. */
const resting = new Map<string, BodyPose>();
/** Who sits on whose shoulders: rider to carrier. */
const rides = new Map<string, string>();
/** The place behind on a mount: where the feet of the second rider would be, how the saddle leans, how far the first one has got on. */
export interface Pillion {
  x: number;
  y: number;
  z: number;
  lean: THREE.Quaternion;
  ride: Ride;
  up: number;
}
/** Where those who carry are drawn: the rider is drawn from there. */
const drawn = new Map<string, { x: number; y: number; z: number; yaw: number; pillion: Pillion | null }>();

let version = 0;
const watchers = new Set<() => void>();
const hearers = new Set<(m: TogetherMessage) => void>();
const changed = () => {
  version++;
  watchers.forEach((f) => f());
};
export function onTogether(f: (m: TogetherMessage) => void) {
  hearers.add(f);
  return () => void hearers.delete(f);
}
export const useTogether = () => useSyncExternalStore((f) => (watchers.add(f), () => void watchers.delete(f)), () => version);

const seconds = () => performance.now() / 1000;
/** Seconds of the moves that only the page knows. */
const SHORT: Partial<Record<BodyPose, number>> = { ...POSE_SECONDS, clap: 0.95, drum: 0.42, ring: 1, feed: 0.9, cast: 0.95, pull: 0.5, show: 3.6, dig: 1.45 };

export function setPose(handle: string, pose: BodyPose | null) {
  const old = poses.get(handle);
  if (!pose) {
    if (poses.delete(handle)) changed();
    return;
  }
  // Said again by whoever is still sitting: nothing starts over.
  if (old?.pose === pose && old.until === Infinity) return;
  const now = seconds();
  poses.set(handle, { pose, at: now, until: now + (SHORT[pose] ?? Infinity), n: (old?.n ?? 0) + 1 });
  changed();
}
/** What this spirit's body is doing now, besides walking. */
export function poseOf(handle: string): Held | null {
  const p = poses.get(handle);
  if (!p) return null;
  if (p.until > seconds()) return p;
  poses.delete(handle);
  const rest = resting.get(handle);
  if (!rest) return null;
  const back = { pose: rest, at: p.until, until: Infinity, n: 0 };
  poses.set(handle, back);
  return back;
}
export const setRest = (handle: string, pose: BodyPose | null) => void (pose ? resting.set(handle, pose) : resting.delete(handle));
/** The pose that others must hear again now and then, because it does not end by itself. */
export const heldPose = (handle: string): SpiritPose | null => {
  const p = poseOf(handle);
  return p && p.until === Infinity && p.pose !== 'play' && p.pose !== 'rod' ? (p.pose as SpiritPose) : null;
};

export const carrierOf = (handle: string) => rides.get(handle) ?? null;
export function carriedBy(handle: string): string | null {
  for (const [who, by] of rides) if (by === handle) return who;
  return null;
}
export const noteDrawn = (handle: string, x: number, y: number, z: number, yaw: number, pillion: Pillion | null = null) => void drawn.set(handle, { x, y, z, yaw, pillion });
export const drawnAt = (handle: string) => drawn.get(handle) ?? null;

/** The move of the body for each decoration. */
export const TOUCH: Record<Usable, BodyPose> = { taiko_drum: 'drum', wind_chime: 'ring', koi_pond: 'feed', arcade_cabinet: 'play' };

export function hearTogether(m: TogetherMessage) {
  const me = steered();
  // Our own moves were shown when the key was pressed.
  if (m.type === 'pose') {
    if (m.handle !== me) setPose(m.handle, m.pose);
  } else if (m.type === 'five') m.who.forEach((h) => setPose(h, 'clap'));
  else if (m.type === 'carry') {
    if (m.how === 'up') {
      rides.set(m.who, m.by);
      poses.delete(m.who);
    } else rides.delete(m.who);
    if (!carriedBy(m.by)) drawn.delete(m.by);
    changed();
  }
  if (m.type !== 'use' || m.handle !== me) hearers.forEach((f) => f(m));
}
/** The page has its line back: who is not told again got off meanwhile. */
export function keepRides(riders: readonly string[]) {
  const over = [...rides].filter(([who]) => !riders.includes(who));
  if (!over.length) return;
  for (const [who, by] of over) {
    rides.delete(who);
    if (!carriedBy(by)) drawn.delete(by);
  }
  changed();
}
export function forgetTogether() {
  poses.clear();
  resting.clear();
  rides.clear();
  drawn.clear();
  changed();
}

// ---------------------------------------------------------------------------
// This page's own spirit

export function strike(pose: SpiritPose | null) {
  const me = steered();
  if (!me || (!pose && !poses.has(me))) return;
  setPose(me, pose);
  sayWord(`{"p":"${pose ?? 'stop'}"}`);
}
export function touch(slot: number, spot: number) {
  const me = steered();
  if (!me) return;
  sayWord(`{"u":[${slot},${spot}]}`);
  hearers.forEach((f) => f({ type: 'use', handle: me, at: [slot, spot] }));
}
