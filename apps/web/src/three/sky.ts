import { townNow } from '../townClock';
import { RULES, climbCourse, packPoint, springsOf, stepAt, townWeek, windsOf, type Spot, type Step, type Wind } from '@towncoded/shared';
import type { Body, Floor, Sky, Solid } from './walkGround';

/**
 * Mushrooms, winds and platforms as they are right now, and the climb of who walks on this page. Positions change many
 * times a second, so all of this lives outside React: the walk moves it, the scene and the clock on screen read it.
 */

export interface SkyWorld extends Sky {
  island: number;
  week: number;
  course: Step[];
  springs: Spot[];
  winds: Wind[];
  /** The floors of the course, then those of the mushrooms. */
  floors: Floor[];
  /** When a step was touched (performance time of the walk), for the ones that sink. */
  touched: number[];
  /** When something threw somebody up, for the squash. */
  bounced: number[];
  /** 1 where a step is drawn whole, 0 where it would stand between the view and who walks below it. */
  clear: number[];
  /** The rock at the start stands on the grass: it stops who walks into it. */
  rock: Solid;
}

export function makeSky(island: number, week = townWeek(townNow())): SkyWorld {
  const { spring, lift } = RULES.sky;
  const course = climbCourse(week, island);
  const springs = springsOf(island);
  const floors: Floor[] = [
    ...course.map((s, id) => ({ id, x: s.x, y: s.y, z: s.z, r: s.r, ...(s.kind === 'spring' ? { spring: lift } : {}) })),
    ...springs.map((s, i) => ({ id: course.length + i, x: s.x, y: spring.top, z: s.z, r: spring.r, spring, low: true })),
  ];
  const first = course[0]!;
  return { island, week, course, springs, winds: windsOf(island), floors, touched: [], bounced: [], clear: floors.map(() => 1), rock: { x: first.x, z: first.z, r: first.r - 0.3, h: first.y - 0.1 } };
}

const { swing, crumble } = RULES.sky;
/** How far a step that sinks has gone down, and whether it holds (`for`: milliseconds since it was touched). */
export function sunk(since: number): { down: number; gone: boolean } {
  if (since < crumble.holdMs) return { down: 0, gone: false };
  const k = (since - crumble.holdMs) / crumble.sinkMs;
  if (since < crumble.holdMs + crumble.backMs) return { down: Math.min(1, k) ** 2 * 3, gone: k > 0.35 };
  // It comes back up from below.
  const up = (since - crumble.holdMs - crumble.backMs) / 400;
  return { down: Math.max(0, 1 - up) ** 2 * 1.2, gone: up < 1 };
}

/** Moves the floors to this moment. `now` is the clock everybody shares: the platforms swing alike for all. */
export function moveSky(sky: SkyWorld, b: Body | null, now: number) {
  if (b?.on && sky.course[b.on.id]?.kind === 'crumble') {
    const since = now - (sky.touched[b.on.id] ?? -Infinity);
    if (since > crumble.holdMs + crumble.backMs) sky.touched[b.on.id] = now;
  }
  sky.course.forEach((s, i) => {
    const f = sky.floors[i]!;
    if (s.kind === 'swing') {
      const at = stepAt(s, now);
      const [dx, dz] = [at.x - f.x, at.z - f.z];
      // After a pause (a hidden tab) nobody is dragged along.
      const far = Math.hypot(dx, dz) > swing.far;
      Object.assign(f, { x: at.x, z: at.z, dx: far ? 0 : dx, dz: far ? 0 : dz });
    } else if (s.kind === 'crumble') {
      const { down, gone } = sunk(now - (sky.touched[i] ?? -Infinity));
      f.y = s.y - down;
      f.gone = gone;
    }
  });
}

/** Steps between the eye and a spirit below them make room: they shrink away, and come back when it has passed. */
export function clearSteps(sky: SkyWorld, eye: { x: number; y: number; z: number }, b: { x: number; y: number; z: number } | null, dt: number) {
  for (let i = 1; i < sky.course.length; i++) {
    const f = sky.floors[i]!;
    let goal = 1;
    if (b && b.y < f.y - 0.3 && eye.y > f.y - 1) {
      // How near the line from the eye to the spirit passes.
      const [dx, dy, dz] = [b.x - eye.x, b.y + 0.9 - eye.y, b.z - eye.z];
      const k = Math.min(1, Math.max(0, ((f.x - eye.x) * dx + (f.y - 0.3 - eye.y) * dy + (f.z - eye.z) * dz) / (dx * dx + dy * dy + dz * dz || 1)));
      if (k > 0 && Math.hypot(eye.x + dx * k - f.x, (eye.y + dy * k - f.y + 0.3) * 1.3, eye.z + dz * k - f.z) < f.r + 0.35) goal = 0;
    }
    sky.clear[i] = sky.clear[i]! + (goal - sky.clear[i]!) * Math.min(1, dt * 12);
  }
}

