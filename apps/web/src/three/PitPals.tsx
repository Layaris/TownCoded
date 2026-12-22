import { useEffect, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { familiarFor, palKind, type PalKind } from '@towncoded/shared';
import { onPit } from './abyss';
import { familiarParts } from './models';
import type { PetAct } from './petMotion';
import type { Sparks } from './pitLook';
import { seats } from './fights';
import { Vox } from './Vox';
import { palSound } from '../pitSfx';

/** A familiar comes to help: it leaps out of its spirit, as tall as the room, does what it can, and is gone in a breath of light. */
const LASTS = 1.9;
interface Shown { id: number; model: string; legend: boolean; x: number; z: number; yaw: number; at: number }
/** Colour of what it brings. */
const GIFT: Record<PalKind, string> = { fox: '#ffab6b', cat: '#ff8fb0', crane: '#fff3c4', tanuki: '#b9e08a', crow: '#b7a4ff', deer: '#c6f2b0', wisp: '#7ad7ff', koi: '#6fd0ff', rabbit: '#ffe9a0' };

export function PitPals({ sparks }: { sparks: Sparks }) {
  const [shown, setShown] = useState<Shown[]>([]);
  const serial = useRef(0);
  useEffect(() => onPit((e, d) => {
    if (e.k !== 'pal') return;
    const near = [...d.foes.values()].sort((a, b) => Math.hypot(a.at.x - e.x, a.at.z - e.z) - Math.hypot(b.at.x - e.x, b.at.z - e.z))[0];
    const kind = palKind(e.model), color = GIFT[kind];
    setShown((l) => [...l.slice(-3), { id: ++serial.current, model: e.model, legend: d.v.who[e.who]?.pal?.stage === 3, x: e.x, z: e.z, yaw: near ? Math.atan2(near.at.x - e.x, near.at.z - e.z) : 0, at: performance.now() }]);
    palSound(kind);
    sparks.throw(90, e.x, 0.5, e.z, { color, wide: 5.5, up: 5, size: 0.3, fall: 1, life: 1.3, spread: 0.6 });
    // What it does is seen on whoever it touches.
    if (kind === 'crane' || kind === 'koi' || kind === 'tanuki' || kind === 'deer') {
      for (const h of d.v.who) {
        const s = h.state !== 'out' && seats.get(h.handle);
        if (s) sparks.throw(26, s.x, 0.4, s.z, { color, wide: 1.1, up: 3.6, size: 0.24, fall: -1.4, life: 1.2, spread: 0.6 });
      }
    } else for (const f of d.foes.values()) if (kind === 'fox' || f === near || Math.hypot(f.at.x - e.x, f.at.z - e.z) < 5.5) sparks.throw(18, f.at.x, 1.3, f.at.z, { color, wide: 2.4, up: 2.6, size: 0.24, fall: 2, life: 0.9 });
  }), [sparks]);
  return <>{shown.map((s) => <Pal key={s.id} s={s} onGone={() => setShown((l) => l.filter((o) => o.id !== s.id))} />)}</>;
}

function Pal({ s, onGone }: { s: Shown; onGone: () => void }) {
  const f = familiarFor(s.model), group = useRef<THREE.Group>(null), ring = useRef<THREE.Mesh>(null), gone = useRef(false);
  const act = useRef<PetAct>({ air: true, eager: 1 });
  useFrame(() => {
    const t = (performance.now() - s.at) / 1000, k = t / LASTS, g = group.current;
    if (k >= 1) {
      if (!gone.current) onGone();
      gone.current = true;
      return;
    }
    if (!g) return;
    // Up in a bound, still for a breath, then smaller and higher until it is light.
    const grow = Math.min(1, t / 0.28), leave = THREE.MathUtils.smoothstep(k, 0.72, 1);
    const size = 3.1 * (1 - (1 - grow) ** 3) * (1 - leave);
    g.scale.setScalar(Math.max(0.001, size));
    const leap = Math.sin(Math.min(1, t / 0.75) * Math.PI) * 1.5, far = 1.5 * THREE.MathUtils.smoothstep(t, 0, 0.75);
    g.position.set(s.x + Math.sin(s.yaw) * far, 0.25 + leap + leave * 2.4, s.z + Math.cos(s.yaw) * far);
    g.rotation.set(-Math.cos(Math.min(1, t / 0.75) * Math.PI) * 0.35 * (t < 0.75 ? 1 : 0), s.yaw, 0);
    act.current.air = t < 0.75;
    const r = ring.current!;
    r.scale.setScalar(0.4 + 6 * (1 - (1 - Math.min(1, t / 0.9)) ** 2));
    (r.material as THREE.MeshBasicMaterial).opacity = 0.7 * Math.max(0, 1 - t / 0.9);
  });
  return (
    <>
      <group ref={group} scale={0.001}><Vox act={act} model={`familiar:${f.species}:${f.color}${s.legend ? ':legend' : ''}`} parts={() => familiarParts(f.species, f.color, s.legend)} castShadow={false} /></group>
      <mesh ref={ring} position={[s.x, 0.05, s.z]} rotation-x={-Math.PI / 2} renderOrder={3}>
        <ringGeometry args={[0.86, 1, 56]} />
        <meshBasicMaterial color={GIFT[palKind(s.model)]} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </mesh>
    </>
  );
}
