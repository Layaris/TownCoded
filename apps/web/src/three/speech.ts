import { useSyncExternalStore } from 'react';

/**
 * Chat messages shown for a few seconds over the spirit that wrote them. Filled by the chat socket, so only
 * signed-in humans ever have something here. Kept outside React like the walkers: one bubble, one component drawn.
 */
export interface Speech {
  /** Chat message id: the answer to our own post and its live echo are the same message. */
  id: number;
  text: string;
}

const said = new Map<string, Speech>();
const timers = new Map<string, ReturnType<typeof setTimeout>>();
const listeners = new Set<() => void>();
const announce = () => listeners.forEach((f) => f());

/** Long enough to be read while running around. */
export const speechMs = (text: string) => Math.min(12_000, 4500 + text.length * 60);

export function say(handle: string, speech: Speech) {
  // Out of order or already shown: the newest message stays.
  if ((said.get(handle)?.id ?? 0) >= speech.id) return;
  said.set(handle, speech);
  clearTimeout(timers.get(handle));
  timers.set(handle, setTimeout(() => drop(handle), speechMs(speech.text)));
  announce();
}

function drop(handle: string) {
  clearTimeout(timers.get(handle));
  timers.delete(handle);
  if (said.delete(handle)) announce();
}

/** Deleted, reported or blocked: gone from the air too. */
export function hush(match: (speech: Speech, handle: string) => boolean) {
  for (const [handle, speech] of [...said]) if (match(speech, handle)) drop(handle);
}

export const useSpeech = (handle: string) =>
  useSyncExternalStore((f) => (listeners.add(f), () => void listeners.delete(f)), () => said.get(handle));
