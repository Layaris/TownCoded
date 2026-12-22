import type { FurniturePose } from '@towncoded/shared';
import type { Interior } from '../api';
import type { Solid } from './walkGround';

/**
 * A home as one place to walk in: its rooms stand side by side on every floor and open onto a corridor in front of
 * them, stairs climb between the floors. Pure numbers, so the tests can walk through it. The rooms keep the size and
 * the furniture places of the turnable room (`InteriorStage`), drawn `SCALE` times larger around a spirit.
 */
export const SCALE = 2;
/** Furniture grows less than the rooms: next to a spirit it keeps the size it has in the turnable room. */
export const FURNITURE = 1.6;
/** Height of the walls. There is no ceiling: with a wall behind it the camera climbs over. */
export const WALL = 4.5;
export const HALL = 2.7;
export const DOOR = 2.3;
/** Inner face of the back walls, front edge of the rooms, from the middle of a floor. */
export const BACK = -3.02;
export const FRONT = 4;
const EXTENSION = 7.68;
const BAY = 2.7;
/** How steep the stairs are, and how far up they are left for the next floor. */
export const SLOPE = 0.62;
const CLIMB = 4.2;
/** The floors lie apart from each other and past every shore: positions in here never fall on the island. */
const PLACES = [{ x: 0, z: 48 }, { x: -20, z: -52 }, { x: 20, z: -52 }];

export interface Rect {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}
/** A wall for the camera; the front of a room is not one while the spirit is in that room. */
export type View = Rect & { room?: number };
export interface PlanRoom {
  /** Null: the main room. */
  id: string | null;
  x: number;
  z: number;
  width: number;
  cols: number;
  slots: number;
  fish: boolean;
  items: { slot: number; item: string; x: number; z: number; turn: number }[];
}
export interface Stair {
  x: number;
  foot: number;
  up: boolean;
  /** Index of the floor it leads to. */
  to: number;
}
export interface PlanFloor {
  level: number;
  x0: number;
  x1: number;
  z: number;
  rooms: PlanRoom[];
  stairs: Stair[];
  /** Walls that do not belong to the look of a room: drawn by the home itself. */
  built: Rect[];
  /** Where a spirit cannot go: walls and large furniture, then everything round. */
  walls: Rect[];
  solids: Solid[];
  views: View[];
}
export interface HomePlan {
  floors: PlanFloor[];
  /** The way out, on the ground floor. */
  door: { x: number; z: number };
  start: { x: number; z: number; yaw: number };
}

/** Where a piece stands in its room, before scaling: two rows, moved by its owner. */
export function placeOf(extension: boolean, cols: number, slot: number, pose?: FurniturePose): [number, number] {
  const col = Math.floor(slot / 2) - (cols - 1) / 2, back = slot % 2 === 0;
  const x = (pose?.x ?? 0) / 10, z = (pose?.z ?? 0) / 10;
  return extension ? [col * 1.45 + x, (back ? 0.13 : 0.94) + z] : [col * 1.4 + x, (back ? -0.8 : 0.4) + z];
}
export const colsOf = (slots: number) => Math.max(2, Math.ceil(slots / 2));

/** What already stands in the rooms, measured on their models: x, z, x, z before scaling. */
const PROPS: Record<string, [number, number, number, number]> = {
  room_engawa: [0.55, -1.5, 1.6, -1],
  room_tea: [-1.75, -1.5, -0.38, -0.68],
  room_study: [-1.75, -1.5, -0.45, -0.65],
  room_aquarium: [-1.75, -1.5, 0.82, -0.78],
  room_onsen: [-1.75, -1.6, 1.15, -0.2],
  room_sky: [-1.65, -1.35, -1.1, -0.72],
};

