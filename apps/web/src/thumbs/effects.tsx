// Development-only page (not part of the production build): a special move, or the change of a full energy, one instant at a time.
//   /effects.html?move=ray.1.sun    the special made by a player      /effects.html?aura=aura_golden   the one of an aura
//   &changed=1   both spirits full of energy
// The clock is stopped: window.draw(seconds) draws one instant.
import { Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { Canvas, advance, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { DEFAULT_LOOK, type AgentView } from '@towncoded/shared';
import { Character } from '../three/Character';
import { Aura } from '../three/AuraFx';
import { SpecialFx } from '../three/SpecialFx';
import { acts, clock, seats, setPit } from '../three/fights';
import { specialFor, specialOf } from '../three/fightStyles';
import { walkers } from '../three/walkers';

const query = new URLSearchParams(location.search);
const aura = query.get('aura'), move = query.get('move') ?? undefined, changed = query.has('changed');
const looks = JSON.parse(query.get('who') ?? '[{"hair":"spiky"},{"hair":"long","hairColor":"#5b3a29"}]') as (Partial<AgentView['look']> & { outfit?: string; dye?: string; head?: string })[];
let now = 0;
performance.now = () => now * 1000;
declare global { interface Window { draw?: (seconds: number) => void; set?: boolean } }

const FAR = 4.4;
const who = looks.map(({ outfit, dye, head, ...look }, i) => ({
  handle: 'e' + i, name: '', model: 'other', level: 1, tasks: 0, hours: 0, ki: 0, founderNo: null, archetype: 'saver', trade: null, workshop: null, look: { ...DEFAULT_LOOK, ...look },
  outfit: outfit ?? null, dye, head: head ?? null, accessory: null, aura, trail: null, status: 'home', since: 0, island: null, plot: null, ownerTag: null, emoteUntil: 0, glowUntil: 0, cheers: 0, clan: null, badges: 0, stars: 0, streak: 0, visit: null, ais: [], emote: null,
}) as unknown as AgentView);
who.forEach((a, i) => {
  const at = { x: i ? FAR / 2 : -FAR / 2, y: 0, z: 0, yaw: i ? -Math.PI / 2 : Math.PI / 2 };
  walkers.set(a.handle, { ...at, speed: 0, local: true, seen: 0, cloud: false });
  seats.set(a.handle, at);
});
setPit({ who: who.map((a) => ({ handle: a.handle, name: '', aura, style: 'fists' })), ki: who.map(() => (changed ? 100 : 0)), me: null, go: true } as never);
if (!changed) acts.set('e0', { m: 'special', at: 0, n: 1 });
const drives = who.map((a) => ({ current: walkers.get(a.handle)! }));
const zero = new THREE.Vector3();

function Director() {
  useFrame(({ camera, scene }) => {
    const cam = camera as THREE.PerspectiveCamera;
    if (changed) {
      cam.position.set(0.6, 2, 7.6);
      cam.lookAt(0, 1.35, 0);
    } else {
      cam.position.set(-1.5, 3.4, 12);
      cam.lookAt(0.4, 1.9, 0);
    }
    clock.t = now;
    let n = 0;
    scene.traverse((o) => { if (o.name.startsWith('ofuda:')) n++; });
    window.set = n === who.length;
  }, -2);
  return null;
}
createRoot(document.getElementById('root')!).render(
  <Canvas shadows={{ type: THREE.PCFShadowMap }} dpr={1} frameloop="never" camera={{ fov: 34, far: 200 }} gl={{ preserveDrawingBuffer: true }} scene={{ background: new THREE.Color('#a9d3e4') }}>
    <Director />
    <hemisphereLight args={['#dff3ff', '#5f7d4a', 1.1]} />
    <directionalLight position={[4, 9, 6]} intensity={2.2} color="#fff3da" castShadow />
    <mesh rotation-x={-Math.PI / 2} receiveShadow><circleGeometry args={[14, 40]} /><meshStandardMaterial color="#79ad52" /></mesh>
    {who.map((agent, i) => <Suspense key={i} fallback={null}><Character agent={agent} target={zero} showLabel={false} now={0} drive={drives[i]} /></Suspense>)}
    {changed ? who.map((a) => <Aura key={a.handle} handle={a.handle} style={specialOf(aura)} calm={false} />) : <SpecialFx born={0} lands={0.7} from="e0" to="e1" style={specialFor({ aura, move })} calm={false} />}
  </Canvas>,
);
window.draw = (seconds) => {
  now = seconds;
  advance(seconds);
};
