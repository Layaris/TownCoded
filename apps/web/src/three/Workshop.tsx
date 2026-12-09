import { useEffect, useMemo } from 'react';
import { useLoader } from '@react-three/fiber';
import { Mesh, MeshStandardMaterial, type Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { prepareAsset } from './Diorama';
import { GraphicAsset } from './GraphicAssetBoundary';
import { detailedGraphics, graphicAsset } from './graphics';
import { workshopParts } from './models';
import { applyRoofSnow } from './RoofSnow';
import { Vox } from './Vox';

const pennants: Readonly<Record<string, string | undefined>> = {
  code: '#a75e49', writing: '#648aa3', research: '#66988a', design: '#b77c93',
  data: '#8184b2', ops: '#9c8471', other: '#bd9359',
};

function WorkshopBuilding({ trade, url, light, snowy }: { trade: string; url: string; light: number; snowy: boolean }) {
  const { scene } = useLoader(GLTFLoader, url);
  const model = useMemo(() => {
    const object = prepareAsset(scene).clone(true);
    const altered: MeshStandardMaterial[] = [];
    const windows: MeshStandardMaterial[] = [];
    object.traverse((part) => {
      if (!(part instanceof Mesh) || !(part.material instanceof MeshStandardMaterial)) return;
      const original = part.material;
      const window = original.name === 'workshop-window';
      const roof = snowy && original.name === 'workshop-roof';
      part.castShadow = !window && original.name !== 'workshop-ember';
      part.receiveShadow = true;
      if (!window && !roof) return;
      const material = original.clone();
      if (window) windows.push(material);
      if (roof) applyRoofSnow(material);
      part.material = material;
      altered.push(material);
    });
    object.name = 'workshop-built:' + trade;
    return { object, altered, windows };
  }, [scene, trade, snowy]);
  useEffect(() => () => model.altered.forEach((material) => material.dispose()), [model]);
  useEffect(() => {
    for (const window of model.windows) window.emissiveIntensity = .08 + light * 1.75;
  }, [light, model]);
  return <primitive object={model.object} dispose={null} />;
}

function WorkshopLantern({ x, light }: { x: number; light: number }) {
  return (
    <group position={[x, .41, .281]}>
      <mesh position={[x > 0 ? -.039 : .039, .137, -.018]}>
        <boxGeometry args={[.114, .012, .054]} />
        <meshStandardMaterial color="#765341" />
      </mesh>
      <mesh position-y={.108}>
        <cylinderGeometry args={[.005, .005, .067, 5]} />
        <meshStandardMaterial color="#6f5744" />
      </mesh>
      <mesh position-y={.086}>
        <cylinderGeometry args={[.034, .038, .026, 8]} />
        <meshStandardMaterial color="#67493d" />
      </mesh>
      <mesh>
        <sphereGeometry args={[.044, 10, 6]} />
        <meshStandardMaterial color="#e6ac73" emissive="#ff9d53" emissiveIntensity={.12 + light * .86} />
      </mesh>
    </group>
  );
}

export function Workshop({ trade, level, at, rotation, night, working, snowy }: {
  trade: string; level: number; at: Vector3; rotation: number; night: number; working: boolean; snowy: boolean;
}) {
  const fallback = <Vox original model={`workshop:${trade}:${level}`} parts={() => workshopParts(trade, level)} />;
  const url = detailedGraphics ? graphicAsset('botteghe/' + trade) : undefined;
  const light = Math.max(working ? .53 : 0, night);
  const color = pennants[trade] ?? '#ad885f';
  return (
    <group position={at} rotation-y={rotation}>
      {url ? (
        <GraphicAsset fallback={fallback}>
          <WorkshopBuilding trade={trade} url={url} light={light} snowy={snowy} />
          {level >= 2 && (
            <group position={[0, .473, .267]}>
              <mesh>
                <boxGeometry args={[.168, .048, .018]} />
                <meshStandardMaterial color="#cbad80" />
              </mesh>
              <mesh position-z={.011}>
                <octahedronGeometry args={[.019, 0]} />
                <meshStandardMaterial color={color} />
              </mesh>
            </group>
          )}
          {level >= 3 && <>
            <WorkshopLantern x={-.411} light={light} />
            <WorkshopLantern x={.411} light={light} />
          </>}
          {level >= 4 && (
            <group position={[.416, .516, -.173]} name="workshop-standard">
              <mesh>
                <cylinderGeometry args={[.011, .011, .90, 7]} />
                <meshStandardMaterial color="#6f5744" />
              </mesh>
              <mesh position={[.077, .368, 0]}>
                <boxGeometry args={[.155, .126, .014]} />
                <meshStandardMaterial color={color} roughness={.95} />
              </mesh>
              <mesh position={[.077, .368, .009]} rotation-z={Math.PI / 4}>
                <boxGeometry args={[.047, .047, .009]} />
                <meshStandardMaterial color="#e1cd9c" />
              </mesh>
            </group>
          )}
          {level >= 5 && (
            <group name="workshop-gold-crest" position={[0, .868, 0]}>
              <mesh position-y={-.118}>
                <cylinderGeometry args={[.010, .016, .159, 6]} />
                <meshStandardMaterial color="#a7814d" />
              </mesh>
              <mesh rotation-z={Math.PI / 4}>
                <torusGeometry args={[.047, .013, 5, 8]} />
                <meshStandardMaterial color="#e0bb75" metalness={.39} roughness={.36} />
              </mesh>
            </group>
          )}
        </GraphicAsset>
      ) : fallback}
    </group>
  );
}
