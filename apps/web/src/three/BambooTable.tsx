import './BambooTable.css';
import { useEffect, useMemo } from 'react';
import { Canvas } from '@react-three/fiber';
import { table, inlay } from './BambooPieces';
import { type Track, type Bends } from '@towncoded/shared';
import { GraphicAsset } from './GraphicAssetBoundary';
import { Release } from './Release';

function Board({ track, bends, lit, grove }: Props) {
  const body = useMemo(() => table(track, lit, grove), [track, lit, grove]);
  const path = useMemo(() => inlay(bends, track), [bends, track]);
  useEffect(() => () => body?.dispose(), [body]);
  useEffect(() => () => path?.dispose(), [path]);
  return (
    <>
      <hemisphereLight intensity={1.32} groundColor="#d2ae8d" />
      <directionalLight intensity={1.86} position={[-4, 6, 1]} color="#fff2db" />
      {body && (
        <mesh geometry={body}>
          <meshStandardMaterial vertexColors />
        </mesh>
      )}
      {path && (
        <mesh geometry={path}>
          <meshStandardMaterial vertexColors />
        </mesh>
      )}
      {lit && <pointLight position={[1.45, 1.3, -1.5]} color="#ffb836" intensity={0.64} distance={1.1} />}
    </>
  );
}
type Props = { grove: boolean; track: Track; bends: Bends; lit: boolean };
export function BambooTable(props: Props) {
  return (
    <div className="bamboo-scene" aria-hidden="true">
      <GraphicAsset fallback={null}>
        <Canvas
          orthographic
          frameloop="demand"
          gl={{ antialias: true }}
          dpr={[1, 1.5]}
          camera={{ position: [0, 9, 4], left: -2, right: 2, top: 1.83, bottom: -1.83, near: 0.1, far: 30 }}
          onCreated={({ camera }) => {
            camera.updateProjectionMatrix();
            camera.lookAt(0, 0, 0);
          }}
        >
          <Release />
          <Board {...props} />
        </Canvas>
      </GraphicAsset>
    </div>
  );
}
