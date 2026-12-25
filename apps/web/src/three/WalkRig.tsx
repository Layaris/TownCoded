import { useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Html } from './Html';
import * as THREE from 'three';
import { RULES, isMountKind, strollGear, type WorldSnapshot } from '@towncoded/shared';
import { ISLAND_R, SHORE_ISLET, islandReach, isletLocal, plotPlacement, plotToWorld } from './layout';
import { ladder, play, skySound } from '../sfx';
import { useReducedMotion } from './useReducedMotion';
import {
  SLICE, VIEW, advance, bedOf, clearCrown, clearView, doorsOf, landUnder, shove, solidsOf, startSlide, thingsOf, turn, underCrown,
  type Body, type Door, type Run, type Solid, type Steering,
} from './walkGround';
import { gardenParts, petParts } from './models';
import { Vox } from './Vox';
import { Kon, type KonHandle } from './Kon';
import { SoftGraphic } from './GraphicAppear';
import { HOVER, dropWalker, listen, putWalker, walkers } from './walkers';
import { saySlam, setStones } from './duelMotion';
import { acts, clock, gesture, jolt, legs, myFight, onFight, press, pump, reeling, sayWord, seats, shake } from './fights';
import { myPace } from './skills';
import { canToss, myGame, onPlay, rise, tossed } from './playground';
import { fallsOf, fly } from './flight';
import { followClimb, live as aloft, moveSky, skyOf, stopClimb, tellClimb, type ClimbEvent } from './sky';
import { thrown } from './SkyCourse';
import { flakes } from './Prints';
import { aimPiece, comeBack, course, followCourse, useCourses, type CourseEvent } from './courses';
import { kept, leaveCompany, load } from './company';
import { leafAside } from './leafAtlas';
import { lines } from './shore';
import { carrierOf, onTogether } from './together';
import { reached, reaching } from '../reach';
import { setPace } from '../sound';

export interface WalkSetup {
  handle: string;
  steering: MutableRefObject<Steering>;
  /** The fox shows the way. */
  tour: boolean;
  /** Changes when a run starts or stops, so the gates are drawn again. */
  round: number;
  onDoor: (door: Door | null) => void;
  onGate: (next: number) => void;
  onLap: (ms: number, trace: number[]) => void;
}

const STEP = SLICE;
/** Height the view looks at: near the ground it moves less than the jump, up in the sky it keeps up. */
const lookAt = (y: number) => (y < 1.3 ? Math.max(y, -3) * 0.7 : y - 0.39);
const wish = { x: 0, z: 0 };
const eye = new THREE.Vector3();
/** How much higher the view looks with a mount under the spirit. */
const IN_SADDLE = 0.85;
/** In the run in the saddle every mount runs alike. */
const SADDLE = { speed: RULES.stroll.ridePace, jump: 1, air: 0, glide: 0 };
const everywhere = () => true;
const aim = new THREE.Vector3();
const aimed = new THREE.Vector3();

/** How who builds a course flies: it stays where it is left. */
const CRANE = { high: RULES.courses.high, rise: 4.4, hover: true };
const EVEN = strollGear({});

/** Third-person walk: moves the human's spirit, follows it with the camera, and keeps the lantern run. */
/** Where to look from at who fishes: across the water, where the face shows, or the first side with nothing in the way. */
function openSide(screens: Solid[], b: { x: number; z: number }, at: { x: number; z: number }, back: number, hand: number) {
  aim.set(THREE.MathUtils.lerp(b.x, at.x, 0.42), 0.9, THREE.MathUtils.lerp(b.z, at.z, 0.42));
  let [best, by] = [-1, 0];
  for (const a of [2.2, -2.2, 1.6, -1.6, 0.95, -0.95, 0.45, -0.45, 0]) {
    const yaw = back + a * hand;
    eye.set(aim.x + Math.sin(yaw) * 6.6, 2.7, aim.z + Math.cos(yaw) * 6.6);
    const free = Math.min(clearView(screens, aim, eye), clearCrown(aim, eye));
    if (free > best + 0.12) [best, by] = [free, a * hand];
  }
  return by;
}

const seaIslet = (out: number): Solid => ({ x: SHORE_ISLET.x * out, z: SHORE_ISLET.z * out, r: SHORE_ISLET.r, h: SHORE_ISLET.y + 2.2 });

