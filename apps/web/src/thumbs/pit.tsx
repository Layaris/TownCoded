// Development-only page (not part of the production build): a room of the pagoda with whoever lives there, without a server.
//   /pit.html?floor=1..6   &boss=kappa..umibozu (floor 6)   &lite=1   &foe=tengu,crow   &near=4 (how far the eye is)   &pitch=0.5   &yaw=0
// window.hear(event) tells the page something the server would say.
import { Suspense } from 'react';
import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';
import { createRoot } from 'react-dom/client';
import { ABYSS_GATE, HEROES, YOKAI, abyssFloor, type AbyssEvent, type FoeKind } from '@towncoded/shared';
import { AbyssScene } from '../three/AbyssScene';
import { AbyssGate } from '../three/AbyssGate';
import { hearAbyss, usePit } from '../three/abyss';
import type { Steering } from '../three/walkGround';
import { ME, trialWorld } from '../pages/trialWorld';

const query = new URLSearchParams(location.search), number = (key: string, or: number) => Number(query.get(key) ?? or);
const floor = number('floor', 1), wanted = query.get('boss') ?? 'kappa';
const week = Array.from({ length: YOKAI.length }, (_, i) => i).find((w) => abyssFloor(w, floor - 1).boss === wanted) ?? 0;
const { plan, boss } = abyssFloor(week, floor - 1);
const LIVES: FoeKind[][] = [['lantern', 'umbrella', 'wisp', 'lantern'], ['crow', 'lantern', 'crow'], ['red', 'blue'], ['wisp', 'armour', 'armour'], ['umbrella', 'armour', 'lantern', 'crow', 'wisp'], [boss]];
const kinds = query.has('foe') ? (query.get('foe')!.split(',').filter(Boolean) as FoeKind[]) : LIVES[(floor - 1) % 6]!;
const world = trialWorld(0, 'Prova', 'winter' as never);
const { x, z, yaw } = plan.start, ahead = number('ahead', kinds.length === 1 ? 5 : 4.2);
const foes = kinds.map((kind, i) => {
  const side = (i - (kinds.length - 1) / 2) * (kind === 'red' || kind === 'blue' ? 3.4 : 1.9);
  return { k: 'foe' as const, slot: HEROES + i, kind, x: x + Math.sin(yaw) * ahead + Math.cos(yaw) * side, z: z + Math.cos(yaw) * ahead - Math.sin(yaw) * side, hp: 100, max: kinds.length < 3 ? 400 : 100 };
});
hearAbyss({
  type: 'abyss', me: 0, foes,
  v: { id: 1, week, hard: false, phase: 'play', left: 1e9, floor, foes: 0, gone: [], fires: query.has('lit') ? (plan.fires ?? []).map((_, i) => i) : plan.fires ? [0] : [], lamp: plan.kind === 'dark' ? { x: x + 1, z: z + 1, by: 0 } : null, ms: 0,
    who: [{ handle: ME, name: '', aura: null, style: 'fists', hp: 100, max: 100, ki: 0, state: 'up', lifts: 0, charm: false, ofuda: [], picked: false }] },
} as never);
// `slow(0.1)`: from now on time goes ten times slower, to look at what lasts an instant.
const real = performance.now.bind(performance);
let since = 0, before = 0, pace = 1;
performance.now = () => before + (real() - since) * pace;
window.slow = (k) => { before = performance.now(); since = real(); pace = k; };
declare global { interface Window { slow?: (k: number) => void; hear?: (...e: AbyssEvent[]) => void; ready?: boolean } }
window.hear = (...e) => hearAbyss({ type: 'abyss_fx', e });
const steering = { current: { x: 0, y: 0, jump: false, crouch: false, slide: false, toss: false, lift: false, cloud: false, yaw: 0, pitch: 0.5, distance: number('near', 6), looked: Infinity, held: false, tap: null } as unknown as Steering };
setInterval(() => Object.assign(steering.current, { yaw: yaw + Math.PI + number('yaw', 0.35), pitch: number('pitch', 0.42) }), 50);

/** The gate on the grass of the island, by itself: /pit.html?gate=1 */
function Gate() {
  const night = query.has('night');
  return (
    <Canvas shadows camera={{ fov: 34, position: [ABYSS_GATE.x + 3.2, 3.4, ABYSS_GATE.z + 8], far: 200 }} scene={{ background: new THREE.Color(night ? '#1b2350' : '#a9d3e4') }} onCreated={({ camera }) => { camera.lookAt(ABYSS_GATE.x, 1.4, ABYSS_GATE.z); setTimeout(() => (window.ready = true), 3000); }}>
      <hemisphereLight args={night ? ['#7a8ad8', '#2a3048', 0.8] : ['#dff3ff', '#5f7d4a', 1.1]} />
      <directionalLight position={[4, 9, 6]} intensity={night ? 0.7 : 2.2} castShadow />
      <mesh rotation-x={-Math.PI / 2} receiveShadow><circleGeometry args={[40, 40]} /><meshStandardMaterial color="#79ad52" /></mesh>
      <Suspense fallback={null}><AbyssGate /></Suspense>
    </Canvas>
  );
}
function Page() {
  const p = usePit();
  return p && <AbyssScene p={p} world={world} handle={ME} steering={steering} lite={query.has('lite')} still={false} onReady={() => (window.ready = true)} />;
}
createRoot(document.getElementById('root')!).render(query.has('gate') ? <Gate /> : <Page />);
