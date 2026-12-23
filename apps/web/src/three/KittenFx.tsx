import { Suspense, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { TAU, ease } from './fightShapes';
import { stepAt, type PlanFloor } from './homePlan';
import { useKitten } from './kitten';
import { petParts } from './models';
import { YoungPet } from './PetDetails';
import type { PetAct } from './petMotion';
import { Rising } from './TogetherFx';
import { Vox } from './Vox';
import { walkers } from './walkers';

const seconds = () => performance.now() / 1000;
/** A kitten: half the size of a grown cat. */
const SMALL = 0.62;
const inside = (f: PlanFloor, x: number, z: number) => x > f.x0 - 1 && x < f.x1 + 1 && Math.abs(z - f.z) < 10;

/** The kitten in the rooms: seen only by who hid it or has just found it. A call leaves small prints toward its voice. */
export function KittenFx({ me, f }: { me: string; f: PlanFloor }) {
  const k = useKitten();
  if (!k) return null;
  const { news, since } = k;
  if ('yaw' in news) return <Prints key={since} me={me} yaw={news.yaw} born={since} color={news.how === 'hot' ? '#ff7d5c' : news.how === 'warm' ? '#ffc25e' : '#a9d8ff'} />;
  if (!('at' in news) || !news.at || !inside(f, ...news.at)) return null;
  return <Suspense fallback={null}><Cat x={news.at[0]} y={stepAt(f, ...news.at)} z={news.at[1]} joy={news.how === 'found' ? since : null} me={me} /></Suspense>;
}

function Cat({ x, y, z, joy, me }: { x: number; y: number; z: number; joy: number | null; me: string }) {
  const group = useRef<THREE.Group>(null);
  const act = useRef<PetAct>({});
  useFrame((_, dt) => {
    const g = group.current, w = walkers.get(me);
    if (!g) return;
    const t = joy == null ? 9 : seconds() - joy, yaw = w ? Math.atan2(w.x - x, w.z - z) : 0;
    // Found: out of its corner with a turn and jumps of joy; afterwards it sits and looks at its friend.
    act.current.mood = t < 3 ? 'joy' : null;
    act.current.look = { yaw, up: 0.8 };
    g.scale.setScalar(SMALL * (joy == null ? 1 : 0.2 + 0.8 * ease(t / 0.35)));
    if (t < 0.75) g.rotation.y = yaw + (1 - ease(t / 0.75)) * TAU;
    else g.rotation.y += Math.atan2(Math.sin(yaw - g.rotation.y), Math.cos(yaw - g.rotation.y)) * (1 - Math.exp(-dt * 4));
  });
  return (
    <>
      <group ref={group} position={[x, y, z]}><YoungPet.Provider value={1}><Vox model="pet:neko:in" parts={() => petParts('neko')} act={act} /></YoungPet.Provider></group>
      {joy != null && <Rising text={['♥', '♪']} at={{ x, y: y + 0.7, z }} colors={['#ff7fa3', '#ffd15c', '#ff9ec0']} born={joy} n={7} lasts={2.6} size={0.46} />}
    </>
  );
}

/** One soft pad and four toes, flat on the floor. */
const paw = (() => {
  let g: THREE.ShapeGeometry | null = null;
  return () => {
    if (g) return g;
    const pads = [[0, -0.05, 0.1, 0.082], [-0.12, 0.06, 0.042, 0.052], [-0.045, 0.125, 0.042, 0.055], [0.045, 0.125, 0.042, 0.055], [0.12, 0.06, 0.042, 0.052]] as const;
    g = new THREE.ShapeGeometry(pads.map(([x, y, w, h]) => {
      const s = new THREE.Shape();
      s.absellipse(x, y, w, h, 0, TAU);
      return s;
    }), 12);
    // Toes toward +z.
    g.rotateX(-Math.PI / 2).rotateY(Math.PI);
    return g;
  };
})();
const PRINTS = 5;
function Prints({ me, yaw, born, color }: { me: string; yaw: number; born: number; color: string }) {
  const group = useRef<THREE.Group>(null);
  const from = useMemo(() => {
    const w = walkers.get(me);
    return w ? { x: w.x, z: w.z } : null;
  }, [me]);
  const mats = useMemo(() => Array.from({ length: PRINTS }, () => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4 })), [color]);
  useFrame(() => {
    const t = seconds() - born;
    group.current?.children.forEach((p, i) => {
      const s = t - i * 0.13;
      p.visible = s > 0 && t < 3.2;
      p.scale.setScalar(1.35 * (0.6 + 0.4 * ease(s / 0.18)));
      mats[i]!.opacity = 0.95 * Math.min(1, s / 0.12) * (1 - ease((t - 1.9 - i * 0.12) / 0.8));
    });
  });
  if (!from) return null;
  const sx = Math.sin(yaw), sz = Math.cos(yaw);
  return (
    <group ref={group}>
      {mats.map((m, i) => {
        const far = 0.75 + i * 0.42, side = i % 2 ? 0.13 : -0.13;
        return <mesh key={i} geometry={paw()} material={m} visible={false} position={[from.x + sx * far + sz * side, 0.03, from.z + sz * far - sx * side]} rotation={[0, yaw, 0]} renderOrder={3} raycast={() => null} />;
      })}
    </group>
  );
}
