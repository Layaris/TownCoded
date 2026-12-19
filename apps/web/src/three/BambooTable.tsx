import { useEffect, useMemo } from 'react';
import { Canvas } from '@react-three/fiber';
import * as T from 'three';
import { FAN, LAMP, traceSpark, type Track, type Bends } from '@towncoded/shared';
import { Craft } from './Craft';
import { GraphicAsset } from './GraphicAssetBoundary';

const brass = '#ffd477',
  pine = '#317963',
  black = '#432839',
  ivory = '#fff1c6';
function table(track: Track, lit: boolean, grove: boolean) {
  const c = new Craft();
  for (let i = 0; i < 16; i++) {
    const x = (i % 4) - 1.5,
      z = Math.floor(i / 4) - 1.5;
    c.beam(grove ? pine : black, x, -0.09, z, 0.976, 0.14, 0.976);
    c.beam(grove ? pine : '#996039', x, -0.025, z, 0.95, 0.07, 0.95);
    c.beam((i + Math.floor(i / 4)) % 2 ? '#f0c879' : '#edb66f', x, 0.025, z, 0.926, 0.052, 0.926);
    if (i === FAN) {
      for (let f = -4; f <= 4; f++) {
        const angle = f * 0.285;
        c.beam(f % 2 ? '#c44735' : ivory, x - 0.22 + Math.cos(angle) * 0.37, 0.12, z - Math.sin(angle) * 0.37, 0.34, 0.07, 0.14, angle);
        c.beam(black, x - 0.22 + Math.cos(angle) * 0.28, 0.17, z - Math.sin(angle) * 0.28, 0.54, 0.034, 0.023, angle);
      }
      c.post(brass, x - 0.22, 0.19, z, 0.067, 0.08);
    } else if (i === LAMP) {
      c.beam(black, x, 0.14, z, 0.49, 0.18, 0.48);
      c.beam(lit ? '#fff8a3' : '#cc5740', x, 0.37, z, 0.41, 0.33, 0.4);
      for (const s of [-1, 1]) c.beam(black, x + 0.21 * s, 0.35, z + 0.205, 0.038, 0.4, 0.035);
      c.beam(pine, x, 0.555, z, 0.66, 0.09, 0.61);
      c.post(pine, x, 0.67, z, 0.12, 0.17, 0.38);
      c.bead(brass, x, 0.8, z, 0.081);
    } else if (track.bells.includes(i)) {
      c.post('#aa5c29', x, 0.105, z, 0.34, 0.1);
      c.post(brass, x, 0.24, z, 0.19, 0.25, 0.29);
      c.bead(brass, x, 0.333, z, 0.2, 0.16, 0.2);
      c.bead('#d55136', x, 0.47, z, 0.073);
      c.post(black, x, 0.21, z, 0.265, 0.034);
    } else if (track.rocks.includes(i)) {
      c.bead('#596774', x, 0.19, z, 0.35, 0.29, 0.33);
      c.bead('#799053', x - 0.08, 0.43, z - 0.06, 0.18, 0.04, 0.14);
    } else {
      for (const a of [-1, 1]) for (const b of [-1, 1]) c.bead('#af7247', x + a * 0.36, 0.052, z + b * 0.36, 0.023);
    }
  }
  return c.finish();
}
function inlay(bends: Bends, track: Track) {
  const { path } = traceSpark(track, bends);
  const c = new Craft();
  for (const [key, value] of Object.entries(bends)) {
    const i = Number(key),
      x = (i % 4) - 1.5,
      z = Math.floor(i / 4) - 1.5;
    // A turn is relative to the arriving spark. Reorient downstream pieces as the player edits.
    const previous = path[path.indexOf(i) - 1] ?? i - 1;
    const bearing = Math.atan2(Math.floor(i / 4) - Math.floor(previous / 4), (i % 4) - (previous % 4));
    for (let n = 0; n <= 7; n++) {
      const a = (n * Math.PI) / 14;
      const u = 0.4 * (Math.sin(a) - 1),
        v = value * 0.4 * (1 - Math.cos(a));
      const p = x + u * Math.cos(bearing) - v * Math.sin(bearing);
      const q = z + u * Math.sin(bearing) + v * Math.cos(bearing);
      const angle = -bearing - value * a;
      c.beam(n === 1 || n === 6 ? brass : pine, p, 0.15, q, 0.108, 0.17, 0.215, angle);
      c.beam('#83b65b', p, 0.239, q, 0.104, 0.014, 0.095, angle);
    }
  }
  return c.parts.length ? c.finish() : null;
}
function Board({ track, bends, lit, grove }: Props) {
  const body = useMemo(() => table(track, lit, grove), [track, lit, grove]);
  const path = useMemo(() => inlay(bends, track), [bends, track]);
  useEffect(() => () => body?.dispose(), [body]);
  useEffect(() => () => path?.dispose(), [path]);
  return (
    <>
      <hemisphereLight intensity={2} groundColor="#ffedce" />
      <directionalLight intensity={2.1} position={[-4, 7, 3]} />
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
      {lit && <pointLight position={[1.45, 1.3, -1.5]} color="#ffb836" intensity={2.4} distance={3} />}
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
          dpr={[1, 1.4]}
          camera={{ position: [0, 9, 4], left: -2, right: 2, top: 1.83, bottom: -1.83, near: 0.1, far: 30 }}
          onCreated={({ camera }) => {
            camera.updateProjectionMatrix();
            camera.lookAt(0, 0, 0);
          }}
        >
          <Board {...props} />
        </Canvas>
      </GraphicAsset>
    </div>
  );
}
