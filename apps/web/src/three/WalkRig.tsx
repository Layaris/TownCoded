import { useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { RULES, strollGear, type WorldSnapshot } from '@towncoded/shared';
import { islandReach, plotToWorld } from './layout';
import { play } from '../sfx';
import { useReducedMotion } from './useReducedMotion';
import { VIEW, advance, clearView, doorsOf, landUnder, solidsOf, startSlide, turn, type Body, type Door, type Run, type Solid, type Steering } from './walkGround';
import { petParts } from './models';
import { Vox } from './Vox';
import { HOVER, dropWalker, putWalker } from './walkers';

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

const STEP = 1 / 90;
const wish = { x: 0, z: 0 };
const eye = new THREE.Vector3();
const aim = new THREE.Vector3();

/** Third-person walk: moves the human's spirit, follows it with the camera, and keeps the lantern run. */
export function WalkRig({ world, walk }: { world: WorldSnapshot; walk: WalkSetup }) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const { handle, steering } = walk;
  const calm = useReducedMotion();
  const solids = useMemo(() => solidsOf(world), [world]);
  const land = useMemo(() => landUnder(world), [world.island.id, world.island.rings]);
  const doors = useMemo(() => doorsOf(world), [world]);
  const me = world.agents.find((a) => a.handle === handle);
  const slot = me?.plot;
  const [onFoot, riding] = useMemo(() => [strollGear(me ?? {}), strollGear(me ?? {}, true)], [me?.shoes, me?.charm, me?.gadget, me?.mount]);
  // The cloud flies over the void too, not too far from the shore.
  const sky = useMemo(() => {
    const reach = islandReach(world.island.rings ?? 0) + RULES.stroll.cloudReach;
    return (x: number, z: number) => Math.hypot(x, z) < reach;
  }, [world.island.rings]);
  const home = useMemo(() => (slot != null ? plotToWorld(slot, 0, 4) : new THREE.Vector3(3, 0, 3)), [slot]);
  const body = useRef<Body | null>(null);
  const door = useRef<string | null>(null);
  /** How far the view has come down with a crouched spirit (or up, on the cloud). */
  const low = useRef(0);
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
      camera.position.copy(before.position);
      camera.quaternion.copy(before.quaternion);
      camera.zoom = before.zoom;
      camera.updateProjectionMatrix();
    };
    // Only when walking starts or ends: a snapshot must not carry the spirit back home.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camera, handle]);

  // Before the characters (negative priority), so they and the camera move together.
  useFrame((_, dt) => {
    const b = body.current;
    const s = steering.current;
    if (!b) return;
    if (s.warp) {
      Object.assign(b, { x: s.warp.x, z: s.warp.z, yaw: s.warp.yaw, y: 0, vx: 0, vy: 0, vz: 0, grounded: true, slide: 0 });
      s.yaw = s.warp.yaw + Math.PI;
      s.warp = null;
    }
    const time = performance.now();
    const run = s.run;
    const still = s.held || (run && time < run.start);
    const push = still ? 0 : Math.min(1, Math.hypot(s.x, s.y));
    const angle = Math.atan2(s.x, s.y);
    // Forward is away from the camera.
    wish.x = -Math.sin(s.yaw - angle) * push;
    wish.z = -Math.cos(s.yaw - angle) * push;
    b.cloud = s.cloud && !!me?.mount && !run;
    b.crouch = s.crouch && !b.cloud;
    b.lift = s.lift && !still;
    const gear = b.cloud ? riding : onFoot;
    if (s.slide && !still && !run && startSlide(b, wish)) {
      s.onSlide?.();
      s.onMove?.('slide');
    }
    s.slide = false;
    low.current += ((b.cloud ? -HOVER : b.crouch || b.slide ? 0.28 : 0) - low.current) * Math.min(1, dt * 12);
    let left = Math.min(dt, 0.25);
    while (left > 0) {
      const slice = Math.min(left, STEP);
      left -= slice;
      const event = advance(b, wish, s.jump && !still, solids, b.cloud ? sky : land, slice, run ? undefined : gear);
      if (event) s.jump = false;
      if (event === 'jump') s.onMove?.('jump');
      if (event === 'lost') {
        // Back from the clouds: on the last gate taken, or in front of home.
        const gate = run?.gates[run.next - 1];
        Object.assign(b, { x: gate?.x ?? home.x, z: gate?.z ?? home.z, y: gate ? 0.6 : 5, vx: 0, vy: 0, vz: 0, grounded: false });
        play('escape');
      }
      if (run && time >= run.start) race(run, b, time);
    }
    s.jump = false;

    // The view turns slowly behind a spirit that walks sideways, unless the human is looking around.
    if (push > 0.1 && time - s.looked > 1400) s.yaw = turn(s.yaw, b.yaw + Math.PI, Math.min(1, dt * 1.5 * Math.abs(Math.sin(angle))));
    const flat = Math.cos(s.pitch) * s.distance;
    aim.set(b.x, Math.max(b.y, -3) * 0.7 + 1.25 - low.current, b.z);
    eye.set(b.x + Math.sin(s.yaw) * flat, aim.y + Math.sin(s.pitch) * s.distance, b.z + Math.cos(s.yaw) * flat);
    const clear = clearView(solids, aim, eye);
    eye.lerpVectors(aim, eye, clear);
    // With a wall right behind, look down from above instead of into the back of the head.
    eye.y += (1 - clear) * 3.4;
    const near = camera.position.distanceTo(eye) < VIEW.max;
    // Glide in from the panorama, then stay close.
    camera.position.lerp(eye, calm ? 1 : 1 - Math.exp(-dt * (near ? 14 : 4)));
    camera.lookAt(aim);
    const zoom = THREE.MathUtils.clamp(camera.aspect * 1.25, 0.72, 1);
    if (camera.zoom !== zoom) {
      camera.zoom = zoom;
      camera.updateProjectionMatrix();
    }

    let found: Door | null = null;
    let least = Infinity;
    if (!run && b.grounded)
      for (const d of doors) {
        const far = Math.hypot(d.x - b.x, d.z - b.z);
        if (far < d.r && far < least) [found, least] = [d, far];
      }
    if ((found?.id ?? null) !== door.current) {
      door.current = found?.id ?? null;
      callbacks.current.onDoor(found);
    }
  }, -1);

  function race(run: Run, b: Body, time: number) {
    const gate = run.gates[run.next];
    if (!gate) return;
    const elapsed = time - run.start;
    while (run.trace.length / 2 <= elapsed / RULES.stroll.sampleMs) run.trace.push(Math.round(b.x * 10), Math.round(b.z * 10));
    if (Math.hypot(gate.x - b.x, gate.z - b.z) > RULES.stroll.gateReach || (gate.high ? b.y < 0.45 : b.y > 1.4)) return;
    run.next++;
    callbacks.current.onGate(run.next);
    if (run.next < run.gates.length) play('mission');
    else {
      play('levelup');
      callbacks.current.onLap(Math.round(elapsed), run.trace);
    }
  }

  return (
    <>
      {walk.round > 0 && steering.current.run && <Gates key={walk.round} run={steering.current.run} />}
      {walk.tour && <GuideFox steering={steering} player={body} solids={solids} land={land} />}
    </>
  );
}

