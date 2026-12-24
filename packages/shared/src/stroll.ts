import { RULES } from './rules.js';

/**
 * Walking on the island: the human steers their spirit, everyone watching sees it move, and once a day a new
 * lantern run crosses the island. The course is a pure function of the day and the island, so the page draws the
 * same gates the server checks. Records give no Ki: they are only a time, a ghost and a flag next to the name.
 */
export interface Gate {
  x: number;
  z: number;
  /** Floats: the spirit has to jump to take it. */
  high: boolean;
}

export interface LapRow {
  handle: string;
  name: string;
  ms: number;
}

export interface LapGhost extends LapRow {
  /** x, z, x, z... in tenths of a tile, one pair every `RULES.stroll.sampleMs`. */
  trace: number[];
}

export interface LapView {
  day: string;
  island: number;
  board: LapRow[];
  me: LapRow | null;
  ghosts: LapGhost[];
}

/** What a spirit can do with what it wears: factors for speed and take-off, second jump (0 = none), fastest fall when gliding (0 = no glide). */
export interface StrollGear {
  speed: number;
  jump: number;
  air: number;
  glide: number;
}
export function strollGear(worn: { shoes?: string | null; charm?: string | null; gadget?: string | null; mount?: string | null }, riding = false): StrollGear {
  const of = (id?: string | null) => (id ? RULES.stroll.gear[id] : undefined) ?? {};
  const gadget = of(worn.gadget);
  return {
    // On the cloud or in the saddle the feet do not touch the ground: that speed counts, not the shoes.
    speed: 1 + (of(riding ? worn.mount : worn.shoes).speed ?? 0),
    // The height of a jump grows with the square of the take-off.
    jump: Math.sqrt(1 + (of(worn.charm).jump ?? 0) + (riding ? RULES.mounts.skill[worn.mount ?? '']?.leap ?? 0 : 0)),
    // In the saddle only the blue lion jumps again, on a cloud of its own.
    air: Math.sqrt((riding ? RULES.mounts.skill[worn.mount ?? '']?.again : gadget.air) ?? 0),
    glide: riding ? 0 : gadget.glide ?? 0,
  };
}

const at = (deg: number, r: number) => ({ x: Math.cos((deg * Math.PI) / 180) * r, z: Math.sin((deg * Math.PI) / 180) * r });

/** Everything that stands (or may be built later) on the first ring, as circles: gates never touch them. */
export const ISLAND_SOLIDS: { x: number; z: number; r: number }[] = [
  { x: 0, z: 0, r: 1.6 }, // the great tree
  { x: 0, z: 6.38, r: 1.9 }, // the fair table
  { x: 4.8, z: -2.4, r: 1.1 }, // well
  { x: -4.6, z: 2.6, r: 1.1 }, // notice board
  { ...at(-112, 5.43), r: 0.9 }, // memory stone
  ...Array.from({ length: RULES.plotsPerIsland }, (_, i) => ({ ...at((i * 360) / RULES.plotsPerIsland + 15, 11.4), r: 2.3 })),
  ...[-90, 150, 210, -30, -140].map((deg) => ({ ...at(deg, 16.2), r: 2.4 })),
  { ...at(180, 7.6), r: 1 }, // the mat of the tengu master (DOJO in sparring.ts)
  { ...at(-60, 16.4), r: 2.2 }, // the gate of the pagoda (ABYSS_GATE in ground.ts)
  { ...at(50, 5.75), r: 0.85 }, // the champion in stone (STATUE in ground.ts)
];

/** How far from the centre a gate may stand: the trees of the shore, that only the page knows, begin at 14.2. */
const LANES = [4.2, 7.6, 11.4, 13.4];

