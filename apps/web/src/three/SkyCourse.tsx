import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { RULES, windPoint, type Step, type StepKind, type Wind } from '@towncoded/shared';
import { skySound } from '../sfx';
import { beam, flatRing, paint, pillarMaterial, useOwn } from './fightShapes';
import { isleMaterial } from './isleShapes';
import { mapMarks } from './mapMarks';
import { flakes } from './Prints';
import { clearSteps, live, moveSky, onClimb, skyOf, sunk, underfoot, type SkyWorld } from './sky';
import { type Sculpted } from './sculpted';
import { BELL, CAP, cloudStep, lanternStep, mushroom, plankStep, startRock, stoneStep, summit, summitBell, type Cover } from './skyShapes';
import { ownShadow } from './shadowInk';
import { glowTexture } from './voxel';
import { walkers } from './walkers';

const pose = new THREE.Object3D();
const none = () => null;
const tint = new THREE.Color();

/** Up to here a thing that stands many times is drawn whole, beyond it as its coarse copy: in tiles from the camera. */
const WHOLE = 13, WHOLE_LITE = 6;

/**
 * The same model many times: one draw call for those near the camera and one for the others, which `FarDetail` leaves
 * out. `place` moves its first argument where the i-th stands now.
 */
export function Crowd({ model, count, lite, place, hidden, shadow, tone }: { model: Sculpted; count: number; lite: boolean; place: (o: THREE.Object3D, i: number, now: number) => void; hidden?: () => boolean; shadow?: boolean; tone?: (i: number) => THREE.Color }) {
  const near = useRef<THREE.InstancedMesh>(null), far = useRef<THREE.InstancedMesh>(null);
  const whole = useRef<boolean[]>([]);
  const lay = (camera: THREE.Vector3 | null) => {
    const a = near.current, b = far.current;
    if (!a || !b) return;
    a.visible = b.visible = !hidden?.();
    if (!a.visible) return;
    const now = Date.now(), reach = lite ? WHOLE_LITE : WHOLE;
    let n = 0, m = 0;
    for (let i = 0; i < count; i++) {
      place(pose, i, now);
      pose.updateMatrix();
      // A little slack, so one at the border does not flicker between the two.
      const close = camera ? camera.distanceTo(pose.position) < reach + (whole.current[i] ? 0.6 : 0) : !!whole.current[i];
      whole.current[i] = close;
      const mesh = close ? a : b, k = close ? n++ : m++;
      mesh.setMatrixAt(k, pose.matrix);
      if (tone) mesh.setColorAt(k, tone(i));
    }
    for (const [mesh, k] of [[a, n], [b, m]] as const) {
      mesh.count = k;
      mesh.visible = k > 0;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  };
  useLayoutEffect(() => {
    if (near.current) ownShadow(near.current);
    if (far.current) ownShadow(far.current);
  }, [count]);
  useLayoutEffect(() => lay(null));
  useFrame(({ camera }) => lay(camera.position));
  if (!count) return null;
  return (
    <>
      <instancedMesh key={`near-${count}`} ref={near} args={[model.near, isleMaterial(tone ? 'tinted' : 'many'), count]} castShadow={shadow} receiveShadow frustumCulled={false} raycast={none} dispose={null} />
      <instancedMesh key={`far-${count}`} ref={far} args={[model.far, isleMaterial(tone ? 'tinted' : 'many'), count]} castShadow={shadow} receiveShadow frustumCulled={false} raycast={none} dispose={null} />
    </>
  );
}

/** Mushrooms and winds of the island, and the sky course while somebody walks. */
export function SkyCourse({ island, walking, cover, night, lite }: { island: number; walking: boolean; cover: Cover; night: number; lite: boolean }) {
  // The week can change while the page is open; the course follows at the next walk.
  const [round, setRound] = useState(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const sky = useMemo(() => skyOf(island), [island, walking, round]);
  const [open, setOpen] = useState(false);
  const seen = useRef(0);
  useEffect(() => onClimb((e) => {
    if (e === 'quit') setRound((n) => n + 1);
  }), []);
  useEffect(() => {
    live.sky = sky;
    return () => {
      if (live.sky === sky) live.sky = null;
    };
  }, [sky]);
  useEffect(() => () => void mapMarks.delete('sky'), []);
  useFrame(() => {
    if (!walking) moveSky(sky, null, Date.now());
    // The platforms hang there only for who walks here, or under someone seen standing on them.
    const now = performance.now();
    if (now - seen.current < 300) return;
    seen.current = now;
    let up = walking && !live.away;
    if (!walking) for (const w of walkers.values()) if (w.y > 1.5) up = true;
    if (up !== open) setOpen(up);
    const rock = sky.course[0]!;
    if (walking && !live.away && live.climb.phase === 'idle') mapMarks.set('sky', { x: rock.x, z: rock.z, icon: '🔔' });
    else mapMarks.delete('sky');
  });
  return (
    <group name="Sky of the island">
      <Mushrooms sky={sky} course={open} cover={cover} lite={lite} />
      {(walking || open) && <Winds winds={sky.winds} night={night} lite={lite} />}
      {open && <Course sky={sky} cover={cover} night={night} lite={lite} />}
      {walking && <Below />}
    </group>
  );
}

/** Rises for a moment, then settles: 0 at rest. */
const wobble = (since: number) => (since > 900 || since < 0 ? 0 : Math.exp(-since / 190) * Math.cos(since / 42));

function Mushrooms({ sky, course, cover, lite }: { sky: SkyWorld; course: boolean; cover: Cover; lite: boolean }) {
  const all = useMemo(() => sky.floors.filter((f) => f.spring && (f.low || course)), [sky, course]);
  return (
    <Crowd model={mushroom(cover)} count={all.length} lite={lite} shadow place={(o, i) => {
      const f = all[i]!, now = performance.now();
      const k = wobble(now - (sky.bounced[f.id] ?? -9999)) * 0.5;
      const breath = 1 + Math.sin(now / 900 + f.id * 2) * 0.012;
      const tall = f.low ? f.y / (f.r * CAP) : 1.35;
      o.position.set(f.x, f.y - f.r * CAP * tall, f.z);
      o.rotation.set(0, Math.atan2(f.x, f.z), 0);
      const room = Math.max(0.001, sky.clear[f.id]!);
      o.scale.set(f.r * (1 + k * 0.45), f.r * tall * (1 - k) * breath, f.r * (1 + k * 0.45)).multiplyScalar(room);
    }} />
  );
}

const flowMaterial = () =>
  new THREE.ShaderMaterial({
    uniforms: { t: { value: 0 }, a: { value: 1 } },
    vertexShader: /* glsl */ `attribute float lane; varying vec2 vUv; varying float vLane; varying float vFar; void main() { vUv = uv; vLane = lane; vec4 p = modelViewMatrix * vec4(position, 1.0); vFar = -p.z; gl_Position = projectionMatrix * p; }`,
    fragmentShader: /* glsl */ `
      uniform float t; uniform float a; varying vec2 vUv; varying float vLane; varying float vFar;
      void main() {
        // Long streaks running along the way, thin at both ends.
        float run = fract(vUv.x * mix(5.0, 1.0, step(19.0, vLane)) - t * mix(0.55, 0.9, step(19.0, vLane)) + vLane * 0.37);
        float streak = pow(smoothstep(0.0, 0.72, run), 1.6) * (1.0 - smoothstep(0.80, 1.0, run));
        float side = 1.0 - abs(vUv.y * 2.0 - 1.0);
        float ends = smoothstep(0.0, 0.04, vUv.x) * (1.0 - smoothstep(0.94, 1.0, vUv.x));
        // It never stands like a wall between the camera and who walks.
        float k = streak * pow(side, 1.7) * (0.7 + 0.3 * sin(vUv.x * 61.0 + vLane * 2.1)) * ends * a * mix(0.10, 0.62, smoothstep(4.0, 14.0, vFar));
        gl_FragColor = vec4(mix(vec3(0.62, 0.93, 1.0), vec3(1.0), streak * side), k);
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
  });

/** Ribbons along the way of each wind, and a whirl that marks where it starts. */
function ribbons(winds: Wind[], lite: boolean): THREE.BufferGeometry {
  const at: number[] = [], uv: number[] = [], lane: number[] = [], index: number[] = [];
  const strip = (n: number, id: number, point: (k: number) => [THREE.Vector3, THREE.Vector3]) => {
    const from = at.length / 3;
    for (let i = 0; i <= n; i++) {
      const [p, wide] = point(i / n);
      at.push(p.x - wide.x, p.y - wide.y, p.z - wide.z, p.x + wide.x, p.y + wide.y, p.z + wide.z);
      uv.push(i / n, 0, i / n, 1);
      lane.push(id, id);
      if (i) index.push(from + i * 2 - 2, from + i * 2 - 1, from + i * 2, from + i * 2 - 1, from + i * 2 + 1, from + i * 2);
    }
  };
  const up = new THREE.Vector3(0, 1, 0), on = new THREE.Vector3(), side = new THREE.Vector3();
  winds.forEach((w, n) => {
    const lanes = lite ? 3 : 5;
    for (let l = 0; l < lanes; l++)
      strip(lite ? 60 : 110, l + n, (k) => {
        const p = windPoint(w, k), q = windPoint(w, Math.min(1, k + 0.01)), o = windPoint(w, Math.max(0, k - 0.01));
        on.set(q.x - o.x, q.y - o.y, q.z - o.z).normalize();
        side.crossVectors(on, up).normalize();
        const t = (l / lanes) * 6.283 + k * 9, r = 0.62 + 0.18 * Math.sin(k * 14 + l * 2);
        const lift = new THREE.Vector3().crossVectors(side, on);
        const out = side.clone().multiplyScalar(Math.cos(t)).addScaledVector(lift, Math.sin(t));
        const wide = side.clone().multiplyScalar(-Math.sin(t)).addScaledVector(lift, Math.cos(t)).multiplyScalar(0.085 + 0.03 * (l % 2));
        return [new THREE.Vector3(p.x, p.y + 0.5, p.z).addScaledVector(out, r), wide];
      });
    const mouth = windPoint(w, 0);
    // A small whirlwind, narrow at the bottom, and a ring that turns on the grass.
    for (let l = 0; l < 5; l++)
      strip(56, 20 + l, (k) => {
        const t = k * 9 + l * 1.257, r = RULES.sky.wind.r * (0.3 + 0.75 * k ** 0.8);
        return [new THREE.Vector3(mouth.x + Math.sin(t) * r, 0.05 + k * 2.3, mouth.z + Math.cos(t) * r), new THREE.Vector3(0, 0.07 + 0.11 * k, 0)];
      });
    for (let l = 0; l < 3; l++)
      strip(40, 30 + l, (k) => {
        const t = k * 4.4 + l * 2.09, r = RULES.sky.wind.r * (1.12 - 0.2 * k);
        return [new THREE.Vector3(mouth.x + Math.sin(t) * r, 0.05, mouth.z + Math.cos(t) * r), new THREE.Vector3(Math.sin(t) * 0.09, 0, Math.cos(t) * 0.09)];
      });
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('lane', new THREE.Float32BufferAttribute(lane, 1));
  g.setIndex(index);
  return g;
}

function Winds({ winds, night, lite }: { winds: Wind[]; night: number; lite: boolean }) {
  const shape = useMemo(() => ribbons(winds, lite), [winds, lite]);
  useEffect(() => () => shape.dispose(), [shape]);
  const m = useOwn(() => ({ flow: flowMaterial() }));
  const mesh = useRef<THREE.Mesh>(null);
  const beat = useRef(0);
  useFrame((_, dt) => {
    m.flow.uniforms.t!.value += dt;
    m.flow.uniforms.a!.value = 0.86 - night * 0.36;
    if (mesh.current) mesh.current.visible = !live.away;
    // Now and then a petal goes up with it.
    beat.current += dt;
    if (live.away || beat.current < (lite ? 0.7 : 0.28)) return;
    beat.current = 0;
    const w = winds[Math.floor(Math.random() * winds.length)];
    if (!w) return;
    const at = windPoint(w, Math.random() < 0.5 ? 0 : Math.random() * 0.2);
    flakes(Math.random() < 0.6 ? 'petal' : 'leaf', 1, at.x, at.y + 0.2, at.z, 0.9, 2.2);
  });
  return <mesh ref={mesh} geometry={shape} material={m.flow} renderOrder={4} frustumCulled={false} raycast={none} />;
}

/** The steps of one kind, each where the rules want it. */
export function Steps({ sky, ids, model, lite, move }: { sky: SkyWorld; ids: number[]; model: Sculpted; lite: boolean; move?: (o: THREE.Object3D, i: number, now: number) => void }) {
  return (
    <Crowd model={model} count={ids.length} lite={lite} tone={(n) => tint.setHSL((ids[n]! * 0.13) % 1, 0.12, 0.96)} place={(o, n, now) => {
      const id = ids[n]!, f = sky.floors[id]!;
      o.position.set(f.x, f.y, f.z);
      o.rotation.set(0, id * 2.4, 0);
      o.scale.setScalar(f.r * Math.max(0.001, sky.clear[id]!));
      move?.(o, id, now);
    }} />
  );
}

const yawTo = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.atan2(b.x - a.x, b.z - a.z);

function Course({ sky, cover, night, lite }: { sky: SkyWorld; cover: Cover; night: number; lite: boolean }) {
  const { course } = sky;
  const of = (test: (s: Step, i: number) => boolean) => course.flatMap((s, i) => (test(s, i) ? [i] : []));
  const ids = useMemo(() => {
    const kind = (...k: StepKind[]) => of((s, i) => i > 0 && !s.lantern && k.includes(s.kind));
    return { stone: kind('stone', 'small'), swing: kind('swing'), crumble: kind('crumble'), lantern: of((s) => !!s.lantern) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [course]);
  const first = course[0]!, top = course.at(-1)!;
  const bell = useRef<THREE.Mesh>(null);
  const rung = useRef(-9999);
  const lamps = useRef<THREE.InstancedMesh>(null);
  const sign = useRef<THREE.Group>(null);
  const m = useOwn(() => ({ lamp: paint('#ffffff', 0.62, glowTexture()), ring: paint('#ffdf9a', 0.75), beam: pillarMaterial('#ffc65c', '#fff3cf') }));
  useEffect(() => onClimb((e) => {
    if (e === 'top') rung.current = performance.now();
  }), []);
  useFrame(({ camera }, dt) => {
    const now = performance.now();
    let me: { x: number; y: number; z: number } | null = null;
    for (const w of walkers.values()) if (w.local) me = w;
    clearSteps(sky, camera.position, me, dt);
    if (bell.current) {
      const s = now - rung.current;
      bell.current.rotation.z = s < 7000 ? Math.sin(s / 190) * 0.42 * Math.exp(-s / 2200) : Math.sin(now / 1700) * 0.02;
    }
    const { climb } = live;
    const on = climb.phase === 'on';
    const lit = climb.phase === 'idle' ? 0 : climb.back;
    // A flame in every lantern: gold once reached, pale before.
    const lamp = lamps.current;
    if (lamp) {
      ids.lantern.forEach((id, n) => {
        const f = sky.floors[id]!, yaw = Math.atan2(f.x, f.z), reached = lit >= id;
        pose.position.set(f.x + Math.sin(yaw) * 0.74 * f.r, f.y + 0.56 * f.r, f.z + Math.cos(yaw) * 0.74 * f.r);
        pose.quaternion.copy(camera.quaternion);
        pose.scale.setScalar(sky.clear[id]! * (reached ? 1.75 : 0.95) * (1 + Math.sin(now / 130 + id) * 0.04) * (0.7 + night * 0.4));
        pose.updateMatrix();
        lamp.setMatrixAt(n, pose.matrix);
        lamp.setColorAt(n, tint.set(reached ? '#ffb347' : '#9cc4e8'));
      });
      lamp.instanceMatrix.needsUpdate = true;
      if (lamp.instanceColor) lamp.instanceColor.needsUpdate = true;
    }
    // Where to go: a light over the next lantern, or over the start while nobody climbs.
    const goal = on ? course.findIndex((s, i) => i > climb.back && (s.lantern || s.kind === 'top')) : climb.phase === 'idle' ? 0 : -1;
    const g = sign.current;
    if (g) {
      g.visible = goal >= 0;
      if (goal >= 0) {
        const f = sky.floors[goal]!;
        g.position.set(f.x, f.y + 0.06, f.z);
        const k = (now / 1600) % 1;
        g.children[0]!.scale.setScalar(f.r * (0.4 + k * 0.75));
        m.ring.opacity = 0.75 * (1 - k);
        m.beam.uniforms.t!.value = now / 1000;
        m.beam.uniforms.a!.value = 0.42;
      }
    }
  });
  return (
    <group name="Sky course">
      <mesh geometry={startRock(cover).near} material={isleMaterial()} position={[first.x, first.y, first.z]} rotation-y={yawTo(course[1]!, first)} castShadow receiveShadow raycast={none} dispose={null} />
      <Steps sky={sky} ids={ids.stone} model={stoneStep(cover)} lite={lite} />
      <Steps sky={sky} ids={ids.lantern} model={lanternStep(cover)} lite={lite} move={(o, i) => void o.rotation.set(0, Math.atan2(course[i]!.x, course[i]!.z), 0)} />
      <Steps sky={sky} ids={ids.swing} model={cloudStep()} lite={lite} move={(o, i, now) => {
        o.rotation.y = i * 2.4 + Math.sin(now / 2300 + i) * 0.1;
        o.position.y += Math.sin(now / 700 + i) * 0.02;
      }} />
      <Steps sky={sky} ids={ids.crumble} model={plankStep()} lite={lite} move={(o, i, now) => {
        const since = now - (sky.touched[i] ?? -99999);
        const { holdMs } = RULES.sky.crumble;
        o.rotation.y = Math.atan2(course[i]!.x, course[i]!.z);
        if (since < holdMs) {
          // It trembles harder and harder.
          const k = (since / holdMs) ** 2;
          o.rotation.z = Math.sin(since / 17) * 0.05 * k;
          o.rotation.x = Math.sin(since / 13) * 0.04 * k;
        } else if (since < holdMs + RULES.sky.crumble.backMs) {
          const { down } = sunk(since);
          o.rotation.z = down * 0.12;
          o.rotation.x = down * 0.2;
          o.scale.multiplyScalar(down > 2.4 ? Math.max(0.001, (3 - down) / 0.6) : 1);
        }
      }} />
      <group position={[top.x, top.y, top.z]} rotation-y={yawTo(top, course.at(-2)!)}>
        <mesh geometry={summit(cover).near} material={isleMaterial()} receiveShadow raycast={none} dispose={null} />
        <mesh ref={bell} geometry={summitBell().near} material={isleMaterial()} position={[0, BELL.y, BELL.z]} raycast={none} dispose={null} />
      </group>
      <instancedMesh ref={lamps} args={[undefined, undefined, ids.lantern.length]} geometry={quad} material={m.lamp} frustumCulled={false} renderOrder={5} raycast={none} dispose={null} />
      <group ref={sign}>
        <mesh geometry={flatRing} material={m.ring} renderOrder={4} raycast={none} dispose={null} />
        <mesh geometry={beam} scale={[0.62, 3.4, 0.62]} material={m.beam} renderOrder={4} raycast={none} dispose={null} />
      </group>
    </group>
  );
}
const quad = new THREE.PlaneGeometry(1, 1);

/** A round shadow right under who is in the air, on the platform or on the grass: it tells where the feet will land. */
function Below() {
  const mesh = useRef<THREE.Mesh>(null);
  const m = useOwn(() => ({ dark: paint('#1d2433', 0.34, glowTexture()) }));
  useFrame(() => {
    const o = mesh.current;
    if (!o) return;
    let b: { x: number; y: number; z: number } | null = null;
    for (const w of walkers.values()) if (w.local) b = w;
    const under = b ? underfoot(b.x, b.y, b.z) : 0;
    const high = b ? b.y - under : 0;
    o.visible = !!b && high > 0.15;
    if (!b || !o.visible) return;
    o.position.set(b.x, under + 0.04, b.z);
    o.scale.setScalar(0.95 + Math.min(1.2, high * 0.12));
    m.dark.opacity = 0.5 * Math.max(0.35, 1 - high * 0.06);
  });
  return <mesh ref={mesh} geometry={lying} material={m.dark} renderOrder={3} raycast={none} dispose={null} />;
}
const lying = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);

export const thrown = (sky: SkyWorld, x: number, y: number, z: number, near = 1) => {
  const f = sky.floors.reduce<{ id: number; far: number } | null>((best, s) => {
    const far = Math.hypot(s.x - x, s.z - z) + Math.abs(s.y - y);
    return s.spring && far < (best?.far ?? 3) ? { id: s.id, far } : best;
  }, null);
  if (f) sky.bounced[f.id] = performance.now();
  skySound('boing', near);
  flakes('puff', 5, x, y + 0.05, z, 0.3);
  flakes('twinkle', 5, x, y + 0.15, z, 0.3, 1.3);
};
