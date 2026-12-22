import { useSyncExternalStore } from 'react';
import { RULES, inRing, packPoint, readWay, ringsOf, type CourseCard, type CourseView, type Piece, type PieceKind, type Step } from '@towncoded/shared';
import type { Anchor } from './grapple';
import { live, type SkyWorld } from './sky';
import type { Body, Floor, Solid } from './walkGround';

/**
 * The courses of the players on this page: the one being built or run, and the starts to draw on the island. Moves many
 * times a second, so it lives outside React; `useCourse()` hears only the turns that change the screen.
 */

const R = RULES.courses;
/** How wide each platform is. */
export const WIDE: Partial<Record<PieceKind, number>> = { stone: 0.95, swing: 0.9, crumble: 0.85, spring: 0.85 };
/** Where a piece goes, from the feet of who builds: a ring around the body, a lantern over the head. */
const LIFT: Partial<Record<PieceKind, number>> = { ring: 0.9, hook: 2.2 };
/** How far in front of who builds. */
const AHEAD = 2.6;

export interface CourseWorld {
  pieces: Piece[];
  rings: Piece[];
  holds: Anchor[];
  sky: SkyWorld;
}

const NOWHERE: Solid = { x: 0, z: 0, r: 0, h: -99 };
export function courseWorld(pieces: Piece[], island: number, ground: SkyWorld | null = null): CourseWorld {
  const steps: Step[] = pieces.flatMap((p, i) => (WIDE[p.kind] ? [{ kind: p.kind as Step['kind'], x: p.x, y: p.y, z: p.z, r: WIDE[p.kind]!, phase: (i * 0.37) % 1 }] : []));
  // The mushrooms of the grass go on throwing up.
  const grass = ground ? ground.floors.filter((f) => f.low) : [];
  const floors: Floor[] = [
    ...steps.map((s, id) => ({ id, x: s.x, y: s.y, z: s.z, r: s.r, ...(s.kind === 'spring' ? { spring: RULES.sky.lift } : {}) })),
    ...grass.map((f, i) => ({ ...f, id: steps.length + i })),
  ];
  return {
    pieces,
    rings: ringsOf(pieces),
    holds: pieces.flatMap((p, id) => (p.kind === 'hook' ? [{ x: p.x, y: p.y, z: p.z, id }] : [])),
    sky: { island, week: 0, course: steps, springs: [], winds: [], floors, touched: [], bounced: [], clear: floors.map(() => 1), rock: NOWHERE },
  };
}

export interface CourseRun {
  /** `ready`: on the start, the clock starts when it is left. */
  phase: 'ready' | 'go' | 'done';
  start: number;
  ms: number;
  /** The ring to go through now. */
  next: number;
  trace: string;
  /** Where a fall comes back to, and whether a ring was taken since then. */
  back: { x: number; y: number; z: number };
  fresh: boolean;
}
export const newRun = (start: Piece): CourseRun => ({ phase: 'ready', start: 0, ms: 0, next: 0, trace: '', back: { x: start.x, y: 0, z: start.z }, fresh: false });

export interface CoursePlay {
  mode: 'build' | 'run';
  world: CourseWorld;
  /** Null while the builder tries what is not published yet. */
  card: CourseCard | null;
  run: CourseRun;
  ghost: { name: string; way: { x: number; y: number; z: number }[] } | null;
  /** Building: what goes down next, where, and the piece that would go away. */
  kind: PieceKind;
  cursor: Piece | null;
  near: number;
}
export type CourseEvent = 'ring' | 'back' | 'goal' | 'late' | null;

export const course: { play: CoursePlay | null; list: CourseCard[] } = { play: null, list: [] };
let version = 0;
const ears = new Set<() => void>();
export function tell() {
  version++;
  ears.forEach((f) => f());
}
const hear = (f: () => void) => (ears.add(f), () => void ears.delete(f));
export function useCourse(): CoursePlay | null {
  useSyncExternalStore(hear, () => version);
  return course.play;
}
export function useCourses(): CourseCard[] {
  return useSyncExternalStore(hear, () => course.list);
}
export function setCourses(list: CourseCard[]) {
  course.list = list;
  tell();
}
export const isCoursing = () => !!course.play;

function begin(play: Omit<CoursePlay, 'run' | 'cursor' | 'near' | 'kind'> & { kind?: PieceKind }) {
  course.play = { kind: 'ring', ...play, run: newRun(play.world.pieces[0] ?? { kind: 'start', x: 0, y: 0, z: 0 }), cursor: null, near: -1 };
  live.course = play.world.sky;
  tell();
}
export const startRun = (view: CourseView, pieces: Piece[]) =>
  begin({ mode: 'run', world: courseWorld(pieces, live.sky?.island ?? 0, live.sky), card: view.card, ghost: view.ghost && { name: view.ghost.name, way: readWay(view.ghost.trace) } });
export const tryDraft = (pieces: Piece[]) => begin({ mode: 'run', world: courseWorld(pieces, live.sky?.island ?? 0, live.sky), card: null, ghost: null });
export const build = (pieces: Piece[]) => begin({ mode: 'build', world: courseWorld(pieces, live.sky?.island ?? 0), card: null, ghost: null });
export function leaveCourse() {
  if (!course.play) return;
  course.play = null;
  live.course = null;
  tell();
}
export function runAgain() {
  const p = course.play;
  if (!p) return;
  p.run = newRun(p.world.pieces[0]!);
  p.world.sky.touched = [];
  tell();
}

