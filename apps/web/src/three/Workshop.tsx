import { useEffect, useMemo } from 'react';
import { useLoader } from '@react-three/fiber';
import { BoxGeometry, CylinderGeometry, Mesh, MeshStandardMaterial, OctahedronGeometry, SphereGeometry, TorusGeometry, type BufferGeometry, type Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { makePaint, painted, paintMaterial, paintParts } from './painted';
import { GraphicAsset } from './GraphicAssetBoundary';
import { detailedGraphics, graphicAsset } from './graphics';
import { workshopParts } from './models';
import { Vox } from './Vox';

const pennants: Readonly<Record<string, string | undefined>> = {
  code: '#a75e49', writing: '#648aa3', research: '#66988a', design: '#b77c93',
  data: '#8184b2', ops: '#9c8471', other: '#bd9359',
};

function WorkshopBuilding({ trade, url, light, snowy }: { trade: string; url: string; light: number; snowy: boolean }) {
  const { scene } = useLoader(GLTFLoader, url);
  const model = useMemo(() => {
    const object = painted(scene, {
      key: `workshop|${snowy}`,
      layer: ({ name }) => name === 'workshop-window' || name === 'workshop-ember' ? null : snowy && name === 'workshop-roof' ? 'roof' : 'paint',
    }).clone(true);
    const altered: MeshStandardMaterial[] = [];
    const windows: MeshStandardMaterial[] = [];
    object.traverse((part) => {
      if (!(part instanceof Mesh) || !(part.material instanceof MeshStandardMaterial)) return;
      const original = part.material;
      const window = original.name === 'workshop-window';
      const roof = part.userData.layer === 'roof';
      part.castShadow = !window && original.name !== 'workshop-ember';
      part.receiveShadow = true;
      if (!window && !roof) return;
      const material = roof ? makePaint({ side: original.side, snow: true }) : original.clone();
      if (window) windows.push(material);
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

const trimmings = new Map<string, BufferGeometry>();
/** Everything a level adds to the workshop: sign, lantern frames, standard and gold crest, in one mesh. */
function trimming(level: number, color: string) {
  const key = `${level}|${color}`;
  const known = trimmings.get(key);
  if (known) return known;
  const parts: Parameters<typeof paintParts>[0][number][] = [
    { geometry: new BoxGeometry(.168, .048, .018).translate(0, .473, .267), color: '#cbad80' },
    { geometry: new OctahedronGeometry(.019, 0).translate(0, .473, .278), color },
  ];
  if (level >= 3) for (const x of [-.411, .411]) parts.push(
    { geometry: new BoxGeometry(.114, .012, .054).translate(x + (x > 0 ? -.039 : .039), .547, .263), color: '#765341' },
    { geometry: new CylinderGeometry(.005, .005, .067, 5).translate(x, .518, .281), color: '#6f5744' },
    { geometry: new CylinderGeometry(.034, .038, .026, 8).translate(x, .496, .281), color: '#67493d' },
  );
  if (level >= 4) parts.push(
    { geometry: new CylinderGeometry(.011, .011, .90, 7).translate(.416, .516, -.173), color: '#6f5744' },
    { geometry: new BoxGeometry(.155, .126, .014).translate(.493, .884, -.173), color, roughness: .95 },
    { geometry: new BoxGeometry(.047, .047, .009).rotateZ(Math.PI / 4).translate(.493, .884, -.164), color: '#e1cd9c' },
  );
  if (level >= 5) parts.push(
    { geometry: new CylinderGeometry(.010, .016, .159, 6).translate(0, .750, 0), color: '#a7814d' },
    { geometry: new TorusGeometry(.047, .013, 5, 8).rotateZ(Math.PI / 4).translate(0, .868, 0), color: '#e0bb75', metalness: .39, roughness: .36 },
  );
  const geometry = paintParts(parts);
  trimmings.set(key, geometry);
  return geometry;
}
let bulbs: BufferGeometry | undefined;
const paper = () => bulbs ??= paintParts([-.411, .411].map(x => ({ geometry: new SphereGeometry(.044, 10, 6).translate(x, .41, .281), color: '#e6ac73' })));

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
          {level >= 2 && <mesh name="workshop-trimmings" geometry={trimming(level, color)} material={paintMaterial()} dispose={null} />}
          {level >= 3 && <mesh geometry={paper()} dispose={null}>
            <meshStandardMaterial color="#e6ac73" emissive="#ff9d53" emissiveIntensity={.12 + light * .86} />
          </mesh>}
        </GraphicAsset>
      ) : fallback}
    </group>
  );
}
