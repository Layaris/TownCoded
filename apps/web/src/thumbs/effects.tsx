// Development-only page (not part of the production build): a special move, or the change of a full energy, one instant at a time.
//   /effects.html?move=ray.1.sun    the special made by a player      /effects.html?aura=aura_golden   the one of an aura
//   &arm=bokken   the weapon
//   &changed=1   both spirits full of energy
//   &act=third|fast|parry|guard|blast|strike|fly|gather|aura|quake|bell|stone|mirror|shadow|slash|seal|sprung|circle|smoke   one thing of a duel
// The clock is stopped: window.draw(seconds) draws one instant.
import { Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { Canvas, advance, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { DEFAULT_LOOK, type AgentView } from '@towncoded/shared';
import { Character } from '../three/Character';
import { Aura } from '../three/AuraFx';
import { SpecialFx } from '../three/SpecialFx';
import { FightFx } from '../three/FightFx';
import { acts, clock, seats, setPit, tell, type Bout } from '../three/fights';
import { specialFor, specialOf } from '../three/fightStyles';
import { walkers } from '../three/walkers';

const query = new URLSearchParams(location.search);
const aura = query.get('aura'), move = query.get('move') ?? undefined, changed = query.has('changed'), act = query.get('act');
const looks = JSON.parse(query.get('who') ?? '[{"hair":"spiky"},{"hair":"long","hairColor":"#5b3a29"}]') as (Partial<AgentView['look']> & { outfit?: string; dye?: string; head?: string })[];
let now = 0;
performance.now = () => now * 1000;
declare global { interface Window { draw?: (seconds: number) => void; set?: boolean; said?: boolean } }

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
const bout = { pit: true, duel: null, who: who.map((a) => ({ handle: a.handle, name: '', aura, style: query.get('arm') ?? 'fists' })), ki: who.map(() => (changed ? 100 : 0)), me: null, go: true } as unknown as Bout;
setPit(bout);
if (!changed && !act) acts.set('e0', { m: 'special', at: 0, n: 1 });
const drives = who.map((a) => ({ current: walkers.get(a.handle)! }));
/** What the server would say. */
function say() {
  const e = (x: object) => tell(bout, x as never);
  const hit = (blow: string, how = 'hit') => e({ k: 'hit', by: 0, who: 1, blow, how, damage: 12, push: [3, 0, 0], stun: how === 'hit' ? 300 : 0 });
  const shot = () => e({ k: 'shot', who: 0, id: 1, blow: 'blast', x: -1.6, z: 0, dx: 1, dz: 0, speed: 7 });
  const from = seats.get('e0')!, to = seats.get('e1')!;
  if (act === 'fast' || act === 'third') {
    Object.assign(from, { x: 0.6 });
    Object.assign(walkers.get('e0')!, { x: 0.6 });
    e({ k: 'move', who: 0, m: 'fast', n: act === 'fast' ? 0 : 2 });
    hit(act);
  } else if (act === 'parry') hit('strike', 'parry');
  else if (act === 'guard') {
    e({ k: 'move', who: 1, m: 'guard' });
    hit('fast', 'block');
  } else if (act === 'blast') hit('blast');
  else if (act === 'strike') e({ k: 'move', who: 0, m: 'strike', n: 1 });
  else if (act === 'fly') shot();
  else if (act === 'gather' || act === 'aura') e({ k: 'move', who: 0, m: act });
  else if (act === 'seal' || act === 'circle' || act === 'smoke') e({ k: 'zone', who: 0, id: 1, what: act, x: 0, z: 0.4, ms: 4000 });
  else if (act === 'sprung') {
    e({ k: 'zone', who: 0, id: 1, what: 'seal', x: to.x, z: to.z, ms: 4000 });
    setTimeout(() => e({ k: 'unzone', id: 1, sprung: true }), 100);
  } else if (act === 'shadow' || act === 'slash') {
    e({ k: 'skill', who: 0, s: act });
    e({ k: 'leap', who: 0, s: act, x: 1.2, z: 0.4 });
  } else e({ k: 'skill', who: 0, s: act });
}
const zero = new THREE.Vector3();

function Director() {
  useFrame(({ camera, scene }) => {
    const cam = camera as THREE.PerspectiveCamera;
    if (changed || act) {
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
  <Canvas shadows={{ type: THREE.PCFShadowMap }} dpr={Number(query.get('dpr') ?? 1)} frameloop="never" camera={{ fov: 34, far: 200 }} gl={{ preserveDrawingBuffer: true }} scene={{ background: new THREE.Color('#a9d3e4') }}>
    <Director />
    <hemisphereLight args={['#dff3ff', '#5f7d4a', 1.1]} />
    <directionalLight position={[4, 9, 6]} intensity={2.2} color="#fff3da" castShadow />
    <mesh rotation-x={-Math.PI / 2} receiveShadow><circleGeometry args={[14, 40]} /><meshStandardMaterial color="#79ad52" /></mesh>
    {who.map((agent, i) => <Suspense key={i} fallback={null}><Character agent={agent} target={zero} showLabel={false} now={0} drive={drives[i]} /></Suspense>)}
    {act ? <FightFx pit /> : changed ? who.map((a) => <Aura key={a.handle} handle={a.handle} style={specialOf(aura)} calm={false} />) : <SpecialFx born={0} lands={0.7} from="e0" to="e1" style={specialFor({ aura, move })} calm={false} />}
  </Canvas>,
);
window.draw = (seconds) => {
  now = seconds;
  advance(seconds);
};
if (act) setTimeout(function wait() { if (window.set) { say(); setTimeout(() => (window.said = true), 400); } else setTimeout(wait, 50); }, 50);