/** `reach`: how wide a piece of furniture is around its middle, in tiles. By default the most any piece can take. */
export function homePlan(home: Pick<Interior, 'slots' | 'items' | 'floors' | 'rooms' | 'aquarium' | 'studio'>, reach: (item: string, extension: boolean) => number = (_, extension) => (extension ? 0.39 : 0.49) * FURNITURE): HomePlan {
  const extra = home.rooms ?? [];
  const levels = [...new Set([0, ...(home.floors ?? []), ...extra.map((r) => r.floor)])].filter((n) => n >= 0 && n < PLACES.length).sort((a, b) => a - b);
  const tank = extra.some((r) => r.id === 'room_aquarium');
  const poses = home.studio?.style.poses ?? {};
  const floors = levels.map((level, index): PlanFloor => {
    const own = extra.filter((r) => r.floor === level).map((r) => ({ id: r.id as string | null, first: r.firstSlot, slots: r.slots }));
    // An upper floor with no rooms yet is an empty one.
    if (!level || !own.length) own.unshift({ id: null, first: 0, slots: level ? 0 : home.slots });
    const climbs = [...(index ? [{ up: false, to: index - 1 }] : []), ...(index < levels.length - 1 ? [{ up: true, to: index + 1 }] : [])];
    const wide = (r: { id: string | null; slots: number }) => (r.id ? EXTENSION : (colsOf(r.slots) * 1.4 + 1) * SCALE);
    const place = PLACES[level]!;
    const x0 = place.x - (own.reduce((n, r) => n + wide(r), 0) + climbs.length * BAY) / 2;
    const f: PlanFloor = { level, x0, x1: x0, z: place.z, rooms: [], stairs: [], built: [], walls: [], solids: [], views: [] };
    const { z } = f;
    /** The wall on the left of a block; the rooms bring their own. */
    const side = (x: number, built: boolean) => {
      const r = { x0: x - 0.1, z0: z + BACK - 0.2, x1: x + (built ? 0.1 : 0.2), z1: z + FRONT };
      if (built) f.built.push(r);
      f.walls.push(r);
      f.views.push(r);
    };
    const behind = (x: number, w: number, built: boolean) => {
      const r = { x0: x, z0: z + BACK - 0.3, x1: x + w, z1: z + BACK };
      if (built) f.built.push(r);
      f.walls.push(r);
      f.views.push(r);
    };
    const room = ({ id, first, slots }: (typeof own)[number]) => {
      const w = wide({ id, slots }), x = f.x1, cols = colsOf(slots);
      const mid = x + w / 2;
      side(x, false);
      behind(x, w, false);
      const r: PlanRoom = { id, x: mid, z, width: w, cols, slots, fish: id ? id === 'room_aquarium' : !level && !tank && !!home.aquarium?.length, items: [] };
      const block = (a: number, b: number, c: number, d: number) => f.walls.push({ x0: mid + a * SCALE, z0: z + b * SCALE, x1: mid + c * SCALE, z1: z + d * SCALE });
      const left = -w / SCALE / 2;
      if (id) {
        if (PROPS[id]) block(...PROPS[id]);
        // The sliding doors: the outer leaves stay, the two in the middle make way.
        const leaf = w / 4;
        f.walls.push({ x0: x, z0: z + FRONT - 0.08, x1: x + leaf, z1: z + FRONT + 0.08 }, { x0: x + w - leaf, z0: z + FRONT - 0.08, x1: x + w, z1: z + FRONT + 0.08 });
        f.views.push({ x0: x, z0: z + FRONT - 0.1, x1: x + w, z1: z + FRONT + 0.1, room: f.rooms.length });
      } else {
        block(left, -1.2, left + 0.38, 0.45);
        block(left, 1.1, left + 0.86, 1.95);
        if (r.fish) block(left, -1.5, left + 1.6, -0.82);
      }
      if (!id && !level && home.studio?.trophy) f.solids.push({ x: mid + (w / SCALE / 2 - 0.47) * SCALE, z: z + 1.28 * SCALE, r: 0.6 });
      for (const it of home.items) {
        const slot = it.slot - first;
        if (slot < 0 || slot >= slots) continue;
        const pose = poses[it.slot];
        const [px, pz] = placeOf(!!id, cols, slot, pose);
        const at = { x: mid + px * SCALE, z: z + pz * SCALE };
        r.items.push({ slot, item: it.item, ...at, turn: pose?.turn ?? 0 });
        f.solids.push({ ...at, r: reach(it.item, !!id) });
      }
      f.rooms.push(r);
      f.x1 = x + w;
    };
    room(own[0]!);
    for (const { up, to } of climbs) {
      side(f.x1, true);
      behind(f.x1, BAY, true);
      f.stairs.push({ x: f.x1 + BAY / 2, foot: z + FRONT - 0.2, up, to });
      f.x1 += BAY;
    }
    // The room after the stairs closes them with its own wall.
    own.slice(1).forEach(room);
    side(f.x1, true);
    const end = z + FRONT + HALL;
    f.walls.push({ x0: f.x0 - 0.3, z0: z + FRONT, x1: f.x0, z1: end + 0.2 }, { x0: f.x1, z0: z + FRONT, x1: f.x1 + 0.3, z1: end + 0.2 });
    return f;
  });
  const ground = floors[0]!;
  const door = { x: ground.x0 + 3.6, z: ground.z + FRONT + HALL };
  const half = DOOR / 2;
  for (const f of floors) {
    const z0 = f.z + FRONT + HALL, z1 = z0 + 0.2;
    if (f !== ground) f.walls.push({ x0: f.x0, z0, x1: f.x1, z1 });
    // The front wall leaves the door open; outside there is only the step.
    else f.walls.push({ x0: f.x0, z0, x1: door.x - half, z1: z1 + 2 }, { x0: door.x + half, z0, x1: f.x1, z1: z1 + 2 });
  }
  return { floors, door, start: { x: door.x, z: door.z - 1.1, yaw: Math.PI } };
}

