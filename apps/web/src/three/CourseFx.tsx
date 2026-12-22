import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { RULES, type PieceKind } from '@towncoded/shared';
import { fit, Steps } from './SkyCourse';
import { WIDE, useCourse, useCourses, type CoursePlay } from './courses';
import { beam, flatRing, paint, pillarMaterial, thinRing, useOwn } from './fightShapes';
import { flagModel, holdModel, isleMaterial } from './isleShapes';
import { mapMarks } from './mapMarks';
import { live, sunk } from './sky';
import { CAP, cloudStep, mushroom, plankStep, stoneStep } from './skyShapes';
import { glowTexture } from './voxel';

const none = () => null;
const pose = new THREE.Object3D();
const tint = new THREE.Color();
const hoop = new THREE.TorusGeometry(1.12, 0.085, 10, 44);
const lampGeometry = new THREE.SphereGeometry(0.22, 14, 10);
const NEXT = '#ffc65c', THEN = '#ffe3ad', LATER = '#7fb6e8', GOAL = '#ff7fa8', TAKEN = '#7be0a8';

/** Starts of the courses on the grass, and everything of the one being built or run. */
export function CourseFx({ snowy, lite }: { snowy: boolean; lite: boolean }) {
  const play = useCourse();
  return (
    <group name="Courses of the players">
      <Flags hidden={!!play} />
      {play && <Pieces play={play} snowy={snowy} lite={lite} />}
    </group>
  );
}

/** One draw call for all the starts of the island. */
function Flags({ hidden }: { hidden: boolean }) {
  const list = useCourses();
  const mesh = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    list.forEach((c, i) => {
      pose.position.set(c.start.x, 0, c.start.z);
      pose.rotation.set(0, Math.atan2(c.start.x, c.start.z) + Math.PI, 0);
      pose.scale.setScalar(1);
      pose.updateMatrix();
      mesh.current?.setMatrixAt(i, pose.matrix);
      if (!hidden) mapMarks.set(`course:${c.handle}`, { x: c.start.x, z: c.start.z, icon: '🚩' });
    });
    if (mesh.current) mesh.current.instanceMatrix.needsUpdate = true;
    return () => list.forEach((c) => mapMarks.delete(`course:${c.handle}`));
  }, [list, hidden]);
  useFrame(() => {
    // In a duel, in a run and in the games the grass is free.
    if (mesh.current) mesh.current.visible = !live.away;
  });
  return list.length && !hidden ? <instancedMesh key={list.length} ref={mesh} args={[flagModel(), isleMaterial(), list.length]} castShadow receiveShadow frustumCulled={false} raycast={none} dispose={null} /> : null;
}

