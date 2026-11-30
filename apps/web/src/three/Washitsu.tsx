import { useLayoutEffect, useMemo } from 'react';
import { useLoader } from '@react-three/fiber';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as THREE from 'three';
import { GraphicAsset } from './GraphicAsset';
import { graphicsAssets } from './graphics';
import { type Part, voxGeometry } from './voxel';

const assets = ['tatami', 'shoji', 'tokonoma', 'genkan'].map((id) => `${graphicsAssets}/interni/washitsu-${id}.glb`);
const timber = '#88644c';
const endgrain = '#b38a62';
const plaster = '#e5d6b6';
const finish = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.87 });

/** The floor is y=0. Its size and the furnishing rows match the existing interior. */
function frame(width: number, cols: number, accent: string, hasFish: boolean): Part[] {
  const left = -width / 2;
  const parts: Part[] = [
    [left, -0.17, -1.59, width, 0.12, 3.59, '#705540'],
    [left - 0.018, -0.084, -1.61, width + 0.036, 0.035, 3.625, accent],
    [left, -0.054, -1.59, width, 0.051, 3.59, '#b18c64'],
    [left - 0.074, 0, -1.57, width + 0.074, 2.25, 0.07, plaster],
    [left - 0.074, 0, -1.56, 0.074, 2.25, 3.56, '#dfcfac'],
    [left - 0.09, 2.16, -1.6, width + 0.13, 0.107, 0.133, timber],
    [left - 0.09, 2.16, -1.6, 0.135, 0.107, 3.62, timber],
    [left - 0.065, 0.052, -1.509, width + 0.064, 0.091, 0.048, timber],
    [left - 0.013, 0.052, -1.51, 0.056, 0.091, 3.5, timber],
    [left - 0.067, 1.91, -1.505, width + 0.075, 0.041, 0.044, endgrain],
    [left - 0.008, 1.91, -1.51, 0.04, 0.041, 3.52, endgrain],
    [left - 0.01, 0.009, 1.755, width + 0.01, 0.014, 0.245, '#b99870'],
    [left, 0.008, -1.51, width, 0.014, 0.22, '#bc9a71'],
  ];
  for (const x of [left, -left - 0.066]) parts.push([x, 0, -1.522, 0.066, 2.22, 0.09, timber]);
  for (const z of [-1.51, 1.91]) parts.push([left - 0.038, 0, z, 0.085, 2.22, 0.078, timber]);
  // A low board-and-rail wainscot grounds the white plaster walls.
  for (let i = 0; i < cols * 5; i++) {
    const w = width / (cols * 5);
    parts.push([left + i * w, 0.149, -1.508, w - 0.009, 0.305, 0.031, ['#bf9c75', '#b59470', '#c5a27c'][i % 3]!]);
  }
  parts.push([left, 0.445, -1.504, width, 0.038, 0.05, endgrain]);
  for (let i = 0; i < 11; i++)
    parts.push([left - 0.011, 0.149, -1.475 + i * 0.311, 0.036, 0.305, 0.303, i % 3 ? '#b79874' : '#c5a27c']);
  parts.push([left - 0.006, 0.445, -1.488, 0.046, 0.038, 3.48, endgrain]);
  for (let i = 1; i < cols; i++) {
    const x = left + (i * width) / cols;
    parts.push([x - 0.016, 0.485, -1.504, 0.032, 1.67, 0.035, '#b39877']);
  }
  for (const z of [-1.17, -0.84, -0.51, -0.18, 0.15, 0.48, 0.81, 1.14, 1.47]) {
    parts.push([left + 0.04, 0.0, z, 0.44, 0.002, 0.006, '#977959'], [-left - 0.48, 0.0, z, 0.44, 0.002, 0.006, '#977959']);
  }
  if (hasFish) {
    const x = left + 0.83;
    parts.push([x - 0.738, 1.029, -1.487, 1.476, 0.049, 0.641, timber]);
    for (const d of [-0.52, 0.52]) parts.push([x + d - 0.038, 0.889, -1.477, 0.076, 0.141, 0.227, endgrain]);
  }
  return parts;
}

