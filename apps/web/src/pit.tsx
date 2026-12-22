import { createRoot } from 'react-dom/client';
import { Suspense, useMemo } from 'react';
import { Canvas, useLoader, useThree } from '@react-three/fiber';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { enableMeshopt } from './three/gltf';
import { CreatureBody, creatureFor } from './three/creature';
const q = new URLSearchParams(location.search);
const which = (q.get('foe') ?? 'lantern').split(','), turns = (q.get('turn') ?? '0').split(',').map(Number);
function One({ id, turn, x }: { id: string; turn: number; x: number }) {
  const look = creatureFor(id.includes(':') ? id : `foe:${id}`)!;
  const { scene, asset } = useLoader(GLTFLoader, look.url, enableMeshopt);
  const root = useMemo(() => new CreatureBody(scene, (asset.extras as any).build, { tint: null, castShadow: true, receiveShadow: false }).root, [scene, asset]);
  return <primitive object={root} position={[x, 0, 0]} rotation={[0, turn, 0]} />;
}
function Eye() { const { camera } = useThree(); const h = Number(q.get('h') ?? 1.6); camera.position.set(0, h * .62, 14); camera.lookAt(0, h * .5, 0); (camera as any).zoom = 1; camera.updateProjectionMatrix(); return null; }
const list = which.flatMap((id) => turns.map((turn) => ({ id, turn }))), gap = Number(q.get('gap') ?? 2);
const h = Number(q.get('h') ?? 1.6);
createRoot(document.getElementById('root')!).render(
  <Canvas dpr={1} camera={{ fov: 2 * Math.atan(h * .62 / 14) * 57.3, position: [0, 1, 14] }} gl={{ preserveDrawingBuffer: true }}>
    <hemisphereLight args={['#dfe8ff', '#5a4a60', 1.5]} /><directionalLight position={[4, 7, 8]} intensity={2.2} color="#fff0dc" /><directionalLight position={[-6, 4, -6]} intensity={1.5} color="#7aa8ff" />
    <Eye /><Suspense fallback={null}>{list.map((o, i) => <One key={i} {...o} x={(i - (list.length - 1) / 2) * gap} />)}</Suspense>
  </Canvas>);
