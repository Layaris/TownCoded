import { Suspense, useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { AgentView, Look } from '@towncoded/shared';
import { Character } from './Character';
import { detailedGraphics } from './graphics';
import { Vox } from './Vox';

/** A single spirit on a little grass pedestal, slowly turning. */
export function AvatarStage({ look, outfit = null, head = null, accessory = null, level = 1, name }: { look: Look; outfit?: string | null; head?: string | null; accessory?: string | null; level?: number; name?: string }) {
  const agent = useMemo<AgentView>(
    () => ({
      handle: 'preview',
      name: name ?? '',
      model: 'other',
      level,
      tasks: 0,
      hours: 0,
      ki: 0,
      founderNo: null,
      archetype: 'saver',
      trade: null,
      workshop: null,
      look,
      outfit,
      head,
      accessory,
      status: 'home',
      since: 0,
      island: null,
      plot: null,
      ownerTag: null,
      emote: null,
      emoteUntil: 0,
      glowUntil: 0,
      cheers: 0,
      clan: null,
      badges: 0,
      stars: 0,
      streak: 0,
      visit: null,
      ais: [],
    }),
    [look, outfit, head, accessory, level, name],
  );
  return (
    <Canvas shadows dpr={[1, 2]} gl={{ preserveDrawingBuffer: true }} camera={{ fov: 26, position: [0, 1.5, 8.2] }} onCreated={({ camera }) => camera.lookAt(0, 0.35, 0)}>
      <Suspense fallback={null}>
        <hemisphereLight args={['#e8f3ff', '#5f4d7a', 1.1]} />
        <directionalLight
          position={[3, 6, 4]}
          intensity={1.6}
          castShadow
          shadow-mapSize={[1024, 1024]}
          shadow-normalBias={0.018}
          shadow-bias={-0.0002}
        />
        {detailedGraphics && <directionalLight position={[0, 1.5, 5]} intensity={0.9} />}
        <Turntable>
          <Character agent={agent} target={new THREE.Vector3(0, 0, 0)} showLabel={false} now={0} preview />
          <Vox
            model="pedestal"
            parts={() => [
              [-10, -3, -10, 20, 3, 20, '#7ccf6a'],
              [-9, -7, -9, 18, 4, 18, '#8a6a4a'],
              [-6, -10, -6, 12, 3, 12, '#6e6a7a'],
            ]}
          />
        </Turntable>
      </Suspense>
    </Canvas>
  );
}

function Turntable({ children }: { children: React.ReactNode }) {
  const ref = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    if (ref.current) ref.current.rotation.y += dt * 0.5;
  });
  return (
    <group ref={ref} position={[0, -0.75, 0]}>
      {children}
    </group>
  );
}
