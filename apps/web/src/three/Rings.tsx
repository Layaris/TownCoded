import { useEffect, useMemo } from 'react';
import { useLoader } from '@react-three/fiber';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { enableMeshopt } from './gltf';
import * as THREE from 'three';
import { RING_TINT, type RingTheme, type SeasonTheme } from '@towncoded/shared';
import { makePaint, painted } from './painted';
import { GraphicAsset } from './GraphicAsset';
import { detailedGraphics, graphicAsset } from './graphics';
import { RINGS, RING_BUILDINGS, ringSpot } from './layout';
import type { Part } from './voxel';
import { Vox } from './Vox';
import { Landmark } from './Landmarks';
import { LanternPool } from './MachiyaLight';
import { ringLawnMaterial } from './lawn';
import { ringLandMaterial } from './ringLand';
import { ThemedRing } from './RingThemes';

const GRASS: Record<SeasonTheme | RingTheme, string> = {
  sakura: '#8fcf7a', matsuri: '#7cc46a', momiji: '#b7b46a', yuki: '#e8eef2', ...RING_TINT,
};

/** A light stand-in for a ring of land (classic graphics, or while the model loads): a flat band with a rock rim. */
function RingFallback({ ring, season }: { ring: number; season: SeasonTheme | RingTheme }) {
  const r = RINGS[ring]!;
  const [top, rock] = useMemo(() => {
    const shape = new THREE.Shape().absarc(0, 0, r.outer, 0, Math.PI * 2, false);
    shape.holes.push(new THREE.Path().absarc(0, 0, r.inner, 0, Math.PI * 2, true));
    const grass = new THREE.ExtrudeGeometry(shape, { depth: 0.5, bevelEnabled: false, curveSegments: 72 });
    grass.rotateX(Math.PI / 2).translate(0, r.y, 0);
    const under = new THREE.ExtrudeGeometry(shape, { depth: 2.5, bevelEnabled: false, curveSegments: 48 });
    under.rotateX(Math.PI / 2).scale(0.97, 1, 0.97).translate(0, r.y - 0.5, 0);
    return [grass, under];
  }, [r]);
  useEffect(() => () => { top.dispose(); rock.dispose(); }, [top, rock]);
  return (
    <group>
      <mesh geometry={top} receiveShadow>
        <meshStandardMaterial color={GRASS[season]} roughness={0.95} />
      </mesh>
      <mesh geometry={rock}>
        <meshStandardMaterial color="#8a6a4a" roughness={1} />
      </mesh>
    </group>
  );
}

function RingModel({ url, season, theme, ring, last }: { url: string; season: SeasonTheme; theme: RingTheme | null; ring: number; last: boolean }) {
  const { scene } = useLoader(GLTFLoader, url, enableMeshopt);
  const winter = season === 'yuki';
  const model = useMemo(() => {
    const object = painted(scene, { key: `ring|${winter}`, layer: () => winter ? 'roof' : 'paint' }).clone(true);
    const snowy: THREE.Material[] = [];
    if (theme) {
      const land = ringLandMaterial(theme, ring);
      snowy.push(land);
      object.traverse(part => { if (part instanceof THREE.Mesh) part.material = land; });
      return { object, snowy };
    }
    object.traverse(part => {
      if (!(part instanceof THREE.Mesh)) return;
      const { side } = part.material as THREE.Material;
      if (part.userData.layer === 'roof') part.material = makePaint({ side, snow: true });
      else if (!winter) part.material = ringLawnMaterial(season, side, last ? undefined : RINGS[ring + 1]!.inner);
      else return;
      snowy.push(part.material as THREE.Material);
    });
    return { object, snowy };
  }, [scene, winter, season, theme, ring, last]);
  useEffect(() => () => model.snowy.forEach(material => material.dispose()), [model]);
  return <primitive object={model.object} dispose={null} />;
}