export function WalkRig({ world, walk }: { world: WorldSnapshot; walk: WalkSetup }) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const { handle, steering } = walk;
  const calm = useReducedMotion();
  const solids = useMemo(() => solidsOf(world), [world]);
  /** Decorations, benches, lamp posts: solid for the walks only. */
  const things = useMemo(() => thingsOf(world), [world]);
  // The islets float over the grass and off the shore: no wall to walk into, but the camera must not end inside their rock.
  const screens = useMemo(() => [...solids, seaIslet(islandReach(world.island.rings ?? 0) / ISLAND_R), ...world.plots.flatMap((plot): Solid[] => {
    if (!plot.islet) return [];
    const [x, z] = isletLocal(plot.slot);
    const at = plotToWorld(plot.slot, x, z);
    return [{ x: at.x, z: at.z, r: 2.1, h: 5 }];
  })], [solids, world]);
  useEffect(() => setStones(solids), [solids]);
  const land = useMemo(() => landUnder(world), [world.island.id, world.island.rings]);
  const courses = useCourses();
  const doors = useMemo(() => [...doorsOf(world, handle), ...courses.map((c): Door => ({ id: `course:${c.handle}`, kind: 'course', handle: c.handle, x: c.start.x, z: c.start.z, r: 1.5 }))], [world, handle, courses]);
  const plot = world.plots.find((p) => p.slot === world.agents.find((a) => a.handle === handle)?.plot);
  const me = world.agents.find((a) => a.handle === handle);
  const slot = me?.plot;
  const [onFoot, riding] = useMemo(() => [strollGear(me ?? {}), strollGear(me ?? {}, true)], [me?.shoes, me?.charm, me?.gadget, me?.mount]);
  // The cloud flies over the void too, not too far from the shore.
  const sky = useMemo(() => {
    const reach = islandReach(world.island.rings ?? 0) + RULES.stroll.cloudReach;
    return (x: number, z: number) => Math.hypot(x, z) < reach;
  }, [world.island.rings]);
  const steed = isMountKind(me?.mount) ? me.mount : null;
  const skill = steed ? RULES.mounts.skill[steed]! : null;
  const flying = useMemo(() => (skill?.high ? { land, falls: fallsOf(world), reach: islandReach(world.island.rings ?? 0) + skill.reach! } : null), [skill, land, world.island.rings]);
  /** Who builds a course flies, over the void too. */
  const crane = useMemo(() => ({ land: everywhere, falls: [], reach: islandReach(world.island.rings ?? 0) + RULES.courses.over }), [world.island.rings]);
  const home = useMemo(() => (slot != null ? plotToWorld(slot, 0, 4) : arrival(handle, land, things)), [slot, handle]);
  const body = useRef<Body | null>(null);
  /** Everything solid, with the rock where the sky course starts. */
  const standing = useRef<{ from: Solid[]; rock: Solid; all: Solid[] } | null>(null);
  const door = useRef<string | null>(null);
  /** How far the view has come down with a crouched spirit (or up, on the cloud). */
  const low = useRef(0);
  /** From 0 to 1: how much the view is that of who fishes, and where the float is. */
  const fishing = useRef(0);
  const spot = useRef(new THREE.Vector3());
  const sideways = useRef({ cast: 0, by: 0, lift: 0 });
  const framed = useRef<Steering['lead']>(null);
  /** On a mount that flies. */
  const aloftOn = useRef(false);
  /** The other one in a duel, as the camera follows it. */
  const foe = useRef<THREE.Vector3 | null>(null);
  const stage = useRef('');
  /** Where an ability is running our spirit to. */
  /** When a slide was last asked for. */
  const early = useRef(-1e9);
  const led = useRef<{ fx: number; fz: number; x: number; z: number; at: number; ms: number } | null>(null);
  /** How much of the way to the camera is free, as the view shows it. */
  const free = useRef(1);
  const callbacks = useRef(walk);
  callbacks.current = walk;

  useEffect(() => {
    const before = { position: camera.position.clone(), quaternion: camera.quaternion.clone(), zoom: camera.zoom };
    const b: Body = { x: home.x, y: 0, z: home.z, yaw: Math.atan2(-home.x, -home.z), speed: 0, vx: 0, vy: 0, vz: 0, grounded: true, local: true, seen: 0 };
    body.current = b;
    steering.current.yaw = b.yaw + Math.PI;
    putWalker(handle, b);
    return () => {
      dropWalker(handle);
      setPace('still', true);
      leaveCompany();
      camera.position.copy(before.position);
      camera.quaternion.copy(before.quaternion);
      leafAside.value = 0;
      camera.zoom = before.zoom;
      camera.updateProjectionMatrix();
    };
    // Only when walking starts or ends: a snapshot must not carry the spirit back home.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camera, handle]);

  useEffect(() => onFight(({ me: side, duel, who, e, pit }) => {
    const b = body.current;
    // Down in the pagoda another body takes the blows (PitRig).
    if (!b || side == null || pit) return;
    const mine = 'who' in e && e.who === side;
    if (e.k === 'warp' && mine) Object.assign(b, { x: e.x, z: e.z, y: 0, vx: 0, vz: 0, vy: 0, grounded: true, on: null, wind: null });
    if (e.k === 'leap' && mine) {
      // An ability takes the spirit there: at once, or running through.
      led.current = e.ms ? { fx: b.x, fz: b.z, x: e.x, z: e.z, at: performance.now(), ms: e.ms } : null;
      if (!e.ms) Object.assign(b, { x: e.x, z: e.z });
      Object.assign(b, { y: 0, vx: 0, vz: 0, vy: 0, grounded: true, slide: 0, on: null, wind: null, hurt: 0 });
      if (foe.current && !e.ms) b.yaw = Math.atan2(foe.current.x - b.x, foe.current.z - b.z);
    }
    if (e.k === 'hit' && mine && (e.push[0] || e.push[1])) {
      shove(b, e.push, e.stun / 1000);
      // Thrown backwards, still facing the other one.
      b.yaw = Math.atan2(-e.push[0], -e.push[1]);
    }
    // Every blow has its weight: whoever gives it stops against the other one, a guard sends it back, a perfect one much more.
    if (e.k === 'hit' && e.by === side && !e.shot && e.how !== 'dodge' && e.blow !== 'special') {
      const at = seats.get(who[e.who]!.handle);
      if (at) {
        const far = Math.hypot(b.x - at.x, b.z - at.z) || 1;
        const kick = RECOIL[e.how][e.blow === 'fast' ? 0 : 1];
        const away: [number, number, number] = [((b.x - at.x) / far) * kick, ((b.z - at.z) / far) * kick, 0];
        if (e.how === 'parry') shove(b, away, 0.28);
        else if (b.grounded && far < 3) [b.vx, b.vz] = away;
      }
    }
    // The big shot pushes back whoever lets it go.
    if (e.k === 'move' && mine && (e.m === 'blast' || e.m === 'bolt')) {
      const kick = e.m === 'blast' ? 5.5 : 1.2;
      setTimeout(() => {
        if (b.hurt || b.slide || !b.grounded) return;
        b.vx -= Math.sin(b.yaw) * kick;
        b.vz -= Math.cos(b.yaw) * kick;
      }, RULES.fight[e.m].windup);
    }
    // A small step into the blow.
    if (e.k === 'move' && mine && (e.m === 'fast' || (e.m === 'strike' && e.n)) && b.grounded) {
      let far = foe.current ? Math.hypot(foe.current.x - b.x, foe.current.z - b.z) : 9;
      // On the hill there is no one opponent: the blow turns towards the nearest.
      if (!duel) {
        const near = nearest(b, who.filter((_, i) => i !== side).map((w) => w.handle));
        if (near) {
          far = near.far;
          b.yaw = Math.atan2(near.x - b.x, near.z - b.z);
        }
      }
      // From a little too far the quick blow runs up to the other one.
      // From near it is a step just as long as the space between the two: the fist arrives, and nobody bumps into anybody.
      const step = (far - 1.08) * 14;
      const dash = e.rush ? Math.min(30, (far - 1.1) * 15) : far > 1.12 ? Math.min(far < 3.4 ? step : 9, e.m === 'fast' ? 10 : 13) : 0;
      if (e.rush && foe.current) b.yaw = Math.atan2(foe.current.x - b.x, foe.current.z - b.z);
      b.vx += Math.sin(b.yaw) * dash;
      b.vz += Math.cos(b.yaw) * dash;
    }
  }), []);
  // Something thrown got here: a few steps back.
  useEffect(() => onPlay((n) => {
    const b = body.current;
    if (b && n.k === 'game' && n.e?.k === 'boom') {
      const me = n.play.g.who.findIndex((p) => p.handle === handle);
      const push = n.e.push.find(([i]) => i === me);
      // Off with the firework; the feet can steer again before the ground comes.
      if (push) shove(b, [push[1], push[2], push[3]], push[3] > 6 ? 0.9 : RULES.isle.bomb.stunMs / 1000);
      return;
    }
    if (!b || n.k !== 'splat' || n.m.who !== handle) return;
    shove(b, n.m.push, n.m.stun / 1000);
    b.yaw = Math.atan2(-n.m.push[0], -n.m.push[1]);
  }), [handle]);

  // Thrown by whoever carried us.
  useEffect(() => onTogether((m) => {
    if (body.current && m.type === 'carry' && m.how === 'throw' && m.who === handle && m.push) shove(body.current, m.push, 0.75);
  }), [handle]);

  // Before the characters (negative priority), so they and the camera move together.
  useFrame((_, dt) => {
    const b = body.current;
    const s = steering.current;
    if (!b) return;
    const live = myFight();
    const duel = live && live.f.phase !== 'wait' && live.f.phase !== 'over' ? live : null;
    if (duel) {
      const other = duel.f.who[duel.me ? 0 : 1].handle;
      const seat = seats.get(other);
      const heard = walkers.get(other);
      const key = `${duel.f.id}:${duel.f.round}`;
      if (duel.f.phase === 'ready' && stage.current !== key) {
        // Everyone at their place, face to face.
        stage.current = key;
        const [x, z] = duel.f.spots[duel.me!];
        const [ox, oz] = duel.f.spots[duel.me ? 0 : 1];
        s.warp = { x, z, yaw: Math.atan2(ox - x, oz - z) };
        s.run = null;
        foe.current = new THREE.Vector3(ox, 0, oz);
      }
      if (heard && seat && duel.f.phase !== 'ready') (foe.current ??= new THREE.Vector3()).lerp(eye.set(seat.x, seat.y, seat.z), 1 - Math.exp(-dt * 26));
      pump(b.grounded);
    } else if (foe.current) {
      foe.current = null;
      stage.current = '';
      b.slow = 1;
      // Thrown off with the last blow: the walk goes on from home.
      s.pitch = 0.42;
    }
    const foeAt = duel && foe.current;
    // The games of the island: everyone runs alike, and who has to count stands still.
    const game = duel ? null : myGame();
    const hill = game?.g.kind === 'hill';
    const counting = !!game && game.g.it === game.me && (game.g.phase === 'hide' || ((game.g.kind === 'tag' || game.g.kind === 'bomb') && game.g.phase === 'ready'));
    if (hill) pump();
    const friend = !duel && !game && !s.run && reaching();
    const there = friend ? walkers.get(friend) : null;
    if (there && Math.abs(there.y) < 1.5) {
      reached();
      const at = beside(there, 1.7, land, solids);
      if (at) s.warp = { ...at, yaw: Math.atan2(there.x - at.x, there.z - at.z) };
    }
    if (s.warp) {
      Object.assign(b, { x: s.warp.x, z: s.warp.z, yaw: s.warp.yaw, y: 0, vx: 0, vy: 0, vz: 0, grounded: true, slide: 0, on: null, wind: null });
      s.yaw = s.warp.yaw + Math.PI;
      s.warp = null;
    }
    const time = performance.now();
    const run = s.run;
    // Before the bell and after the last blow nobody moves.
    const still = s.held || (run && time < run.start) || (duel && duel.f.phase !== 'go') || counting;
    const act = acts.get(handle);
    const push = still ? 0 : Math.min(1, Math.hypot(s.x, s.y));
    const angle = Math.atan2(s.x, s.y);
    // Forward is away from the camera; in a duel it is towards the other one, and sideways goes around.
    const ahead = foeAt && foeAt.y > -0.4 ? Math.atan2(b.x - foeAt.x, b.z - foeAt.z) : s.yaw;
    wish.x = -Math.sin(ahead - angle) * push;
    wish.z = -Math.cos(ahead - angle) * push;
    // Mushrooms, winds and platforms are for the walks: in a run, in a duel and in the games they are not there.
    // Neither in the course of a player, that has its own.
    const played = run || duel || game ? null : course.play;
    const building = played?.mode === 'build', racing = played?.mode === 'run' ? played : null;
    aloft.away = !!(run || duel || game || played);
    if (aloft.away) stopClimb();
    const climbing = aloft.climb.phase === 'on';
    b.cloud = run ? !!run.ride && !!steed : s.cloud && !!me?.mount && !aloft.away && !climbing && !carrierOf(handle);
    const flies = building ? crane : b.cloud && !run ? flying : null;
    b.paws = b.cloud && !!steed && !flies;
    // Out of the saddle up there: nothing holds the spirit any more.
    if (aloftOn.current && !flies && b.y > 0.05) b.grounded = false;
    aloftOn.current = !!flies;
    const skies = aloft.sky ?? skyOf(world.island.id);
    if (standing.current?.from !== things || standing.current.rock !== skies.rock) standing.current = { from: things, rock: skies.rock, all: [...solids, ...things, skies.rock] };
    const stones = aloft.away ? solids : standing.current.all;
    b.slow = duel ? legs() * RULES.fight.pace * myPace() : hill ? legs() : (game?.g.kind === 'tag' || game?.g.kind === 'bomb') && game.g.it === game.me ? RULES.isle[game.g.kind].pace : b.cloud && steed ? 1 : load(handle);
    b.crouch = s.crouch && (!b.cloud || !!flies);
    b.lift = s.lift && !still;
    if (duel || game || run || played) s.sit = null;
    const held = kept(b, s, handle, push, dt);
    // Sitting or on somebody's shoulders: no platform and no wind holds it, and a climb is over.
    if (held) {
      b.on = b.wind = null;
      stopClimb();
    }
    const gear = b.cloud ? riding : onFoot;
    // In a fight a slide asked a moment too early, still thrown or waiting for the last one, starts as soon as it can.
    if (s.slide) early.current = performance.now();
    const reel = !!(duel || hill) && reeling();
    const slides = s.slide || (!!(duel || hill) && performance.now() - early.current < 260);
    if (slides && !reel && !still && !held && !run && !building && !(b.hurt && b.hurt > 0) && startSlide(b, wish, (b.paws && skill?.dashes) || 1)) {
      early.current = -1e9;
      if (duel || hill) press('dodge');
      s.onSlide?.();
      s.onMove?.('slide');
    }
    s.slide = false;
    if (s.toss && !still && !held && !run && !played && !(b.hurt && b.hurt > 0) && canToss()) {
      tossed();
      b.yaw = s.yaw + Math.PI;
      gesture(handle, 'fast', 0, 380);
      sayWord(`{"t":${Math.round(turn(0, b.yaw, 1) * 100)}}`);
      s.onToss?.();
    }
    s.toss = false;
    if (building) aimPiece(played!, b, s.yaw);
    if (s.back && racing) coursed(comeBack(racing, b), b);
    s.back = false;
    low.current += (building ? 0 : (b.cloud ? (steed ? -IN_SADDLE : -HOVER) : b.crouch || b.slide ? 0.28 : 0) - low.current) * Math.min(1, dt * 12);
    let left = held ? 0 : Math.min(dt, 0.25) * (duel ? clock.scale : 1);
    // Two fighters never walk through each other; only a slide gets past.
    const around = foeAt && !b.slide && Math.abs(foeAt.y - b.y) < 1 ? [...stones, { x: foeAt.x, z: foeAt.z, r: 0.5 }] : stones;
    const lead = duel ? led.current : (led.current = null);
    if (lead) {
      const k = Math.min(1, (time - lead.at) / lead.ms);
      Object.assign(b, { x: lead.fx + (lead.x - lead.fx) * k, z: lead.fz + (lead.z - lead.fz) * k, vx: 0, vz: 0 });
      if (k === 1) led.current = null;
      left = 0;
    }
    while (left > 0) {
      const slice = Math.min(left, STEP);
      left -= slice;
      if (!aloft.away) moveSky(skies, b, Date.now() - left * 1000);
      else if (played) moveSky(played.world.sky, racing ? b : null, Date.now() - left * 1000);
      // In a run and in a duel everyone is equal, and on the sky course too.
      const event = flies
        ? fly(b, wish, building ? CRANE : skill!, building ? { ...EVEN } : gear, { ...flies, solids: around }, slice)
        : advance(b, wish, s.jump && !still, around, b.paws ? iced(b, slice) : b.cloud ? sky : land, slice, run?.ride ? SADDLE : aloft.away || climbing ? undefined : gear, racing ? racing.world.sky : aloft.away || (b.cloud && !b.paws) ? undefined : skies);
      if (event) s.jump = false;
      if (event === 'spring') thrown(racing ? racing.world.sky : skies, b.x, b.y, b.z);
      else if (event === 'wind') skySound('wind');
      else if (event === 'roof') {
        skySound('roof');
        flakes('puff', 4, b.x, b.y, b.z, 0.3);
      }
      if (!aloft.away) climbed(followClimb(aloft.climb, skies, b, Date.now() - left * 1000), b);
      if (racing) coursed(followCourse(racing, b, performance.now() - left * 1000), b);
      if (event === 'jump') s.onMove?.('jump');
      // The aura burns only with the feet on the ground.
      if (event === 'jump' && duel) press('relax');
      if (event === 'lost' && duel) Object.assign(b, { y: -15.9, vy: 0 });
      else if (event === 'lost') {
        // Back from the clouds: on the last gate taken, or in front of home.
        const gate = run?.gates[run.next - 1] ?? (hill ? besideHill(game.g.hill!, land, solids) : null);
        Object.assign(b, { x: gate?.x ?? home.x, z: gate?.z ?? home.z, y: gate ? 0.6 : 5, vx: 0, vy: 0, vz: 0, grounded: false });
        play('escape');
      }
      if (run && time >= run.start) race(run, b, time);
    }
    s.jump = false;
    if (b.slam && (duel || hill)) {
      saySlam(handle, { x: b.x, y: b.y, z: b.z }, b.slam);
      jolt(Math.min(0.4, b.slam * 0.035));
    }
    b.slam = 0;
    setPace(run || duel || game || racing ? 'run' : b.wind || b.glide || b.y > 2.6 ? 'fly' : b.speed > 2 ? 'walk' : 'still');
    // Hands up: the eyes stay on the other one.
    if (foeAt && b.y > -0.3 && !(b.hurt && b.hurt > 0) && !b.slide && act && act.m !== 'win') b.yaw = turn(b.yaw, Math.atan2(foeAt.x - b.x, foeAt.z - b.z), Math.min(1, dt * 22));

    if (foeAt) {
      frameTwo(camera, screens, b, foeAt, s, dt, calm, duel!.f.phase);
      return;
    }
    // The view turns slowly behind a spirit that walks sideways, unless the human is looking around.
    if (b.wind && time - s.looked > 900) s.yaw = turn(s.yaw, b.yaw + Math.PI, Math.min(1, dt * 1.6));
    if (push > 0.1 && time - s.looked > 1400) s.yaw = turn(s.yaw, b.yaw + Math.PI, Math.min(1, dt * 1.5 * Math.abs(Math.sin(angle))));
    // Arrived where the fox leads: the view turns once towards the place, a little from the side so the spirit does not cover it.
    const place = s.lead && Math.hypot(s.lead.x - b.x, s.lead.z - b.z) < NEAR ? s.lead : null;
    if (!place) framed.current = null;
    else if (framed.current !== place && push < 0.1) {
      const back = Math.atan2(b.x - place.x, b.z - place.z);
      const want = back + (Math.sin(s.yaw - back) < 0 ? -0.8 : 0.8);
      const before = s.yaw;
      s.yaw = turn(s.yaw, want, 1 - Math.exp(-dt * 4));
      if (time - s.looked < 200 || Math.abs(s.yaw - before) < 0.002) framed.current = place;
    }
    // Fishing: from the side, close enough to see the spirit and the float together.
    const line = lines.get(handle);
    fishing.current += ((line ? 1 : 0) - fishing.current) * (calm ? 1 : 1 - Math.exp(-dt * 3.5));
    const seen = fishing.current > 0.01 ? fishing.current : 0;
    if (line) spot.current.set(line.at.x, 0, line.at.z);
    if (line && time - s.looked > 1200) {
      const back = Math.atan2(b.x - line.at.x, b.z - line.at.z);
      if (sideways.current.cast !== line.born) sideways.current = { ...sideways.current, cast: line.born, by: openSide(screens, b, line.at, back, Math.sin(s.yaw - back) < 0 ? -1 : 1) };
      s.yaw = turn(s.yaw, back + sideways.current.by, 1 - Math.exp(-dt * 2.6));
    }
    const distance = THREE.MathUtils.lerp(s.distance, Math.min(s.distance, camera.aspect < 0.8 ? 9.5 : 7), seen);
    const pitch = THREE.MathUtils.lerp(s.pitch, Math.min(s.pitch, 0.26), seen);
    const flat = Math.cos(pitch) * distance;
    aim.set(b.x, lookAt(b.y) + 1.25 - low.current + rise(b.x, b.z), b.z);
    // Down to the float, then up to the fish held over the head.
    const lift = camera.aspect < 0.8 ? (line?.state === 'up' ? -0.6 : -0.9) : line?.state === 'up' ? 0.75 : -0.35;
    sideways.current.lift += (lift - sideways.current.lift) * (calm ? 1 : 1 - Math.exp(-dt * 4));
    if (seen) aim.set(THREE.MathUtils.lerp(aim.x, spot.current.x, seen * 0.42), aim.y + sideways.current.lift * seen, THREE.MathUtils.lerp(aim.z, spot.current.z, seen * 0.42));
    eye.set(aim.x + Math.sin(s.yaw) * flat, aim.y + Math.sin(pitch) * distance, aim.z + Math.cos(s.yaw) * flat);
    const clear = clearView(screens, aim, eye);
    // In at once, so a wall never slips in between; out again gently.
    const open = Math.min(clear, clearCrown(aim, eye));
    free.current = calm || open < free.current ? open : free.current + (open - free.current) * (1 - Math.exp(-dt * 4.5));
    eye.lerpVectors(aim, eye, free.current);
    // With a wall right behind, look down from above instead of into the back of the head.
    eye.y += (1 - clear) * 3.4;
    const near = camera.position.distanceTo(eye) < VIEW.max;
    // Glide in from the panorama, then stay close.
    camera.position.lerp(eye, calm ? 1 : 1 - Math.exp(-dt * (near ? 14 : 4)));
    camera.lookAt(aim);
    listen(camera.quaternion);
    if (hill) tremble(camera);
    leafAside.value = camera.position.distanceTo(aim) - 0.9;
    const zoom = THREE.MathUtils.clamp(camera.aspect * 1.25, 0.72, 1);
    if (camera.zoom !== zoom) {
      camera.zoom = zoom;
      camera.updateProjectionMatrix();
    }

    let found: Door | null = null;
    let least = Infinity;
    if (!run && !game && !held && !played && b.grounded && !b.on)
      for (const d of doors) {
        const far = Math.hypot(d.x - b.x, d.z - b.z);
        if (far < d.r && far < least) [found, least] = [d, far];
      }
    if ((found?.id ?? null) !== door.current) {
      door.current = found?.id ?? null;
      callbacks.current.onDoor(found);
    }
    // A tap counts when it falls on the place itself, as it is seen now.
    const tap = steering.current.tap;
    if (tap) {
      steering.current.tap = null;
      const hit = (x: number, z: number) => {
        aimed.set(x, 0.5, z).project(camera);
        const tall = 0.24;
        return aimed.z < 1 && Math.hypot((aimed.x - tap.x) * camera.aspect, aimed.y - tap.y) < tall * 1.6;
      };
      const lead = steering.current.lead;
      if (lead && Math.hypot(lead.x - b.x, lead.z - b.z) < NEAR && hit(lead.x, lead.z)) steering.current.onTap?.('lead');
      else if (found && hit(found.x, found.z)) steering.current.onTap?.(found);
      else if (tap.mouse) steering.current.toss = true;
    }
  }, -1);

  /** The snow lion runs a little past the shore: the ground, for it, goes on until its ice melts. */
  function iced(b: Body, dt: number) {
    if (!skill?.ice || aloft.away) return land;
    b.ice = land(b.x, b.z) ? skill.ice : Math.max(0, (b.ice ?? 0) - dt);
    return b.ice > 0 ? everywhere : land;
  }

  function climbed(e: ClimbEvent, b: Body) {
    if (!e) return;
    if (e === 'start') skySound('start');
    else if (e === 'lantern') {
      skySound('lantern');
      flakes('twinkle', 12, b.x, b.y + 0.4, b.z, 0.7, 1.4);
    } else if (e === 'fall') {
      skySound('fall');
      flakes('puff', 6, b.x, b.y, b.z, 0.4);
    } else if (e === 'top') {
      skySound('bell');
      flakes('twinkle', 26, b.x, b.y + 0.6, b.z, 1.6, 2);
      flakes('petal', 22, b.x, b.y + 1.2, b.z, 1.8, 2);
    }
    tellClimb(e);
  }

  function coursed(e: CourseEvent, b: Body) {
    if (!e) return;
    if (e === 'ring') {
      skySound('ring', 1, 0, ladder((course.play?.run?.next ?? 1) - 1));
      flakes('twinkle', 14, b.x, b.y + 0.8, b.z, 0.9, 1.5);
    } else if (e === 'goal') {
      skySound('goal');
      flakes('twinkle', 30, b.x, b.y + 0.8, b.z, 1.3, 2.2);
      flakes('petal', 24, b.x, b.y + 1, b.z, 1.4, 2);
    } else {
      skySound('fall');
      flakes('puff', 6, b.x, b.y, b.z, 0.4);
    }
    if (e === 'late') Object.assign(b, { x: course.play!.world.pieces[0]!.x, z: course.play!.world.pieces[0]!.z, y: 0.4, vx: 0, vz: 0, vy: 0 });
  }

  function race(run: Run, b: Body, time: number) {
    const gate = run.gates[run.next];
    if (!gate) return;
    const elapsed = time - run.start;
    while (run.trace.length / 2 <= elapsed / RULES.stroll.sampleMs) run.trace.push(Math.round(b.x * 10), Math.round(b.z * 10));
    if (Math.hypot(gate.x - b.x, gate.z - b.z) > RULES.stroll.gateReach || (gate.high ? b.y < 0.45 : b.y > 1.4)) return;
    run.next++;
    callbacks.current.onGate(run.next);
    if (run.next < run.gates.length) play('mission', { rate: ladder(run.next - 1) });
    else {
      play('levelup');
      callbacks.current.onLap(Math.round(elapsed), run.trace);
    }
  }

  return (
    <>
      {/* An empty bed is not drawn on the island: on foot its owner must see where to plant. */}
      {plot && !plot.garden && (
        <group position={bedOf(plot.slot)} rotation={[0, plotPlacement(plot.slot).ry, 0]}>
          <Vox model="garden:0" parts={() => gardenParts(0)} />
        </group>
      )}
      {walk.round > 0 && steering.current.run && <Gates key={walk.round} run={steering.current.run} />}
      {walk.tour && <GuideFox steering={steering} player={body} solids={solids} land={land} />}
    </>
  );
}

function nearest(from: { x: number; z: number }, handles: string[]) {
  let best: { x: number; z: number; far: number } | null = null;
  for (const h of handles) {
    const s = seats.get(h);
    const far = s ? Math.hypot(s.x - from.x, s.z - from.z) : 9;
    if (s && far < (best?.far ?? 3.6)) best = { x: s.x, z: s.z, far };
  }
  return best;
}
/** Pushed off the island in king of the hill: back in the game a few steps from the hill, not at home. */
const besideHill = (hill: { x: number; z: number }, land: (x: number, z: number) => boolean, solids: Solid[]) => beside(hill, 5.4, land, solids);
/** Whoever has no home here arrives around the square, each at a place of their own. */
function arrival(handle: string, land: (x: number, z: number) => boolean, solids: Solid[]) {
  const from = [...handle].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 997, 7);
  for (let i = 0; i < 48; i++) {
    const a = from + i * 0.7, far = 7.6 + (i % 3) * 0.5;
    const x = Math.sin(a) * far, z = Math.cos(a) * far;
    if (land(x, z) && solids.every((s) => Math.hypot(s.x - x, s.z - z) > s.r + 0.7)) return new THREE.Vector3(x, 0, z);
  }
  return new THREE.Vector3(3, 0, 3);
}
function beside(at: { x: number; z: number }, far: number, land: (x: number, z: number) => boolean, solids: Solid[]) {
  const inward = Math.atan2(-at.x, -at.z);
  for (let i = 0; i < 24; i++) {
    const a = inward + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.26;
    const x = at.x + Math.sin(a) * far, z = at.z + Math.cos(a) * far;
    if (land(x, z) && solids.every((s) => Math.hypot(s.x - x, s.z - z) > s.r + 0.5)) return { x, z };
  }
  return null;
}

