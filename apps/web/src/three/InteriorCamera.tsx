import { BookHouse } from './BookHouse';
import { useState, useLayoutEffect, useRef } from 'react';
import { useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import type { OrbitControls as OrbitImpl } from 'three-stdlib';
import * as THREE from 'three';

const normalView = new THREE.Vector3(0, 0.86, 0.18);
const direction = new THREE.Vector3(4.6, 3.25, 7.8).normalize();
const up = new THREE.Vector3(0, 1, 0);
const right = new THREE.Vector3().crossVectors(up, direction).normalize();
const cameraUp = new THREE.Vector3().crossVectors(direction, right).normalize();

/** Frame all eight corners on first view; keep an owner's chosen orbit and zoom on resize. */
const closeView = new THREE.Vector3(0,.89,1.45);
export function InteriorCamera({ book, width, walk, plan, inspecting }: { book:number; width: number; walk: boolean; plan: boolean; inspecting?:boolean }) {
  const [done,complete]=useState(0);
  const opening=book>done && !inspecting && !plan;
  const target=inspecting?closeView:normalView;
  const { camera, size } = useThree();
  const orbit = useRef<OrbitImpl>(null);
  const previous = useRef(0);
  useLayoutEffect(() => {
    if (!(camera instanceof THREE.PerspectiveCamera) || !size.width || !size.height) return;
    const tanY = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
    const tanX = (tanY * size.width) / size.height;
    if (plan) {
      camera.position.set(0, 2.35 + 1.09 * Math.max((width/2+.12)/tanX, 2/tanY), .22);
      camera.lookAt(0,0,.21);
      previous.current = 0;
      return;
    }
    let distance = 0;
    for (const x of [-width / 2 - 0.1, width / 2 + 0.1])
      for (const y of [-0.18, 2.29])
        for (const z of [-1.62, 2.04]) {
          const p = new THREE.Vector3(x, y, z).sub(target);
          distance = Math.max(
            distance,
            p.dot(direction) + Math.max(Math.abs(p.dot(right)) / tanX, Math.abs(p.dot(cameraUp)) / tanY),
          );
        }
    distance = inspecting ? Math.max(3.9,1.1/tanX) : distance*1.075;
    const offset = previous.current
      ? camera.position
          .clone()
          .sub(target)
          .multiplyScalar(distance / previous.current)
      : direction.clone().multiplyScalar(distance);
    camera.position.copy(target).add(offset);
    camera.lookAt(target);
    if (orbit.current) {
      orbit.current.maxDistance = Math.max(13, distance * 1.5);
      orbit.current.target.copy(target);
      orbit.current.update();
    }
    previous.current = distance;
  }, [width, camera, size.width, size.height, walk, plan, inspecting, target]);
  return <>
    {opening && <BookHouse key={book} width={width} target={target} finish={()=>complete(book)}/>}
    {walk && !plan && (
    <OrbitControls
      ref={orbit} enabled={!opening}
      target={target}
      enablePan={false}
      minDistance={3}
      minPolarAngle={0.25}
      maxPolarAngle={1.35}
      minAzimuthAngle={-0.15}
      maxAzimuthAngle={1.45}
      enableDamping
    />
  )}</>;
}