/** Light voxel drafts of the ring buildings; the graphics AI's models replace them (see graphics.ts aliases). */
const BUILDING_PARTS: Record<(typeof RING_BUILDINGS)[number], () => readonly Part[]> = {
  covered_market: () => [
    [-16, 0, -12, 32, 2, 24, '#b9a27e'],
    [-15, 2, -11, 2, 14, 2, '#7a4a32'],
    [13, 2, -11, 2, 14, 2, '#7a4a32'],
    [-15, 2, 9, 2, 14, 2, '#7a4a32'],
    [13, 2, 9, 2, 14, 2, '#7a4a32'],
    [-18, 16, -14, 36, 3, 28, '#b5543f'],
    [-12, 19, -10, 24, 3, 20, '#c86a50'],
    [-10, 2, 2, 8, 5, 6, '#e8c07a'],
    [2, 2, 2, 8, 5, 6, '#9cc7a6'],
  ],
  order_board: () => [
    [-12, 0, -2, 2, 18, 2, '#6b4a33'],
    [10, 0, -2, 2, 18, 2, '#6b4a33'],
    [-13, 7, -1, 26, 10, 2, '#c9a66b'],
    [-10, 9, 1, 6, 6, 0.5, '#f4ecd8'],
    [-2, 9, 1, 6, 6, 0.5, '#f4ecd8'],
    [6, 9, 1, 4, 6, 0.5, '#f4ecd8'],
    [-15, 17, -3, 30, 2, 5, '#5c3b2a'],
  ],
  shrine: () => [
    [-10, 0, -10, 20, 3, 20, '#cfc5b0'],
    [-7, 3, -7, 14, 9, 12, '#f1e6d0'],
    [-9, 12, -9, 18, 2, 16, '#b5402f'],
    [-6, 14, -6, 12, 3, 10, '#b5402f'],
    [-12, 0, 8, 2, 14, 2, '#c8402f'],
    [10, 0, 8, 2, 14, 2, '#c8402f'],
    [-14, 13, 7, 28, 2, 3, '#c8402f'],
  ],
};

const courtyards = [
  { model: 'market_courtyard', x: 3.04, z: .16, yaw: -.14 },
  { model: 'resting_courtyard', x: -2.68, z: .07, yaw: .16 },
  { model: 'shrine_courtyard', x: 2.72, z: .19, yaw: -.25 },
] as const;

/** The rings of land an island has grown, and the three public buildings of the second ring. */
export function RingLands({ rings, themes, island, season, night, lite }: {
  rings: number; /** The character of each ring; none for the ones born before the votes. */ themes?: (RingTheme | null)[]; island: number;
  season: SeasonTheme; night: number; lite: boolean;
}) {
  if (rings <= 0) return null;
  return (
    <group name="Anelli di terra">
      {RINGS.slice(0, rings).map((_, ring) => {
        const theme = themes?.[ring] ?? null;
        const fallback = <RingFallback ring={ring} season={theme ?? season} />;
        const url = detailedGraphics ? graphicAsset(`ambiente/island_ring_${ring + 2}`) : undefined;
        return url ? (
          <GraphicAsset key={ring} fallback={fallback}>
            <RingModel url={url} season={season} theme={theme} ring={ring} last={ring === rings - 1} />
          </GraphicAsset>
        ) : (
          <group key={ring}>{fallback}</group>
        );
      })}
      {themes?.slice(0, rings).map((theme, ring) => theme && (
        <ThemedRing key={`${ring}:${theme}`} island={island} ring={ring} theme={theme} night={night} snowy={season === 'yuki'} lite={lite} last={ring === rings - 1} />
      ))}
      {RINGS[0].buildings.map((spot, i) => {
        const id = RING_BUILDINGS[i]!;
        const p = ringSpot(0, spot);
        const courtyard = courtyards[i]!;
        return (
          <group key={id} position={[p.x, p.y, p.z]} rotation={[0, p.ry, 0]}>
            <Landmark id={id === 'shrine' ? 'wayside_shrine' : id} night={night} snowy={season === 'yuki'}
              fallback={<Vox original model={`ring:${id}`} parts={BUILDING_PARTS[id]} />} />
            {detailedGraphics && <>
              <LanternPool at={[0, .031, 1.2]} night={night} width={2.8} strength={.68} />
              <group position={[courtyard.x, 0, courtyard.z]} rotation-y={courtyard.yaw}>
                <Landmark id={courtyard.model} night={night} snowy={season === 'yuki'} fallback={null} />
              </group>
            </>}
          </group>
        );
      })}
    </group>
  );
}
