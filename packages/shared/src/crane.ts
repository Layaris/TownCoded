import type { Bait } from './angling.js';

/**
 * The parcel of the paper crane: the AI of a human finishes a task while that human walks on the island, and a crane
 * drops a small gift at their feet. What is inside stays on the server until it is opened.
 */
export type CraneGift =
  | { kind: 'tokens'; n: number }
  | { kind: 'bait'; bait: Bait; n: number }
  /** Pieces of the workshop, of the trade of this spirit. */
  | { kind: 'pieces'; trade: string; n: number }
  | { kind: 'crop'; crop: string; n: number };

/** Only for the page that walks, on its own line. */
export type CraneNews = { type: 'crane' } | { type: 'crane_gift'; gift: CraneGift | null };
/** What the page says to open it. */
export const CRANE_OPEN = '{"crane":1}';