const ringGeometry = new THREE.TorusGeometry(0.95, 0.075, 8, 40);
const beamGeometry = new THREE.CylinderGeometry(0.3, 0.55, 14, 12, 1, true).translate(0, 7, 0);
const lampGeometry = new THREE.SphereGeometry(0.2, 12, 10);
const glow = (color: string, opacity: number) =>
  new THREE.MeshBasicMaterial({ color, opacity, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });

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

const flameGeometry = new THREE.SphereGeometry(0.09, 10, 8);
const caseGeometry = new THREE.CylinderGeometry(0.12, 0.12, 0.2, 8, 1, true);
const poleGeometry = new THREE.CylinderGeometry(0.018, 0.018, 0.62, 6);
/** Tiles between the fox and the spirit before it stops to wait. */
const LEASH = 6.5;
const NEAR = 2.6;

/** Kon the fox, with its lantern: it runs ahead to the next place of the tour and waits for the spirit. */
function GuideFox({ steering, player, solids, land }: { steering: MutableRefObject<Steering>; player: MutableRefObject<Body | null>; solids: Solid[]; land: (x: number, z: number) => boolean }) {
  const group = useRef<THREE.Group>(null);
  const beam = useRef<THREE.Mesh>(null);
  const body = useRef<Body | null>(null);
  const moving = useRef(false);
  const stuck = useRef(0);
  const near = useRef<boolean | null>(null);
  const calm = useReducedMotion();
  const [materials] = useState(() => ({ beam: glow('#ffdf9a', 0.26), flame: new THREE.MeshBasicMaterial({ color: '#ffd98a', toneMapped: false }), paper: glow('#ff9d5c', 0.55), wood: new THREE.MeshBasicMaterial({ color: '#5b3a2a' }) }));
  useEffect(() => () => Object.values(materials).forEach((m) => m.dispose()), [materials]);
  useFrame(({ clock }, dt) => {
    const p = player.current;
    const g = group.current;
    if (!p || !g) return;
    const f = (body.current ??= { x: p.x + Math.cos(p.yaw) * 1.4, z: p.z - Math.sin(p.yaw) * 1.4, y: 0, yaw: p.yaw, speed: 0, vx: 0, vy: 0, vz: 0, grounded: true, local: true, seen: 0 });
    const to = steering.current.lead;
    const gap = Math.hypot(p.x - f.x, p.z - f.z);
    // With nowhere to go it stays by the spirit.
    const goal = to && gap < LEASH ? to : gap > 2.2 ? p : null;
    const push = { x: 0, z: 0 };
    if (goal) {
      const dx = goal.x - f.x, dz = goal.z - f.z;
      const d = Math.hypot(dx, dz);
      // It waits a little beside the place, so the spirit can stand there.
      if (d > (goal === to ? 0.9 : 2.2)) {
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
    moving.current = f.speed > 0.6;
    g.position.set(f.x, f.y + (moving.current && !calm ? Math.abs(Math.sin(clock.elapsedTime * 11)) * 0.12 : 0), f.z);
    g.rotation.y = f.yaw;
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
        <Vox model="pet:kitsune" parts={() => petParts('kitsune')} moving={moving} scale={1.35} />
        <group position={[0.36, 0, 0.3]} rotation={[0.35, 0, 0]}>
          <mesh geometry={poleGeometry} material={materials.wood} position={[0, 0.62, 0]} />
          <mesh geometry={caseGeometry} material={materials.paper} position={[0, 0.98, 0]} />
          <mesh geometry={flameGeometry} material={materials.flame} position={[0, 0.98, 0]} />
        </group>
        <Html position={[0, 1.45, 0]} center style={{ pointerEvents: 'none' }}>
          <span className="walk-kon">Kon</span>
        </Html>
      </group>
    </>
  );
}