// ---------------------------------------------------------------------------
// Building

const cut = (n: number) => Math.round(n * 10) / 10;
export const DRAFT = 'tc_course';
export function keepDraft(pieces: Piece[]) {
  try {
    localStorage.setItem(DRAFT, JSON.stringify(pieces));
  } catch {
    // private window: kept only while the page is open
  }
}
export function draft(): Piece[] | null {
  try {
    const p = JSON.parse(localStorage.getItem(DRAFT) ?? 'null') as Piece[] | null;
    return Array.isArray(p) && p[0]?.kind === 'start' ? p : null;
  } catch {
    return null;
  }
}

/** Where the piece in hand would go now, and the nearest one already there. */
export function aimPiece(p: CoursePlay, b: { x: number; y: number; z: number }, yaw: number) {
  const { kind, world } = p;
  const start = kind === 'start';
  const y = start ? 0 : Math.max(kind === 'ring' ? 0.9 : kind === 'hook' ? 2 : 0.4, b.y + (LIFT[kind] ?? 0));
  const at = { x: b.x - Math.sin(yaw) * AHEAD, z: b.z - Math.cos(yaw) * AHEAD };
  p.cursor = { kind, x: cut(at.x), y: cut(Math.min(R.high + 2, y)), z: cut(at.z) };
  let near = -1, least = 2.2;
  world.pieces.forEach((q, i) => {
    // The start can only be moved.
    const far = Math.hypot(q.x - p.cursor!.x, (q.y - p.cursor!.y) * 0.7, q.z - p.cursor!.z);
    if (i && far < least) [near, least] = [i, far];
  });
  p.near = near;
}

export type Refused = 'full' | 'rings' | 'busy' | 'ground' | null;
/** Puts down the piece in hand. */
export function place(ground: (x: number, z: number) => boolean): Refused {
  const p = course.play;
  if (p?.mode !== 'build' || !p.cursor) return null;
  const { pieces, rings } = p.world;
  const c = { ...p.cursor };
  if (c.kind === 'start') {
    if (!ground(c.x, c.z)) return 'ground';
    change([c, ...pieces.slice(1)]);
    return null;
  }
  if (pieces.length > R.pieces) return 'full';
  if (c.kind === 'ring' && rings.length >= R.rings[1]!) return 'rings';
  // One inside the other: nobody could tell them apart.
  if (pieces.some((q) => (q.kind === 'ring') === (c.kind === 'ring') && Math.hypot(q.x - c.x, q.y - c.y, q.z - c.z) < 0.9)) return 'busy';
  change([...pieces, c]);
  return null;
}
export function takeAway(): boolean {
  const p = course.play;
  if (p?.mode !== 'build' || p.near < 1) return false;
  change(p.world.pieces.filter((_, i) => i !== p.near));
  return true;
}
export function pick(kind: PieceKind) {
  if (course.play) course.play.kind = kind;
  tell();
}
function change(pieces: Piece[]) {
  const p = course.play!;
  p.world = courseWorld(pieces, p.world.sky.island);
  p.near = -1;
  live.course = p.world.sky;
  keepDraft(pieces);
  tell();
}

// ---------------------------------------------------------------------------
// Running

/** After each step of the walk. */
export function followCourse(p: CoursePlay, b: Body, now: number): CourseEvent {
  const { run, world } = p;
  if (run.phase === 'done') return null;
  const start = world.pieces[0]!;
  if (run.phase === 'ready') {
    if (Math.hypot(b.x - start.x, b.z - start.z) <= R.pad && b.y < 1.4) return null;
    Object.assign(run, { phase: 'go', start: now, trace: packPoint(b.x, b.y, b.z) });
    tell();
  }
  run.ms = now - run.start;
  if (run.ms > R.maxMs) {
    runAgain();
    return 'late';
  }
  while (run.trace.length / 6 <= run.ms / R.sampleMs) run.trace += packPoint(b.x, b.y, b.z);
  // A firm place to come back to: a stone, or the grass when the last ring was near it.
  if (b.grounded) {
    const on = b.on ? world.sky.course[b.on.id] : null;
    const last = world.rings[run.next - 1];
    if (on?.kind === 'stone' || (!b.on && b.y < 0.05 && run.fresh && last && last.y < 2.6)) {
      run.back = { x: on?.x ?? b.x, y: b.y, z: on?.z ?? b.z };
      run.fresh = false;
    }
  }
  // Fallen past the shore.
  if (b.y < -3) return comeBack(p, b);
  if (!inRing(b, world.rings[run.next]!)) return null;
  run.next++;
  run.fresh = true;
  if (run.next < world.rings.length) {
    tell();
    return 'ring';
  }
  run.phase = 'done';
  run.ms = Math.round(run.ms);
  // The last point is inside the last ring, whatever the beat of the samples.
  run.trace += packPoint(b.x, b.y, b.z);
  tell();
  return 'goal';
}
export function comeBack(p: CoursePlay, b: Body): CourseEvent {
  if (p.run.phase !== 'go') return null;
  Object.assign(b, { ...p.run.back, vx: 0, vy: 0, vz: 0, grounded: false, on: null, wind: null, hook: null, hurt: 0, slide: 0 });
  b.y += 0.4;
  return 'back';
}
