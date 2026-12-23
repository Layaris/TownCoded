/**
 * The hidden kitten: whoever lives in a home hides it where they stand, visitors look for it by calling and listening to where
 * it answers from. The place never leaves the server before it is found (only the one who hid it knows). Numbers in RULES.kitten.
 */
export type KittenWarmth = 'hot' | 'warm' | 'cold';
export type KittenNews =
  /** On entering one's own home, and after hiding it: where it is (null: nowhere yet) and how many have found it today. */
  | { type: 'kitten'; how: 'mine'; at: readonly [number, number] | null; found: number }
  /** On entering the home of somebody else: it is hidden here, or already found today by this visitor. */
  | { type: 'kitten'; how: 'here' | 'done' }
  /** An answer to a call: how near, and the way the voice comes from (radians, only roughly). */
  | { type: 'kitten'; how: KittenWarmth; yaw: number }
  | { type: 'kitten'; how: 'found'; at: readonly [number, number]; got: number };
export const KITTEN_CALL = '{"cat":"call"}', KITTEN_HIDE = '{"cat":"hide"}';
