import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { DoubleSide, MathUtils, type Group, type MeshBasicMaterial, type Vector3 } from 'three';
import { useReducedMotion } from './useReducedMotion';

const turn = Math.PI * 2;
const noPointer = () => {};

/** An arrival marker for a district-map destination, separate from a selected spirit. */
export function MapFocus({ at, height, radius, night }: { at: Vector3; height: number; radius: number; night: number }) {
  const marker = useRef<Group>(null);
  const pointer = useRef<Group>(null);
  const ink = useRef<MeshBasicMaterial>(null);
  const core = useRef<MeshBasicMaterial>(null);
  const elapsed = useRef(0);
  const reduced = useReducedMotion();
  useEffect(() => {
    elapsed.current = 0;
    if (marker.current) marker.current.visible = true;
  }, [at]);

  useFrame((_, delta) => {
    elapsed.current += Math.min(delta, .065);
    const time = elapsed.current;
    const fade = 1 - MathUtils.smoothstep(time, 5.8, 7.3);
    if (marker.current) marker.current.visible = fade > 0;
    if (ink.current) ink.current.opacity = fade * .62;
    if (core.current) core.current.opacity = fade * .92;
    if (pointer.current) {
      pointer.current.position.y = height + (reduced ? 0 : .09 * Math.sin(time * 3));
      pointer.current.rotation.y = reduced ? .26 : .26 + .30 * Math.sin(time * 1.25);
      pointer.current.visible = fade > .08;
    }
  });

  return (
    <group ref={marker} name="District map destination" position={[at.x, .066, at.z]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} raycast={noPointer}>
        <ringGeometry args={[radius - .09, radius, 48]} />
        <meshBasicMaterial ref={ink} color={night > .45 ? '#d0ece3' : '#2e7767'} transparent opacity={.62} depthWrite={false} toneMapped={false} />
      </mesh>
      {[0, 1, 2, 3].map((side) => (
        <mesh key={side} rotation={[-Math.PI / 2, 0, 0]} raycast={noPointer}>
          <ringGeometry args={[radius - .126, radius + .028, 10, 1, side * turn / 4 + .22, .41]} />
          <meshBasicMaterial color="#e2b878" depthWrite={false} toneMapped={false} />
        </mesh>
      ))}
      <group ref={pointer} position-y={height}>
        <mesh scale={[.82, 1.27, .62]} raycast={noPointer}>
          <octahedronGeometry args={[.205]} />
          <meshBasicMaterial ref={core} color="#d0aa68" transparent opacity={.92} depthWrite={false} toneMapped={false} />
        </mesh>
        <mesh position-y={.048} scale={[.71, 1, .53]} raycast={noPointer}>
          <octahedronGeometry args={[.161]} />
          <meshBasicMaterial color="#ffe8ad" side={DoubleSide} toneMapped={false} />
        </mesh>
      </group>
    </group>
  );
}