/** Out of the walls, by the shortest way. The round things are kept apart by `advance` itself. */
export function hold(b: { x: number; z: number }, walls: readonly Rect[], room: number): void {
  // Twice: out of one wall into the corner of the next.
  for (let i = 0; i < 2; i++)
    for (const w of walls) {
      const left = b.x - w.x0 + room, right = w.x1 + room - b.x, back = b.z - w.z0 + room, front = w.z1 + room - b.z;
      const least = Math.min(left, right, back, front);
      if (least <= 0) continue;
      if (least === left) b.x -= left;
      else if (least === right) b.x += right;
      else if (least === back) b.z -= back;
      else b.z += front;
    }
}

export const floorAt = (plan: HomePlan, x: number, z: number) => plan.floors.findIndex((f) => x > f.x0 - 1 && x < f.x1 + 1 && Math.abs(z - f.z) < 10);
/** The room under these feet, or -1 in the corridor and on the stairs. */
export const roomAt = (f: PlanFloor, x: number, z: number) => (z < f.z + FRONT ? f.rooms.findIndex((r) => Math.abs(x - r.x) < r.width / 2) : -1);
const stairAt = (f: PlanFloor, x: number, z: number) => (z < f.z + FRONT ? f.stairs.find((s) => Math.abs(x - s.x) < BAY / 2) : undefined);
/** How high (or low) the steps under a point are. */
export function stepAt(f: PlanFloor, x: number, z: number): number {
  const s = stairAt(f, x, z);
  return s ? Math.max(0, s.foot - z) * SLOPE * (s.up ? 1 : -1) : 0;
}
/** Far enough on the stairs to be on the way to another floor. */
export function climbed(f: PlanFloor, x: number, z: number): Stair | undefined {
  const s = stairAt(f, x, z);
  return s && s.foot - z > CLIMB ? s : undefined;
}
/** Where someone coming from floor `from` steps out. */
export function landing(plan: HomePlan, to: number, from: number): { x: number; z: number; stair: Stair } {
  const f = plan.floors[to]!;
  const stair = f.stairs.find((s) => s.to === from)!;
  return { x: stair.x, z: f.z + FRONT + 1.1, stair };
}
export const isOut = (plan: HomePlan, x: number, z: number) => z > plan.door.z + 0.75 && Math.abs(x - plan.door.x) < DOOR && z < plan.door.z + 6;

interface Point {
  x: number;
  y: number;
  z: number;
}
/** How far the camera can stand before a wall gets in between, as a share of the way. Over the top of the walls the view is free. */
export function clearRooms(f: PlanFloor, room: number, from: Point, to: Point): number {
  let k = 1;
  const d = { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z };
  for (const v of f.views) {
    if (v.room !== undefined && v.room === room) continue;
    let a = 0, b = 1;
    for (const [o, way, lo, hi] of [[from.x, d.x, v.x0 - 0.12, v.x1 + 0.12], [from.z, d.z, v.z0 - 0.12, v.z1 + 0.12], [from.y, d.y, -9, WALL + 0.12]] as const) {
      if (Math.abs(way) < 1e-6) {
        if (o < lo || o > hi) a = 2;
        continue;
      }
      const p = (lo - o) / way, q = (hi - o) / way;
      a = Math.max(a, Math.min(p, q));
      b = Math.min(b, Math.max(p, q));
    }
    // Already within a wall (pressed against it): that one cannot hide the spirit.
    if (a > 0 && a <= b && a < k) k = a;
  }
  return k;
}
