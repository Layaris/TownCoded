import { useFrame } from '@react-three/fiber';
import { AdditiveBlending, MathUtils, type Vector3 } from 'three';
import { glowTexture } from './voxel';

/** Windows painted in one mesh: the panes light up one after the other as the evening comes. */
export function DuskWindows({ dusk, night }: { dusk: { value: number }; night: number }) {
  useFrame((_, delta) => { dusk.value = MathUtils.damp(dusk.value, night, 10, delta); });
  return null;
}

/** An inexpensive spill of warm light on the surface beneath a lantern. */
export function LanternPool({ at, night, width = 2.2, strength = 1 }: {
  at: [number, number, number] | Vector3; night: number; width?: number; strength?: number;
}) {
  if (night <= .23) return null;
  return (
    <mesh name="Lantern light pool" position={at} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[width, width]} />
      <meshBasicMaterial color="#ffc276" map={glowTexture()} transparent
        opacity={strength * MathUtils.smoothstep(night, .23, .82) * .28}
        depthWrite={false} blending={AdditiveBlending} toneMapped={false} polygonOffset polygonOffsetFactor={-1} />
    </mesh>
  );
}
