import { RULES } from './rules.js';
import { packPoint } from './skyway.js';

/**
 * Courses built by the players on foot: a start on the grass, then rings to fly through in order, with platforms and
 * mushrooms on the way. No names and no words in them: only kinds and places. The page draws and
 * plays them, the server checks with the same functions that a course is allowed and that a run really goes through it.
 */
export const PIECES = ['ring', 'stone', 'swing', 'crumble', 'spring'] as const;
export type PieceKind = (typeof PIECES)[number] | 'start';
export interface Piece {
  kind: PieceKind;
  /** Tenths of a tile. A platform: where the feet stand. A ring or a lantern: its middle. */
  x: number;
  y: number;
  z: number;
}

const LETTERS: Record<PieceKind, string> = { start: 'a', ring: 'r', stone: 's', swing: 'w', crumble: 'c', spring: 'm' };
const KINDS = new Map(Object.entries(LETTERS).map(([kind, letter]) => [letter, kind as PieceKind]));
const SHIFT = 648;
const tenth = (n: number) => Math.round(n * 10) / 10;

/** Seven letters a piece, the start first. */
export const packCourse = (pieces: readonly Piece[]) => pieces.map((p) => LETTERS[p.kind] + packPoint(p.x, p.y, p.z)).join('');

/** Null when it is not a course anybody could publish. `reach`: tiles from the centre to the shore. */
export function readCourse(text: unknown, reach: number): Piece[] | null {
  const r = RULES.courses;
  if (typeof text !== 'string' || !text || text.length % 7 || text.length > (r.pieces + 1) * 7 || !/^[0-9a-z]+$/.test(text)) return null;
  const out: Piece[] = [];
  for (let i = 0; i < text.length; i += 7) {
    const kind = KINDS.get(text[i]!);
    const at = (n: number) => tenth((parseInt(text.slice(i + 1 + n * 2, i + 3 + n * 2), 36) - SHIFT) / 10);
    const [x, y, z] = [at(0), at(1), at(2)];
    if (!kind || (kind === 'start') !== !i || Math.hypot(x, z) > reach + r.over || y < 0 || y > r.high + 2 || (kind === 'start' && y)) return null;
    out.push({ kind, x, y, z });
  }
  const rings = ringsOf(out).length;
  return rings >= r.rings[0]! && rings <= r.rings[1]! ? out : null;
}
export const ringsOf = (pieces: readonly Piece[]) => pieces.filter((p) => p.kind === 'ring');
/** The middle of a spirit is this high over its feet. */
const MIDDLE = 0.8;
export const inRing = (p: { x: number; y: number; z: number }, ring: Piece, more = 0) =>
  Math.hypot(p.x - ring.x, p.y + MIDDLE - ring.y, p.z - ring.z) <= RULES.courses.ring + more;

/** The points of a run, one every `sampleMs`. */
export function readWay(trace: string): { x: number; y: number; z: number }[] {
  const way = [];
  for (let i = 0; i < trace.length; i += 6) {
    const at = (n: number) => (parseInt(trace.slice(i + n * 2, i + 2 + n * 2), 36) - SHIFT) / 10;
    way.push({ x: at(0), y: at(1), z: at(2) });
  }
  return way;
}

/**
 * A run counts if it lasts what it says, starts from the start, moves like a spirit and goes through every ring in order.
 * After a fall, or by choice, it goes back to a place where it has already been.
 */
export function validRun(pieces: readonly Piece[], ms: unknown, trace: unknown): trace is string {
  const r = RULES.courses;
  if (typeof ms !== 'number' || !Number.isInteger(ms) || ms < r.minMs || ms > r.maxMs) return false;
  if (typeof trace !== 'string' || trace.length % 6 || !/^[0-9a-z]*$/.test(trace) || Math.abs(trace.length / 6 - ms / r.sampleMs) > 4) return false;
  const way = readWay(trace);
  const start = pieces[0]!;
  if (!way.length || Math.hypot(way[0]!.x - start.x, way[0]!.z - start.z) > r.pad + 1.5 || way[0]!.y > 1.5) return false;
  // How far a spirit goes between two samples, with room for a slow frame: a slide with the best shoes is the fastest thing there is.
  const t = r.sampleMs / 1000;
  const { speed, slide, gear } = RULES.stroll;
  const run = speed * (1 + Math.max(...['waraji_wind', 'geta_thunder'].map((id) => gear[id]?.speed ?? 0)));
  const wide = run * slide.speed * t + 0.4;
  const up = Math.sqrt(34 * Math.max(RULES.sky.lift.held, RULES.sky.spring.held)) * 1.2 * t + 0.4;
  const rings = ringsOf(pieces);
  let next = 0, backs = 0, gone = 0;
  for (let i = 0; i < way.length; i++) {
    const p = way[i]!, q = way[i - 1];
    const far = q ? Math.hypot(p.x - q.x, p.z - q.z) : 0;
    const jumped = !!q && (far > wide || p.y - q.y > up);
    if (jumped && (++backs > 200 || !way.some((o, n) => n < i && Math.hypot(o.x - p.x, o.z - p.z) < wide && Math.abs(o.y - p.y) < 2.5))) return false;
    if (!jumped) gone += far;
    // Between two samples it went along a line, near enough; never along the jump of a way back.
    const steps = q && !jumped ? Math.max(1, Math.ceil(Math.hypot(far, p.y - q.y) / 0.5)) : 1;
    for (let k = 1; k <= steps && next < rings.length; k++) {
      const f = k / steps;
      const on = q && !jumped ? { x: q.x + (p.x - q.x) * f, y: q.y + (p.y - q.y) * f, z: q.z + (p.z - q.z) * f } : p;
      // Curves are cut by the samples.
      if (inRing(on, rings[next]!, 0.7)) next++;
    }
  }
  // Slides come one at a time: over the whole run nobody keeps their pace.
  return next === rings.length && gone <= (ms / 1000) * run * 1.5 + 5;
}

export interface CourseRow {
  handle: string;
  name: string;
  ms: number;
}
/** A course in the list of an island. */
export interface CourseCard {
  /** Who built it: every spirit has one at most. */
  handle: string;
  name: string;
  /** Changes when it is built again: the times start over. */
  version: number;
  rings: number;
  start: { x: number; z: number };
  /** How many have finished it, the builder apart. */
  runs: number;
  best: CourseRow | null;
  mine: number | null;
}
export interface CourseList {
  courses: CourseCard[];
}
export interface CourseView {
  card: CourseCard;
  pieces: string;
  board: CourseRow[];
  /** The record, to chase: a point every `sampleMs`. */
  ghost: { handle: string; name: string; ms: number; trace: string } | null;
}
export interface CourseResult extends CourseView {
  best: boolean;
  /** Whose record was beaten just now. */
  beat: string | null;
  /** Tokens won now. */
  got: number;
}