// ---------------------------------------------------------------------------
// The climb

export interface Climb {
  phase: 'idle' | 'on' | 'done';
  /** Date.now() when the first step was left; 0 while still on it. */
  start: number;
  ms: number;
  /** Index of the last lantern lit, 0 for the start. */
  back: number;
  trace: string;
}
export const newClimb = (): Climb => ({ phase: 'idle', start: 0, ms: 0, back: 0, trace: '' });
export type ClimbEvent = 'start' | 'lantern' | 'fall' | 'top' | 'quit' | null;

/** Keeps the climb, after each step of the walk. */
export function followClimb(c: Climb, sky: SkyWorld, b: Body, now: number): ClimbEvent {
  const { course } = sky;
  const first = course[0]!;
  const on = b.on && b.on.id < course.length ? b.on.id : -1;
  if (on === 0) {
    const fresh = c.phase !== 'on';
    Object.assign(c, { phase: 'on', start: 0, ms: 0, back: 0, trace: '' });
    return fresh ? 'start' : null;
  }
  if (c.phase !== 'on') return null;
  if (!c.start) {
    c.start = now;
    c.trace = packPoint(b.x, b.y, b.z);
  }
  c.ms = now - c.start;
  if (c.ms > RULES.sky.maxMs) return end(c);
  while (c.trace.length / 6 <= c.ms / RULES.sky.sampleMs) c.trace += packPoint(b.x, b.y, b.z);
  const at = course[c.back]!;
  if (c.back && b.y < at.y - RULES.sky.drop) {
    Object.assign(b, { x: at.x, z: at.z, y: at.y + 0.5, vx: 0, vz: 0, vy: 0, grounded: false, on: null, wind: null, hurt: 0 });
    return 'fall';
  }
  if (!c.back && b.grounded && on < 0 && Math.hypot(b.x - first.x, b.z - first.z) > RULES.sky.leave) return end(c);
  const next = course.findIndex((s, i) => i > c.back && (s.lantern || s.kind === 'top'));
  if (on !== next) return null;
  c.back = on;
  if (course[on]!.kind !== 'top') return 'lantern';
  c.phase = 'done';
  c.ms = Math.round(c.ms);
  // The last point is on the summit, whatever the beat of the samples.
  c.trace += packPoint(b.x, b.y, b.z);
  return 'top';
}
function end(c: Climb): ClimbEvent {
  c.phase = 'idle';
  return 'quit';
}

// ---------------------------------------------------------------------------
// The sky of the island on screen

const skies = new Map<string, SkyWorld>();
/** `week`: told by the server, when the clock of the device is wrong. */
export function skyOf(island: number, week = weeks.said ?? townWeek(townNow())): SkyWorld {
  const key = `${island}:${week}`;
  let sky = skies.get(key);
  if (!sky) {
    skies.clear();
    skies.set(key, (sky = makeSky(island, week)));
  }
  return sky;
}
export const weeks: { said: number | null } = { said: null };

/** What this page shows: the sky drawn now, the climb of who walks here, and whether it is put away (a run, a duel, a game). */
export const live: { sky: SkyWorld | null; climb: Climb; away: boolean; /** The platforms of a player's course, while one is built or run. */ course: SkyWorld | null } = { sky: null, climb: newClimb(), away: false, course: null };

const ears = new Set<(e: Exclude<ClimbEvent, null>) => void>();
export const onClimb = (f: (e: Exclude<ClimbEvent, null>) => void) => (ears.add(f), () => void ears.delete(f));
export const tellClimb = (e: ClimbEvent) => void (e && ears.forEach((f) => f(e)));
export function stopClimb() {
  if (live.climb.phase === 'idle') return;
  live.climb = newClimb();
  tellClimb('quit');
}

/** Height of the platform right under these feet, 0 for the ground: for anybody walking, seen from this page. */
export function underfoot(x: number, y: number, z: number): number {
  const sky = live.course ?? (live.away ? null : live.sky);
  if (!sky || y < 0.6) return 0;
  let top = 0;
  for (let i = 0; i < sky.course.length; i++) {
    const f = sky.floors[i]!;
    if (f.y > top && f.y <= y + 0.25 && !f.gone && Math.hypot(f.x - x, f.z - z) < f.r + 0.4) top = f.y;
  }
  return top;
}
