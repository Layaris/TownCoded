import { useSyncExternalStore } from 'react';

const preference = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
const value = () => preference?.matches ?? false;
function subscribe(listener: () => void) {
  preference?.addEventListener('change', listener);
  return () => preference?.removeEventListener('change', listener);
}

export function useReducedMotion() {
  return useSyncExternalStore(subscribe, value, () => false);
}
