// Development-only page (not part of the production build): monsters of the dungeons side by side, by themselves or in the light of a room.
//   /foes.html?foes=jelly,shark&acts=idle:1,wind:.7,hit:.4&angle=.5&light=pit   used by scripts/creatures/shoot.mjs
// `acts`: what they do, one after the other, for how many seconds (`walk` goes at the pace of `speed`). `foes` can also be models: pet:neko.
// The clock is stopped: window.draw(seconds) draws one instant.
import { Suspense, useMemo, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { Canvas, advance, useFrame, useLoader } from '@react-three/fiber';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as THREE from 'three';
import type { FoeKind, FoePose } from '@towncoded/shared';
import { CreatureBody, creatureFor } from '../three/creature';
import { FOE_SCALE, FoeMind } from '../three/foeMotion';
import { enableMeshopt } from '../three/gltf';
import type { Build } from '../three/petRig';
import { foeCoat } from '../three/pitCoat';
import { modelOf } from '../three/PitFoes';
import { PreviewLighting } from '../three/PreviewLighting';

const query = new URLSearchParams(location.search), number = (key: string, or: number) => Number(query.get(key) ?? or);
const kinds = (query.get('foes') ?? 'lantern').split(',');
const acts = (query.get('acts') ?? 'idle:9').split(',').map((a) => a.split(':') as [FoePose, string]).map(([pose, s]) => ({ pose, s: Number(s ?? 1) }));
const turns = (query.get('angle') ?? '0.5').split(',').map(Number);
const cols = number('cols', kinds.length * turns.length), pit = query.get('light') !== 'studio', speed = number('speed', 2.4), gap = number('gap', 2.2), high = number('high', 2.4);
let now = 0, ready = 0;
performance.now = () => now * 1000;
declare global { interface Window { draw?: (seconds: number) => void; set?: boolean } }

const whole = acts.reduce((a, o) => a + o.s, 0);
function actAt(t: number) {
  let left = t % whole;
  for (const a of acts) {
    if (left < a.s) return { pose: a.pose, t: left };
    left -= a.s;
  }
  return { pose: acts[0]!.pose, t: 0 };
}
const shown = kinds.flatMap((kind) => turns.map((turn) => ({ kind, turn })));

function Foe({ kind, turn, i }: { kind: string; turn: number; i: number }) {
  const look = kind.includes(':') ? creatureFor(kind)! : modelOf(kind as FoeKind)!;
  const { scene, asset } = useLoader(GLTFLoader, look.url, enableMeshopt);
  const { body, mind, coat } = useMemo(() => {
    const body = new CreatureBody(scene, (asset.extras as { build: Build }).build, { tint: null, castShadow: true, receiveShadow: true });
    ready++;
    return { body, mind: new FoeMind(body, kind as FoeKind), coat: pit ? foeCoat(body, query.get('rim') ?? '#ffb070', 1) : null };
  }, [scene, asset, kind]);
  const sway = useRef<THREE.Group>(null), stride = useRef(0), size = FOE_SCALE[kind as FoeKind] ?? 1;
  body.detail(query.has('far'));
  useFrame((_, dt) => {
    const a = actAt(now), go = a.pose === 'walk' ? speed : 0;
    stride.current += (go * dt * 2.6) / Math.max(0.8, size);
    const o = mind.move({ pose: a.pose, t: a.t, now, dt, speed: go, stride: stride.current, hurt: a.pose === 'hurt' ? Math.max(0, 1 - a.t / 0.22) : 0, seed: 1.7 + i });
    coat?.set(0, 0);
    const s = sway.current!;
    s.position.set(0, o.y * size, o.z);
    s.rotation.set(o.lean, o.turn, o.roll);
    s.scale.set(size * o.wide * o.here, size * o.tall * o.here, size * o.wide * o.here);
  });
  const c = Math.min(cols, shown.length), rows = Math.ceil(shown.length / cols);
  return <group position={[((i % cols) - (c - 1) / 2) * gap, ((rows - 1) / 2 - Math.floor(i / cols)) * high, 0]} rotation-y={turn}><group ref={sway}><primitive object={body.root} /></group></group>;
}
function Eye() {
  useFrame(({ camera, size }) => {
    const cam = camera as THREE.PerspectiveCamera, c = Math.min(cols, shown.length), rows = Math.ceil(shown.length / cols);
    const need = Math.max(high * rows, (c * gap) / (size.width / size.height));
    cam.fov = 14;
    const d = need / 2 / Math.tan((14 * Math.PI) / 360), mid = high * 0.46;
    cam.position.set(0, mid + d * number('up', 0.14), d);
    cam.lookAt(0, mid, 0);
    cam.updateProjectionMatrix();
  }, -2);
  return null;
}
createRoot(document.getElementById('root')!).render(
  <Canvas shadows={{ type: THREE.PCFShadowMap }} dpr={1} frameloop="never" camera={{ fov: 14, far: 400 }} gl={{ preserveDrawingBuffer: true }} scene={{ background: new THREE.Color(query.get('bg') ?? (pit ? '#3b2f4e' : '#8fb4c6')) }}>
    <Eye />
    {pit ? (
      <>
        <hemisphereLight args={['#c6bcf0', '#5a4058', 1.35]} />
        <directionalLight position={[4, 9, 7]} intensity={2.1} color="#ffe9d2" castShadow shadow-mapSize={[2048, 2048]} shadow-normalBias={0.02} />
        <pointLight position={[-5, 3, -3]} color="#ffa552" intensity={40} />
      </>
    ) : <PreviewLighting shadows />}
    {shown.map((s, i) => <Suspense key={i} fallback={null}><Foe {...s} i={i} /></Suspense>)}
  </Canvas>,
);
window.draw = (seconds) => {
  now = seconds;
  advance(seconds);
  window.set = ready >= shown.length;
};
