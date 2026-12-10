import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { glowTexture } from './voxel';

const COLORS = ['#ff4f8b', '#ffb000', '#2fd6a3', '#3fa7ff', '#9b6bff', '#ff6b3d'];
const SPARKS = 70;
const BURSTS = 3;

/**
 * Fireworks over a spot: a few bursts that rise, open and fall, relaunched until `until`.
 * Each burst has its own material so it can fade; normal blending by day (additive light vanishes on a bright
 * sky), additive at night for the glow.
 */
export function Fireworks({ at, until, night }: { at: THREE.Vector3; until: number; night: number }) {
  return (
    <group>
      {Array.from({ length: BURSTS }, (_, b) => (
        <Burst key={b} index={b} at={at} until={until} night={night} />
      ))}
    </group>
  );
}

function Burst({ index, at, until, night }: { index: number; at: THREE.Vector3; until: number; night: number }) {
  const ref = useRef<THREE.Points>(null);
  const st = useRef({ born: -99 + index * 0.6 });
  const { geometry, vel } = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SPARKS * 3), 3));
    return { geometry: g, vel: new Float32Array(SPARKS * 3) };
  }, []);
  const material = useMemo(
    () => new THREE.PointsMaterial({ size: 0.55, map: glowTexture(), transparent: true, depthWrite: false, opacity: 0, color: COLORS[index % COLORS.length] }),
    [index],
  );
  useEffect(() => () => { geometry.dispose(); material.dispose(); }, [geometry, material]);
  material.blending = night > 0.5 ? THREE.AdditiveBlending : THREE.NormalBlending;
  material.size = night > 0.5 ? 0.6 : 1.1;

  useFrame((state, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05);
    const t = state.clock.elapsedTime;
    const s = st.current;
    const pos = geometry.attributes.position!.array as Float32Array;
    if (Date.now() < until && t - s.born > 1.7 + index * 0.35) {
      s.born = t;
      material.color.set(COLORS[Math.floor(Math.random() * COLORS.length)]!);
      const ox = at.x + (Math.random() - 0.5) * 3;
      const oy = at.y + 6 + Math.random() * 3;
      const oz = at.z + (Math.random() - 0.5) * 3;
      for (let i = 0; i < SPARKS; i++) {
        const u = Math.random() * 2 - 1;
        const a = Math.random() * Math.PI * 2;
        const r = Math.sqrt(1 - u * u);
        const speed = 3.5 + Math.random() * 2;
        const j = i * 3;
        vel[j] = r * Math.cos(a) * speed;
        vel[j + 1] = u * speed;
        vel[j + 2] = r * Math.sin(a) * speed;
        pos[j] = ox;
        pos[j + 1] = oy;
        pos[j + 2] = oz;
      }
    }
    const age = t - s.born;
    material.opacity = Math.max(0, 1 - age / 1.6);
    if (material.opacity <= 0) {
      if (ref.current) ref.current.visible = false;
      return;
    }
    if (ref.current) ref.current.visible = true;
    for (let i = 0; i < SPARKS; i++) {
      const j = i * 3;
      const vx = vel[j]! * 0.985;
      const vy = vel[j + 1]! - 3.2 * dt;
      const vz = vel[j + 2]! * 0.985;
      vel[j] = vx;
      vel[j + 1] = vy;
      vel[j + 2] = vz;
      pos[j] = pos[j]! + vx * dt;
      pos[j + 1] = pos[j + 1]! + vy * dt;
      pos[j + 2] = pos[j + 2]! + vz * dt;
    }
    geometry.attributes.position!.needsUpdate = true;
  });

  return <points ref={ref} geometry={geometry} material={material} frustumCulled={false} />;
}