function Pieces({ play, snowy, lite }: { play: CoursePlay; snowy: boolean; lite: boolean }) {
  const { world } = play;
  const { sky, pieces, rings, holds } = world;
  const start = pieces[0];
  const building = play.mode === 'build';
  const ids = useMemo(() => {
    const of = (kind: string) => sky.course.flatMap((s, i) => (s.kind === kind ? [i] : []));
    return { stone: of('stone'), swing: of('swing'), crumble: of('crumble'), spring: of('spring') };
  }, [sky]);
  const hoops = useRef<THREE.InstancedMesh>(null);
  const lamps = useRef<THREE.InstancedMesh>(null);
  const sign = useRef<THREE.Group>(null);
  const taken = useRef<number[]>([]);
  const m = useOwn(() => ({ hoop: paint('#ffffff', 0.96), beam: pillarMaterial('#ffc65c', '#fff3cf'), pad: paint('#ffdf9a', 0.8) }));
  /** Each ring looks along the way, from the one before to the one after. */
  const yaws = useMemo(() => rings.map((r, i) => {
    const a = rings[i - 1] ?? start ?? r, b = rings[i + 1] ?? r;
    return Math.atan2(b.x - a.x, b.z - a.z);
  }), [rings, start]);
  const line = useMemo(() => new THREE.BufferGeometry().setFromPoints([...(start ? [new THREE.Vector3(start.x, 0.6, start.z)] : []), ...rings.map((r) => new THREE.Vector3(r.x, r.y, r.z))]), [rings, start]);
  const dashes = useMemo(() => {
    const l = new THREE.Line(line, new THREE.LineDashedMaterial({ color: '#ffe9b8', dashSize: 0.28, gapSize: 0.24, transparent: true, opacity: 0.6, depthWrite: false }));
    l.computeLineDistances();
    l.raycast = none;
    l.frustumCulled = false;
    return l;
  }, [line]);
  useEffect(() => () => {
    line.dispose();
    (dashes.material as THREE.Material).dispose();
  }, [line, dashes]);
  useFrame(() => {
    const now = performance.now();
    const { run } = play;
    if (!run.next) taken.current = [];
    const mesh = hoops.current;
    if (mesh) {
      rings.forEach((r, i) => {
        const goal = i === rings.length - 1, next = !building && i === run.next;
        const passed = !building && i < run.next;
        if (passed) taken.current[i] ??= now;
        const since = passed ? (now - taken.current[i]!) / 420 : 0;
        pose.position.set(r.x, r.y, r.z);
        pose.rotation.set(0, yaws[i]!, 0);
        // Taken: it opens wide and is gone.
        const size = passed ? (since < 1 ? 1 + since * 0.9 : 0.001) : next ? 1 + Math.sin(now / 160) * 0.05 : building ? 1 : 0.86;
        pose.scale.set(size, size, passed ? Math.max(0.001, 1 - since) : 1);
        pose.updateMatrix();
        mesh.setMatrixAt(i, pose.matrix);
        mesh.setColorAt(i, tint.set(passed ? TAKEN : goal ? GOAL : next || building ? NEXT : i === run.next + 1 ? THEN : LATER));
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    holds.forEach((h, i) => {
      pose.position.set(h.x, h.y, h.z);
      pose.rotation.set(Math.sin(now / 900 + i) * 0.05, i, Math.sin(now / 700 + i * 2) * 0.06);
      pose.scale.setScalar(1);
      pose.updateMatrix();
      lamps.current?.setMatrixAt(i, pose.matrix);
    });
    if (lamps.current) lamps.current.instanceMatrix.needsUpdate = true;
    const g = sign.current, goal = building ? null : rings[run.next];
    if (g) {
      g.visible = !!goal && run.phase !== 'done';
      if (goal) g.position.set(goal.x, goal.y - 1.7, goal.z);
      m.beam.uniforms.t!.value = now / 1000;
      m.beam.uniforms.a!.value = 0.34;
    }
  });
  return (
    <group name={building ? 'Course being built' : 'Course being run'}>
      {start && <mesh geometry={flagModel()} material={isleMaterial()} position={[start.x, 0, start.z]} rotation-y={rings[0] ? Math.atan2(rings[0].x - start.x, rings[0].z - start.z) : 0} castShadow receiveShadow raycast={none} dispose={null} />}
      {rings.length > 0 && <instancedMesh key={`r${rings.length}`} ref={hoops} args={[hoop, m.hoop, rings.length]} frustumCulled={false} renderOrder={5} raycast={none} dispose={null} />}
      {holds.length > 0 && <instancedMesh key={`h${holds.length}`} ref={lamps} args={[holdModel(), isleMaterial(), holds.length]} frustumCulled={false} raycast={none} dispose={null} />}
      <Steps sky={sky} ids={ids.stone} geometry={stoneStep(snowy)} />
      <Steps sky={sky} ids={ids.swing} geometry={cloudStep()} />
      <Steps sky={sky} ids={ids.spring} geometry={mushroom(snowy)} move={(o, i) => {
        const since = performance.now() - (sky.bounced[i] ?? -9999);
        const k = since > 900 ? 0 : Math.exp(-since / 190) * Math.cos(since / 42) * 0.5;
        const { r } = sky.course[i]!;
        o.position.y -= r * CAP * 1.35;
        o.scale.set(r * (1 + k * 0.45), r * 1.35 * (1 - k), r * (1 + k * 0.45));
      }} />
      <Steps sky={sky} ids={ids.crumble} geometry={fit(plankStep(), lite)} move={(o, i, now) => {
        const since = now - (sky.touched[i] ?? -99999);
        const { holdMs, backMs } = RULES.sky.crumble;
        if (since < holdMs) o.rotation.z = Math.sin(since / 17) * 0.05 * (since / holdMs) ** 2;
        else if (since < holdMs + backMs) {
          const { down } = sunk(since);
          o.rotation.z = down * 0.12;
          o.scale.multiplyScalar(down > 2.4 ? Math.max(0.001, (3 - down) / 0.6) : 1);
        }
      }} />
      {(building || play.run.phase === 'ready') && rings.length > 0 && <primitive object={dashes} />}
      <group ref={sign} visible={false}><mesh geometry={beam} scale={[0.5, 6, 0.5]} material={m.beam} renderOrder={4} raycast={none} dispose={null} /></group>
      {building && <InHand play={play} snowy={snowy} />}
      {play.ghost && play.run.phase === 'go' && <Ghost play={play} />}
    </group>
  );
}

const shape = (kind: PieceKind, snowy: boolean) =>
  kind === 'ring' ? hoop : kind === 'hook' ? holdModel() : kind === 'start' ? flagModel() : kind === 'swing' ? cloudStep() : kind === 'crumble' ? plankStep() : kind === 'spring' ? mushroom(snowy) : stoneStep(snowy);

/** The piece that would go down now, breathing, with a line to the grass under it; and a mark on the one that would go away. */
function InHand({ play, snowy }: { play: CoursePlay; snowy: boolean }) {
  const piece = useRef<THREE.Mesh>(null);
  const under = useRef<THREE.Mesh>(null);
  const gone = useRef<THREE.Mesh>(null);
  const m = useOwn(() => ({ hoop: paint(NEXT, 0.96), under: paint('#ffe9b8', 0.75), gone: paint('#ff6b5e', 0.95), drop: paint('#ffe9b8', 0.35) }));
  const drop = useRef<THREE.Mesh>(null);
  useFrame(({ camera }) => {
    const { cursor: c, near, world, kind } = play;
    const now = performance.now(), breath = 1 + Math.sin(now / 200) * 0.06;
    const o = piece.current;
    if (!o || !under.current || !gone.current || !drop.current) return;
    o.visible = under.current.visible = drop.current.visible = !!c;
    if (c) {
      const r = WIDE[kind] ?? 1;
      o.position.set(c.x, kind === 'spring' ? c.y - r * CAP : c.y, c.z);
      o.rotation.y = kind === 'ring' ? Math.atan2(c.x - camera.position.x, c.z - camera.position.z) : 0;
      o.scale.setScalar(r * breath);
      under.current.position.set(c.x, 0.05, c.z);
      under.current.scale.setScalar(0.5);
      drop.current.position.set(c.x, 0, c.z);
      drop.current.scale.set(0.02, Math.max(0.01, c.y), 0.02);
    }
    const q = world.pieces[near];
    gone.current.visible = !!q;
    if (q) {
      gone.current.position.set(q.x, q.y, q.z);
      gone.current.quaternion.copy(camera.quaternion);
      gone.current.scale.setScalar(1.35 * breath);
    }
  });
  return (
    <>
      <mesh ref={piece} geometry={shape(play.kind, snowy)} material={play.kind === 'ring' ? m.hoop : isleMaterial()} raycast={none} dispose={null} />
      <mesh ref={under} geometry={flatRing} material={m.under} renderOrder={4} raycast={none} dispose={null} />
      <mesh ref={drop} geometry={beam} material={m.drop} raycast={none} dispose={null} />
      <mesh ref={gone} geometry={thinRing} material={m.gone} renderOrder={7} raycast={none} dispose={null} />
    </>
  );
}

/** Who holds the record, on the way it took. */
function Ghost({ play }: { play: CoursePlay }) {
  const at = useRef<THREE.Group>(null);
  const halo = useRef<THREE.Mesh>(null);
  const m = useOwn(() => ({ lamp: paint('#a9ecff', 0.85), halo: paint('#7fdcff', 0.5, glowTexture()) }));
  const { way, name } = play.ghost!;
  useFrame(({ camera }) => {
    const g = at.current;
    if (!g) return;
    const { run } = play;
    const k = run.phase === 'ready' ? 0 : run.ms / RULES.courses.sampleMs;
    const i = Math.min(way.length - 1, Math.floor(k)), a = way[i]!, b = way[Math.min(way.length - 1, i + 1)]!;
    // A fall takes it back at once, without crossing the sky.
    const f = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) > 7 ? 0 : Math.min(1, k - i);
    g.position.set(a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f + 0.95, a.z + (b.z - a.z) * f);
    halo.current?.quaternion.copy(camera.quaternion);
  });
  return (
    <group ref={at}>
      <mesh geometry={lampGeometry} material={m.lamp} raycast={none} dispose={null} />
      <mesh ref={halo} material={m.halo} scale={1.5} raycast={none}><planeGeometry /></mesh>
      <Html position={[0, 0.5, 0]} center style={{ pointerEvents: 'none' }}><span className="walk-ghost">{name}</span></Html>
    </group>
  );
}
