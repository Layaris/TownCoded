import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { glowTexture } from './voxel';

/** One draw per celebration. Rank motes follow the moving spirit, paper streamers stay above the new roof. */
export function Ceremony({ kind, color }: { kind: 'roof' | 'rank' | 'portal'; color: string }) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const temp = useMemo(() => new THREE.Object3D(), []);
  const count = kind === 'rank' ? 16 : 36;
  const elapsed = useRef(0);
  useFrame((_, delta) => {
    const m = mesh.current;
    if (!m) return;
    const t = elapsed.current += Math.min(.12, delta);
    const scale = kind === 'portal' ? Math.sin(Math.PI * Math.min(1, t / 3)) : 1;
    m.visible = scale > 0;
    if (!m.visible) return;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const p = (i * .381966 + t * .37) % 1;
      if (kind === 'rank') {
        const theta = a + 2.6 * t;
        const r = .55 + .26 * Math.sin(Math.PI * p);
        temp.position.set(Math.cos(theta) * r, .04 + p * 2.55, Math.sin(theta) * r);
        temp.rotation.set(0, -theta, Math.sin(t + a) * .4);
        temp.scale.set(.07, .19, .07).multiplyScalar(Math.sin(Math.PI * p));
      } else if (kind === 'roof') {
        const r = 1 + 1.6 * p;
        temp.position.set(Math.cos(a) * r + .25 * Math.sin(4*t+a), 6.7 - p * 6.4, Math.sin(a) * r);
        temp.rotation.set(t * 3 + a, a + 4 * t, a + t * 2);
        temp.scale.set(.13, .34, .025).multiplyScalar(Math.sin(Math.PI * p));
      } else {
        const theta = a + t * .75;
        const r = 6.4 * scale;
        temp.position.set(r * Math.cos(theta), r * Math.sin(theta) + 1.6, -2);
        temp.rotation.set(0, 0, theta);
        temp.scale.set(i % 3 ? .63 : 1.35, .22, .22).multiplyScalar(scale);
      }
      temp.updateMatrix();
      m.setMatrixAt(i, temp.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh args={[undefined, undefined, count]} ref={mesh} frustumCulled={false} raycast={() => {}}>
      {kind === 'roof' ? <boxGeometry /> : <octahedronGeometry />}
      <meshBasicMaterial color={color} toneMapped={false} />
    </instancedMesh>
  );
}
