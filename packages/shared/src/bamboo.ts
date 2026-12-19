/** A spark travels east from A3. A bend is -1 (left) or 1 (right) relative to travel. */
export const FAN = 8,
  LAMP = 3;
export type Track = { bells: number[]; rocks: number[] };
export type Bends = Record<number, number>;
export type Exhibit = Track & { id: string; best: number };
export const LESSONS: Track[] = [
  { bells: [5], rocks: [] },
  { bells: [9, 6], rocks: [5, 11] },
  { bells: [9, 5, 2], rocks: [7] },
];
export const THREADS = ['#ffe6a3', '#ff948c', '#84ebd9', '#eed4ff', '#ffffff', '#18364a'] as const;
export type Stitch = {
  motif: 'rice' | 'wave' | 'diamond';
  color: number;
  placement: 'hem' | 'obi' | 'sleeve';
  curtain: boolean;
  pair?: boolean;
};

export function stitchOf(raw: unknown): Stitch | null {
  const v = raw as Stitch;
  if (
    !v ||
    !['rice', 'wave', 'diamond'].includes(v.motif) ||
    !['hem', 'obi', 'sleeve'].includes(v.placement) ||
    typeof v.curtain !== 'boolean' ||
    !Number.isInteger(v.color) ||
    v.color < 0 ||
    v.color >= THREADS.length
  )
    return null;
  return {
    motif: v.motif,
    color: v.color,
    placement: v.placement,
    curtain: v.curtain,
    ...(v.placement === 'sleeve' && v.pair === true ? { pair: true } : {}),
  };
}

const openCell = (n: number) => Number.isInteger(n) && n >= 0 && n < 16 && n !== FAN && n !== LAMP;
export function trackOf(raw: unknown): Track | null {
  const v = raw as Track;
  if (!v || !Array.isArray(v.bells) || !Array.isArray(v.rocks) || !v.bells.length || v.bells.length > 3 || v.rocks.length > 5) return null;
  const all = [...v.bells, ...v.rocks];
  if (!all.every(openCell) || new Set(all).size !== all.length) return null;
  return { bells: v.bells.slice(), rocks: v.rocks.slice() };
}

export function bendsOf(track: Track, raw: unknown): Bends | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const result: Bends = {};
  for (const [key, value] of Object.entries(raw)) {
    const i = Number(key);
    if (String(i) !== key || !openCell(i) || track.bells.includes(i) || track.rocks.includes(i) || (value !== 1 && value !== -1))
      return null;
    result[i] = value;
  }
  return result;
}

/** Same deterministic rules in the browser and at publication. No timers, Ki or writes. */
export function traceSpark(track: Track, bends: Bends) {
  const path: number[] = [];
  let x = 0,
    y = 2,
    dx = 1,
    dy = 0,
    heard = 0;
  while (x >= 0 && x < 4 && y >= 0 && y < 4) {
    const i = y * 4 + x;
    if (path.includes(i) || track.rocks.includes(i)) break;
    path.push(i);
    if (i === LAMP) return { path, won: heard === track.bells.length };
    if (track.bells.includes(i) && track.bells[heard++] !== i) break;
    const turn = bends[i];
    if (turn) [dx, dy] = [-dy * turn, dx * turn];
    x += dx;
    y += dy;
  }
  return { path, won: false };
}
