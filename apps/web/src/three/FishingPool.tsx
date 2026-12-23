import { useEffect, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import type { Group } from 'three';
import { AquariumFishModel } from './AquariumFishModel';
import { GraphicAsset } from './GraphicAsset';
import { useReducedMotion } from './useReducedMotion';
import { Release } from './Release';

type Phase = 'idle' | 'waiting' | 'bite' | 'reeling';

/** Shoal under the float, decorative only. The server still picks the species at reel time. */
function Shoal({ phase }: { phase: Phase }) {
  const ref = useRef<Group>(null);
  const time = useRef(0);
  useFrame((_,dt) => {
    if (!ref.current) return;
    const bite = phase === 'bite';
    time.current += Math.min(dt,.08) * (bite ? 2.4 : 1);
    const t = time.current;
    ref.current.children.forEach((fish,i) => {
      const a = t*(.83+.16*i)+i*2.7;
      const x = (bite ? .26 : .95) * Math.sin(a);
      const z = (bite ? .12 : .32) * Math.cos(a);
      fish.position.set(x, Math.sin(a*2)*.04, z);
      fish.rotation.set(.05,Math.atan2(Math.cos(a),-.36*Math.sin(a))+.19*Math.sin(9*a), .09*Math.sin(4*a));
    });
  });
  return <group ref={ref}>
    <group scale={1.55}><AquariumFishModel id="koi"/></group>
    <group scale={1.15}><AquariumFishModel id="medaka"/></group>
    <group><AquariumFishModel id="yamame"/></group>
  </group>;
}

export function FishingPool({ phase }: { phase: Phase }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [visible, setVisible] = useState(false);
  const reduced = useReducedMotion();
  useEffect(() => {
    const el = ref.current;
    if (!el || reduced) return;
    const observer = new IntersectionObserver(entries => setVisible(!!entries[0]?.isIntersecting));
    observer.observe(el);
    return () => observer.disconnect();
  }, [reduced]);
  if (reduced || typeof WebGL2RenderingContext === 'undefined') return null;
  try { if (localStorage.getItem('tc_quality') === 'lite') return null; } catch { /* storage disabled */ }
  const active = phase === 'waiting' || phase === 'bite';
  return <span className="fishing-shoal" ref={ref} aria-hidden="true">
    {visible && <GraphicAsset fallback={null}>
      <Canvas camera={{ position:[0,1.85,1.1], fov:36 }} dpr={1} gl={{ antialias:true, alpha:true }}
        frameloop={active ? 'always' : 'demand'} fallback={null}>
        <Release />
        <hemisphereLight args={['#ffffeb','#338993',2]}/>
        <directionalLight position={[1,4,3]} intensity={2}/>
        <Shoal phase={phase}/>
      </Canvas>
    </GraphicAsset>}
  </span>;
}
