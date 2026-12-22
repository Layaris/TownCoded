import { baitStall } from './angling.js';
import { RINGS, WORK_PLACES, polar, seeded } from './ground.js';

/**
 * The character of a ring of land. Residents vote it while the ring does not exist yet; when the ring is built the
 * winner stays forever. Looks only: no Ki, no strength, no plots.
 */
export const RING_THEMES = ['bamboo', 'snow', 'volcano', 'sea'] as const;
export type RingTheme = (typeof RING_THEMES)[number];
export const isRingTheme = (x: unknown): x is RingTheme => (RING_THEMES as readonly unknown[]).includes(x);
/** The ground of each theme as one colour: small map, light stand-in. */
export const RING_TINT: Record<RingTheme, string> = { bamboo: '#5f8f3c', snow: '#eef4fa', volcano: '#4a4048', sea: '#e6cf9f' };

/** The vote for the next ring of land: `ring` counts from 1. */
export interface RingVote {
  ring: number;
  votes: Record<RingTheme, number>;
}

/** What the ring becomes when nobody votes: always the same answer for the same island and ring. */
export function chanceTheme(island: number, ring: number): RingTheme {
  return RING_THEMES[Math.floor(seeded(`ring-theme:${island}:${ring}`)() * RING_THEMES.length)]!;
}

/** The winner among the votes that stand, oldest first. On a tie, the theme that got to that count first. */
export function winningTheme(votes: readonly RingTheme[]): RingTheme | null {
  const count: Partial<Record<RingTheme, number>> = {};
  let best: RingTheme | null = null;
  let most = 0;
  for (const theme of votes) {
    const n = (count[theme] = (count[theme] ?? 0) + 1);
    if (n > most) [best, most] = [theme, n];
  }
  return best;
}

// ---------------------------------------------------------------------------
// What stands on a themed ring: the page draws it, a walking spirit goes around it.

/** The big pieces of each theme and their size on the ground: `r` stops a spirit (0: walk over it), `h` hides the view. */
const PIECES = {
  grove: { r: 1.05, h: 5 },
  basin: { r: 0.85 },
  stoneLamp: { r: 0.3 },
  firs: { r: 1, h: 3.2 },
  crystals: { r: 0.8 },
  igloo: { r: 1.25, h: 1.3 },
  snowman: { r: 0.5 },
  icePond: { r: 0 },
  snowLamp: { r: 0.36 },
  cone: { r: 1.5, h: 1.9 },
  columns: { r: 0.95 },
  maple: { r: 0.36 },
  hotSpring: { r: 0 },
  brazier: { r: 0.3 },
  palms: { r: 0.75 },
  lagoon: { r: 0 },
  boat: { r: 0.95 },
  tidePool: { r: 0 },
  seaPine: { r: 0.4 },
  seaRocks: { r: 0.85 },
  floatLamp: { r: 0.22 },
} as const satisfies Record<string, { r: number; h?: number }>;
export type RingPiece = keyof typeof PIECES;

export interface RingSite {
  kind: RingPiece;
  x: number;
  z: number;
  /** Turned so that local +z looks at the centre of the island. */
  yaw: number;
  size: number;
}

/** Between the lots, in order around the ring; the smaller strip inside the third ring; the lights along the lane. */
const PLAN: Record<RingTheme, { gaps: RingPiece[]; strip: RingPiece[]; lamp: RingPiece }> = {
  bamboo: { gaps: ['grove', 'grove', 'basin', 'grove', 'grove', 'grove'], strip: ['grove', 'basin'], lamp: 'stoneLamp' },
  snow: { gaps: ['firs', 'igloo', 'firs', 'crystals', 'firs', 'icePond', 'snowman', 'firs'], strip: ['firs', 'crystals'], lamp: 'snowLamp' },
  volcano: { gaps: ['cone', 'maple', 'columns', 'hotSpring', 'maple', 'columns'], strip: ['maple', 'columns'], lamp: 'brazier' },
  sea: { gaps: ['lagoon', 'palms', 'tidePool', 'seaPine', 'boat', 'palms', 'seaRocks', 'tidePool'], strip: ['seaPine', 'tidePool'], lamp: 'floatLamp' },
};

const DEG = Math.PI / 180;
/** How far from the middle of a lot its corners reach, and the half width of a lot. */
const LOT = 2.6;

