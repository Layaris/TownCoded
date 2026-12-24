/**
 * True when a request has fields that change how JavaScript itself reads an object (`{"to":{"toString":1}}`): turned into text or into a number it
 * throws, and what throws is a fault of the server, counted and written in the database. Nobody has a reason to send them.
 */
export function odd(x: unknown, deep = 0): boolean {
  if (x == null || typeof x !== 'object') return false;
  if (deep > 12) return true;
  if (Array.isArray(x)) return x.some((v) => odd(v, deep + 1));
  return Object.keys(x).some((k) => k === 'toString' || k === 'valueOf' || k === '__proto__' || odd((x as Record<string, unknown>)[k], deep + 1));
}
