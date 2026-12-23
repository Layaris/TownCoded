import { seeded } from './ground.js';
import { RULES } from './rules.js';

/**
 * Yabusame: archery from the saddle. The mount gallops by itself three times around a ring of sand, the human only aims.
 * Ride, targets and arrows are pure numbers of the time since the start, so the server counts the points again from the arrows alone.
 * The ring and the targets change every week and are the same for everybody. Directions: yaw 0 looks along +z, as everywhere.
 */
export type MatoKind = 'board' | 'fan' | 'lantern';
export interface Mato {
  id: number;
  kind: MatoKind;
  /** Where the rider passes next to it, in tiles from the start. */
  s: number;
  x: number;
  y: number;
  z: number;
  r: number;
  /** The way it looks. */
  yaw: number;
  /** For the ones that move: along the ring (fans) or up and down (lanterns). */
  phase: number;
}
export interface RidePoint { x: number; z: number; yaw: number }
export interface Ride {
  week: number;
  /** One lap, in tiles. */
  lap: number;
  targets: readonly Mato[];
  at: (s: number) => RidePoint;
}
/** An arrow: milliseconds since the start, thousandths of a radian to the side and up. */
export type Arrow = readonly [t: number, yaw: number, pitch: number];
export interface MatoHit { target: number; ring: 0 | 1 | 2; points: number }
export interface RideScore { points: number; hits: number; hearts: number; streak: number; arrows: number }

const R = RULES.yabusame;
const STEPS = 720;
export const RIDE_MS = R.pace.at(-1)![0] * 1000;

/** Tiles done after so many milliseconds: the pace changes in straight lines between its stops. */
export function doneAt(ms: number): number {
  let s = 0;
  const t = Math.max(0, ms / 1000);
  for (let i = 1; i < R.pace.length; i++) {
    const [t0, v0] = R.pace[i - 1]!, [t1, v1] = R.pace[i]!;
    const long = Math.min(t, t1) - t0;
    if (long <= 0) break;
    const v = v0 + ((v1 - v0) * long) / (t1 - t0);
    s += ((v0 + v) / 2) * long;
  }
  return s + Math.max(0, t - R.pace.at(-1)![0]) * R.pace.at(-1)![1];
}
export function paceAt(ms: number): number {
  const t = Math.max(0, ms / 1000);
  for (let i = 1; i < R.pace.length; i++) {
    const [t0, v0] = R.pace[i - 1]!, [t1, v1] = R.pace[i]!;
    if (t <= t1) return v0 + ((v1 - v0) * (t - t0)) / (t1 - t0);
  }
  return R.pace.at(-1)![1];
}

const rides = new Map<number, Ride>();
export function rideOf(week: number): Ride {
  let ride = rides.get(week);
  if (!ride) {
    if (rides.size > 4) rides.clear();
    rides.set(week, ride = makeRide(week));
  }
  return ride;
}

function makeRide(week: number): Ride {
  const random = seeded(`yabusame-${week}`), between = (a: number, b: number) => a + random() * (b - a);
  const lap = doneAt(RIDE_MS) / R.laps;
  // An oval that bulges on three sides, never twice in the same place.
  const wide = between(1.45, 1.7), bump = between(0.05, 0.11), turn = random() * Math.PI * 2;
  const raw = Array.from({ length: STEPS + 1 }, (_, i) => {
    const a = (i / STEPS) * Math.PI * 2, k = 1 + bump * Math.cos(3 * a + turn);
    return [Math.cos(a) * wide * k, Math.sin(a) * k] as const;
  });
  const far = [0];
  for (let i = 1; i <= STEPS; i++) far.push(far[i - 1]! + Math.hypot(raw[i]![0] - raw[i - 1]![0], raw[i]![1] - raw[i - 1]![1]));
  const size = lap / far[STEPS]!;
  const spot = (s: number): [number, number] => {
    const want = (((s % lap) + lap) % lap) / size;
    let lo = 0, hi = STEPS;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (far[m]! <= want) lo = m;
      else hi = m;
    }
    const k = (want - far[lo]!) / (far[hi]! - far[lo]! || 1);
    return [(raw[lo]![0] + (raw[hi]![0] - raw[lo]![0]) * k) * size, (raw[lo]![1] + (raw[hi]![1] - raw[lo]![1]) * k) * size];
  };
  const at = (s: number): RidePoint => {
    const [x, z] = spot(s), [ax, az] = spot(s - 0.7), [bx, bz] = spot(s + 0.7);
    return { x, z, yaw: Math.atan2(bx - ax, bz - az) };
  };
  const targets: Mato[] = [];
  const total = lap * R.laps, first = 17, last = total - 5, n = R.targets;
  for (let i = 0; i < n; i++) {
    const s = first + ((last - first) * (i + between(-0.16, 0.16) * (i ? 1 : 0))) / (n - 1);
    const lapNow = Math.floor((i / n) * R.laps), roll = random();
    const kind: MatoKind = i < 3 ? 'board' : roll < 0.52 - lapNow * 0.08 ? 'board' : roll < 0.8 ? 'fan' : 'lantern';
    const [near, away, low, high, r] = R.kinds[kind].place;
    const side = random() < 0.5 ? -1 : 1, off = between(near, away) * side, here = at(s), look = at(s - 9);
    const x = here.x + Math.cos(here.yaw) * off, z = here.z - Math.sin(here.yaw) * off;
    targets.push({ id: i, kind, s, x, z, y: between(low, high), r, yaw: Math.atan2(look.x - x, look.z - z), phase: random() * Math.PI * 2 });
  }
  return { week, lap, targets, at };
}

