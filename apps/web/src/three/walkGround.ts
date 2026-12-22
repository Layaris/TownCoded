import * as THREE from 'three';
import { ABYSS_GATE, DOJO, FALLS, GRAVITY, JUMP, RULES, gripAfter, rebound, skidOf, anglingSpot, baitStall, landOf, polar, ringSolids, STATUE, windPoint, type LapGhost, type Gate, type StrollGear, type Usable, type Wind, type WorldSnapshot } from '@towncoded/shared';
import { FAIR_Z, MEMORY_STONE, RINGS, WORK_PLACES, plotPlacement, plotToWorld, ringSpot, stableLocal, treeSpots, workPlace } from './layout';
import type { Walk } from './walkers';
import { restDoors, usableDoors, type Seat } from './places';
import { RADIUS, boxOf, touch, type Solid } from './solids';

// ---------------------------------------------------------------------------
// The ground

export { RADIUS, thingsOf, type Solid } from './solids';

const WORK_R: Record<string, number> = { well: 0.9, notice_board: 0.7, shrine: 1.8, ramen_alley: 1.9, onsen: 2.3, arcade_hall: 1.9, sky_pagoda: 1.9 };
const HOME_R = [0.95, 1.35, 1.5, 1.5, 1.6];
/** Walls of the homes: half width, half depth, and how far their middle is ahead of the one of the model. */
const HOME_BOX = [[0.98, 0.98, 0], [1.1, 0.96, 0.02], [1.52, 1.32, 0], [1.18, 1.1, 0.22], [1.36, 1.32, 0]] as const;
/** The same for the public works that are not round, with how far aside their middle is. */
const WORK_BOX: Record<string, readonly [hx: number, hz: number, aside: number]> = {
  notice_board: [0.7, 0.14, 0], shrine: [1.4, 1.12, 0], ramen_alley: [1.72, 0.5, 0.92], arcade_hall: [1.3, 0.9, 0], sky_pagoda: [2.15, 2.15, 0],
};
const RING_BOX = [[2.16, 1.3], [1.5, 0.3], [1.3, 1.25]] as const;
const HOME_H = [1.7, 2.4, 2.6, 3.4, 9];

export function solidsOf(world: WorldSnapshot): Solid[] {
  const { island } = world;
  const out: Solid[] = [{ x: 0, z: 0, r: 1.05, h: 7 }, { ...MEMORY_STONE, r: 0.6 }];
  if (island.statue) out.push({ x: STATUE.x, z: STATUE.z, r: STATUE.r, h: STATUE.h });
  // The weapon rack behind the tengu master.
  if (hasMaster(world)) for (const k of [-0.55, 0.55]) out.push({ x: DOJO.x + Math.sin(DOJO.ry) * -1.36, z: DOJO.z + k, r: 0.42 });
  // The well of the pagoda and the two feet of its torii.
  if (hasAbyss(world)) {
    out.push({ x: ABYSS_GATE.x, z: ABYSS_GATE.z, r: 1.5, h: 0.4 });
    for (const s of [-1.3, 1.3]) out.push({ x: ABYSS_GATE.x + Math.cos(ABYSS_GATE.ry) * s - Math.sin(ABYSS_GATE.ry) * 1.06, z: ABYSS_GATE.z - Math.sin(ABYSS_GATE.ry) * s - Math.cos(ABYSS_GATE.ry) * 1.06, r: 0.3, h: 3.6 });
  }
  if (island.fair) out.push({ x: 0, z: FAIR_Z, r: 1.15, h: 2.5 });
  for (const p of world.plots) {
    const size = Math.min(p.home, 4), [hx, hz, ahead] = HOME_BOX[size]!;
    const at = plotToWorld(p.slot, 0, -1.1 + ahead);
    out.push({ x: at.x, z: at.z, r: HOME_R[size]!, h: HOME_H[size]!, box: boxOf(hx, hz, plotPlacement(p.slot).ry) });
  }
  for (const { at } of stablesOf(world)) out.push({ x: at.x, z: at.z, r: 1.25, h: 2.3 });
  for (const id of island.completed) {
    const r = WORK_R[id];
    if (!r) continue;
    const { x, z, ry } = WORK_PLACES[id]!, walls = WORK_BOX[id];
    const aside = walls?.[2] ?? 0;
    out.push({ x: x + aside * Math.cos(ry), z: z - aside * Math.sin(ry), r, h: r > 1 ? 3.6 : undefined, ...(walls ? { box: boxOf(walls[0], walls[1], ry) } : {}) });
  }
  if (island.work && WORK_R[island.work.id]) {
    const at = workPlace(island.work.id, island.rings);
    out.push({ x: at.x, z: at.z, r: 1.2 });
  }
  if (island.rings) for (const [i, spot] of RINGS[0].buildings.entries()) {
    const { x, z, ry } = ringSpot(0, spot), [hx, hz] = RING_BOX[i]!;
    out.push({ x, z, r: 2.2, box: boxOf(hx, hz, ry) });
  }
  out.push({ ...stallSpot(world), r: 0.72, h: 1.7 });
  for (const [ring, theme] of (island.ringThemes ?? []).entries()) if (theme) out.push(...ringSolids(island.id, ring, theme));
  for (const t of treeSpots(`isle-${island.id}`)) out.push({ x: t.x, z: t.z, r: 0.32 });
  return out;
}

