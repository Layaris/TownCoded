import { STROLL_MOVE, type StrollStep } from '@towncoded/shared';
import { useSyncExternalStore } from 'react';

/**
 * Spirits steered by their human right now. Positions change many times a second, so they live outside React:
 * the characters read them while drawing. Only who is walking is shared as state (names stay visible, spirits
 * asleep indoors come out).
 */
export interface Walk {
  crouch?: boolean;
  /** Riding the flying cloud. */
  cloud?: boolean;
  /** Hanging from the open umbrella. */
  glide?: boolean;
  /** Seconds left of the twirl of the second jump. */
  flap?: number;
  /** Carried by a wind over the island. */
  wind?: unknown;
  /** Seconds of slide left (any number above 0 for the spirits of others). */
  slide?: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** Tiles per second on the ground, for the stride of the legs. */
  speed: number;
  /** Steered from this page: drawn exactly where it is. The others glide to their last known position. */
  local: boolean;
  seen: number;
}

/** How high above the ground the flying cloud carries a spirit. */
export const HOVER = 0.7;
/** A walker that sends nothing for this long has gone (a closed laptop leaves its socket open). */
export const WALK_TIMEOUT = 25_000;
export const walkers = new Map<string, Walk>();
/** How well the human walking on this page hears something here: 1 next to it, 0 far away or when nobody walks. */
export function hearing(x: number, z: number): number {
  for (const w of walkers.values()) if (w.local) return Math.max(0, 1 - Math.hypot(w.x - x, w.z - z) / 10);
  return 0;
}
/** The right hand of the camera, on the ground: written by the walk at every frame. */
export const ears = { x: 1, z: 0 };
export const listen = (q: { x: number; y: number; z: number; w: number }) => void Object.assign(ears, { x: 1 - 2 * (q.y * q.y + q.z * q.z), z: 2 * (q.x * q.z - q.w * q.y) });
/** On which side something here is heard: -1 left, 1 right, 0 in front, behind or when nobody walks. */
export function aside(x: number, z: number): number {
  for (const w of walkers.values()) if (w.local) return Math.max(-0.8, Math.min(0.8, ((x - w.x) * ears.x + (z - w.z) * ears.z) / 7));
  return 0;
}
let names = '';
const listeners = new Set<() => void>();

function announce() {
  const now = [...walkers.keys()].sort().join(',');
  if (now === names) return;
  names = now;
  listeners.forEach((f) => f());
}

export function putWalker(handle: string, w: Walk) {
  walkers.set(handle, w);
  announce();
}
export function dropWalker(handle: string) {
  if (walkers.delete(handle)) announce();
}
export const walkFrom = (at: StrollStep): Walk => ({ x: at[0] / 100, z: at[1] / 100, y: at[2] / 100, yaw: at[3] / 100, crouch: at[4] === STROLL_MOVE.crouch, slide: at[4] === STROLL_MOVE.slide ? 1 : 0, cloud: at[4] === STROLL_MOVE.cloud, glide: at[4] === STROLL_MOVE.glide, flap: at[4] === STROLL_MOVE.flap ? 1 : 0, wind: at[4] === STROLL_MOVE.wind, speed: 0, local: false, seen: Date.now() });
/** A position from the server: never moves the spirit steered from this page. */
export function hearWalker(handle: string, at: StrollStep | null) {
  if (walkers.get(handle)?.local) return;
  if (!at) return dropWalker(handle);
  putWalker(handle, walkFrom(at));
}
export function forgetWalkers(all = true) {
  for (const [handle, w] of walkers) if (!w.local && (all || Date.now() - w.seen > WALK_TIMEOUT)) walkers.delete(handle);
  announce();
}
export const useWalkers = () =>
  useSyncExternalStore((f) => (listeners.add(f), () => void listeners.delete(f)), () => names);
/** Whether a human is walking with this spirit right now. */
export const useOnFoot = (handle: string) =>
  useSyncExternalStore((f) => (listeners.add(f), () => void listeners.delete(f)), () => walkers.has(handle));
