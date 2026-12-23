import { useSyncExternalStore } from 'react';

/** A game played alone takes the place of the island: it stands still meanwhile. */
let alone = '';
const watching = new Set<() => void>();
export function setAlone(game: string) {
  alone = game;
  watching.forEach((f) => f());
}
export const useAlone = () => useSyncExternalStore((f) => (watching.add(f), () => void watching.delete(f)), () => alone);