export const hasAbyss = (world: WorldSnapshot) => hasMaster(world);
/** The trial island has no server to fight with, so no master either, and nothing under it. */
export const hasMaster = (world: WorldSnapshot) => !world.agents[0]?.ownerTag?.startsWith('trial');

/** The bait stall, on the bank of the great waterfall: it looks at whoever comes to fish. */
export function stallSpot(world: WorldSnapshot): { x: number; z: number; ry: number } {
  return baitStall(world.island.id, world.island.rings ?? 0);
}
/** The stables on the island: behind the homes of who has a mount or an egg. */
export function stablesOf(world: WorldSnapshot) {
  const seed = `isle-${world.island.id}`;
  return world.plots.flatMap((p) => {
    const who = world.agents.find((a) => a.ownerTag === p.ownerTag && a.status !== 'visitor' && (a.steed || a.egg));
    if (!who) return [];
    const [lx, lz] = stableLocal(p.slot, seed);
    return [{ who, slot: p.slot, at: plotToWorld(p.slot, lx, lz), front: plotToWorld(p.slot, lx, lz + 1.7) }];
  });
}

/** Is there land under this point? The first ring has the same jagged shore that is drawn. */
export const landUnder = (world: WorldSnapshot) => landOf(world.island.id, world.island.rings ?? 0);

/** Places that open something when the spirit stands near them. */
export interface Door {
  id: string;
  kind: 'home' | 'games' | 'fish' | 'omikuji' | 'garden' | 'stable' | 'master' | 'sit' | 'use' | 'cast' | 'course' | 'abyss';
  /** Whose home it is. */
  handle?: string;
  x: number;
  z: number;
  r: number;
  /** `sit`: where a spirit can sit here. */
  seats?: Seat[];
  /** `use`: the decoration, and its place in the garden. */
  use?: { what: Usable; slot: number; spot: number };
}

/** The bank next to the great waterfall. */
const SHORE = { x: Math.sin(FALLS) * 16.4 - 1.6, z: Math.cos(FALLS) * 16.4 + 0.9 };

/** Where the vegetable bed of a plot is. */
export const bedOf = (slot: number) => plotToWorld(slot, 1.5, 1.6);

/** `me`: whose vegetable garden can be used. */
export function doorsOf(world: WorldSnapshot, me?: string): Door[] {
  const rod = anglingSpot(world.island.id, world.island.rings ?? 0).stand;
  const doors: Door[] = [{ id: 'fish', kind: 'fish', ...SHORE, r: 1.7 }, { id: 'omikuji', kind: 'omikuji', x: 0, z: 0, r: 2.1 }];
  if (hasMaster(world)) doors.push({ id: 'master', kind: 'master', x: DOJO.x, z: DOJO.z, r: 2.4 });
  if (hasAbyss(world)) doors.push({ id: 'abyss', kind: 'abyss', x: ABYSS_GATE.x, z: ABYSS_GATE.z, r: 3 });
  doors.push({ id: 'cast', kind: 'cast', x: rod.x, z: rod.z, r: RULES.angling.reach });
  for (const p of world.plots) {
    const who = world.agents.find((a) => a.ownerTag === p.ownerTag && a.status !== 'visitor');
    const at = plotToWorld(p.slot, 0, 0.9);
    if (who) doors.push({ id: `home-${p.slot}`, kind: 'home', handle: who.handle, x: at.x, z: at.z, r: 1.5 });
    if (who && who.handle === me) {
      const bed = bedOf(p.slot);
      doors.push({ id: 'garden', kind: 'garden', x: bed.x, z: bed.z, r: 1.6 });
    }
  }
  const mine = stablesOf(world).find((s) => s.who.handle === me);
  if (mine) doors.push({ id: 'stable', kind: 'stable', x: mine.front.x, z: mine.front.z, r: 1.5 });
  for (const id of ['shrine', 'arcade_hall'])
    if (world.island.completed.includes(id)) doors.push({ id, kind: 'games', x: WORK_PLACES[id]!.x, z: WORK_PLACES[id]!.z, r: 3.1 });
  doors.push(...restDoors(world), ...usableDoors(world));
  return doors;
}

