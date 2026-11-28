import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Group } from 'three';
import { FISH } from '@towncoded/shared';
import { Vox } from './Vox';
import type { Part } from './voxel';
import type { AquariumFish } from '../api';

function specimen(id: string): Part[] {
  const index = FISH.findIndex((f) => f.id === id);
  const color =
    [
      '#ee9378',
      '#e5c58f',
      '#d4774e',
      '#e3a65c',
      '#839aa2',
      '#78a8af',
      '#fff0da',
      '#6f9c74',
      '#e4ab55',
      '#b6d4cd',
      '#b4c98f',
      '#ad9b83',
      '#94b8c5',
      '#d1a2a4',
      '#f1babd',
      '#ac99de',
    ][index] ?? '#a9ccc0';
  if (id === 'sawagani' || id === 'kame')
    return [
      [-1.3, -0.3, -1, 2.6, 1, 2, color],
      ...[-1, 1].flatMap((x): Part[] => [
        [x * 1.4, -0.3, -1, 0.8, 0.35, 0.7, color],
        [x * 1.4, -0.3, 0.6, 0.8, 0.35, 0.7, color],
      ]),
      [-0.4, 0, 1, 0.8, 0.5, 0.6, color],
    ];
  if (id === 'hotaru_ika' || id === 'ebi')
    return [[-0.7, 0, -1, 1.4, 1.3, 2, color], ...[-0.6, 0, 0.6].map((x): Part => [x, -0.5, 0.8, 0.25, 0.6, 1, color])];
  return [
    [-0.5, 0, -1.4, 1, 1.1, 2.8, color],
    [-0.2, -0.25, -2.1, 0.4, 1.5, 0.8, color],
    [-0.22, 1.1, -0.65, 0.44, 0.4, 1, color],
    [-0.52, 0.61, 0.72, 1.04, 0.21, 0.22, '#27343e'],
  ];
}
function Swimmer({ id, slot, pick }: { id: string; slot: number; pick: () => void }) {
  const ref = useRef<Group>(null);
  useFrame(({ clock }) => {
    const g = ref.current;
    if (!g) return;
    const a = clock.elapsedTime * 0.68 + slot * 2.1;
    g.position.set(Math.sin(a) * 0.43, 0.31 + slot * 0.105 + Math.sin(2 * a) * 0.035, Math.cos(a) * 0.14);
    g.rotation.y = Math.atan2(0.43 * Math.cos(a), -0.14 * Math.sin(a));
  });
  return (
    <group
      ref={ref}
      onClick={(e) => {
        e.stopPropagation();
        pick();
      }}
    >
      <Vox scale={0.54} model={'tank-fish:' + id} parts={() => specimen(id)} />
    </group>
  );
}
export function Aquarium({ fish, pick, x }: { fish: AquariumFish[]; pick: (id: string) => void; x: number }) {
  return (
    <group position={[x, 1.08, -1.14]}>
      <Vox
        model="tank-frame"
        parts={() => [
          [-5.6, 0, -2.1, 11.2, 1.4, 4.2, '#815b42'],
          [-5.6, 1.4, -2.1, 11.2, 0.5, 4.2, '#d9c299'],
          [-5.5, 1.9, -2, 11, 4.4, 0.3, '#65adb6'],
          [-5.5, 6.3, -2.1, 11, 0.4, 4.2, '#466669'],
          [-4, 1.9, -0.5, 0.4, 2, 0.4, '#639d80'],
          [-3.6, 1.9, -0.7, 0.4, 1.2, 0.5, '#82b391'],
        ]}
      />
      <mesh position={[0, 0.5, 0.005]} renderOrder={2}>
        <boxGeometry args={[1.34, 0.55, 0.49]} />
        <meshStandardMaterial color="#9bdfe1" transparent opacity={0.18} depthWrite={false} roughness={0.15} />
      </mesh>
      {fish.map((f, i) => (
        <Swimmer key={f.entry} id={f.entry} slot={i} pick={() => pick(f.entry)} />
      ))}
    </group>
  );
}
