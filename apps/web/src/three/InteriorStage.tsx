import { Suspense } from 'react';
import { Canvas } from '@react-three/fiber';
import { ITEM_BY_ID } from '@towncoded/shared';
import { decorParts, petParts } from './models';
import { Vox } from './Vox';

/** A cosy room drawn from the home's interior slots (2 rows across the floor). */
export function InteriorStage({ items, slots, color = '#d9a066' }: { items: { slot: number; item: string }[]; slots: number; color?: string }) {
  const cols = Math.max(2, Math.ceil(slots / 2));
  const spot = (slot: number): [number, number, number] => {
    const row = slot % 2;
    const col = Math.floor(slot / 2);
    return [(col - (cols - 1) / 2) * 1.4, 0, row === 0 ? -0.7 : 0.7];
  };
  return (
    <Canvas shadows dpr={[1, 2]} camera={{ fov: 32, position: [5.5, 5, 7] }} onCreated={({ camera }) => camera.lookAt(0, 0.4, 0)}>
      <Suspense fallback={null}>
        <hemisphereLight args={['#fff4e0', '#5f4d7a', 1.1]} />
        <directionalLight position={[3, 6, 4]} intensity={1.4} castShadow shadow-mapSize={[1024, 1024]} />
        <pointLight position={[0, 2.2, 0]} intensity={6} distance={6} color="#ffcf7a" />
        <Vox
          model={`room:${cols}`}
          parts={() => {
            const w = cols * 11.2 + 8;
            return [
              [-w / 2, -1, -12, w, 1, 24, color],
              [-w / 2, 0, -12.6, w, 18, 0.6, '#f2e4c8'],
              [-w / 2 - 0.6, 0, -12.6, 0.6, 18, 24.6, '#e8d6b4'],
              [-4, 7, -12.2, 8, 6, 0.3, '#9ad0ec'],
              [-4.4, 6.6, -12.3, 8.8, 0.5, 0.4, '#8a6a4a'],
              [-w / 2 + 2, 0, -11.4, 6, 0.4, 4, '#c2185b'],
            ];
          }}
        />
        {items.map((it) => {
          const pet = ITEM_BY_ID.get(it.item)?.slot === 'pet';
          return <Vox key={it.slot} model={`${pet ? 'pet' : 'decor'}:${it.item}:in`} parts={() => (pet ? petParts(it.item) : decorParts(it.item))} position={spot(it.slot)} scale={pet ? 0.9 : 0.75} />;
        })}
      </Suspense>
    </Canvas>
  );
}
