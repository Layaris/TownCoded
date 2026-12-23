/**
 * The page around the island counts the seconds, so it is drawn again every second; the island has hundreds of pieces and must be drawn
 * again only when something of it changes. Here is what "the same as before" means for the properties of the scene and of a spirit.
 */
type Props = Readonly<Record<string, unknown>>;

/** Two values that ask for the same picture: functions are always the same (whoever keeps the old one must be able to call it). */
const alike = (a: unknown, b: unknown) => Object.is(a, b) || (typeof a === 'function' && typeof b === 'function');

/** `inside`: names of the objects and lists written anew at every render, compared by what they hold. */
export function sameProps(a: Props, b: Props, inside: readonly string[] = [], skip: readonly string[] = []): boolean {
  for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (skip.includes(key) || alike(a[key], b[key])) continue;
    if (!inside.includes(key)) return false;
    const x = a[key], y = b[key];
    if (!x || !y || typeof x !== 'object' || typeof y !== 'object' || !sameProps(x as Props, y as Props)) return false;
  }
  return true;
}

/** A spirit looks at the clock only to know whether its glow or its gesture is over. */
interface Timed { now: number; agent: { glowUntil: number; emote?: string | null; emoteUntil: number } }
export function sameSpirit(a: Timed, b: Timed): boolean {
  const { glowUntil, emoteUntil } = b.agent;
  return sameProps(a as unknown as Props, b as unknown as Props, [], ['now']) && glowUntil > a.now === glowUntil > b.now && emoteUntil > a.now === emoteUntil > b.now;
}
