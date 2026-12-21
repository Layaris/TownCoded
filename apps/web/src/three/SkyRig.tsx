import { useLayoutEffect, useRef, type MutableRefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Vector3, type Group, type PerspectiveCamera } from 'three';
import type { WorldSnapshot } from '@towncoded/shared';
import { plotToWorld, plotPlacement, islandReach } from './layout';
import type { SkyView } from './skyPlay';
import { treeGrowth } from './treeGrowth';
import { useReducedMotion } from './useReducedMotion';
export type SkyRef = MutableRefObject<SkyView>;
export function SkyRig({ view, world, lightweight }: { view: SkyRef; world: WorldSnapshot; lightweight: boolean }) {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const moon = useRef<Group>(null);
  const reduce = useReducedMotion();
  const radius = islandReach(world.island.rings ?? 0);
  const treeScale = 0.94 + 0.014 * treeGrowth(world.island.completed, []).level;
  const plot = world.plots.find((p) => p.home > 0) ?? world.plots[0];
  useLayoutEffect(() => {
    const pos = camera.position.clone(),
      q = camera.quaternion.clone(),
      zoom = camera.zoom;
    return () => {
      camera.position.copy(pos);
      camera.quaternion.copy(q);
      camera.zoom = zoom;
      camera.updateProjectionMatrix();
    };
  }, [camera]);
  const target = new Vector3();
  useFrame(() => {
    if (!moon.current) return;
    const { mode, level, x, y, progress } = view.current;
    moon.current.visible = mode === 'moon';
    const zoom = Math.min(1, Math.max(0.38, camera.aspect * 1.45));
    if (camera.zoom !== zoom) {
      camera.zoom = zoom;
      camera.updateProjectionMatrix();
    }
    if (mode === 'moon') {
      let yaw = 0.64,
        dist = 15;
      target.set(0, 8.42 * treeScale, 0);
      if (level === 1 && plot) {
        target.copy(plotToWorld(plot.slot, 0, -1.1)).setY(([1.6, 2.34, 2.34, 3.21, 4.6][plot.home] ?? 2.34) + 0.66);
        yaw = plotPlacement(plot.slot).ry + 0.42;
        dist = 7.5;
      } else if (level === 2 || level === 1) {
        yaw = level === 2 ? 0.57 : 3.98;
        target.set(Math.sin(yaw) * radius, 3.6, Math.cos(yaw) * radius);
        yaw += 0.38;
        dist = 14;
      }
      // The light and the viewpoint are collinear with the landmark only at the solution.
      const pitch = level === 2 ? -0.085 : -0.055;
      camera.position.setFromSphericalCoords(dist, Math.PI / 2 - pitch - y, yaw + x).add(target);
      moon.current.position.setFromSphericalCoords(-dist * 0.75, Math.PI / 2 - pitch, yaw).add(target);
      moon.current.scale.setScalar(dist * 0.115);
    } else {
      const yaw = 0.57 + (reduce || lightweight ? 0 : progress * 1.5);
      camera.position.set(Math.sin(yaw) * radius * 1.8, radius * 0.87, Math.cos(yaw) * radius * 1.8);
      target.set(0, radius * 0.31, 0);
    }
    camera.lookAt(target);
    moon.current.quaternion.copy(camera.quaternion);
  });
  return (
    <group ref={moon}>
      {[
        [1.48, 0.08],
        [1.26, 0.16],
        [1, 1],
      ].map(([size, opacity], i) => (
        <mesh key={i} renderOrder={200 + i}>
          <circleGeometry args={[size, 64]} />
          <meshBasicMaterial
            transparent
            depthWrite={false}
            depthTest={false}
            color="#ffebae"
            opacity={opacity}
            toneMapped={false}
            fog={false}
          />
        </mesh>
      ))}
      {[
        [0.32, 0.3, 0.19],
        [-0.28, -0.43, 0.15],
        [0.43, -0.08, 0.09],
        [-0.54, 0.18, 0.07],
      ].map(([a, b, r], i) => (
        <mesh key={i} position={[a!, b!, 0]} renderOrder={204}>
          <circleGeometry args={[r, 24]} />
          <meshBasicMaterial
            transparent
            opacity={0.26}
            color="#dcad6c"
            depthWrite={false}
            depthTest={false}
            toneMapped={false}
            fog={false}
          />
        </mesh>
      ))}
    </group>
  );
}
