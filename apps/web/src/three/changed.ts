import * as THREE from 'three';
import { RULES } from '@towncoded/shared';

/**
 * The change of a fighter whose energy is full: hair that rises and glows, eyes lit, the ground broken under the feet. Looks
 * only. `AuraFx` moves it, the body reads it. It goes away when the energy is spent.
 */
export interface Changed {
  on: boolean;
  /** 0 the usual spirit, 1 changed. */
  k: number;
  /** Second it began (clock of the fights). */
  since: number;
  color: THREE.Color;
}
const all = new Map<string, Changed>();
export const changedOf = (handle: string) => all.get(handle);
export const forget = (handle: string) => void all.delete(handle);

/** `ki`: 0 to 1. True at the moment it changes. */
export function change(handle: string, ki: number, going: boolean, color: string, now: number, dt: number): { c: Changed; began: boolean } {
  let c = all.get(handle);
  if (!c) all.set(handle, c = { on: false, k: 0, since: -99, color: new THREE.Color(color) });
  const was = c.on, { on, off } = RULES.fight.changed;
  c.on = going && ki * RULES.fight.ki >= (was ? off : on);
  if (c.on && !was) c.since = now;
  c.k += ((c.on ? 1 : 0) - c.k) * (1 - Math.exp(-dt * (c.on ? 9 : 5)));
  return { c, began: c.on && !was };
}