interface Disc {
  x: number;
  z: number;
  r: number;
}
/** The public buildings of the second ring with their courtyards, the falls with the seats beside them, the ferry pier, the bridge, the torii. */
function takenOn(ring: number): Disc[] {
  const at = RINGS[ring]!;
  const out: Disc[] = [[57.3, 3.8], [222, 1.9], [196, 1.9], [0, 2.2]].map(([deg, r]) => ({ ...polar(deg!, at.outer - 0.4), r: r! }));
  out.push({ ...baitStall(1, ring + 1), r: 1 });
  // Little trees that are part of the land itself.
  for (let i = 0; i < (ring ? 12 : 8); i++) out.push({ ...polar(ring ? 20.2 + i * 30 : 22.9 + i * 45, ring ? 42 : 29.3), r: 0.5 });
  if (ring === 0) {
    const torii = WORK_PLACES.great_torii!;
    out.push({ x: torii.x, z: torii.z, r: 3 }, { ...polar(120, 29.8), r: 1.6 });
    for (const [i, spot] of at.buildings.entries()) {
      const p = polar(15 + spot * at.step, at.radius);
      const side = [3.04, -2.68, 2.72][i]!;
      out.push({ x: p.x, z: p.z, r: 2.7 }, { x: p.x + Math.cos(p.ry) * side, z: p.z - Math.sin(p.ry) * side, r: 1.75 });
    }
  }
  return out;
}

/** Is there room for something `r` wide? Lots, lane, paths, public buildings and the way to the edge stay free. */
export function ringRoom(ring: number): (x: number, z: number, r: number) => boolean {
  const at = RINGS[ring]!;
  const taken = takenOn(ring);
  const lots = Array.from({ length: at.spots }, (_, i) => polar(15 + i * at.step, at.radius));
  const doors = [38.4, 128.4, 218.4, 308.4].map((deg) => polar(deg, 1));
  return (x, z, r) => {
    const d = Math.hypot(x, z);
    if (d - r < (ring ? RINGS[ring - 1]!.outer + 0.1 : ISLAND_EDGE) || d + r > at.outer - 0.2) return false;
    if (Math.abs(d - at.lane) < 0.72 + r) return false;
    if (d < at.lane && doors.some((p) => p.x * x + p.z * z > 0 && Math.abs(p.x * z - p.z * x) < 0.8 + r)) return false;
    if (taken.some((t) => Math.hypot(t.x - x, t.z - z) < t.r + r)) return false;
    return !lots.some((p) => {
      const dx = x - p.x, dz = z - p.z;
      const c = Math.cos(p.ry), s = Math.sin(p.ry);
      return Math.hypot(Math.max(0, Math.abs(dx * c - dz * s) - LOT), Math.max(0, Math.abs(dx * s + dz * c) - LOT)) < r;
    });
  };
}
const ISLAND_EDGE = 20;

/** Where the big pieces of a themed ring stand (`ring` counts from 0, as in RINGS): always the same for that ring. */
export function ringSites(island: number, ring: number, theme: RingTheme): RingSite[] {
  const at = RINGS[ring]!;
  const plan = PLAN[theme];
  const room = ringRoom(ring);
  const random = seeded(`ring-land:${island}:${ring}:${theme}`);
  const out: RingSite[] = [];
  const put = (kind: RingPiece, deg: number, radii: number[], size: number, wide: number) => {
    for (const r of radii) {
      const p = polar(deg, r);
      if (!room(p.x, p.z, wide)) continue;
      out.push({ kind, x: p.x, z: p.z, yaw: p.ry, size });
      return true;
    }
    return false;
  };
  let next = Math.floor(random() * plan.gaps.length);
  for (let i = 0; i < at.spots; i++) {
    const deg = 15 + (i + 0.5) * at.step;
    const kind = plan.gaps[next % plan.gaps.length]!;
    // A step to the side of the gap, so there is always a way through.
    const shift = (random() - 0.5) * 0.8;
    const far = [1.7, 2.3, 2.9, 1.1].map((d) => at.radius + d + (random() - 0.5) * 0.3);
    if (put(kind, deg + shift, far, 0.92 + random() * 0.16, Math.max(1.1, PIECES[kind].r))) next += 1;
    // Lights on alternate sides where the way between two lots begins.
    put(plan.lamp, deg + ((i % 2 ? 1.25 : -1.25) / at.lane) / DEG, [at.lane + 1.3], 1, 0.3);
    if (ring && i % 2 === 0) put(plan.strip[(i / 2) % plan.strip.length]!, deg + (random() - 0.5) * 3, [31.55], 0.72 + random() * 0.1, 0.82);
  }
  return out;
}

/** What stops a walking spirit on a themed ring. `h`: tall enough to hide the view. */
export function ringSolids(island: number, ring: number, theme: RingTheme): { x: number; z: number; r: number; h?: number }[] {
  return ringSites(island, ring, theme).flatMap(({ kind, x, z, yaw, size }) => {
    const piece: { r: number; h?: number } = PIECES[kind];
    // The torii in the lagoon: only its two pillars.
    if (kind === 'lagoon') return [-1, 1].map((side) => ({ x: x + Math.cos(yaw) * side * 0.82 * size, z: z - Math.sin(yaw) * side * 0.82 * size, r: 0.16 }));
    return piece.r ? [{ x, z, r: piece.r * size, ...(piece.h ? { h: piece.h * size } : {}) }] : [];
  });
}
