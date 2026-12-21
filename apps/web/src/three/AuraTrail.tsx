import { onStage } from './onStage';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import { DoubleSide, MeshStandardMaterial, Object3D, ShaderMaterial, type Group, type InstancedMesh } from 'three';
import { useReducedMotion } from './useReducedMotion';
import { EnergyAura } from './EnergyAura';
import { trailCounts, trailDragon, trailMotif, type TrailId } from './SpiritTrailDesigns';

const trailFinish = new MeshStandardMaterial({
  roughness: .66, metalness: .08, emissive: '#ffffff', emissiveIntensity: .12,
  vertexColors: true, side: DoubleSide,
});
const goldenAngle = Math.PI * (3 - Math.sqrt(5));

function TrailMotif({ id, still, preview, walking }: {
  id: TrailId; still: boolean; preview: boolean; walking: RefObject<boolean>;
}) {
  const instances = useRef<InstancedMesh>(null);
  const pose = useMemo(() => new Object3D(), []);
  const count = trailCounts[id];
  useFrame(state => {
    const {clock}=state;
    const mesh = instances.current;
    if(mesh && !preview && !onStage(state,mesh,3.5)) return;
    if (!mesh || (!preview && !walking.current)) return;
    const time = still ? 1.4 : clock.elapsedTime;
    for (let i = 0; i < count; i++) {
      const age = ((i + .5) / count + time * .71) % 1;
      const wave = Math.sin(goldenAngle * i + age * 2.4);
      const ink = id === 'trail_ink';
      pose.position.set(
        wave * (.15 + .3 * age) + (preview ? .56 + age * .25 : 0),
        .064 + (ink ? 0 : (i % 4) * .082 + Math.sin(age * Math.PI) * (id === 'trail_stardust' ? .31 : .19)),
        -.35 - age * 1.44,
      );
      pose.rotation.set(ink ? .04 : .56 * wave, wave + time * .63, ink ? 0 : (i % 3) * .9 + time);
      pose.scale.setScalar((.18 + .82 * Math.sin(Math.PI * age) ** .65) * (i % 3 ? .86 : 1.17));
      pose.updateMatrix();
      mesh.setMatrixAt(i, pose.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={instances} args={[trailMotif(id), trailFinish, count]} frustumCulled={false} raycast={() => null} />;
}

const dragonVertex = `
  uniform float time;
  attribute vec3 color;
  varying vec3 tint, eyeNormal;
  void main() {
    float u = -position.z;
    vec3 p = position + vec3(
      .205 * (sin(time - u * 3.52) - sin(time)),
      .10 * (cos(time - u * 2.5) - cos(time)),
      0.
    );
    tint = color;
    eyeNormal = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
  }
`;
const dragonFragment = `
  varying vec3 tint, eyeNormal;
  void main() {
    vec3 n = normalize(eyeNormal) * (gl_FrontFacing ? 1. : -1.);
    float light = dot(n, normalize(vec3(-.35,.72,.55))) * .35 + .85;
    float pearly = pow(1. - abs(n.z), 2.) * .18;
    gl_FragColor = vec4(tint * light + vec3(.22,.37,.4) * pearly, 1.);
    #include <colorspace_fragment>
  }
`;

export function SkyDragon({ preview, still, walking }: { preview: boolean; still: boolean; walking: RefObject<boolean> }) {
  const dragon = useRef<Group>(null);
  const head = useRef<Group>(null);
  const models = trailDragon();
  const material = useMemo(() => new ShaderMaterial({
    uniforms: { time: { value: 1.4 } },
    vertexShader: dragonVertex,
    fragmentShader: dragonFragment,
    side: DoubleSide,
    toneMapped: false,
  }), []);
  useEffect(() => () => material.dispose(), [material]);
  useFrame(state => {
    const {clock}=state;
    if(dragon.current && !preview && !onStage(state,dragon.current,3.5))return;
    if (!dragon.current || (!preview && !walking.current)) return;
    const time = still ? 1.4 : clock.elapsedTime * 3.1;
    material.uniforms.time!.value = time;
    dragon.current.position.set((preview ? .72 : 0) + .205 * Math.sin(time), .34 + .10 * Math.cos(time), -.63);
    dragon.current.rotation.y = preview ? .48 : 0;
    if (head.current) {
      head.current.rotation.y = -.43 * Math.cos(time);
      head.current.rotation.x = .18 * Math.sin(time);
    }
  });
  return (
    <group ref={dragon} name="sky-dragon">
      <mesh geometry={models.body} material={material} raycast={() => null} />
      <group ref={head}>
        <mesh geometry={models.head} material={trailFinish} raycast={() => null} dispose={null} />
      </group>
    </group>
  );
}

export function AuraTrail({ aura, trail, walking, preview = false }: {
  aura?: string | null; trail?: string | null; walking: RefObject<boolean>; preview?: boolean;
}) {
  const trailGroup = useRef<Group>(null);
  const still = useReducedMotion();
  useFrame(() => {
    if (trailGroup.current) trailGroup.current.visible = preview || Boolean(walking.current);
  });
  return (
    <>
      {aura && <EnergyAura id={aura} still={still} />}
      {trail && (Object.hasOwn(trailCounts, trail) || trail === 'trail_dragon') && (
        <group name={trail} ref={trailGroup} visible={preview}>
          {trail === 'trail_dragon'
            ? <SkyDragon still={still} preview={preview} walking={walking} />
            : <TrailMotif key={trail} id={trail as TrailId} still={still} preview={preview} walking={walking} />}
        </group>
      )}
    </>
  );
}