/** Tiles a second whoever strikes is sent back, for a quick blow and for a heavier one. */
const RECOIL = { hit: [0.8, 1.6], block: [3.6, 5.4], parry: [6.5, 6.5] } as const;
const mid = new THREE.Vector3();
/** The view of a duel: over which shoulder it looks, how far it is and how free the line is, each changing softly. */
const shot = { side: 1, far: 8, clear: 1, at: 0 };

/** Both fighters in the picture: from behind the player's shoulder, further back as they part. */
function frameTwo(camera: THREE.PerspectiveCamera, solids: Solid[], b: { x: number; y: number; z: number }, foe: THREE.Vector3, s: Steering, dt: number, calm: boolean, phase: string) {
  const apart = Math.hypot(foe.x - b.x, foe.z - b.z);
  // Whoever falls is followed down for a while.
  const drop = Math.max(-7, Math.min(b.y, foe.y, 0));
  const now = performance.now(), fresh = now - shot.at > 500;
  shot.at = now;
  if (apart > 0.6 && b.y > -2 && foe.y > -2) {
    const back = Math.atan2(b.x - foe.x, b.z - foe.z), off = THREE.MathUtils.clamp(1.25 - apart * 0.17, 0.42, 1.05);
    // When the two change places the view passes over the other shoulder, if that is the shorter way round.
    const round = (side: number) => Math.abs(Math.atan2(Math.sin(back + off * side - s.yaw), Math.cos(back + off * side - s.yaw)));
    if (fresh) shot.side = 1;
    else if (round(-shot.side) + 0.7 < round(shot.side)) shot.side *= -1;
    s.yaw = turn(s.yaw, back + off * shot.side, 1 - Math.exp(-dt * (phase === 'ready' ? 7 : 3.4)));
  }
  const portrait = THREE.MathUtils.clamp(1.25 / camera.aspect, 1, 1.75);
  const wide = THREE.MathUtils.clamp(5.4 + apart * 0.62, 6, 15) * portrait;
  // Quick to step back when they part, slow to come near again: it does not pump in and out at every blow.
  shot.far = fresh || calm ? wide : shot.far + (wide - shot.far) * (1 - Math.exp(-dt * (wide > shot.far ? 8 : 1.8)));
  const far = shot.far;
  const pitch = 0.36 + Math.min(0.2, apart * 0.012);
  // Between the two, a little nearer to the player the further they are: never out of the picture.
  const between = 0.46 - Math.min(0.2, apart * 0.016);
  mid.set(THREE.MathUtils.lerp(b.x, foe.x, between), 1.05 + drop * 0.75, THREE.MathUtils.lerp(b.z, foe.z, between));
  // The other one went over the edge: seen from beside the island, brink and void in the same picture.
  const over = foe.y < -0.4 && b.y > -1;
  if (over) mid.set(foe.x, Math.max(-10, foe.y * 1.1), foe.z);
  // Quicker while somebody flies away: both stay in the picture.
  const quick = aim.distanceTo(mid) > 0.9 ? 1.7 : 1;
  const settle = calm ? 1 : 1 - Math.exp(-dt * 10 * quick);
  aim.lerp(mid, aim.distanceTo(mid) > 12 ? 1 : settle);
  eye.set(aim.x + Math.sin(s.yaw) * Math.cos(pitch) * far, aim.y + Math.sin(pitch) * far, aim.z + Math.cos(s.yaw) * Math.cos(pitch) * far);
  if (over) {
    const out = Math.max(0.1, Math.hypot(foe.x, foe.z));
    const [ox, oz] = [foe.x / out, foe.z / out];
    // On the side where the camera already is.
    const hand = Math.sign(oz * (camera.position.x - foe.x) - ox * (camera.position.z - foe.z)) || 1;
    eye.set(foe.x + (oz * hand * 9 + ox * 3) * portrait, 2.4 + foe.y * 0.25, foe.z + (-ox * hand * 9 + oz * 3) * portrait);
  } else {
    const seen = clearView(solids, aim, eye);
    // A trunk that passes in front does not make the view jump.
    shot.clear = fresh || calm ? seen : shot.clear + (seen - shot.clear) * (1 - Math.exp(-dt * (seen < shot.clear ? 9 : 3)));
    const clear = shot.clear;
    // A roof in between: over it, not up against the two.
    eye.lerpVectors(aim, eye, Math.max(clear, 0.62));
    eye.y += (1 - clear) * 5.5;
    underCrown(aim, eye, b, foe);
  }
  camera.position.lerp(eye, calm ? 1 : 1 - Math.exp(-dt * (over ? 5 : 11 * quick)));
  camera.lookAt(aim);
  listen(camera.quaternion);
  tremble(camera);
  // Leaves between the eyes and the nearer of the two step aside.
  leafAside.value = Math.min(Math.hypot(camera.position.x - b.x, camera.position.y - b.y - 1, camera.position.z - b.z), camera.position.distanceTo(foe)) - 0.9;
  // A heavy blow pulls the view in for an instant.
  const zoom = 1 + Math.round(shake.power * 90) / 1000;
  if (camera.zoom !== zoom) {
    camera.zoom = zoom;
    camera.updateProjectionMatrix();
  }
}

