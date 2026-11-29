import { useFrame } from '@react-three/fiber';
import { AdditiveBlending, MathUtils, type MeshStandardMaterial, type Vector3 } from 'three';
import { glowTexture } from './voxel';

export function MachiyaWindows({ windows, night }: { windows: { material: MeshStandardMaterial; order: number }[]; night: number }) {
  useFrame((_, delta) => {
    for (const { material, order } of windows) {
      const dusk = .23 + order * .043;
      const strength = MathUtils.smoothstep(night, dusk, dusk + .16);
      material.emissiveIntensity = MathUtils.damp(material.emissiveIntensity, .09 + strength * 1.45, 10, delta);
    }
  });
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
