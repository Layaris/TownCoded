// Session data stays on this device. One sample every sixth tick keeps the replay small.
export const gates = [0.46, 0.3, 0.57, 0.68, 0.45, 0.33, 0.56, 0.35, 0.55, 0.65, 0.43, 0.32];
export const hz = 60,
  spacing = hz * 2.5,
  finish = gates.length * spacing;
export const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
export type Flight = { tick: number; y: number; v: number; score: number; hits: number; last: number; trace: number[] };
export const launch = (): Flight => ({ tick: 0, y: 0.48, v: 0, score: 0, hits: 0, last: 0, trace: [48] });
export function wind(tick: number) {
  return 0.28 * Math.sin(tick / 80) + 0.18 * Math.cos(tick / 39);
}
export function fly(f: Flight, held: boolean) {
  if (f.tick >= finish) return;
  f.v += ((held ? -0.99 : 0.83) + wind(f.tick) - f.v * 2.65) / hz;
  f.y = clamp(f.y + f.v / hz, 0.17, 0.77);
  if (f.y === 0.17 || f.y === 0.77) f.v = 0;
  f.tick++;
  if (f.tick % 6 === 0) f.trace.push(Math.round(f.y * 100));
  if (f.tick % spacing === 0) {
    const gap = Math.abs(f.y - gates[f.tick / spacing - 1]!);
    f.last = gap <= 0.09 ? 100 - Math.round(gap * 500) : 0;
    if (f.last) {
      f.hits++;
      f.score += f.last;
    }
  }
}
export type RecordFlight = Pick<Flight, 'score' | 'trace'>;
export function readFlight(key: string): RecordFlight | null {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? 'null');
    if (
      Number.isInteger(v?.score) &&
      v.score >= 0 &&
      v.score <= 100 * gates.length &&
      Array.isArray(v.trace) &&
      v.trace.length === finish / 6 + 1 &&
      v.trace.every((n: number) => Number.isInteger(n) && n >= 17 && n <= 77)
    )
      return v;
  } catch {
    /* disabled storage */
  }
  return null;
}
export const startAngles = [
  [-0.28, 0.11],
  [0.32, -0.13],
  [-0.34, -0.14],
] as const;
export function alignment(x: number, y: number, level: number) {
  const distance = Math.hypot(x, y);
  return distance <= [0.043, 0.033, 0.024][level]! ? 100 : clamp(Math.round(100 - distance * 200), 0, 99);
}
export type SkyMode = 'menu' | 'moon' | 'kite';
export type SkyView = { mode: SkyMode; level: number; x: number; y: number; progress: number };
export const newSky = (): SkyView => ({ mode: 'menu', level: 0, x: 0, y: 0, progress: 0 });