// ---------------------------------------------------------------------------
// What the hands on the screen and the 3D scene tell each other, frame by frame

export interface Run {
  gates: Gate[];
  ghosts: LapGhost[];
  /** performance.now() of the start: in the future while counting down. */
  start: number;
  next: number;
  trace: number[];
  /** The run in the saddle. */
  ride?: boolean;
}

export interface Steering {
  /** Right and forward, -1 to 1. */
  x: number;
  y: number;
  jump: boolean;
  crouch: boolean;
  slide: boolean;
  /** Throw something ahead: a snowball, petals. */
  toss: boolean;
  onToss?: () => void;
  /** Back to the last firm place of a player's course. */
  back?: boolean;
  /** The jump key is held: an umbrella opens on the way down. */
  lift: boolean;
  /** The human called the flying cloud. */
  cloud: boolean;
  /** Told when a slide starts, to show the wait for the next one. */
  onSlide?: () => void;
  /** Told of each jump and slide, for the first step of the tour. */
  onMove?: (what: 'jump' | 'slide') => void;
  /** Where the fox leads the spirit, and whether the spirit has got there. */
  lead?: { x: number; z: number; /** Where the fox waits, when it would cover the place. */ wait?: { x: number; z: number } } | null;
  onLead?: (near: boolean) => void;
  /** A tap or click on the view, from -1 to 1, and what it hit: the place next to the spirit or the one the fox shows. A click of the mouse that hits nothing throws. */
  tap?: { x: number; y: number; mouse?: boolean } | null;
  onTap?: (what: Door | 'lead') => void;
  yaw: number;
  pitch: number;
  distance: number;
  /** Last time the human turned the view by hand: the camera does not drift for a while. */
  looked: number;
  /** Set to stand somewhere at once (the start of a run). */
  warp: { x: number; z: number; yaw: number } | null;
  /** Sitting here until the human moves. */
  sit?: Seat | null;
  /** A dialog is open: stand still. */
  held: boolean;
  run: Run | null;
}
/** How far the view stands from the spirit: it starts wide, with the island around, and the human can come closer. */
export const VIEW = { start: 14, min: 4, max: 24 };
export const zoomView = (s: Steering, by: number) => void (s.distance = Math.max(VIEW.min, Math.min(VIEW.max, s.distance * by)));

export const newSteering = (): Steering => ({ x: 0, y: 0, jump: false, crouch: false, slide: false, toss: false, lift: false, cloud: false, yaw: 0, pitch: 0.42, distance: VIEW.start, looked: 0, warp: null, held: false, run: null });

/** Where a run starts: a few steps before the first gate, coming from the centre side, off anything solid. */
export function startOf(gates: Gate[], solids: Solid[]): { x: number; z: number; yaw: number } {
  const g = gates[0]!;
  let best = { x: g.x, z: g.z, yaw: 0 };
  let room = -Infinity;
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const x = g.x + Math.sin(a) * 3.4, z = g.z + Math.cos(a) * 3.4;
    if (Math.hypot(x, z) > 15.6) continue;
    const free = Math.min(2.5, ...solids.map((s) => Math.hypot(s.x - x, s.z - z) - s.r));
    if (free > room) [best, room] = [{ x, z, yaw: a + Math.PI }, free];
  }
  return best;
}

/** Where a fall ends: the spirit comes back on the island. */
const ABYSS = -16;

