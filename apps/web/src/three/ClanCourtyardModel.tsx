import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useLoader, type ThreeEvent } from '@react-three/fiber';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as THREE from 'three';
import type { ClanEmblem } from '@towncoded/shared';
import { enableMeshopt } from './gltf';
import { graphicsAssets } from './graphics';
import { clanBannerPrint } from './ClanBannerPrint';
import { painted } from './painted';

/** Lamps, the colour of the clan and the water stay on materials of their own. */
const OWN = new Set(['andon', 'clan-color', 'pond-surface']);

/** Sculpted more than twice: the number in the name of the file. */
const AGAIN: Partial<Record<CourtPiece, number>> = { court: 5, hall: 4, bell: 4, dojo: 4, koi: 2 };
export type CourtPiece = 'court' | 'hall' | 'dojo' | 'onsen' | 'pond' | 'trophy' | 'koi' | 'bell';

export function ClanCourtyardModel({
  piece,
  night = false,
  banner,
  color,
  onPick,
}: {
  piece: CourtPiece;
  night?: boolean;
  banner?: { color: string; emblem: ClanEmblem; print?: import("@towncoded/shared").Print };
  /** The clan's own color, on the beams of the bell. */
  color?: string;
  onPick?: () => void;
}) {
  const category = piece === 'trophy' ? 'decorazioni' : 'ambiente';
  const { scene } = useLoader(GLTFLoader, `${graphicsAssets}/${category}/clan_${piece}-v${AGAIN[piece] ?? 3}.glb`, enableMeshopt);
  const materialSet = useMemo(() => {
    // One mesh for everything that is only painted, with the grain of wood, stone and cloth.
    const root = painted(scene, { key: 'clan', layer: ({ name }) => (OWN.has(name) ? null : 'paint') }).clone(true),
      owned: THREE.Material[] = [];
    const cloth = banner && piece === 'hall' ? clanBannerPrint(banner.color, banner.emblem, banner.print) : null;
    const own = (node: THREE.Mesh, src: THREE.MeshStandardMaterial) => {
      const material = src.clone();
      node.material = material;
      owned.push(material);
      return material;
    };
    root.traverse((node) => {
      if (!(node instanceof THREE.Mesh) || !(node.material instanceof THREE.MeshStandardMaterial)) return;
      const src = node.material;
      node.castShadow = src.name !== 'pond-surface';
      node.receiveShadow = true;
      if (src.name === 'andon') own(node, src).emissiveIntensity = night ? 2.2 : 0.26;
      if (src.name === 'clan-color' && color) own(node, src).color.set(color);
      if (src.name === 'pond-surface') {
        own(node, src).depthWrite = false;
        node.renderOrder = 2;
      }
    });
    if (cloth) {
      // The cloth on the pole at the left of the door.
      const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.61), new THREE.MeshStandardMaterial({ map: cloth, side: THREE.DoubleSide, roughness: 0.86 }));
      flag.position.set(-1.17, 0.885, 1.13);
      flag.castShadow = flag.receiveShadow = true;
      owned.push(flag.material);
      root.add(flag);
    }
    return { root, owned, cloth };
  }, [scene, night, banner?.color, banner?.emblem, banner?.print, color, piece]);
  useEffect(
    () => () => {
      materialSet.owned.forEach((m) => m.dispose());
      materialSet.cloth?.dispose();
    },
    [materialSet],
  );
  const pick = onPick
    ? (e: ThreeEvent<MouseEvent>) => {
        if (e.delta < 4) {
          e.stopPropagation();
          onPick();
        }
      }
    : undefined;
  return <primitive object={materialSet.root} name={'clan-' + piece} onClick={pick} dispose={null} />;
}

export function PondSchool({ motion }: { motion: boolean }) {
  const groups = useRef<Array<THREE.Group | null>>([]);
  const elapsed = useRef(0);
  useFrame((_, delta) => {
    if (motion) elapsed.current += Math.min(delta, 0.08);
    groups.current.forEach((group, i) => {
      if (!group) return;
      const a = elapsed.current * (i === 0 ? 0.32 : 0.38) + i * 2.57 + 0.47;
      const dx = -0.62 * Math.sin(a),
        dz = 0.37 * Math.cos(a);
      group.position.set(0.21 + 0.62 * Math.cos(a), 0.119, 0.015 + 0.37 * Math.sin(a));
      group.rotation.y = -Math.atan2(dz, dx);
      group.rotation.z = motion ? 0.028 * Math.sin(a * 3) : 0;
    });
  });
  return [0, 1].map((i) => (
    <group
      key={i}
      ref={(g) => {
        groups.current[i] = g;
      }}
      scale={i === 0 ? 0.393 : 0.32}
    >
      <ClanCourtyardModel piece="koi" />
    </group>
  ));
}

const steamVertex = `
varying vec2 vUv;
void main(){ vUv=uv;vec4 p=modelViewMatrix*vec4(0.,0.,0.,1.); p.xy+=position.xy;gl_Position=projectionMatrix*p; }
`;
const steamFragment = `
uniform float phase; varying vec2 vUv;
void main(){
  float y=vUv.y;float xx=vUv.x-.5-.14*sin(5.*y+phase)-.05*sin(11.*y-.7*phase);
  float w=.04+.105*y;
  float mist=exp(-(xx*xx)/(w*w))*smoothstep(.0,.21,y)*(1.-smoothstep(.47,1.,y));
  gl_FragColor=vec4(.89,.94,.88,.30*mist);
  #include <colorspace_fragment>
}`;
export function BathSteam({ motion }: { motion: boolean }) {
  const clock = useRef(0);
  const materials = useRef<Array<THREE.ShaderMaterial | null>>([]);
  const clouds = useMemo(() => [0.3, 2.4, 4.0].map((seed) => ({ phase: { value: seed } })), []);
  useFrame((_, dt) => {
    if (motion) {
      clock.current += Math.min(dt, 0.08);
      materials.current.forEach((material, i) => {
        if (material) material.uniforms.phase!.value = clock.current * 0.75 + i * 2.14;
      });
    }
  });
  return clouds.map((uniforms, i) => (
    <mesh key={i} position={[-0.56 + i * 0.34, 0.88, -0.06 + 0.13 * Math.sin(i)]} renderOrder={3} raycast={() => {}}>
      <planeGeometry args={[0.52, 0.85]} />
      <shaderMaterial
        ref={(material) => {
          materials.current[i] = material;
        }}
        uniforms={uniforms}
        vertexShader={steamVertex}
        fragmentShader={steamFragment}
        transparent
        depthWrite={false}
      />
    </mesh>
  ));
}