function tremble(camera: THREE.Camera) {
  if (!shake.power) return;
  const t = performance.now() / 1000;
  camera.position.x += Math.sin(t * 71) * shake.power * 0.45;
  camera.position.y += Math.sin(t * 93 + 1) * shake.power * 0.45;
  // The view goes a little with the blow, then comes back.
  camera.position.x += shake.x * 0.55;
  camera.position.z += shake.z * 0.55;
  camera.rotation.z += Math.sin(t * 63 + 2) * shake.power * 0.05;
}

/** Someone else's duel, seen from the side: the camera circles slowly around the two. */
export function WatchRig({ world, handles }: { world: WorldSnapshot; handles: [string, string] }) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const solids = useMemo(() => solidsOf(world), [world]);
  const calm = useReducedMotion();
  const spin = useRef(0);
  useEffect(() => {
    const before = { position: camera.position.clone(), quaternion: camera.quaternion.clone(), zoom: camera.zoom };
    aim.set(0, 1, 0);
    return () => {
      camera.position.copy(before.position);
      camera.quaternion.copy(before.quaternion);
      leafAside.value = 0;
      camera.zoom = before.zoom;
      camera.updateProjectionMatrix();
    };
  }, [camera]);
  useFrame((_, dt) => {
    const [a, b] = handles.map((h) => seats.get(h));
    if (!a || !b) return;
    const apart = Math.hypot(a.x - b.x, a.z - b.z);
    mid.set((a.x + b.x) / 2, 1 + Math.max(-6, Math.min(a.y, b.y, 0)) * 0.7, (a.z + b.z) / 2);
    aim.lerp(mid, 1 - Math.exp(-dt * 9));
    // Side on, on the half of the circle nearer to where the camera already is.
    let side = Math.atan2(a.x - b.x, a.z - b.z) + Math.PI / 2;
    if (Math.cos(side - spin.current) < 0) side += Math.PI;
    spin.current = turn(spin.current, side, 1 - Math.exp(-dt * 1.2));
    const far = THREE.MathUtils.clamp(6.4 + apart * 0.78, 7.4, 17) * THREE.MathUtils.clamp(1.25 / camera.aspect, 1, 1.8);
    eye.set(aim.x + Math.sin(spin.current) * far * 0.93, aim.y + far * 0.4, aim.z + Math.cos(spin.current) * far * 0.93);
    const clear = clearView(solids, aim, eye);
    eye.lerpVectors(aim, eye, clear);
    eye.y += (1 - clear) * 6;
    underCrown(aim, eye, a, b);
    camera.position.lerp(eye, calm ? 1 : 1 - Math.exp(-dt * 7));
    camera.lookAt(aim);
    leafAside.value = camera.position.distanceTo(aim) - apart / 2 - 0.9;
    tremble(camera);
    if (camera.zoom !== 1) {
      camera.zoom = 1;
      camera.updateProjectionMatrix();
    }
  }, -1);
  return null;
}

