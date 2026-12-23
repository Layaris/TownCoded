import { useSyncExternalStore } from 'react';

/** The hands are busy (on foot, in a duel, in a game of the sky): windows nobody asked for wait until they are free. */
let playing = false;
const watching = new Set<() => void>();
export function setPlaying(on: boolean): void {
  if (on === playing) return;
  playing = on;
  for (const f of watching) f();
}
const watch = (f: () => void) => (watching.add(f), () => void watching.delete(f));
export const usePlaying = () => useSyncExternalStore(watch, () => playing);
