import { onStage } from './onStage';
import { createContext, useMemo, useRef, type RefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { PetCharm } from '@towncoded/shared';
import { useReducedMotion } from './useReducedMotion';

export const HomeSpirits = createContext<Map<string, THREE.Group> | null>(null);
export const PetCoat = createContext(0);
export const YoungPet = createContext(0);

function petShape(charm: PetCharm) {
  const shape = new THREE.Shape();
  if (charm === 'crown') {
    shape.moveTo(-.86, -.52);
    for (const [x, y] of [[-.99,.52],[-.38,.1],[0,.9],[.38,.1],[.99,.52],[.86,-.52]] as const) shape.lineTo(x,y);
  } else {
    const count = charm === 'star' ? 10 : 60;
    for (let i = 0; i < count; i++) {
      const angle = 2 * Math.PI * i / count;
      const r = charm === 'star' ? (i % 2 ? .48 : 1) : .79 + .21 * Math.cos(5 * angle);
      const x = Math.sin(angle) * r, y = Math.cos(angle) * r;
      if (i === 0) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    }
  }
  shape.closePath();
  return new THREE.ExtrudeGeometry(shape, { depth: .16, bevelSize: .055, bevelThickness: .045, bevelSegments: 1 });
}
const charms = { star: petShape('star'), flower: petShape('flower'), crown: petShape('crown') };
const charmColors = { flower: '#ff99b7', star: '#8bdeff', crown: '#ffc253' };

/** A small floating omamori stays clear of the ears and beaks of all species. */
export function PetCharmMesh({ charm, height }: { charm: Exclude<PetCharm,'none'>; height: number }) {
  const ref = useRef<THREE.Group>(null);
  const reduced = useReducedMotion();
  useFrame(frame => {
    const {camera,clock}=frame;
    const g=ref.current;
    if(!g || !onStage(frame,g,1))return;
    g.lookAt(camera.position);
    g.position.y = height + (reduced ? 0 : Math.sin(clock.elapsedTime * 2.7) * .045);
  });
  return <group ref={ref} position={[0,height,0]} scale={.155}>
    <mesh geometry={charms[charm]}>
      <meshStandardMaterial color={charmColors[charm]} emissive={charmColors[charm]} emissiveIntensity={.36} roughness={.38}/>
    </mesh>
    <mesh position={[0,0,.2]}><octahedronGeometry args={[.29,1]}/><meshStandardMaterial color="#fff1ac" emissive="#ffc14c" emissiveIntensity={.4}/></mesh>
  </group>;
}

let paw: THREE.CanvasTexture | undefined;
function pawMap() {
  if (paw) return paw;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff';
  for (const [x,y,r] of [[32,42,16],[12,25,8],[31,15,8],[51,25,8]] as const) {
    ctx.beginPath(); ctx.arc(x,y,r,0,Math.PI*2); ctx.fill();
  }
  return paw = new THREE.CanvasTexture(canvas);
}
const PAWS = 6;
/** One instanced draw per nearby pet. Stamps are in world coordinates and shrink as they fade. */
export function PawTrail({ pet, snowy }: { pet: RefObject<THREE.Group | null>; snowy: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const s = useMemo(() => ({
    last: new THREE.Vector3(), next: 0, init: false, tmp: new THREE.Object3D(),
    steps: Array.from({ length: PAWS }, () => ({ at: -99, x: 0, z: 0, yaw: 0 })),
  }), []);
  useFrame(frame => {
    const {camera,clock}=frame;
    const g = pet.current, mesh = ref.current;
    if (!g || !mesh) return;
    const p = g.position;
    mesh.visible = camera.position.distanceToSquared(p) < 24 ** 2 && onStage(frame,g,3);
    if (!mesh.visible) { s.init = false; return; }
    const t = clock.elapsedTime;
    if (!s.init) { s.last.copy(p); s.init = true; }
    if (Math.hypot(s.last.x - p.x, s.last.z - p.z) > .27 && p.y < .12) {
      const print = s.steps[s.next % PAWS]!;
      const side = s.next++ % 2 ? .072 : -.072;
      print.x = p.x + Math.cos(g.rotation.y) * side;
      print.z = p.z - Math.sin(g.rotation.y) * side;
      print.yaw = g.rotation.y;
      print.at = t;
      s.last.copy(p);
    }
    let count = 0;
    for (const print of s.steps) {
      const life = 1 - (t - print.at) / (snowy ? 5 : 2.4);
      if (life <= 0) continue;
      s.tmp.position.set(print.x,.018,print.z);
      s.tmp.rotation.set(-Math.PI/2, Math.PI + print.yaw, 0, 'YXZ');
      s.tmp.scale.setScalar(.15 * Math.min(1,life*2));
      s.tmp.updateMatrix();
      mesh.setMatrixAt(count++,s.tmp.matrix);
    }
    mesh.count = count;
    if (count) mesh.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={ref} args={[undefined,undefined,PAWS]} frustumCulled={false} raycast={() => {}}>
    <planeGeometry />
    <meshBasicMaterial map={pawMap()} color={snowy ? '#8495bb' : '#4f3e39'} transparent opacity={.43} depthWrite={false} />
  </instancedMesh>;
}