export interface Body extends Walk {
  /** In the saddle of something that runs on the ground: like walking, not like the cloud. */
  paws?: boolean;
  /** Slides left before the wait counts (the fox dashes twice). */
  again?: number;
  /** Seconds of ice left past the shore (the snow lion). */
  ice?: number;
  vx: number;
  vz: number;
  vy: number;
  grounded: boolean;
  /** Seconds before it can slide again. */
  rest?: number;
  lift?: boolean;
  /** Seconds left of being thrown by a blow: no steering, and the push fades slowly. */
  hurt?: number;
  /** Milliseconds the feet still slide after a push. */
  skid?: number;
  /** Thrown against something solid this hard, since it was last looked at. */
  slam?: number;
  /** Share of the walking speed (hands busy in a duel). */
  slow?: number;
  /** The second jump is spent until it touches the ground. */
  spent?: boolean;
  /** What it stands on, when it is not the island. */
  on?: Floor | null;
  /** The wind that carries it, and how far along (0 to 1). */
  wind?: { way: Wind; k: number } | null;
  /** Seconds before a wind can take it again. */
  calm?: number;
  /** Seconds left to jump after walking off an edge, and seconds a jump pressed too early still counts. */
  late?: number;
  early?: number;
}

/** Something to stand on above the island: held from above, crossed from below. */
export interface Floor {
  id: number;
  x: number;
  /** Height of its top. */
  y: number;
  z: number;
  r: number;
  /** How far it moved since the slice before: who stands on it goes along. */
  dx?: number;
  dz?: number;
  /** Throws up who touches it, higher with the jump key held (tiles). */
  spring?: { readonly up: number; readonly held: number };
  /** Grows from the ground: walking into it is enough. */
  low?: boolean;
  /** Sunk: nobody stands on it. */
  gone?: boolean;
}
/** What the sky of the island does to who walks. Left out in the run, in duels and in the games, where everyone is equal. */
export interface Sky {
  floors: Floor[];
  winds: Wind[];
}
export type StepEvent = 'jump' | 'land' | 'lost' | 'spring' | 'wind' | 'roof' | null;
/** How far past the edge a foot still holds. */
const EDGE = 0.14;
const over = (f: Floor, b: { x: number; z: number }) => !f.gone && Math.hypot(b.x - f.x, b.z - f.z) < f.r + EDGE;

const STILL = { x: 0, z: 0 };
const PLAIN: StrollGear = { speed: 1, jump: 1, air: 0, glide: 0 };
/** How long the twirl of a second jump lasts, and how fast the cloud climbs back when called during a fall. */
const FLAP = 0.4;
const CLIMB = 9;
/** Height of what has none written: too low to matter for the camera. */
const LOW = 1.6;
/** A jump a little too late or too early still counts, over the platforms (seconds). */
const GRACE = 0.11;

/** On the flying cloud, which holds on to the edge and picks up who falls. */
const hovers = (b: Body) => !!b.cloud && !b.paws;

/** Starts a slide where the human pushes, or straight ahead. False while in the air or still resting from the last one. */
export function startSlide(b: Body, wish: { x: number; z: number }, dashes = 1): boolean {
  const waiting = (b.rest ?? 0) > 0;
  if (!b.grounded || hovers(b) || (waiting && !b.again)) return false;
  b.again = waiting ? b.again! - 1 : dashes - 1;
  if (Math.hypot(wish.x, wish.z) > 0.1) b.yaw = Math.atan2(wish.x, wish.z);
  b.slide = RULES.stroll.slide.seconds;
  b.rest = RULES.stroll.slide.cooldown;
  return true;
}

/** Thrown by a blow: tiles a second along x, z and up. */
export function shove(b: Body, [x, z, up]: readonly [number, number, number], seconds: number) {
  Object.assign(b, { vx: x, vz: z, hurt: seconds, slide: 0 });
  if (up && b.y > -0.5) Object.assign(b, { vy: up, grounded: false });
}

/** The slice of time the rules of the walk were tuned on. Longer and shorter slices give the same run and the same jump. */
export const SLICE = 1 / 90;
/** How much of the way to a wanted speed is made in `dt`, at `rate`. */
export const reaching = (rate: number, dt: number) => 1 - (1 - rate * SLICE) ** (dt / SLICE);
/** How fast a small thing moves a spirit out, tiles a second: more than anybody walks. */
const EASY = 12;

/**
 * Out of everything solid, sliding along it. A few times, so between two things it comes to rest instead of trembling from
 * one to the other. `onWall`: told which way a hard thing pushes.
 */
