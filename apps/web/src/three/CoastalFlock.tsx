import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { InstancedMesh, Object3D } from 'three';
import { useReducedMotion } from './useReducedMotion';

// Five gulls, bodies and articulated wings share a single draw call.
export function CoastalFlock({ reach }: { reach: number }) {
  const flock = useRef<InstancedMesh>(null);
  const part = useMemo(() => new Object3D(), []);
  const reduced = useReducedMotion();
  useFrame(({clock}) => {
    if (!flock.current) return;
    const t = clock.elapsedTime;
    for (let i=0; i<5; i++) {
      const angle = t*.117 + i*.125;
      const radius = reach + 1 + 2*Math.sin(i*4 + t*.24);
      const x = radius*Math.cos(angle), z = radius*Math.sin(angle);
      const y = 4.5 + i*.45 + .7*Math.sin(t*.82+i);
      const flap = .22 + Math.sin(t*7+i)*Math.max(0, Math.sin(t*1.2+i))*.6;
      for (let side=-1;side<=1;side++) {
        const offset = side*.34*Math.cos(flap);
        part.position.set(x+offset*Math.cos(angle),y+Math.abs(side)*.34*Math.sin(flap),z+offset*Math.sin(angle));
        part.rotation.set(0,-angle,side*flap,'YXZ');
        if (side) part.scale.set(.67, .065, .18);
        else part.scale.set(.16, .15, .53);
        part.updateMatrix();
        flock.current.setMatrixAt(i*3+side+1,part.matrix);
      }
    }
    flock.current.instanceMatrix.needsUpdate=true;
  });
  return reduced ? null : <instancedMesh args={[undefined,undefined,15]} ref={flock} frustumCulled={false} raycast={()=>{}}>
    <boxGeometry/><meshStandardMaterial color="#fff8e5"/>
  </instancedMesh>;
}