const ringGeometry = new THREE.TorusGeometry(0.95, 0.075, 8, 40);
const beamGeometry = new THREE.CylinderGeometry(0.3, 0.55, 14, 12, 1, true).translate(0, 7, 0);
const lampGeometry = new THREE.SphereGeometry(0.2, 12, 10);
const glow = (color: string, opacity: number) =>
  new THREE.MeshBasicMaterial({ color, opacity, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, forceSinglePass: true });

/** The next gate shines, the one after shows the way. Pale lamps replay the best runs of the day. */
function Gates({ run }: { run: Run }) {
  const now = useRef<THREE.Group>(null);
  const then = useRef<THREE.Group>(null);
  const beam = useRef<THREE.Mesh>(null);
  const lamps = useRef<(THREE.Group | null)[]>([]);
  const [materials] = useState(() => ({ low: glow('#ffc65c', 0.95), high: glow('#ff7fa8', 0.95), beam: glow('#ffdf9a', 0.2), pale: glow('#ffe8bd', 0.3), lamp: glow('#a9ecff', 0.75) }));
  useEffect(() => () => Object.values(materials).forEach((m) => m.dispose()), [materials]);
  useFrame(({ camera, clock }) => {
    const place = (g: THREE.Group | null, i: number) => {
      const gate = run.gates[i];
      if (!g) return;
      g.visible = !!gate;
      if (!gate) return;
      g.position.set(gate.x, gate.high ? 1.9 : 1.05, gate.z);
      g.rotation.y = Math.atan2(camera.position.x - gate.x, camera.position.z - gate.z);
    };
    place(now.current, run.next);
    place(then.current, run.next + 1);
    if (now.current) {
      now.current.scale.setScalar(1 + Math.sin(clock.elapsedTime * 5) * 0.05);
      (now.current.children[0] as THREE.Mesh).material = run.gates[run.next]?.high ? materials.high : materials.low;
    }
    if (beam.current) beam.current.position.y = run.gates[run.next]?.high ? -1.9 : -1.05;
    const at = (performance.now() - run.start) / RULES.stroll.sampleMs;
    run.ghosts.forEach((ghost, n) => {
      const lamp = lamps.current[n];
      if (!lamp) return;
      const last = ghost.trace.length / 2 - 1;
      const i = THREE.MathUtils.clamp(Math.floor(at), 0, last);
      const j = Math.min(i + 1, last);
      const k = at < 0 ? 0 : Math.min(1, at - i);
      const x = (axis: 0 | 1) => THREE.MathUtils.lerp(ghost.trace[i * 2 + axis]!, ghost.trace[j * 2 + axis]!, k) / 10;
      lamp.position.set(x(0), 0.95 + Math.sin(clock.elapsedTime * 4 + n) * 0.08, x(1));
    });
  });
  return (
    <group name="Lantern run">
      <group ref={now}>
        <mesh geometry={ringGeometry} material={materials.low} />
        <mesh ref={beam} geometry={beamGeometry} material={materials.beam} />
      </group>
      <group ref={then}>
        <mesh geometry={ringGeometry} material={materials.pale} />
      </group>
      {run.ghosts.map((ghost, n) => (
        <group key={ghost.handle} ref={(g) => void (lamps.current[n] = g)}>
          <mesh geometry={lampGeometry} material={materials.lamp} />
          <Html position={[0, 0.45, 0]} center style={{ pointerEvents: 'none' }}>
            <span className="walk-ghost">{ghost.name}</span>
          </Html>
        </group>
      ))}
    </group>
  );
}

