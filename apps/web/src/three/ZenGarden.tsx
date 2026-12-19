import * as THREE from 'three';
import { useMemo } from 'react';
import { Vox } from './Vox';

const sandMaps = new Map<string,THREE.CanvasTexture>();
function sand(pattern: string) {
  const existing = sandMaps.get(pattern);
  if (existing) return existing;
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#f5deb5';
  ctx.fillRect(0,0,384,192);
  ctx.strokeStyle = '#d3b68c';
  ctx.lineWidth = 4;
  for (let i = -4; i < 24; i++) {
    ctx.beginPath();
    if (pattern === 'circles') ctx.ellipse(133,97,18*(i+5),12*(i+5),0,0,Math.PI*2);
    else for (let x = 0; x <= 384; x += 4) {
      const y = i*13 + (pattern === 'stream' ? Math.sin(x/49) * 30 : Math.sin(x/23) * 9);
      ctx.lineTo(x,y);
    }
    ctx.stroke();
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  sandMaps.set(pattern,map);
  return map;
}
export function ZenGarden({ pattern }: { pattern: string }) {
  const map = useMemo(() => sand(pattern), [pattern]);
  return <group>
    <Vox model="sand-tray" parts={() => [[-5.6,0,-2.8,11.2,.65,5.6,'#8a5132'],[-5.3,.64,-2.5,10.6,.1,5,'#e6bf92']]} />
    <mesh rotation={[-Math.PI/2,0,0]} position={[0,.095,0]} receiveShadow>
      <planeGeometry args={[1.32,.62]} /><meshStandardMaterial map={map} />
    </mesh>
    {([[-.24,.07,.19],[-.43,-.03,.1],[.38,-.12,.13]] as const).map(([x,z,r],i) =>
      <mesh key={i} position={[x,.117,z]} scale={[r,r*(i===0 ? 1.25 : .62),r*.7]} rotation={[.2,i*2,.15]} castShadow>
        <dodecahedronGeometry args={[1,0]}/><meshStandardMaterial color={i === 1 ? '#88995d' : '#686472'} flatShading />
      </mesh>)}
  </group>;
}
