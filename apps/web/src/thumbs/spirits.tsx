// Development-only page (not part of the production build): spirits side by side, always from the same place and in the same light.
//   /spirits.html?who=[{"hair":"spiky"},...]&view=face&act=stand   used by scripts/spirits/shoot.mjs for the pictures before and after.
// Each of `who` can also hold a moment: `"fight":["fast",0.15]`, `"held":"dance"`, with act=hold; `arms` is a fighting style; `steed` puts it on a mount with act=ride. act=course walks for real: a bend, a jump, a stop (to look at the weight of the body).
// The clock is stopped: window.frame(seconds) draws one instant.
import { Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { Canvas, advance, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { DEFAULT_LOOK, type AgentView, type FightStyle } from '@towncoded/shared';
import { Character } from '../three/Character';
import { acts, setHill, type Act } from '../three/fights';
import { setPose } from '../three/together';
import { walkers, type Walk } from '../three/walkers';
import { advance as advanceBody, type Body } from '../three/walkGround';
import { PreviewLighting } from '../three/PreviewLighting';

const query = new URLSearchParams(location.search);
type Who = Partial<AgentView['look']> & Partial<Pick<AgentView, 'outfit' | 'head' | 'accessory' | 'shoes' | 'charm' | 'gadget' | 'mount' | 'aura' | 'level' | 'emote' | 'status' | 'steed' | 'stitch'>> & { fight?: [Act['m'], number]; held?: Parameters<typeof setPose>[1]; arms?: FightStyle };
const who: Who[] = JSON.parse(query.get('who') ?? '[{}]');
const act = query.get('act') ?? 'stand';
const view = query.get('view') ?? 'face';
const light = query.get('light') ?? 'studio';
const cols = Number(query.get('cols') ?? who.length);
const zoom = Number(query.get('zoom') ?? 1);
let now = 0;
performance.now = () => now * 1000;
let seed = 7;
Math.random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

declare global {
  interface Window {
    draw?: (seconds: number) => void;
    set?: boolean;
  }
}

const GAP = view === 'face' ? 1.25 : 1.5;
const rows = Math.ceil(who.length / cols);
const HIGH = view === 'face' ? 1.24 : 2.05;
const agents = who.map((w, i) => {
  const { hair, hairColor, eyes, skin, beard, ...rest } = w;
  const look = { ...DEFAULT_LOOK, ...Object.fromEntries(Object.entries({ hair, hairColor, eyes, skin, beard }).filter(([, v]) => v !== undefined)) };
  return {
    handle: 's' + i, name: '', model: 'other', level: 1, tasks: 0, hours: 0, ki: 0, founderNo: null, archetype: 'saver', trade: null, workshop: null, look,
    outfit: null, head: null, accessory: null, aura: null, trail: null, status: 'home', since: 0, island: null, plot: null, ownerTag: null, emoteUntil: 1e15, glowUntil: 0, cheers: 0,
    clan: null, badges: 0, stars: 0, streak: 0, visit: null, ais: [], emote: null, ...rest,
  } as unknown as AgentView;
});
const place = (i: number) => new THREE.Vector3(((i % cols) - (Math.min(cols, who.length) - 1) / 2) * GAP, ((rows - 1) / 2 - Math.floor(i / cols)) * HIGH, 0);
const walks: Walk[] = act === 'stand' ? [] : agents.map((a) => {
  const w: Walk = { x: 0, y: 0, z: 0, yaw: 0, speed: 0, local: true, seen: 0, cloud: !!a.mount };
  walkers.set(a.handle, w);
  return w;
});
who.forEach((w, i) => {
  if (w.fight) acts.set('s' + i, { m: w.fight[0], at: -w.fight[1], n: 1 });
  if (w.held) setPose('s' + i, w.held);
});
// `arms`: the weapon of a style in the hands, as in a duel.
if (who.some((w) => w.arms)) setHill({ who: who.map((w, i) => ({ handle: 's' + i, style: w.arms ?? 'fists' })), ki: [], me: null, go: false } as never);
const drives = walks.map((w) => ({ current: w }));
const bodies = new Map(walks.map((w) => [w, { ...w, vx: 0, vz: 0, vy: 0, grounded: true } as Body]));
const zero = new THREE.Vector3();

const TURN: Record<string, number> = { front: 0, quarter: 0.62, side: Math.PI / 2, back: Math.PI, rear: Math.PI - 0.62, face: 0.42 };
const angle = query.has('angle') ? Number(query.get('angle')) : TURN[view] ?? 0;

function Director() {
  useFrame(({ camera, size }, dt) => {
    for (const w of walks) {
      const speed = act === 'walk' ? 2 : act === 'run' ? 5.6 : act === 'fast' ? 7.3 : act === 'gallop' ? 8 : 0;
      w.speed = speed;
      if (act === 'jump') w.y = Math.max(0, Math.sin((now % 1.1) / 0.8 * Math.PI) * 1.1);
      void dt;
      // Really walking, by the rules of the island: off, a bend, a jump, a stop.
      if (act === 'course') {
        const b = bodies.get(w)!;
        for (let left = Math.min(dt, 0.1); left > 0; left -= 1 / 90) {
          const go = now < 2.5 ? 1 : 0, a = now < 0.7 ? 0 : Math.min(1.6, (now - 0.7) * 5);
          advanceBody(b, { x: Math.sin(a) * go, z: Math.cos(a) * go }, now > 1.35 && now < 1.5, [], () => true, Math.min(left, 1 / 90));
        }
        Object.assign(w, b);
      }
    }
    // Far away with a narrow angle: every spirit of the row is seen from the same side.
    const cam = camera as THREE.PerspectiveCamera;
    const tall = (view === 'face' ? 1.42 : 1.95) + (rows - 1) * HIGH;
    const wide = (Math.min(cols, who.length) - 1) * GAP + (view === 'face' ? 1.12 : 1.35);
    const need = Math.max(tall, wide / (size.width / size.height)) / zoom;
    cam.fov = 12;
    const d = need / 2 / Math.tan((cam.fov * Math.PI) / 360);
    const mid = view === 'face' ? 1.3 : 0.92;
    if (act === 'course') {
      const w = walks[0]!;
      cam.fov = 15;
      cam.position.set(w.x + Math.sin(angle) * 14, 2.4, w.z + Math.cos(angle) * 14);
      cam.lookAt(w.x, 1.35, w.z);
      cam.updateProjectionMatrix();
      return;
    }
    // `&high=0.6`: from above, as the camera of the walk sees who plays.
    cam.position.set(0, mid + d * Number(query.get('high') ?? (view === 'face' ? 0.05 : 0.12)), d);
    cam.lookAt(0, mid, 0);
    cam.updateProjectionMatrix();
  }, -2);
  return null;
}

function Ready() {
  useFrame(({ scene }) => {
    let n = 0;
    scene.traverse((o) => { if (o.name.startsWith('ofuda:')) n++; });
    window.set = n === agents.length;
  });
  return null;
}

/** The sun and the sky of the island at noon (Atmosphere.tsx), or the warm studio of the profile. */
function Light() {
  if (light === 'studio' || light === 'night') return <PreviewLighting shadows night={light === 'night'} />;
  return (
    <>
      <hemisphereLight args={['#dff3ff', '#5f7d4a', 1.1]} />
      <directionalLight position={[4, 9, 6]} intensity={2.2} color="#fff3da" castShadow shadow-mapSize={[2048, 2048]} shadow-normalBias={0.018} />
    </>
  );
}

createRoot(document.getElementById('root')!).render(
  <Canvas shadows={{ type: THREE.PCFShadowMap }} dpr={1} frameloop="never" camera={{ fov: 12, far: 400 }} gl={{ preserveDrawingBuffer: true }} scene={{ background: new THREE.Color(query.get('bg') ?? (light === 'night' ? '#26303f' : light === 'sun' ? '#a9d3c4' : '#e9dfd2')) }}>
    <Director />
    <Light />
    <Ready />
    {agents.map((agent, i) => (
      <group key={i} position={place(i)} rotation-y={act === 'course' ? 0 : angle}>
        <Suspense fallback={null}>
          <Character agent={agent} target={zero} showLabel={false} now={0} preview={!query.has('far')} drive={drives[i]} />
        </Suspense>
      </group>
    ))}
  </Canvas>,
);
window.draw = (seconds) => {
  now = seconds;
  advance(seconds);
};