/** Swap only this window's print, since the GLTF is cached across room previews. */
function MoonlitPrint({ windowModel }: { windowModel: THREE.Object3D }) {
  const texture = useLoader(THREE.TextureLoader, `${graphicsAssets}/interni/washitsu-luna.webp`);
  useLayoutEffect(() => {
    texture.flipY = false;
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.needsUpdate = true;
    const restored: Array<() => void> = [];
    windowModel.traverse((node) => {
      if (!(node instanceof THREE.Mesh) || node.material?.name !== 'vista-montagna') return;
      const original = node.material;
      const moon = original.clone();
      moon.name = 'vista-luna';
      moon.map = texture;
      moon.emissive.set('#a3bddc');
      moon.emissiveMap = texture;
      moon.emissiveIntensity = 0.36;
      node.material = moon;
      restored.push(() => {
        node.material = original;
        moon.dispose();
      });
    });
    return () => restored.forEach((restore) => restore());
  }, [texture, windowModel]);
  return null;
}

const shadowVertex = `
  varying vec2 local;
  void main() {
    local = position.xy;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;
const shadowFragment = `
  uniform float halfWidth;
  varying vec2 local;
  void main() {
    vec2 outside = max(abs(local) - vec2(halfWidth, 1.78), 0.);
    float edge = length(outside);
    float alpha = .22 * exp(-edge * edge * 11.) + .12 * exp(-edge * edge * 170.);
    gl_FragColor = vec4(.11,.11,.095,alpha);
    #include <colorspace_fragment>
  }`;

export function Washitsu({ cols, color, hasFish, night }: { cols: number; color: string; hasFish: boolean; night: boolean }) {
  const width = cols * 1.4 + 1;
  const shadowUniforms = useMemo(() => ({ halfWidth: { value: width / 2 } }), [width]);
  const sources = useLoader(GLTFLoader, assets);
  const geometry = useMemo(
    () => voxGeometry(`washitsu:${cols}:${color}:${hasFish}`, () => frame(width, cols, color, hasFish), 1),
    [width, cols, color, hasFish],
  );
  const pieces = useMemo(() => {
    const clone = (i: number) => {
      const model = sources[i]!.scene.clone(true);
      model.traverse((node) => {
        if (node instanceof THREE.Mesh) {
          node.castShadow = true;
          node.receiveShadow = true;
        }
      });
      return model;
    };
    return { mats: Array.from({ length: cols }, () => clone(0)), window: clone(1), alcove: clone(2), entry: clone(3) };
  }, [sources, cols]);
  const span = Math.min(hasFish ? width - 1.96 : width * 0.67, 3.2);
  const windowX = hasFish ? width / 2 - span / 2 - 0.13 : width * 0.09;
  return (
    <group name="Washitsu">
      <mesh position={[-0.072, -0.183, 0.134]} rotation-x={-Math.PI / 2} raycast={() => {}}>
        <planeGeometry args={[width + 1.8, 5.4]} />
        <shaderMaterial
          vertexShader={shadowVertex}
          fragmentShader={shadowFragment}
          uniforms={shadowUniforms}
          transparent
          depthWrite={false}
        />
      </mesh>
      {night && <pointLight position={[-width / 2 + 0.62, 0.64, 1.58]} color="#ffbf76" intensity={3.3} distance={3} decay={2} />}
      <mesh name="Carpenteria" geometry={geometry} material={finish} receiveShadow castShadow dispose={null} />
      {pieces.mats.map((mat, i) => (
        <group
          key={i}
          name={'Tatami ' + (i + 1)}
          position={[(i - (cols - 1) / 2) * 1.4, 0, 0.234]}
          rotation-y={(i % 2) * Math.PI}
        >
          <primitive object={mat} dispose={null} />
        </group>
      ))}
      <group name="Finestra shoji" position={[windowX, 0.666, -1.472]} scale={[span / 2.29, 1, 1]}>
        <primitive object={pieces.window} dispose={null} />
        {night && (
          <GraphicAsset fallback={null}>
            <MoonlitPrint windowModel={pieces.window} />
          </GraphicAsset>
        )}
      </group>
      <group name="Tokonoma" position={[-width / 2 + 0.018, 0.015, -0.38]} rotation-y={Math.PI / 2}>
        <primitive object={pieces.alcove} dispose={null} />
      </group>
      <group name="Genkan" position={[-width / 2 + 0.47, 0, 1.52]} rotation-y={-0.06}>
        <primitive object={pieces.entry} dispose={null} />
      </group>
    </group>
  );
}
