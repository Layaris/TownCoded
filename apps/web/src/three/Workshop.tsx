import { useEffect, useMemo } from 'react';
import { useLoader } from '@react-three/fiber';
import { BoxGeometry, CylinderGeometry, LatheGeometry, Mesh, MeshStandardMaterial, SphereGeometry, TorusGeometry, Vector2, type BufferGeometry, type Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { makePaint, painted, paintMaterial, paintParts } from './painted';
import { SoftGraphic } from './GraphicAppear';
import { enableMeshopt } from './gltf';
import { detailedGraphics, graphicAsset } from './graphics';
import { workshopParts } from './models';
import { Vox } from './Vox';

const pennants: Readonly<Record<string, string | undefined>> = {
  code: '#a75e49', writing: '#648aa3', research: '#66988a', design: '#b77c93',
  data: '#8184b2', ops: '#9c8471', other: '#bd9359',
};

function WorkshopBuilding({ trade, url, light, snowy }: { trade: string; url: string; light: number; snowy: boolean }) {
  const { scene } = useLoader(GLTFLoader, url, enableMeshopt);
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
      const material = roof ? makePaint({ side: original.side, snow: true, grain: part.geometry.hasAttribute('grain') }) : original.clone();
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
function trimming(trade: string, level: number, color: string) {
  const key = `${trade}|${level}|${color}`;
  const known = trimmings.get(key);
  if (known) return known;
  const parts: Parameters<typeof paintParts>[0][number][] = [
    { geometry: new BoxGeometry(.176, .056, .012).translate(0, .473, .264), color: '#5b3a2c' },
    { geometry: new BoxGeometry(.160, .041, .016).translate(0, .473, .267), color: '#cbad80' },
    ...[0, 1, 2, 3, 4].map((i) => ({ geometry: new SphereGeometry(.0085, 7, 5).scale(1, 1, .45).translate(Math.sin(i * 1.2566) * .0105, .473 + Math.cos(i * 1.2566) * .0105, .277), color })),
    { geometry: new SphereGeometry(.005, 6, 4).translate(0, .473, .281), color: '#e0bb75', metalness: .3, roughness: .4 },
    ...(trade === 'ops' ? [] : [-.062, .062]).map((x) => ({ geometry: new CylinderGeometry(.0028, .0028, .042, 5).translate(x, .517, .264), color: '#b89a62' })),
  ];
  // No eaves here: a small gate holds what the others hang from the roof.
  const gate = trade === 'data' || trade === 'other';
  if (gate) parts.push(
    { geometry: new BoxGeometry(.94, .026, .030).translate(0, .551, .262), color: '#5b3a2c' },
    { geometry: new BoxGeometry(.98, .012, .042).translate(0, .570, .262), color: '#8a4a34' },
    ...[-.434, .434].flatMap((x) => [
      { geometry: new BoxGeometry(.030, .47, .030).translate(x, .315, .262), color: '#765341' },
      { geometry: new BoxGeometry(.044, .040, .044).translate(x, .100, .262), color: '#3b2a26' },
    ]),
  );
  const crest: [number, number, number] = gate ? [0, -.105, .262] : trade === 'ops' ? [0, .145, 0] : [0, .02, 0];
  if (level >= 3) for (const x of [-.411, .411]) parts.push(
    { geometry: new BoxGeometry(.114, .012, .030).translate(x + (x > 0 ? -.039 : .039), .547, .272), color: '#765341' },
    { geometry: new CylinderGeometry(.003, .003, .067, 5).translate(x, .518, .281), color: '#6f5744' },
    { geometry: new CylinderGeometry(.021, .027, .012, 12).translate(x, .458, .281), color: '#3b2a26' },
    { geometry: new CylinderGeometry(.026, .020, .012, 12).translate(x, .361, .281), color: '#3b2a26' },
    { geometry: new CylinderGeometry(.003, .010, .034, 7).translate(x, .339, .281), color },
  );
  if (level >= 4) parts.push(
    { geometry: new CylinderGeometry(.011, .011, .90, 7).translate(.416, .516, -.173), color: '#6f5744' },
    { geometry: new BoxGeometry(.155, .126, .014).translate(.493, .884, -.173), color, roughness: .95 },
    { geometry: new BoxGeometry(.047, .047, .009).rotateZ(Math.PI / 4).translate(.493, .884, -.164), color: '#e1cd9c' },
  );
  if (level >= 5) parts.push(
    { geometry: new CylinderGeometry(.010, .016, .159, 6).translate(0, .750, 0).translate(...crest), color: '#a7814d' },
    { geometry: new TorusGeometry(.047, .011, 7, 20).translate(0, .868, 0).translate(...crest), color: '#e0bb75', metalness: .39, roughness: .36 },
    ...[0, 1, 2, 3, 4].map((i) => ({ geometry: new SphereGeometry(.015, 8, 6).scale(1, 1, .5).translate(Math.sin(i * 1.2566) * .018, .868 + Math.cos(i * 1.2566) * .018, 0).translate(...crest), color: '#e0bb75', metalness: .39, roughness: .36 })),
  );
  const geometry = paintParts(parts);
  trimmings.set(key, geometry);
  return geometry;
}
let bulbs: BufferGeometry | undefined;
/** A ribbed paper lantern. */
const lantern = () => new LatheGeometry(Array.from({ length: 12 }, (_, i) => {
  const t = i / 11;
  return new Vector2(.024 + .022 * Math.sin(Math.PI * t) ** .7 - (i % 2 ? .0026 : 0), .366 + t * .087);
}), 12);
const paper = () => bulbs ??= paintParts([-.411, .411].map(x => ({ geometry: lantern().translate(x, 0, .281), color: '#e6ac73' })));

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
        <SoftGraphic fallback={fallback}>
          <WorkshopBuilding trade={trade} url={url} light={light} snowy={snowy} />
          {level >= 2 && <mesh name="workshop-trimmings" geometry={trimming(trade, level, color)} material={paintMaterial()} dispose={null} />}
          {level >= 3 && <mesh geometry={paper()} dispose={null}>
            <meshStandardMaterial color="#e6ac73" emissive="#ff9d53" emissiveIntensity={.12 + light * .86} />
          </mesh>}
        </SoftGraphic>
      ) : fallback}
    </group>
  );
}