export function standClear(b: Body, solids: readonly Solid[], dt: number, over: (s: Solid) => boolean, onWall?: (x: number, z: number) => void) {
  for (let again = 0; again < 3; again++) {
    let hit = false;
    for (const s of solids) {
      // Once is enough for what gives way.
      if ((again && s.soft) || over(s)) continue;
      const out = touch(s, b.x, b.z, RADIUS);
      if (!out) continue;
      const by = s.soft ? Math.min(out.deep, EASY * dt) : out.deep;
      b.x += out.x * by;
      b.z += out.z * by;
      if (!s.soft) onWall?.(out.x, out.z);
      hit ||= !s.soft && by > 1e-5;
    }
    if (!hit) break;
  }
}

/** One step of walking. Pure but for the body: the scene calls it with short, even slices of time. */
export function advance(b: Body, wish: { x: number; z: number }, jump: boolean, solids: Solid[], land: (x: number, z: number) => boolean, dt: number, gear = PLAIN, sky?: Sky): StepEvent {
  let event: StepEvent = null;
  if (!sky) {
    // A run or a duel begins: whatever held it up is not there any more.
    if (b.on) b.grounded = false;
    b.wind = b.on = null;
  } else if (b.wind) return drift(b, b.wind, jump, dt);
  if (!b.grounded) b.on = null;
  const hurt = (b.hurt ?? 0) > 0;
  b.hurt = Math.max(0, (b.hurt ?? 0) - dt);
  if (hurt) [wish, jump] = [STILL, false];
  b.skid = hurt ? skidOf(b) : Math.max(0, (b.skid ?? 0) - dt * 1000);
  const grip = hurt ? Math.min(1, dt * RULES.fight.drag) : reaching(gripAfter(b.skid, b.grounded ? 14 : 5), dt);
  const pace = RULES.stroll.speed * gear.speed * (b.crouch ? RULES.stroll.crouch : 1) * (b.slow ?? 1);
  const from = { x: b.x, z: b.z };
  b.rest = Math.max(0, (b.rest ?? 0) - dt);
  if (b.slide && b.grounded && !jump && !hurt) {
    const { speed, seconds } = RULES.stroll.slide;
    const dash = RULES.stroll.speed * gear.speed * (1 + (speed - 1) * (b.slide / seconds));
    b.vx = Math.sin(b.yaw) * dash;
    b.vz = Math.cos(b.yaw) * dash;
    b.slide = Math.max(0, b.slide - dt);
  } else {
    b.slide = 0;
    b.vx += (wish.x * pace - b.vx) * grip;
    b.vz += (wish.z * pace - b.vz) * grip;
  }
  b.x += b.vx * dt + (b.on?.dx ?? 0);
  b.z += b.vz * dt + (b.on?.dz ?? 0);
  const [px, pz] = [b.x, b.z];
  if (b.y > -0.5) standClear(b, solids, dt, (s) => !!sky && b.y >= (s.h ?? LOW), hurt ? (x, z) => void (b.slam = Math.max(b.slam ?? 0, rebound(b, x, z))) : undefined);
  // What is left of the step after the walls: legs, body and heading follow this, not what the human asks for.
  const [wx, wz] = [b.vx + (b.x - px) / dt, b.vz + (b.z - pz) / dt];
  // Crouched (or at the end of the cloud's range), the spirit holds on to the edge: it slides along it or stops, but never steps off.
  const { on } = b;
  const holds = on ? (x: number, z: number) => over(on, { x, z }) : land;
  if ((b.crouch || hovers(b)) && !hurt && b.grounded && !holds(b.x, b.z) && holds(from.x, from.z)) {
    if (holds(b.x, from.z)) [b.z, b.vz] = [from.z, 0];
    else if (holds(from.x, b.z)) [b.x, b.vx] = [from.x, 0];
    else [b.x, b.z, b.vx, b.vz] = [from.x, from.z, 0, 0];
  }
  b.late = Math.max(0, (b.late ?? 0) - dt);
  b.early = Math.max(0, (b.early ?? 0) - dt);
  b.calm = Math.max(0, (b.calm ?? 0) - dt);
  if ((jump || b.early > 0) && (b.grounded || (jump && b.late > 0))) {
    b.vy = JUMP * gear.jump;
    b.grounded = false;
    b.on = null;
    b.late = b.early = 0;
    event = 'jump';
  } else if (jump && gear.air && !b.spent) {
    b.vy = JUMP * gear.jump * gear.air;
    b.spent = true;
    b.flap = FLAP;
    event = 'jump';
  } else if (jump && sky) b.early = GRACE;
  b.flap = Math.max(0, (b.flap ?? 0) - dt);
  b.glide = false;
  const ground = land(b.x, b.z);
  if (b.on) {
    if (over(b.on, b)) b.y = b.on.y;
    else [b.on, b.grounded, b.vy, b.late] = [null, false, 0, b.on.gone ? 0 : GRACE];
  } else if (b.grounded && !ground) {
    b.grounded = false;
    if (sky) b.late = GRACE;
  }
  if (hovers(b) && b.y < -0.05) {
    // Called during a fall: the cloud picks the spirit up.
    b.vy = 0;
    b.y = Math.min(0, b.y + CLIMB * dt);
    b.grounded = b.y === 0 && ground;
  } else if (!b.grounded) {
    const before = b.y;
    const rising = b.vy;
    b.vy -= GRAVITY * dt;
    b.glide = gear.glide > 0 && !!b.lift && b.vy < 0;
    if (b.glide) b.vy = Math.max(b.vy, -gear.glide);
    // The same height whatever the screen: a jump made of long slices must not be lower than one made of short ones.
    b.y += b.glide ? b.vy * dt : rising * dt - (GRAVITY * dt * (dt + SLICE)) / 2;
    const floor = sky && b.vy <= 0 ? highest(sky.floors.filter((f) => before >= f.y - 0.06 && b.y <= f.y && over(f, b))) : null;
    const roof = sky && !floor && b.vy <= 0 && solids.find((s) => s.h && !s.soft && before >= s.h && b.y < s.h && touch(s, b.x, b.z, RADIUS));
    if (floor) {
      b.y = floor.y;
      if (floor.spring) event = throwUp(b, floor.spring);
      else [b.vy, b.grounded, b.on, event] = [0, true, floor, 'land'];
    } else if (roof) {
      // Nobody stands on a roof: it bounces off, away from the middle.
      const a = Math.atan2(b.x - roof.x, b.z - roof.z);
      b.y = roof.h!;
      Object.assign(b, { vy: 4.2, vx: Math.sin(a) * 4.6, vz: Math.cos(a) * 4.6, hurt: 0.4 });
      event = 'roof';
    } else if (ground && before >= -0.05 && b.y <= 0) {
      b.y = 0;
      b.vy = 0;
      b.grounded = true;
      event = 'land';
    } else if (b.y < ABYSS) event = 'lost';
  }
  if (sky && b.y > -0.05) {
    const cap = sky.floors.find((f) => f.low && b.y < f.y && Math.hypot(b.x - f.x, b.z - f.z) < f.r + 0.1);
    if (cap && b.crouch) {
      // On tiptoe around the mushroom.
      const d = Math.hypot(b.x - cap.x, b.z - cap.z) || 1;
      [b.x, b.z] = [cap.x + ((b.x - cap.x) / d) * (cap.r + 0.1), cap.z + ((b.z - cap.z) / d) * (cap.r + 0.1)];
    } else if (cap && b.vy <= 0) event = throwUp(b, cap.spring!);
    const way = !b.crouch && !b.calm && !hurt && b.y < 2 ? sky.winds.find((w) => nearMouth(w, b)) : null;
    if (way) {
      Object.assign(b, { wind: { way, k: 0 }, on: null, grounded: false, slide: 0, vy: 0 });
      return 'wind';
    }
  }
  if (b.grounded) b.spent = false;
  const going = Math.hypot(b.vx, b.vz);
  // Pushed out by something, it is not running.
  b.speed = Math.min(going, Math.hypot(wx, wz));
  if (b.speed > 0.4 && !hurt) b.yaw = turn(b.yaw, Math.atan2(wx, wz), Math.min(1, dt * 12));
  return event;
}

