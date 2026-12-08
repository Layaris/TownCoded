import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useLoader } from '@react-three/fiber';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { Mesh, MeshBasicMaterial, Object3D, ShaderMaterial, type Group, type InstancedMesh } from 'three';
import { AquariumFishModel } from './AquariumFishModel';
import { GraphicAsset } from './GraphicAsset';
import { detailedGraphics, graphicAsset } from './graphics';
import { useReducedMotion } from './useReducedMotion';
import { FISH } from '@towncoded/shared';
import { Vox } from './Vox';
import type { Part } from './voxel';
import type { AquariumFish } from '../api';

function specimen(id: string): Part[] {
  const index = FISH.findIndex((f) => f.id === id);
  const color =
    [
      '#ee9378',
      '#e5c58f',
      '#d4774e',
      '#e3a65c',
      '#839aa2',
      '#78a8af',
      '#fff0da',
      '#6f9c74',
      '#e4ab55',
      '#b6d4cd',
      '#b4c98f',
      '#ad9b83',
      '#94b8c5',
      '#d1a2a4',
      '#f1babd',
      '#ac99de',
    ][index] ?? '#a9ccc0';
  if (id === 'sawagani' || id === 'kame')
    return [
      [-1.3, -0.3, -1, 2.6, 1, 2, color],
      ...[-1, 1].flatMap((x): Part[] => [
        [x * 1.4, -0.3, -1, 0.8, 0.35, 0.7, color],
        [x * 1.4, -0.3, 0.6, 0.8, 0.35, 0.7, color],
      ]),
      [-0.4, 0, 1, 0.8, 0.5, 0.6, color],
    ];
  if (id === 'hotaru_ika' || id === 'ebi')
    return [[-0.7, 0, -1, 1.4, 1.3, 2, color], ...[-0.6, 0, 0.6].map((x): Part => [x, -0.5, 0.8, 0.25, 0.6, 1, color])];
  return [
    [-0.5, 0, -1.4, 1, 1.1, 2.8, color],
    [-0.2, -0.25, -2.1, 0.4, 1.5, 0.8, color],
    [-0.22, 1.1, -0.65, 0.44, 0.4, 1, color],
    [-0.52, 0.61, 0.72, 1.04, 0.21, 0.22, '#27343e'],
  ];
}
function Swimmer({ id, slot, pick, wide, still }: { id: string; slot: number; pick: () => void; wide: boolean; still: boolean }) {
  const ref = useRef<Group>(null);
  useFrame(({ clock }) => {
    const g = ref.current;
    if (!g) return;
    const t = still ? .7 : clock.elapsedTime;
    const a = t * (.54 + (slot % 3) * .054) + slot * 2.39;
    const width = wide ? .83 : .49;
    const groundDwellers = id === 'sawagani' || id === 'ebi';
    const height = groundDwellers ? (wide ? .235 : .225) : wide ? .31 + (slot % 3) * .14 : .31 + slot * .105;
    g.position.set(Math.sin(a) * width, height + Math.sin(2 * a) * .029, Math.cos(a) * .107);
    g.rotation.y = Math.atan2(width * Math.cos(a), -.107 * Math.sin(a)) + Math.sin(a * 9 + slot) * .15;
    g.rotation.z = Math.sin(a * 3 + slot) * .08;
  });
  return (
    <group
      ref={ref}
      onClick={(e) => {
        e.stopPropagation();
        pick();
      }}
    >
      {detailedGraphics ? <AquariumFishModel id={id} /> : <Vox scale={0.54} model={'tank-fish:' + id} parts={() => specimen(id)} />}
    </group>
  );
}

const caseUrl = graphicAsset('interni/aquarium')!;

function Cabinet() {
  const { scene } = useLoader(GLTFLoader, caseUrl);
  const cabinet = useMemo(() => {
    const copy = scene.clone(true);
    copy.traverse((part) => {
      if (part instanceof Mesh) part.receiveShadow = true;
    });
    return copy;
  }, [scene]);
  return <primitive name="lacquer-aquarium" object={cabinet} dispose={null} />;
}

const surfaceVertex = `
  varying vec2 water;
  void main() {
    water = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  }
`;
const surfaceFragment = `
  varying vec2 water;
  uniform float time, glass;
  void main() {
    float ripple = sin((water.x * 11. + water.y * 8. + sin(water.x * 17.)) * 2.1 + time * 1.9);
    if (glass > .5) {
      float reflect = abs(water.x + water.y * .27 - .27);
      float edge = smoothstep(.47,.50,abs(water.x - .5));
      float streak = (1. - smoothstep(.010,.035,reflect)) * .12;
      float fade = .08 + edge * .058 + streak + (.5 + .5 * ripple) * .024;
      gl_FragColor = vec4(.49, .76, .74, fade);
    } else {
      float line = pow(max(0.,ripple), 6.);
      gl_FragColor = vec4(.45 + line*.19, .73 + line*.13, .68 + line*.13, .14 + line*.15);
    }
    #include <colorspace_fragment>
  }
`;