export function lapCourse(day: string, island: number): Gate[] {
  let h = 2166136261;
  for (const c of `lap:${island}:${day}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const random = () => {
    h = (h + 0x6d2b79f5) | 0;
    let n = Math.imul(h ^ (h >>> 15), 1 | h);
    n = (n + Math.imul(n ^ (n >>> 7), 61 | n)) ^ n;
    return ((n ^ (n >>> 14)) >>> 0) / 4294967296;
  };
  const gates: Gate[] = [];
  const turn = random() < 0.5 ? 1 : -1;
  let deg = random() * 360;
  let lane = -1;
  while (gates.length < RULES.stroll.gates) {
    for (let tries = 0; ; tries++) {
      const next = Math.floor(random() * LANES.length);
      const angle = deg + turn * (28 + random() * 44 + tries * 3);
      const spot = at(angle, LANES[next]!);
      const last = gates.at(-1);
      const clear = ISLAND_SOLIDS.every((s) => Math.hypot(s.x - spot.x, s.z - spot.z) > s.r + 0.5);
      const fresh = gates.every((g) => Math.hypot(g.x - spot.x, g.z - spot.z) > (g === last ? 4 : 2.6));
      if (clear && fresh && next !== lane) {
        gates.push({ x: Math.round(spot.x * 10) / 10, z: Math.round(spot.z * 10) / 10, high: gates.length % 3 === 2 });
        deg = angle;
        lane = next;
        break;
      }
    }
  }
  return gates;
}

/** A run is accepted only if it lasts what it says, never moves faster than a spirit and crosses every gate in order. */
export function validLap(gates: Gate[], ms: unknown, trace: unknown, pace = 1): trace is number[] {
  const r = RULES.stroll;
  if (typeof ms !== 'number' || !Number.isInteger(ms) || ms < r.minMs || ms > r.maxMs) return false;
  if (!Array.isArray(trace) || trace.length % 2 || Math.abs(trace.length / 2 - ms / r.sampleMs) > 3) return false;
  if (!trace.every((n) => typeof n === 'number' && Number.isInteger(n) && Math.abs(n) <= 500)) return false;
  // Tenths of a tile between two samples, with room for a slow frame. Falling off puts the spirit back on the last
  // gate: that jump is allowed, because it can only bring it back to a place already crossed.
  const reach = ((r.speed * pace * r.sampleMs) / 1000) * 10 * 2;
  // A gate is taken between two samples: how near the one before must be, with room for rounding and for a frame in between.
  const near = (r.gateReach + (r.speed * pace * (r.sampleMs + 50)) / 1000) * 10;
  let next = 0;
  for (let i = 0; i < trace.length; i += 2) {
    const x = trace[i]!, z = trace[i + 1]!;
    if (i && Math.hypot(x - trace[i - 2]!, z - trace[i - 1]!) > reach) {
      const back = gates[next - 1];
      if (!back || Math.hypot(x - back.x * 10, z - back.z * 10) > reach) return false;
    }
    while (next < gates.length && Math.hypot(x - gates[next]!.x * 10, z - gates[next]!.z * 10) <= near) next++;
  }
  return next === gates.length;
}

/** x, z, height and heading, in hundredths; a last number (STROLL_MOVE) when the spirit does something special. */
export const STROLL_MOVE = { crouch: 1, slide: 2, cloud: 3, glide: 4, flap: 5, wind: 6 } as const;
/** Values 7 to 9 are kept for the mounts. */
const LAST_MOVE = 9;
export type StrollStep = [number, number, number, number, number?];

/** The way a body faces, in hundredths of a radian between half a turn and half a turn. */
export const around = (yaw: number): number => Math.round(Math.atan2(Math.sin(yaw), Math.cos(yaw)) * 100) || 0;

/** One position sent by a walking page. Null when it is not one. */
export function readStep(message: unknown): StrollStep | null {
  if (typeof message !== 'string' || message.length > 40) return null;
  try {
    const p = JSON.parse(message) as unknown;
    if (!Array.isArray(p) || p.length < 4 || p.length > 5 || (p.length === 5 && (p[4] < 1 || p[4] > LAST_MOVE)) || !p.every((n, i) => Number.isInteger(n) && Math.abs(n) <= (i === 3 ? 1e6 : 6000))) return null;
    // A spirit that goes round and round adds up its turns: after ten its steps were no longer listened to, and it stood still for the others.
    p[3] = around(p[3] / 100);
    return p as StrollStep;
  } catch {
    return null;
  }
}

/**
 * Said to who walks: nobody else has this island open, or somebody has just come. Alone, a spirit tells where it is once a second instead of six
 * times: every message counts towards the requests of the day.
 */
export type AloneNews = { type: 'alone'; alone: boolean };

/** How fast a spirit falls, in tiles a second each second. */
export const GRAVITY = 17;
/** Upward speed of a plain jump. */
export const JUMP = 6.6;