const highest = (floors: Floor[]) => floors.reduce<Floor | null>((best, f) => (!best || f.y > best.y ? f : best), null);
function throwUp(b: Body, { up, held }: { up: number; held: number }): 'spring' {
  Object.assign(b, { vy: Math.sqrt(2 * GRAVITY * (b.lift ? held : up)), grounded: false, on: null, spent: false, early: 0, late: 0, slide: 0 });
  return 'spring';
}
const nearMouth = (w: Wind, b: { x: number; z: number }) => {
  const at = polar(w.from, w.r);
  return Math.hypot(b.x - at.x, b.z - at.z) < RULES.sky.wind.r;
};

/** Carried by the wind: along its way to the other side, or until the human jumps off. */
function drift(b: Body, wind: { way: Wind; k: number }, jump: boolean, dt: number): StepEvent {
  wind.k = Math.min(1, wind.k + (dt * 1000) / RULES.sky.wind.ms);
  const to = windPoint(wind.way, wind.k);
  const pull = Math.min(1, dt * 9);
  const [x, z] = [b.x, b.z];
  b.x += (to.x - b.x) * pull;
  b.y += (to.y - b.y) * pull;
  b.z += (to.z - b.z) * pull;
  [b.vx, b.vz] = [(b.x - x) / dt, (b.z - z) / dt];
  b.speed = Math.hypot(b.vx, b.vz);
  b.yaw = turn(b.yaw, Math.atan2(b.vx, b.vz), Math.min(1, dt * 6));
  b.flap = 0;
  b.glide = false;
  if (!jump && wind.k < 1) return null;
  const slow = Math.min(1, RULES.stroll.speed / Math.max(0.1, b.speed));
  Object.assign(b, { wind: null, calm: 1.5, vx: b.vx * slow, vz: b.vz * slow, vy: jump ? JUMP : 0 });
  return jump ? 'jump' : null;
}