/** Where a target is at a moment. */
export function matoAt(m: Mato, ms: number): { x: number; y: number; z: number } {
  const swing = Math.sin((ms / R.swing.ms) * Math.PI * 2 + m.phase) * R.swing.far;
  if (m.kind === 'fan') return { x: m.x + Math.cos(m.yaw) * swing, y: m.y, z: m.z - Math.sin(m.yaw) * swing };
  return { x: m.x, y: m.kind === 'lantern' ? m.y + swing * 0.8 : m.y, z: m.z };
}

/** Where the arrows start from and where the human looks from: over the shoulder of the rider. */
export function eyeAt(ride: Ride, ms: number): { x: number; y: number; z: number; yaw: number } {
  const s = doneAt(ms), back = ride.at(s - R.eye.back), ahead = ride.at(s + R.eye.ahead);
  return { x: back.x + Math.cos(back.yaw) * -R.eye.side, y: R.eye.high, z: back.z - Math.sin(back.yaw) * -R.eye.side, yaw: Math.atan2(ahead.x - back.x, ahead.z - back.z) };
}

/** What an arrow meets: the nearest standing target on its line. `hit` holds the ones already down. */
export function meets(ride: Ride, [t, yaw, pitch]: Arrow, hit: ReadonlySet<number>): MatoHit | null {
  const from = eyeAt(ride, t), a = yaw / 1000, p = pitch / 1000, flat = Math.cos(p);
  const dx = Math.sin(a) * flat, dy = Math.sin(p), dz = Math.cos(a) * flat;
  let best: MatoHit | null = null, near: number = R.range;
  for (const m of ride.targets) {
    if (hit.has(m.id)) continue;
    const c = matoAt(m, t), x = c.x - from.x, y = c.y - from.y, z = c.z - from.z, along = x * dx + y * dy + z * dz;
    if (along < 2 || along > near) continue;
    const off = Math.sqrt(Math.max(0, x * x + y * y + z * z - along * along)) / m.r;
    if (off > 1) continue;
    near = along;
    const ring = off < R.heart ? 2 : off < R.middle ? 1 : 0;
    best = { target: m.id, ring, points: R.rings[ring]! * R.kinds[m.kind].worth };
  }
  return best;
}

/** The points of a whole ride, arrow after arrow: a row of hits is worth more, a miss breaks it. */
export class RideCount {
  readonly hit = new Set<number>();
  points = 0;
  hearts = 0;
  row = 0;
  streak = 0;
  arrows = 0;
  constructor(readonly ride: Ride) {}
  shoot(arrow: Arrow): (MatoHit & { row: number; got: number }) | null {
    this.arrows++;
    const shot = meets(this.ride, arrow, this.hit);
    if (!shot) {
      this.row = 0;
      return null;
    }
    this.hit.add(shot.target);
    const got = shot.points + Math.min(this.row, R.rowMax);
    this.points += got;
    this.row++;
    this.streak = Math.max(this.streak, this.row);
    if (shot.ring === 2) this.hearts++;
    return { ...shot, row: this.row, got };
  }
  get score(): RideScore {
    return { points: this.points, hits: this.hit.size, hearts: this.hearts, streak: this.streak, arrows: this.arrows };
  }
}

const whole = (x: unknown, most: number): x is number => Number.isInteger(x) && Math.abs(x as number) <= most;
/** Counts again the arrows sent by a page; null when they cannot be the arrows of a ride. */
export function scoreRide(week: number, arrows: unknown): RideScore | null {
  if (!Array.isArray(arrows) || arrows.length > Math.ceil(RIDE_MS / R.drawMs) + 1) return null;
  const count = new RideCount(rideOf(week));
  let last = -Infinity;
  for (const a of arrows as unknown[]) {
    if (!Array.isArray(a) || a.length !== 3) return null;
    const [t, yaw, pitch] = a as unknown[];
    if (!whole(t, RIDE_MS) || t < 0 || t - last < R.drawMs - 1 || !whole(yaw, 7000) || !whole(pitch, 1571)) return null;
    last = t;
    count.shoot([t, yaw, pitch]);
  }
  return count.score;
}
/** How many of the goals of the week these points reach. */
export const rideGoals = (points: number): number => R.goals.filter((g) => points >= g.points).length;

/** A game played alone, as its panel sees it: the best of the week of everybody, and the tokens of its goals. */
export interface SoloView {
  week: number;
  endsAt: number;
  board: { handle: string; name: string; score: number }[];
  best: number;
  /** Tokens already given this week, and all those there are. */
  paid: number;
  all: number;
}
export interface SoloDone extends SoloView {
  goals: number;
  record: boolean;
  first: boolean;
  got: number;
  /** Tokens that the cap of the day has left for tomorrow. */
  later: number;
}
export interface RideResult extends SoloDone {
  score: RideScore;
}
