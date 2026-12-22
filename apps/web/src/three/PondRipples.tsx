import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { poolTide } from './stillWater';
import { type Box3, type Mesh, type MeshBasicMaterial, Vector3 } from 'three';

export function PondRipples({ water }: { water: Box3 }) {
  const ripples = useRef<(Mesh | null)[]>([]);
  const elapsed = useRef(0);
  const { center, size } = useMemo(() => ({
    center: water.getCenter(new Vector3()),
    size: water.getSize(new Vector3()),
  }), [water]);
  const reducedMotion = useMemo(() => window.matchMedia('(prefers-reduced-motion: reduce)'), []);
  const radius = Math.min(size.x, size.z);

  useFrame(({ clock }, delta) => {
    if (reducedMotion.matches) return;
    poolTide.value = clock.elapsedTime % 3600;
    elapsed.current = (elapsed.current + Math.min(delta, .1) * .33) % 1;
    ripples.current.forEach((mesh, i) => {
      if (!mesh) return;
      const phase = (elapsed.current + i * .5) % 1;
      mesh.scale.setScalar(radius * (.085 + phase * .16));
      (mesh.material as MeshBasicMaterial).opacity = Math.sin(phase * Math.PI) * .2;
    });
  });

  return [-1, 1].map((side, i) => (
    <mesh key={side} ref={(mesh) => { ripples.current[i] = mesh; }} name="Koi pond ripple"
      position={[center.x + side * size.x * .15, water.max.y + .006, center.z + side * size.z * .08]}
      rotation={[-Math.PI / 2, 0, 0]} scale={radius * (.12 + i * .04)} raycast={() => {}}>
      <ringGeometry args={[.955, 1, 40]} />
      <meshBasicMaterial color="#c1f0df" transparent opacity={.14} depthWrite={false} toneMapped={false} />
    </mesh>
  ));
}
