import { useEffect, useMemo, type ReactNode } from 'react';
import { useLoader } from '@react-three/fiber';
import { Box3, MathUtils, Mesh, MeshStandardMaterial } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { enableMeshopt } from './gltf';
import { SoftGraphic } from './GraphicAppear';
import { detailedGraphics, graphicsAssets } from './graphics';
import { PondRipples } from './PondRipples';
import { makePaint, painted } from './painted';
import { stillWater } from './stillWater';

export const landmarkModels = {
  well: 'well-v5',
  notice_board: 'notice-board-v6',
  shrine: 'island-shrine-v7',
  ramen_alley: 'ramen-alley-v5',
  onsen: 'onsen-v5',
  arcade_hall: 'arcade-v6',
  great_torii: 'greater-torii-v6',
  sky_pagoda: 'sky-pagoda-v5',
  sky_bridge: 'sky-bridge-v4',
  lantern_post: 'lantern-post-v5',
  covered_market: 'covered-market-v5',
  order_board: 'orders-v6',
  wayside_shrine: 'wayside-shrine-v6',
  scaffold: 'scaffold-v4',
  home_scaffold: 'home-scaffold-v4',
  ferry: 'sky-ferry-v5',
  ferry_pier: 'ferry-pier-v5',
  wish_lantern: 'wish-lantern-v4',
  night_market: 'night-market-v4',
  traveler: 'traveler-v4',
  market_courtyard: 'market-courtyard-v6',
  resting_courtyard: 'resting-courtyard-v5',
  shrine_courtyard: 'shrine-courtyard-v6',
} as const;

type LandmarkId = keyof typeof landmarkModels;

const skipRaycast = () => {};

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
        material = frost ? makePaint({ side: original.side, snow: true, grain: node.geometry.hasAttribute('grain'), leafy: node.geometry.hasAttribute('uv'), cloud: .1 }) : original.clone();
        // The painted roof still points at the shared paint: keep its key apart from the plain pieces.
        if (!frost) changed.set(original, material);
        else roofs.push(material);
        if (warm || cool) {
          material.emissive.set(warm ? '#ffad68' : '#ffffff');
          // Neon: every tube shines with its own colour.
          if (cool && node.geometry.hasAttribute('color')) {
            material.onBeforeCompile = shader => {
              shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance *= pow(max(vColor.rgb, 0.), vec3(1.35)) * 1.15;');
            };
            material.customProgramCacheKey = () => 'neon';
          }
          lamps.add(material);
        }
      }
      node.material = material;
      if (liquid) stillWater(node, id === 'onsen' ? 1 : 0);
    });
    return { object, changed, roofs, lamps, water };
  }, [scene, id, snowy]);

  useEffect(() => () => [...model.changed.values(), ...model.roofs].forEach(material => material.dispose()), [model]);
  useEffect(() => {
    const dusk = MathUtils.smoothstep(night, .19, .84);
    model.lamps.forEach(material => { material.emissiveIntensity = .05 + dusk * .83; });
  }, [model, night]);

  return (
    <>
      <primitive object={model.object} dispose={null} />
      {!model.water.isEmpty() && <PondRipples water={model.water} />}
    </>
  );
}

export function Landmark({ id, fallback, night, snowy = false }: {
  id: LandmarkId; fallback: ReactNode; night: number; snowy?: boolean;
}) {
  if (!detailedGraphics) return fallback;
  const url = `${graphicsAssets}/luoghi/${landmarkModels[id]}.glb`;
  return (
    <SoftGraphic key={url} fallback={fallback}>
      <LandmarkModel id={id} url={url} night={night} snowy={snowy} />
    </SoftGraphic>
  );
}
