import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { AdditiveBlending, CatmullRomCurve3, Color, DoubleSide, MathUtils, Vector3, type Group, type MeshBasicMaterial, type Sprite } from 'three';
import { useReducedMotion } from './useReducedMotion';
import { glowTexture, seeded } from './voxel';
import { SpiritEffectMesh } from './SpiritEffectMesh';

const color = new Color('#82cdd4');
const pale = new Color('#ddf0e4');
const body = new CatmullRomCurve3([
  new Vector3(.245, .39, -.12), new Vector3(.198, .36, -.04), new Vector3(.105, .218, .007), new Vector3(.003, .12, .014),
  new Vector3(-.026, .107, -.008), new Vector3(.018, .015, -.074), new Vector3(.19, -.06, -.14),
], false, 'centripetal');
const noPointer = () => {};

/** Two travelling foxfires above the far shore. They are scenery and have no hit boxes or raid state. */
export function EveningSpirits({ reach, seed, night }: { reach: number; seed: string; night: number }) {
  return (
    <group name="Fuochi fatui al crepuscolo">
      <Foxfire reach={reach} seed={seed + ':jade'} night={night} offset={0} />
      <Foxfire reach={reach} seed={seed + ':pearl'} night={night} offset={.92} />
    </group>
  );
}

function Foxfire({ seed, night, reach, offset }: { seed: string; night: number; reach: number; offset: number }) {
  const reduced = useReducedMotion();
  const group = useRef<Group>(null);
  const inner = useRef<MeshBasicMaterial>(null);
  const fog = useRef<Sprite>(null);
  const phase = useMemo(() => .4 + seeded(seed)() * 1.4, [seed]);
  const surface = useMemo(() => {
    const shape = new SpiritEffectMesh();
    shape.sample(24, (t) => {
      const at = body.getPoint(t).toArray();
      const swell = .015 + Math.sin(t * Math.PI) ** 1.19 * .110;
      return { at, size: [swell, swell * .82], color: color.clone().lerp(pale, Math.sin(t * Math.PI) * .76), alpha: 1 };
    }, 9);
    return shape.build();
  }, []);
  useEffect(() => () => surface.dispose(), [surface]);

  useFrame(({ clock }) => {
    const point = group.current;
    if (!point) return;
    const t = reduced ? 14 : clock.elapsedTime;
    // Stay at an unbuilt part of the outer bank, and drift along the shoreline.
    const a = 4.22 + offset + Math.sin(t * .11 + phase) * .316;
    const radius = reach - .53 - .32 * Math.sin(t * .42 + phase);
    point.position.set(Math.cos(a) * radius, 1.17 + .72 * Math.sin(t * .23 + phase), Math.sin(a) * radius);
    point.rotation.y = -a + .86;
    const shimmer = reduced ? .68 : .65 + Math.sin(t * 1.89 + phase) * .19;
    const strength = MathUtils.smoothstep(night, .46, .94) * shimmer;
    if (inner.current) inner.current.opacity = strength;
    if (fog.current) {
      fog.current.material.opacity = strength * .29;
      fog.current.scale.setScalar(.42 + strength * .53);
    }
  });

  return (
    <group ref={group}>
      <mesh geometry={surface} raycast={noPointer}>
        <meshBasicMaterial ref={inner} vertexColors side={DoubleSide} forceSinglePass transparent depthWrite={false} opacity={0} />
      </mesh>
      <sprite ref={fog} position={[.02, .17, 0]} raycast={noPointer}>
        <spriteMaterial map={glowTexture()} color="#a0e0e0" transparent depthWrite={false} opacity={0} blending={AdditiveBlending} />
      </sprite>
    </group>
  );
}