/** How far back the camera can stand before a house or a stall gets between it and the spirit. */
export function clearView(solids: Solid[], from: THREE.Vector3, to: THREE.Vector3): number {
  let k = 1;
  const dx = to.x - from.x, dz = to.z - from.z;
  const long = dx * dx + dz * dz;
  if (long < 0.01) return 1;
  for (const s of solids) {
    if (!s.h) continue;
    // First crossing of the circle (a little wider than the walls) by the line of sight.
    const ox = from.x - s.x, oz = from.z - s.z;
    const r = s.r + 0.25;
    const b = ox * dx + oz * dz;
    const c = ox * ox + oz * oz - r * r;
    const q = b * b - long * c;
    if (c <= 0 || q < 0) continue;
    const hit = (-b - Math.sqrt(q)) / long;
    if (hit > 0 && hit < k && from.y + (to.y - from.y) * hit < s.h) k = hit;
  }
  return Math.max(k, 0.3);
}

/** The crown of the great tree in the middle: centre height, half width, half height. */
const CROWN = { y: 5.8, r: 4.9, h: 2.4 };

/** How far back the camera can stand before the leaves of the great tree cover the spirit. */
export function clearCrown(from: THREE.Vector3, to: THREE.Vector3, margin = 0): number {
  const r = CROWN.r + margin, h = CROWN.h + margin;
  const d = [(to.x - from.x) / r, (to.y - from.y) / h, (to.z - from.z) / r];
  const o = [from.x / r, (from.y - CROWN.y) / h, from.z / r];
  const dot = (p: number[], q: number[]) => p[0]! * q[0]! + p[1]! * q[1]! + p[2]! * q[2]!;
  const a = dot(d, d), b = dot(o, d), c = dot(o, o) - 1;
  const q = b * b - a * c;
  if (c <= 0 || q < 0 || a < 1e-6) return 1;
  const hit = (-b - Math.sqrt(q)) / a;
  return hit > 0 && hit < 1 ? Math.max(hit * 0.94, 0.25) : 1;
}

/** Two fighters by the great tree: the view comes down until it sees them all (and what it looks at) under the leaves, and only then nearer. */
export function underCrown(from: THREE.Vector3, to: THREE.Vector3, ...who: { x: number; y: number; z: number }[]) {
  const low = from.y + 0.4, high = to.y;
  const open = () => who.reduce((k, p) => Math.min(k, clearCrown(head.set(p.x, p.y + 1.2, p.z), to, 0.9)), clearCrown(from, to, 0.9));
  for (let k = 16; k >= 0; k--) {
    to.y = low + ((high - low) * k) / 16;
    if (open() === 1) return;
  }
  to.lerpVectors(from, to, open());
}
const head = new THREE.Vector3();

export function turn(a: number, b: number, k: number) {
  return a + THREE.MathUtils.euclideanModulo(b - a + Math.PI, Math.PI * 2) * k - Math.PI * k;
}
