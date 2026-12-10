import { Suspense, useEffect, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { ITEM_BY_ID, type AgentView } from '@towncoded/shared';
import { useTheme } from '../theme';
import { Aquarium } from './Aquarium';
import { GraphicAsset } from './GraphicAsset';
import { RoomFallback } from './PreviewFallback';
import { ExtensionRoom } from './ExtensionRoom';
import { detailedGraphics, graphicAsset } from './graphics';
import { InteriorCamera } from './InteriorCamera';
import { Washitsu } from './Washitsu';
import type { AquariumFish } from '../api';
import { Character } from './Character';
import { decorParts, petParts } from './models';
import { Vox } from './Vox';

/** Where the spirit strolls: the free strip in front of the furniture rows. */
const HOME_SPOT = new THREE.Vector3(0, 0, 1.45);
const LOOK = new THREE.Vector3(0, 0, 4);

/**
 * A cosy room drawn from the home's interior slots (2 rows across the floor).
 * With `walk`, it can be turned and zoomed by finger or mouse and the owner's spirit (with its familiars) lives in it.
 */
export function InteriorStage({
  fish = [],
  onFish,
  items,
  slots,
  color = '#d9a066',
  agent = null,
  walk = false,
  room = null,
}: {
  fish?: AquariumFish[];
  onFish?: (id: string) => void;
  items: { slot: number; item: string }[];
  slots: number;
  color?: string;
  agent?: AgentView | null;
  walk?: boolean;
  room?: string | null;
}) {
  const night = useTheme().theme === 'dark' && detailedGraphics;
  const extension = detailedGraphics && room !== null && graphicAsset(`interni/${room}`) !== undefined;
  const motion = !globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const cols = Math.max(2, Math.ceil(slots / 2));
  const spot = (slot: number): [number, number, number] => {
    const row = slot % 2;
    const col = Math.floor(slot / 2);
    if (extension) return [(col - (cols - 1) / 2) * 1.45, 0.035, row === 0 ? .13 : .94];
    return [(col - (cols - 1) / 2) * 1.4, 0, row === 0 ? -0.8 : 0.4];
  };
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!agent) return;
    const id = setInterval(() => setNow(Date.now()), 5000);
    return () => clearInterval(id);
  }, [agent]);
  const w = cols * 11.2 + 8;
  // Small homes get a closer camera so the room fills the frame.
  const f = 0.55 + cols * 0.1;
  const originalRoom = (
    <Vox
      model={`room:${cols}`}
      parts={() => [
        [-w / 2, -1, -12, w, 1, 28, color],
        [-w / 2, 0, -12.6, w, 18, 0.6, '#f2e4c8'],
        [-w / 2 - 0.6, 0, -12.6, 0.6, 18, 28.6, '#e8d6b4'],
        [-4, 7, -12.2, 8, 6, 0.3, '#9ad0ec'],
        [-4.4, 6.6, -12.3, 8.8, 0.5, 0.4, '#8a6a4a'],
        [-w / 2 + 2, 0, -11.4, 6, 0.4, 4, '#c2185b'],
        [-5, 0, 9, 10, 0.3, 5, '#b5523b'],
      ]}
    />
  );
  return (
    <GraphicAsset fallback={<RoomFallback fish={fish} onFish={onFish} items={items} />}>
      <Canvas
        shadows={{ type: THREE.PCFShadowMap }}
        dpr={[1, 2]}
        camera={{ fov: 32, position: [5.5 * f, 5 * f, 8 * f] }}
        onCreated={({ camera }) => camera.lookAt(0, 0.4, 0.3)}
      >
        <Suspense fallback={null}>
          {detailedGraphics && <color attach="background" args={[night ? '#344450' : '#cdd2c5']} />}
          <hemisphereLight
            args={
              night ? ['#c4d3f1', '#817b89', 0.9] : detailedGraphics ? ['#fff2dc', '#b2b9b1', 1.5] : ['#fff4e0', '#5f4d7a', 1.1]
            }
          />
          <directionalLight
            position={[3, 6, 4]}
            color={night ? '#c1d4f7' : '#ffffff'}
            intensity={night ? 0.86 : detailedGraphics ? 1.7 : 1.4}
            shadow-normalBias={detailedGraphics ? 0.01 : 0}
            castShadow
            shadow-mapSize={[1024, 1024]}
          />
          <pointLight position={[0, 2.2, 0]} intensity={night ? 0.75 : detailedGraphics ? 1.8 : 6} distance={6} color="#ffcf7a" />
          {detailedGraphics ? (
            <GraphicAsset fallback={originalRoom}>
              {extension && room ? <ExtensionRoom id={room} motion={motion} /> : (
                <Washitsu cols={cols} color={color} hasFish={fish.length > 0} night={night} />
              )}
            </GraphicAsset>
          ) : (
            originalRoom
          )}
          {fish.length > 0 && <Aquarium fish={fish} x={extension ? -.48 : detailedGraphics ? -w / 16 + 0.83 : 0} builtIn={extension && room === 'room_aquarium'} pick={(id) => onFish?.(id)} />}
          {items.map((it) => {
            const pet = ITEM_BY_ID.get(it.item)?.slot === 'pet';
            return (
              <Vox
                key={it.slot}
                model={`${pet ? 'pet' : 'decor'}:${it.item}:in`}
                parts={() => (pet ? petParts(it.item) : decorParts(it.item))}
                position={spot(it.slot)}
                scale={extension ? (pet ? .75 : .61) : pet ? .9 : .75}
              />
            );
          })}
          {agent && (
            <group scale={0.8}>
              <Character
                agent={{ ...agent, status: agent.status === 'working' || agent.status === 'sleeping' ? agent.status : 'home' }}
                target={HOME_SPOT}
                lookAt={LOOK}
                wander={{ center: HOME_SPOT, radius: 0.6 }}
                showLabel={false}
                now={now}
              />
            </group>
          )}
          {detailedGraphics ? (
            <InteriorCamera width={w / 8} walk={walk} />
          ) : (
            walk && (
              <OrbitControls
                target={[0, 0.5, 0.3]}
                enablePan={false}
                minDistance={3}
                maxDistance={13}
                minPolarAngle={0.25}
                maxPolarAngle={1.35}
                minAzimuthAngle={-0.15}
                maxAzimuthAngle={1.45}
                enableDamping
              />
            )
          )}
        </Suspense>
      </Canvas>
    </GraphicAsset>
  );
}
