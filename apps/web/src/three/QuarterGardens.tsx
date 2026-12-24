import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as T from 'three';
import type { PlotView, SeasonTheme } from '@towncoded/shared';
import { plotToWorld, WORK_PLACES } from './layout';
import { flowerShape, tuftShape, wingShape } from './gardenShapes';
import { glowTexture, mistTexture } from './voxel';
import { thinMaterial } from './thin';
import { useReducedMotion } from './useReducedMotion';

const seasonal = {
  sakura: ['#ff9dbb', '#fff0ee', '#f584a8'], matsuri: ['#ffd84f', '#fff4d0', '#ff9d6b'], momiji: ['#f36f44', '#ffc45e', '#e0523f'], yuki: ['#e4f5ff', '#ffffff', '#cfe8fa'],
};
/** In each bed. */
const LEAVES = 5, BLOOMS = 6;
const grass = ['#6aa656', '#83b559', '#5a9c62'];
const wing = ['#fff3b1', '#ff9855', '#67d8ef'];

/** One draw for all borders, one for the pollinators, one for roof contact, one for steam.
 * Lighter devices keep the static garden, without particle or wind updates. */
export function QuarterGardens({
  plots,
  season,
  night,
  lite,
  island,
  works,
  cloudy,
}: {
  plots: PlotView[];
  season: SeasonTheme;
  night: number;
  lite: boolean;
  island: number;
  works: string[];
  cloudy: boolean;
}) {
  const flowers = useRef<T.InstancedMesh>(null),
    leaves = useRef<T.InstancedMesh>(null),
    wings = useRef<T.InstancedMesh>(null);
  const shadows = useRef<T.InstancedMesh>(null),
    steam = useRef<T.InstancedMesh>(null);
  const cloud = useRef<T.Mesh>(null);
  const still = useReducedMotion();
  const key = plots.map((p) => p.slot + ':' + p.home).join();
  const spots = useMemo(
    () =>
      plots.map((p) => ({
        edge: plotToWorld(p.slot, -2.27, 1.79),
        center: plotToWorld(p.slot, 0, -1.1),
        kind: (Math.floor(p.slot / 4) + island) % 3,
        home: p.home,
      })),
    [key, island],
  );
  const pots = useMemo(() => ['onsen', 'ramen_alley'].filter((id) => works.includes(id)).map((id) => WORK_PLACES[id]!), [works]);
  const helper = useMemo(() => new T.Object3D(), []);
  const state = useRef({ key: '', next: 0 });
  const swarm = season !== 'yuki' && !lite && night < 0.4 ? Math.min(8, spots.length) : 0;
  useFrame(({ clock, camera }) => {
    if (!flowers.current || !leaves.current || !shadows.current) return;
    const s = state.current;
    const stamp = [key, season, island, swarm, pots.length, still, lite, cloudy].join('|');
    const init = s.key !== stamp;
    if (!init && (lite || still || clock.elapsedTime < s.next)) return;
    s.key = stamp;
    s.next = clock.elapsedTime + 0.05;
    const t = still || lite ? 0 : clock.elapsedTime;
    const put = (m: T.InstancedMesh, i: number, c?: string) => {
      helper.updateMatrix();
      m.setMatrixAt(i, helper.matrix);
      if (init && c) m.setColorAt(i, new T.Color(c));
    };
    spots.forEach(({ edge, center, kind, home }, i) => {
      for (let j = 0; j < LEAVES + BLOOMS; j++) {
        const a = j * 2.4 + i;
        const bloom = j >= LEAVES;
        const sway = Math.sin(t * 1.85 + i + j * 0.2) * 0.17;
        const h = 0.16 + 0.046 * kind + 0.02 * Math.sin(i + j);
        // Wide and uneven: the tallest flowers in the middle, small ones at the foot.
        const away = bloom ? 0.05 + 0.033 * (j - LEAVES) : 0.13;
        helper.position.set(edge.x + away * 1.25 * Math.cos(a) + sway * 0.1, h * (2.05 - away * 3.2), edge.z + away * Math.sin(a));
        helper.rotation.set(0.13 * Math.cos(a), a, sway + (bloom ? 0.08 : 0.6));
        if (bloom) {
          helper.rotation.set(0.35 * Math.sin(a), a, sway + 0.3 * Math.cos(a));
          helper.scale.setScalar(0.17 - 0.012 * (j - LEAVES));
          put(flowers.current!, BLOOMS * i + j - LEAVES, seasonal[season][(i + j) % 3]);
        } else {
          helper.position.y = 0;
          helper.rotation.set(0, a, sway * 0.6);
          helper.scale.set(0.24, h * 1.8, 0.24);
          put(leaves.current!, LEAVES * i + j, season === 'yuki' ? '#89acaa' : grass[kind]);
        }
      }
      if (init) {
        helper.position.copy(center);
        helper.position.y = 0.024;
        helper.rotation.set(-Math.PI / 2, 0, 0);
        const width = home === 0 ? 2.96 : home >= 3 ? 5.7 : 4.66;
        helper.scale.set(width, width * 0.9, 1);
        put(shadows.current!, i);
      }
      if (wings.current && i < swarm) {
        const phase = i * 3.7 + t;
        for (let k = 0; k < 2; k++) {
          const side = k ? 1 : -1;
          helper.position.set(edge.x + 0.6 * Math.cos(phase), 0.88 + 0.21 * Math.sin(phase * 2), edge.z + 0.43 * Math.sin(phase));
          helper.scale.set(side * 0.15, 0.15, 0.15);
          // It looks where it goes (its head is on -z) and beats its wings around the body.
          helper.rotation.set(0.25, Math.atan2(0.6 * Math.sin(phase), -0.43 * Math.cos(phase)), side * (0.45 + 0.78 * Math.sin(t * 13 + i)), 'YXZ');
          put(wings.current, 2 * i + k, wing[kind]);
        }
      }
    });
    if (steam.current)
      pots.forEach((p, i) => {
        for (let j = 0; j < 6; j++) {
          const phase = (t * 0.27 + j / 6) % 1;
          helper.position.set(
            p.x + phase * 0.58 + 0.15 * Math.sin(t + j),
            (p === WORK_PLACES.onsen ? 0.78 : 2.4) + phase * 1.85,
            p.z,
          );
          helper.quaternion.copy(camera.quaternion);
          helper.rotateZ(j * 1.9 + phase * (j % 2 ? 0.9 : -0.9));
          helper.scale.setScalar(1.3 * Math.sin(phase * Math.PI) * (0.55 + phase * 0.6));
          put(steam.current!, i * 6 + j);
        }
      });
    for (const m of [flowers.current, leaves.current, wings.current, shadows.current, steam.current])
      if (m) {
        m.instanceMatrix.needsUpdate = true;
        if (init && m.instanceColor) m.instanceColor.needsUpdate = true;
      }
    if (cloud.current) cloud.current.position.set(Math.sin(t * 0.108) * 10, 0.032, Math.cos(t * 0.15) * 7);
  });
  if (!spots.length) return null;
  const idle = { frustumCulled: false, raycast: () => {} };
  return (
    <>
      <instancedMesh ref={flowers} args={[undefined, undefined, spots.length * BLOOMS]} {...idle}>
        <primitive object={flowerShape()} attach="geometry" />
        <primitive object={thinMaterial(true)} attach="material" />
      </instancedMesh>
      <instancedMesh ref={leaves} args={[undefined, undefined, spots.length * LEAVES]} {...idle}>
        <primitive object={tuftShape(9, 0.055)} attach="geometry" />
        <primitive object={thinMaterial(true)} attach="material" />
      </instancedMesh>
      <instancedMesh ref={shadows} args={[undefined, undefined, spots.length]} {...idle}>
        <planeGeometry />
        <meshBasicMaterial map={glowTexture()} transparent opacity={0.52} color="#29273e" depthWrite={false} />
      </instancedMesh>
      {swarm > 0 && (
        <instancedMesh ref={wings} args={[undefined, undefined, swarm * 2]} {...idle}>
          <primitive object={wingShape()} attach="geometry" />
          <primitive object={thinMaterial(true)} attach="material" />
        </instancedMesh>
      )}
      {!lite && pots.length > 0 && (
        <instancedMesh ref={steam} args={[undefined, undefined, pots.length * 6]} {...idle}>
          <planeGeometry />
          <meshBasicMaterial map={mistTexture()} transparent opacity={0.62} color="#fff8ed" depthWrite={false} />
        </instancedMesh>
      )}
      {!lite && cloudy && (
        <mesh ref={cloud} rotation-x={-Math.PI / 2} raycast={() => {}}>
          <planeGeometry args={[17, 10]} />
          <meshBasicMaterial map={glowTexture()} transparent opacity={0.22} color="#293748" depthWrite={false} />
        </mesh>
      )}
    </>
  );
}
