import { useMemo } from 'react';
import { useLoader } from '@react-three/fiber';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as THREE from 'three';
import { FittedGraphic, FittedModel } from './GraphicAsset';
import { enableMeshopt } from './gltf';
import { graphicAsset } from './graphics';
import { towerPlan } from './towerPlan';

const piece = (name: string) => graphicAsset(`catalogo/${name}`)!;
/** One tower per height, built once and kept: every pagoda that tall shares it. */
const towers = new Map<number, THREE.Group>();

/** Piles the pieces up. Windows of each floor get their own place in the order of lighting. */
function build(tier: number, scenes: ReadonlyMap<string, THREE.Group>) {
  const tower = new THREE.Group();
  towerPlan(tier).forEach(({ name, y, wide, high }, floor) => {
    const part = scenes.get(name)!.clone(true);
    const own = new Map<THREE.Material, THREE.Material>();
    part.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return;
      const material = node.material as THREE.Material;
      const window = /^window-(\d+)/.exec(material.name);
      if (!window || !floor) return;
      if (!own.has(material)) {
        const lit = material.clone();
        lit.name = `window-${(Number(window[1]) + floor * 4) % 11}`;
        own.set(material, lit);
      }
      node.material = own.get(material)!;
    });
    const place = new THREE.Group();
    place.position.y = y;
    place.scale.set(wide, high, wide);
    place.add(part);
    tower.add(place);
  });
  return tower;
}

/** A pagoda of four floors or more. */
export function TowerGraphic({ tier, ...rest }: { tier: number } & Omit<Parameters<typeof FittedGraphic>[0], 'url'>) {
  const names = useMemo(() => [...new Set(towerPlan(tier).map((p) => p.name))], [tier]);
  const files = useLoader(GLTFLoader, names.map(piece), enableMeshopt);
  const scene = useMemo(() => {
    let tower = towers.get(tier);
    if (!tower) towers.set(tier, tower = build(tier, new Map(names.map((name, i) => [name, files[i]!.scene]))));
    return tower;
  }, [tier, names, files]);
  return <FittedModel scene={scene} animations={[]} {...rest} />;
}
