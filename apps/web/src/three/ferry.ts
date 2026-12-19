export const FERRY_CYCLE = 150;
export function ferryRoute<T extends { id: number }>(islands: T[], home: number, now: number) {
  const others = islands.filter((i) => i.id !== home).sort((a, b) => a.id - b.id);
  if (!others.length) return null;
  const time = Math.floor(now / 1000);
  const cycle = Math.floor(time / FERRY_CYCLE);
  const phase = time % FERRY_CYCLE;
  const docked = phase >= 35 && phase < 65;
  const destination = others[(cycle + (phase >= 65 ? 1 : 0)) % others.length]!;
  return { destination, docked, seconds: (docked ? 65 : phase < 35 ? 35 : FERRY_CYCLE + 35) - phase };
}
