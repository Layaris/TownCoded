import { useMemo } from 'react';
import { useLoader } from '@react-three/fiber';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as THREE from 'three';
import { graphicAsset } from './graphics';
import { GraphicAsset } from './GraphicAssetBoundary';
import { enableMeshopt } from './gltf';
import { painted } from './painted';

/** What is dug out of the ground: sculpted by scripts/scenery/treasure.py. The lid turns around its own origin. */
const PIECES = ['hole', 'spade', 'chest', 'chest_lid'] as const;
type Piece = (typeof PIECES)[number];
const urlOf = (piece: Piece) => graphicAsset(`tesoro/${piece}`)!;

/** Asked at the first stroke of the spade: the chest comes out a second later. */
export function readyTreasure(): void {
  for (const piece of PIECES) useLoader.preload(GLTFLoader, urlOf(piece), enableMeshopt);
}

function Sculpted({ piece }: { piece: Piece }) {
  const { scene } = useLoader(GLTFLoader, urlOf(piece), enableMeshopt);
  const root = useMemo(() => {
    const copy = painted(scene, { key: 'treasure' }).clone(true);
    copy.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      o.castShadow = piece !== 'hole';
      o.receiveShadow = true;
      o.raycast = () => {};
    });
    return copy;
  }, [scene, piece]);
  return <primitive object={root} dispose={null} />;
}

export const Treasure = ({ piece }: { piece: Piece }) => <GraphicAsset fallback={null}><Sculpted piece={piece} /></GraphicAsset>;
