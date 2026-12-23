import { useSyncExternalStore } from 'react';
import { CRANE_OPEN, type CraneGift, type CraneNews } from '@towncoded/shared';
import { shoreSound } from '../sfx';
import { sayWord } from './fights';

/**
 * The parcel of the paper crane, as this page knows it. `call`: told by the server, waiting for a quiet moment; `fly`: the crane is
 * in the air; `down`: on the lawn; `open`: asked for, or already in the hands. The scene decides where it falls (CraneFx).
 */
export interface Crane {
  phase: 'call' | 'fly' | 'down' | 'open';
  /** Seconds of performance.now() of the phase. */
  since: number;
  x: number;
  z: number;
  near: boolean;
  /** Undefined until the server answers, null when there was nothing any more. */
  gift?: CraneGift | null;
}
/** Seconds from the first sight of the crane to the parcel on the ground, and how long an open one stays. */
export const FLIGHT = 4.2, OPEN_FOR = 7;
/** Tiles at which the parcel can be opened. */
export const REACH = 1.9;

let crane: Crane | null = null;
/** Nothing else is going on: no duel, game, run or home. Said by the walking screen; the crane waits for it. */
export const calm = { now: false };
const watchers = new Set<() => void>();
const seconds = () => performance.now() / 1000;
export const craneNow = () => crane;
export function tellCrane(next: Partial<Crane> | null) {
  crane = next && { phase: 'call', since: seconds(), x: 0, z: 0, near: false, ...crane, ...next };
  watchers.forEach((f) => f());
}
export const useCrane = () => useSyncExternalStore((f) => (watchers.add(f), () => void watchers.delete(f)), craneNow);
export const craneNear = () => crane?.phase === 'down' && crane.near;

export function hearCrane(m: CraneNews) {
  if (m.type === 'crane') {
    // The line dropped and came back: the parcel is already here.
    if (!crane || crane.phase === 'open') {
      crane = null;
      tellCrane({});
    }
  } else if (crane?.phase === 'open') tellCrane({ gift: m.gift });
}
export function openParcel() {
  if (!craneNear()) return;
  sayWord(CRANE_OPEN);
  shoreSound('chest');
  tellCrane({ phase: 'open', since: seconds(), near: false });
}
export const forgetCrane = () => tellCrane(null);
