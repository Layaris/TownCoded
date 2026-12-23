import { Suspense } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import type { PlotView, SeasonTheme } from '@towncoded/shared';
import { Plot, type Resident } from './Island';
import { PreviewLighting } from './PreviewLighting';
import { detailedGraphics } from './graphics';
import { plotPlacement } from './layout';
import { Release } from './Release';

export function GardenPreview({
  plot,
  item,
  spot,
  season,
  resident,
}: {
  plot: PlotView;
  item: string | null;
  spot: number;
  season: SeasonTheme;
  resident?: Resident;
}) {
  const place = plotPlacement(plot.slot);
  const preview = item == null ? plot : { ...plot, decor: [...plot.decor.filter((d) => d.spot !== spot), { item, spot, age: 0, serial: null }] };
  return (
    <Canvas dpr={[1, 1.5]} camera={{ position: [5, 5, 8], fov: 40 }}>
      <Release />
      {detailedGraphics ? <PreviewLighting /> : (
        <>
          <hemisphereLight args={['#fff0dd', '#9caaa2', 1.6]} />
          <directionalLight position={[3, 6, 4]} intensity={2} />
        </>
      )}
      <mesh position={[0, -0.15, 0]}>
        <boxGeometry args={[6.6, 0.25, 6.6]} />
        <meshStandardMaterial color="#97b77a" />
      </mesh>
      <Suspense fallback={null}>
        <group rotation={[0, -place.ry, 0]}>
          <group position={[-place.x, 0, -place.z]}>
            <Plot plot={preview} season={season} night={0} resident={resident} showLabel={false} />
          </group>
        </group>
      </Suspense>
      <OrbitControls target={[0, 0.6, 0]} enablePan={false} minDistance={4} maxDistance={14} maxPolarAngle={Math.PI / 2.1} />
    </Canvas>
  );
}