const bubbleFinish = new MeshBasicMaterial({ color: '#c3e6df', transparent: true, opacity: .75, depthWrite: false });
function Water({ wide, still }: { wide: boolean; still: boolean }) {
  const bubbles = useRef<InstancedMesh>(null);
  const pose = useMemo(() => new Object3D(), []);
  const { surface, glass } = useMemo(() => {
    const surface = new ShaderMaterial({
      uniforms: { time: { value: 0 }, glass: { value: 0 } },
      vertexShader: surfaceVertex, fragmentShader: surfaceFragment, transparent: true, depthWrite: false,
    });
    const glass = surface.clone();
    glass.uniforms.glass!.value = 1;
    return { surface, glass };
  }, []);
  useEffect(() => () => { surface.dispose(); glass.dispose(); }, [surface, glass]);
  useFrame(({ clock }) => {
    const t = still ? .9 : clock.elapsedTime;
    surface.uniforms.time!.value = t;
    glass.uniforms.time!.value = t;
    const mesh = bubbles.current;
    if (!mesh) return;
    for (let i = 0; i < 10; i++) {
      const u = (i * .105 + t * (.31 + .039 * (i % 4))) % 1;
      pose.position.set((i % 2 ? 1 : -1) * (wide ? .81 : .47) + .05 * Math.sin(i * 1.7 + u * 3), .23 + .47 * u, -.143 + .025 * (i % 4));
      pose.scale.setScalar((.006 + (i % 3) * .004) * (.58 + .42 * Math.sin(u * Math.PI)));
      pose.updateMatrix();
      mesh.setMatrixAt(i, pose.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });
  return (
    <>
      <instancedMesh ref={bubbles} args={[undefined, bubbleFinish, 10]} frustumCulled={false} raycast={() => null}>
        <sphereGeometry args={[1, 6, 5]} />
      </instancedMesh>
      <mesh position={[0, .704, -.006]} rotation-x={-Math.PI / 2} material={surface} renderOrder={2} raycast={() => null}>
        <planeGeometry args={[wide ? 2.103 : 1.316, .446]} />
      </mesh>
      {!wide && (
        <mesh position={[0, .447, .222]} material={glass} renderOrder={3} raycast={() => null}>
          <planeGeometry args={[1.327, .615]} />
        </mesh>
      )}
    </>
  );
}

function ClassicCase() {
  return (
    <>
      <Vox
        model="tank-frame"
        parts={() => [
          [-5.6, 0, -2.1, 11.2, 1.4, 4.2, '#815b42'],
          [-5.6, 1.4, -2.1, 11.2, 0.5, 4.2, '#d9c299'],
          [-5.5, 1.9, -2, 11, 4.4, 0.3, '#65adb6'],
          [-5.5, 6.3, -2.1, 11, 0.4, 4.2, '#466669'],
          [-4, 1.9, -0.5, 0.4, 2, 0.4, '#639d80'],
          [-3.6, 1.9, -0.7, 0.4, 1.2, 0.5, '#82b391'],
        ]}
      />
      <mesh position={[0, 0.5, 0.005]} renderOrder={2} raycast={() => null}>
        <boxGeometry args={[1.34, 0.55, 0.49]} />
        <meshStandardMaterial color="#9bdfe1" transparent opacity={0.18} depthWrite={false} roughness={0.15} />
      </mesh>
    </>
  );
}

export function Aquarium({ fish, pick, x, builtIn = false }: { fish: AquariumFish[]; pick: (id: string) => void; x: number; builtIn?: boolean }) {
  const still = useReducedMotion();
  return (
    <group position={[x, builtIn ? .55 : 1.08, -1.14]}>
      {detailedGraphics ? (
        <>
          {!builtIn && <GraphicAsset fallback={<ClassicCase />}><Cabinet /></GraphicAsset>}
          <Water wide={builtIn} still={still} />
        </>
      ) : !builtIn && <ClassicCase />}
      {fish.map((f, i) => (
        <Swimmer key={f.entry} id={f.entry} slot={i} wide={builtIn} pick={() => pick(f.entry)} still={still} />
      ))}
    </group>
  );
}
