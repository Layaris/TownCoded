import { useEffect, useMemo, type ReactNode } from 'react';
import { useFrame, useLoader } from '@react-three/fiber';
import { Box3, MathUtils, Mesh, MeshStandardMaterial } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { enableMeshopt } from './gltf';
import { SoftGraphic } from './GraphicAppear';
import { detailedGraphics, graphicsAssets } from './graphics';
import { PondRipples } from './PondRipples';
import { makePaint, painted } from './painted';
import { useReducedMotion } from './useReducedMotion';

const models = {
  well: 'well-v4',
  notice_board: 'notice-board-v5',
  shrine: 'island-shrine-v6',
  ramen_alley: 'ramen-alley-v4',
  onsen: 'onsen-v4',
  arcade_hall: 'arcade-v4',
  great_torii: 'greater-torii-v4',
  sky_pagoda: 'sky-pagoda-v4',
  sky_bridge: 'sky-bridge-v3',
  lantern_post: 'lantern-post-v4',
  covered_market: 'covered-market-v4',
  order_board: 'orders-v5',
  wayside_shrine: 'wayside-shrine-v5',
  scaffold: 'scaffold-v3',
  home_scaffold: 'home-scaffold-v3',
  ferry: 'sky-ferry-v4',
  ferry_pier: 'ferry-pier-v4',
  wish_lantern: 'wish-lantern-v3',
  night_market: 'night-market-v3',
  traveler: 'traveler-v4',
  market_courtyard: 'market-courtyard-v5',
  resting_courtyard: 'resting-courtyard-v4',
  shrine_courtyard: 'shrine-courtyard-v5',
} as const;

type LandmarkId = keyof typeof models;

const skipRaycast = () => {};

function waterSheen(material: MeshStandardMaterial, tide: { value: number }) {
  material.roughness = .24;
  material.metalness = .04;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.landmarkTide = tide;
    shader.vertexShader = 'varying vec2 bank;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nbank = transformed.xz;',
    );
    shader.fragmentShader = 'uniform float landmarkTide; varying vec2 bank;\n' + shader.fragmentShader.replace(
      '#include <color_fragment>', `#include <color_fragment>
      float crossWave = sin(bank.y * 12.3 - bank.x * 3.9 - landmarkTide * 0.78);
      float shimmer = sin(bank.x * 24.0 + bank.y * 12.0 + landmarkTide * 1.15 + 1.7 * crossWave);
      float threads = pow(max(0.0, shimmer), 9.0) * (0.61 + 0.24 * crossWave);
      diffuseColor.rgb = diffuseColor.rgb * (0.94 + 0.10 * crossWave) + threads * vec3(0.046, 0.092, 0.088);
      `,
    );
  };
}

function LandmarkWater({ water, tide }: { water: Box3; tide: { value: number } }) {
  const reduced = useReducedMotion();
  useFrame((_, delta) => { if (!reduced) tide.value += Math.min(delta, .08); });
  return <PondRipples water={water} />;
}

function LandmarkModel({ id, url, night, snowy }: {
  id: LandmarkId; url: string; night: number; snowy: boolean;
}) {
  const { scene } = useLoader(GLTFLoader, url, enableMeshopt);
  const model = useMemo(() => {
    // One mesh for all the plain paint. Clone only the materials whose snow or lighting
    // can differ between islands.
    const object = painted(scene, {
      key: `landmark|${snowy}`,
      layer: ({ name }) => ['public-lamp', 'public-cool-light', 'public-water'].includes(name) ? null
        : snowy && ['public-roof', 'public-evergreen', 'fronds'].includes(name) ? 'roof' : 'paint',
    }).clone(true);
    object.name = `landmark:${id}`;
    object.updateMatrixWorld(true);
    const changed = new Map<MeshStandardMaterial, MeshStandardMaterial>();
    const roofs: MeshStandardMaterial[] = [];
    const lamps = new Set<MeshStandardMaterial>();
    const water = new Box3();
    const tide = { value: 0 };
    object.traverse(node => {
      if (!(node instanceof Mesh) || !(node.material instanceof MeshStandardMaterial)) return;
      const original = node.material;
      const warm = original.name === 'public-lamp';
      const cool = original.name === 'public-cool-light';
      const liquid = original.name === 'public-water';
      const frost = node.userData.layer === 'roof';
      node.raycast = skipRaycast;
      node.castShadow = !warm && !cool && !liquid;
      node.receiveShadow = !warm && !cool;
      if (liquid) water.expandByObject(node, true);
      if (!warm && !cool && !liquid && !frost) return;
      let material = frost ? undefined : changed.get(original);
      if (!material) {
        material = frost ? makePaint({ side: original.side, snow: true, leafy: node.geometry.hasAttribute('uv'), cloud: .1 }) : original.clone();
        // The painted roof still points at the shared paint: keep its key apart from the plain pieces.
        if (!frost) changed.set(original, material);
        else roofs.push(material);
        if (liquid) waterSheen(material, tide);
        if (warm || cool) {
          material.emissive.set(warm ? '#ffad68' : '#b38cfa');
          lamps.add(material);
        }
      }
      node.material = material;
    });
    return { object, changed, roofs, lamps, water, tide };
  }, [scene, id, snowy]);

  useEffect(() => () => [...model.changed.values(), ...model.roofs].forEach(material => material.dispose()), [model]);
  useEffect(() => {
    const dusk = MathUtils.smoothstep(night, .19, .84);
    model.lamps.forEach(material => { material.emissiveIntensity = .05 + dusk * .83; });
  }, [model, night]);

  return (
    <>
      <primitive object={model.object} dispose={null} />
      {!model.water.isEmpty() && <LandmarkWater water={model.water} tide={model.tide} />}
    </>
  );
}

export function Landmark({ id, fallback, night, snowy = false }: {
  id: LandmarkId; fallback: ReactNode; night: number; snowy?: boolean;
}) {
  if (!detailedGraphics) return fallback;
  const url = `${graphicsAssets}/luoghi/${models[id]}.glb`;
  return (
    <SoftGraphic key={url} fallback={fallback}>
      <LandmarkModel id={id} url={url} night={night} snowy={snowy} />
    </SoftGraphic>
  );
}
