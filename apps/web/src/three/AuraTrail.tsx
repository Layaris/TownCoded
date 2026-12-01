import { useRef, type RefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import { Sparkles } from '@react-three/drei';
import type * as THREE from 'three';
import { ITEM_BY_ID } from '@towncoded/shared';
import { glowMaterial } from './voxel';

/**
 * Placeholder look for auras and trails (shop "glow" tab) until the graphics AI draws them (docs/MODELLI-DA-FARE.md):
 * an aura is a ring of light plus particles around the spirit, a trail is a low cloud of particles while it walks.
 */
// Colours come from the catalogue, so the shop swatch and the effect always match.
const AURA: Record<string, { count: number; speed: number; ring?: boolean }> = {
  aura_petals: { count: 10, speed: 0.25 },
  aura_fireflies: { count: 14, speed: 0.4 },
  aura_kitsunebi: { count: 16, speed: 0.6, ring: true },
  aura_golden: { count: 22, speed: 0.5, ring: true },
  aura_thunder: { count: 28, speed: 1.4, ring: true },
};
const TRAIL: Record<string, number> = { trail_leaves: 8, trail_sparkles: 12, trail_ink: 12, trail_stardust: 18, trail_dragon: 24 };
const colorOf = (id: string) => ITEM_BY_ID.get(id)?.color ?? '#ffffff';

export function AuraTrail({ aura, trail, walking }: { aura?: string | null; trail?: string | null; walking: RefObject<boolean> }) {
  const a = aura ? AURA[aura] : undefined;
  const aColor = aura ? colorOf(aura) : '#ffffff';
  const tr = trail ? TRAIL[trail] : undefined;
  const tColor = trail ? colorOf(trail) : '#ffffff';
  // The trail shows only while the spirit walks: a ref read each frame, so walking never re-renders the scene.
  const trailGroup = useRef<THREE.Group>(null);
  useFrame(() => {
    if (trailGroup.current) trailGroup.current.visible = !!walking.current;
  });
  return (
    <>
      {a && (
        <>
          <Sparkles count={a.count} scale={[1.3, 2, 1.3]} position={[0, 0.95, 0]} size={3.5} speed={a.speed} color={aColor} />
          {a.ring && (
            <mesh position={[0, 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]} material={glowMaterial(aColor, 0.45)}>
              <ringGeometry args={[0.5, 0.62, 28]} />
            </mesh>
          )}
        </>
      )}
      {tr && (
        <group ref={trailGroup} visible={false}>
          <Sparkles count={tr} scale={[0.9, 0.35, 1.4]} position={[0, 0.15, -0.45]} size={3} speed={0.8} color={tColor} />
        </group>
      )}
    </>
  );
}
