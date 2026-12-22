import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { FireworkShow } from './Fireworks';
import { FESTIVAL_MASTS } from './layout';
import { pour, pouredMaterial, usePour } from './poured';
import { glowTexture } from './voxel';
import { useReducedMotion } from './useReducedMotion';

const PIECES = ['mast', 'festoon'] as const;
const DYES = { 'dye-a': '#ff6552', 'dye-b': '#ffc861', 'dye-c': '#ff8fb0' };
/** Like `festoon` in scripts/places/square.mjs: a cord 5.68 long with six lanterns. */
const LONG = 5.68, HIGH = 3.42, lanternAt = (i: number) => { const x = LONG * ((i + .5) / 6 - .5); return [x, -.62 * (1 - (2 * x / LONG) ** 2) - .42] as const; };

/** A festival: six masts behind the lamps of the path, cords of paper lanterns between them, fireworks after dark. Three draw calls. */
export function FestivalFx({ night }: { night: number }) {
  const piece = usePour('piazza', PIECES), calm = useReducedMotion();
  const [shape, halo] = useMemo(() => {
    const step = new THREE.Object3D(), v = new THREE.Vector3(), at: number[] = [], colors: number[] = [];
    const spots = FESTIVAL_MASTS.flatMap((a, i) => {
      const b = FESTIVAL_MASTS[(i + 1) % FESTIVAL_MASTS.length]!, put = (x: number, y: number, z: number, yaw: number) => {
        step.position.set(x, y, z); step.rotation.set(0, yaw, 0); step.updateMatrix();
        return step.matrix.clone();
      };
      const cord = put((a.x + b.x) / 2, HIGH, (a.z + b.z) / 2, Math.atan2(-(b.z - a.z), b.x - a.x));
      for (let n = 0; n < 6; n++) {
        const [x, y] = lanternAt(n);
        v.set(x, y, 0).applyMatrix4(cord).toArray(at, at.length);
        new THREE.Color(Object.values(DYES)[n % 3]!).toArray(colors, colors.length);
      }
      return [
        { piece: piece('mast'), at: put(a.x, 0, a.z, Math.atan2(a.x, a.z)), dyes: DYES },
        { piece: piece('festoon'), at: cord, dyes: DYES },
      ];
    });
    const glow = new THREE.BufferGeometry();
    glow.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
    glow.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    return [pour(spots), glow];
  }, [piece]);
  useEffect(() => () => { shape.dispose(); halo.dispose(); }, [shape, halo]);
  const shine = useMemo(() => new THREE.PointsMaterial({ size: 1.9, map: glowTexture(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), []);
  useEffect(() => () => shine.dispose(), [shine]);
  useFrame(({ clock }) => { shine.opacity = night * (calm ? .5 : .5 + .05 * Math.sin(clock.elapsedTime * 2.1)); });
  const place = useMemo(() => (out: THREE.Vector4) => {
    const a = Math.random() * Math.PI * 2, r = 9 + Math.random() * 12;
    out.set(Math.cos(a) * r, 15 + Math.random() * 7, Math.sin(a) * r, 0);
  }, []);
  return (
    <group name="Festival">
      <mesh geometry={shape} material={pouredMaterial()} castShadow receiveShadow raycast={() => {}} />
      {night > .3 && <points geometry={halo} material={shine} raycast={() => {}} />}
      {night > .5 && !calm && <FireworkShow shells={5} place={place} night={night} />}
    </group>
  );
}