/** Tiles between the fox and the spirit before it stops to wait. */
const LEASH = 6.5;
const NEAR = 2.6;

/** Kon the fox, with its lantern: it runs ahead to the next place of the tour and waits for the spirit. */
function GuideFox({ steering, player, solids, land }: { steering: MutableRefObject<Steering>; player: MutableRefObject<Body | null>; solids: Solid[]; land: (x: number, z: number) => boolean }) {
  const group = useRef<THREE.Group>(null);
  const fox = useRef<KonHandle>(null);
  const beam = useRef<THREE.Mesh>(null);
  const body = useRef<Body | null>(null);
  const stuck = useRef(0);
  const near = useRef<boolean | null>(null);
  const calm = useReducedMotion();
  const [materials] = useState(() => ({ beam: glow('#ffdf9a', 0.26) }));
  useEffect(() => () => Object.values(materials).forEach((m) => m.dispose()), [materials]);
  useFrame(({ camera }, dt) => {
    const p = player.current;
    const g = group.current;
    if (!p || !g) return;
    const f = (body.current ??= { x: p.x + Math.cos(p.yaw) * 1.4, z: p.z - Math.sin(p.yaw) * 1.4, y: 0, yaw: p.yaw, speed: 0, vx: 0, vy: 0, vz: 0, grounded: true, local: true, seen: 0 });
    const to = steering.current.lead;
    const gap = Math.hypot(p.x - f.x, p.z - f.z);
    // With nowhere to go it stays by the spirit. Ahead of it, it stands and looks back: it comes back only when left alone.
    const goal = to && gap < LEASH ? to.wait ?? to : gap > (to ? LEASH + 3 : 2.2) ? p : null;
    const push = { x: 0, z: 0 };
    if (goal) {
      const dx = goal.x - f.x, dz = goal.z - f.z;
      const d = Math.hypot(dx, dz);
      // It waits a little beside the place, so the spirit can stand there.
      if (d > (goal === p ? 2.2 : to?.wait ? 0.3 : 0.9)) {
        push.x = dx / d;
        push.z = dz / d;
        // Around whatever stands in the way, on the shorter side.
        for (const s of solids) {
          const sx = s.x - f.x, sz = s.z - f.z;
          const ahead = sx * push.x + sz * push.z;
          const aside = sx * push.z - sz * push.x;
          const wide = s.r + 0.75;
          if (ahead < 0 || ahead > Math.min(d, wide + 1.6) || Math.abs(aside) > wide) continue;
          const side = aside > 0 ? -1 : 1;
          push.x += push.z * side * 1.5;
          push.z -= push.x * side * 1.5;
          const long = Math.hypot(push.x, push.z);
          push.x /= long;
          push.z /= long;
          break;
        }
      }
    }
    const going = push.x !== 0 || push.z !== 0;
    stuck.current = going && f.speed < 1 ? stuck.current + dt : 0;
    let left = Math.min(dt, 0.25);
    while (left > 0) {
      const slice = Math.min(left, STEP);
      left -= slice;
      // Caught between two things for a second: it slips through.
      advance(f, push, false, stuck.current > 1 ? [] : solids, land, slice, { speed: gap < 2.5 ? 1.35 : 1.1, jump: 1, air: 0, glide: 0 });
    }
    // Left far behind, or off the edge: it comes back next to the spirit.
    if (gap > 16 || f.y < -2) Object.assign(f, { x: p.x + 1.2, z: p.z + 1.2, y: Math.max(0, p.y), vx: 0, vy: 0, vz: 0, grounded: true });
    if (!going) f.yaw = turn(f.yaw, Math.atan2(p.x - f.x, p.z - f.z), Math.min(1, dt * 6));
    g.position.set(f.x, f.y, f.z);
    g.rotation.y = f.yaw;
    fox.current?.step(Math.min(dt, 0.1), f.speed, f.yaw, f.y, camera.position, calm);
    const there = !!to && Math.hypot(p.x - to.x, p.z - to.z) < NEAR;
    if (beam.current) {
      beam.current.visible = !!to && !there;
      if (to) beam.current.position.set(to.x, 0, to.z);
    }
    if (there !== near.current) {
      near.current = there;
      steering.current.onLead?.(there);
    }
  });
  // A new place: say again whether the spirit is there.
  const lead = steering.current.lead;
  useEffect(() => {
    near.current = null;
  }, [lead]);
  return (
    <>
      <mesh ref={beam} geometry={beamGeometry} material={materials.beam} visible={false} />
      <group ref={group} name="Kon">
        <SoftGraphic fallback={<Vox model="pet:kitsune" parts={() => petParts('kitsune')} scale={1.35} />}>
          <Kon handle={fox} />
        </SoftGraphic>
        <Html position={[0, 1.8, 0]} center style={{ pointerEvents: 'none' }}>
          <span className="walk-kon">Kon</span>
        </Html>
      </group>
    </>
  );
}
