import type { StrollStep } from './stroll.js';

/**
 * Inside the homes on foot. A walking page says which home it goes into; the server only remembers it while that page
 * walks and tells the island. From then on the positions are room coordinates, sent under this name so that nobody
 * mistakes them for places on the island.
 */
export interface IndoorsMessage {
  type: 'indoors';
  handle: string;
  /** Whose home; null when the spirit is back outside. */
  home: string | null;
  at?: StrollStep;
}

/** What a walking page sends at a door: the home, null on the way out. Undefined when the message is something else. */
export function readHome(message: unknown): string | null | undefined {
  if (typeof message !== 'string' || message.length > 48) return undefined;
  const door = /^\{"h":(?:null|"([a-z0-9-]{1,32})")\}$/.exec(message);
  return door ? door[1] ?? null : undefined;
}
export const homeWord = (home: string | null) => JSON.stringify({ h: home });
