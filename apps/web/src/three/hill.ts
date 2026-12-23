/** Height of the hill of the king, and of the ground at `d` tiles from its middle (`r` as in RULES.isle.hill). Without three: the first bundle needs it. */
export const HILL = 0.72;
export function hillRise(d: number, r: number): number {
  const k = Math.min(1, Math.max(0, (d - r * 0.62) / (r * 0.66)));
  return HILL * (1 - k * k * (3 - 2 * k));
}
