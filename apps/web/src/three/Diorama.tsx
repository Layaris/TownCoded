import { useEffect, useMemo } from 'react';
import { useLoader } from '@react-three/fiber';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { cliffs } from './cliffs';
import { enableMeshopt } from './gltf';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { PlotView, RingTheme, SeasonTheme, WeatherKind } from '@towncoded/shared';
import { ISLAND_R, PLAZA_LIGHTS, PLAZA_R, PLOT_HALF, PLOT_RING_R, RINGS, islandReach, onPath, plotPlacement, shoreline, worldToPlotLocal } from './layout';
import { glowTexture, seeded } from './voxel';
import { graphicAsset } from './graphics';
import { DuskWindows, LanternPool } from './MachiyaLight';
import { makePaint, painted } from './painted';
import { fieldPaint, mapLawn } from './FieldPaint';
import { IslandFalls } from './IslandFalls';
import { roofMaterials, windowOrder } from './RoofSnow';
import { Heap, flowerShape, slabShape, stoneShape, tuftShape } from './gardenShapes';
import { Grass } from './Grass';
import { landMaterial } from './lawn';
import { townLight } from './townLight';
import { CloudBanks } from './SkyDome';
import { skyLight } from './skyLight';
import { useReducedMotion } from './useReducedMotion';

type AssetName = 'minka' | 'tent' | 'sakura';
type Triple = [number, number, number];
type MeshEvent = import('@react-three/fiber').ThreeEvent<MouseEvent>;

const modelKeys = { minka: 'home_2', tent: 'home_0', sakura: 'sakura_tree' };
const assetPath = (name: AssetName) => graphicAsset('catalogo/' + modelKeys[name])!;
const ivory = new THREE.Color('#f2dfac');

const prepared = new WeakMap<THREE.Group, THREE.Group>();

export function prepareAsset(scene: THREE.Group) {
  const existing = prepared.get(scene);
  if (existing) return existing;
  const groups = new Map<THREE.Material, THREE.BufferGeometry[]>();
  let paneNumber=0;
  scene.updateMatrixWorld(true);
  scene.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    if (Array.isArray(node.material)) return;
    const model = node.geometry.index ? node.geometry.toNonIndexed() : node.geometry.clone();
    model.applyMatrix4(node.matrixWorld);
    if(/^Carta (shoji|laterale)/.test(String(node.userData.name??node.name).replaceAll('_',' '))) {
      const count=model.getAttribute('position').count;
      model.setAttribute('shojiOrder',new THREE.BufferAttribute(new Float32Array(count).fill(paneNumber++),1));
    }
    const geometries = groups.get(node.material) ?? [];
    geometries.push(model);
    groups.set(node.material, geometries);
  });
  const asset = new THREE.Group();
  for (const [material, geometries] of groups) {
    const byAttributes = new Map<string, THREE.BufferGeometry[]>();
    for (const geometry of geometries) {
      const key=Object.keys(geometry.attributes).sort().join(',');
      const compatible=byAttributes.get(key) ?? [];
      compatible.push(geometry);
      byAttributes.set(key,compatible);
    }
    for (const compatible of byAttributes.values()) {
      const geometry = compatible.length > 1 ? mergeGeometries(compatible) : null;
      if (geometry) {
        compatible.forEach(part=>part.dispose());
        asset.add(new THREE.Mesh(geometry,material));
      } else {
        for (const part of compatible) asset.add(new THREE.Mesh(part,material));
      }
    }
  }
  prepared.set(scene, asset);
  return asset;
}

export function DioramaModel({ name, size, position, ry = 0, accent, onClick, lit = false, seasonalTint, snowy = false, night=0 }: {
  name: AssetName;
  size: Triple;
  position?: THREE.Vector3 | Triple;
  ry?: number;
  accent?: string;
  onClick?: (e: MeshEvent) => void;
  lit?: boolean;
  night?: number;
  seasonalTint?: string;
  snowy?: boolean;
}) {
  const { scene } = useLoader(GLTFLoader, assetPath(name), enableMeshopt);
  const model = useMemo(() => {
    const roof = snowy ? roofMaterials(scene) : undefined;
    const root = painted(scene, {
      key: ['diorama', name, seasonalTint, snowy].join('|'),
      layer: mat => windowOrder(mat.name) !== null ? 'window' : mat.name === 'dye' ? 'accent' : roof?.has(mat) ? 'roof' : 'paint',
      order: mat => windowOrder(mat.name) ?? 0,
      tint: mat => {
        if (!seasonalTint || mat.name === 'bark' || mat.color.r <= .5) return mat;
        const colored = mat.clone();
        colored.color.lerp(new THREE.Color(seasonalTint), .73);
        return colored;
      },
    }).clone(true);
    const bounds = new THREE.Box3().setFromObject(root);
    const dimensions = bounds.getSize(new THREE.Vector3());
    const center = bounds.getCenter(new THREE.Vector3());
    root.position.set(-center.x, -bounds.min.y, -center.z);
    const scaled = new THREE.Group();
    scaled.add(root);
    scaled.scale.set(size[0] / dimensions.x, size[1] / dimensions.y, size[2] / dimensions.z);
    const own: THREE.Material[] = [];
    const dusk = { value: night };
    root.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      child.castShadow = true;
      child.receiveShadow = true;
      const { side } = child.material as THREE.Material;
      const grain = child.geometry.hasAttribute('grain');
      if (child.userData.layer === 'window') child.material = makePaint({ grain, side, dusk });
      else if (child.userData.layer === 'roof') child.material = makePaint({ grain, side, snow: true });
      else if (child.userData.layer === 'accent') child.material = makePaint({ grain, side, accent: new THREE.Color(accent ?? '#b96654').lerp(ivory, .1) });
      else return;
      own.push(child.material as THREE.Material);
    });
    return { object: scaled, own, dusk: name === 'sakura' ? null : dusk };
    // `night` only sets the first frame of the windows.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene, size[0], size[1], size[2], accent, seasonalTint, name, snowy]);
  useEffect(() => () => model.own.forEach(material => material.dispose()), [model]);
  return (
    <group position={position} rotation={[0,ry,0]} onClick={onClick}
      onPointerOver={onClick ? () => { document.body.style.cursor = 'pointer'; } : undefined}
      onPointerOut={onClick ? () => { document.body.style.cursor = ''; } : undefined}>
      <primitive object={model.object} dispose={null} />
      {model.dusk && <DuskWindows dusk={model.dusk} night={lit?Math.max(.6,night):night}/>}
    </group>
  );
}

const terrainMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .94 });
const botanicalMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .94 });
botanicalMaterial.onBeforeCompile = (shader) => townLight(shader, true);
const meadowMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8, side: THREE.DoubleSide });
meadowMaterial.onBeforeCompile = (shader) => townLight(shader, true);
const leafPalette = ['#96bd83','#99bf87','#99bd86','#a3c58e','#99bf85','#9cc58b'];

function colorGeometry(verts: number[], colors: number[]): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts,3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors,3));
  geo.computeVertexNormals();
  return geo;
}

function fallsRadius(angle: number, coast: ReturnType<typeof shoreline>) {
  const bearing = (Math.PI * 2.5 - angle) % (Math.PI * 2);
  const i = bearing / (Math.PI * 2) * coast.length;
  const step = Math.floor(i);
  return THREE.MathUtils.lerp(coast[step]!.d, coast[(step + 1) % coast.length]!.d, i - step) - .4;
}

export function makeLand(seed: string, radius: number, depth: number, season: SeasonTheme, lod = 2) {
  const r = seeded(seed);
  const coast = shoreline(radius, r);
  const points = coast.length;
  const ring = (fraction: number): THREE.Vector3[] => coast.map(({a,d}) => new THREE.Vector3(Math.cos(a)*d*fraction, 0, Math.sin(a)*d*fraction));
  const greens = season === 'yuki' ? ['#d4dee4', '#d9e2e6', '#d6e7ea'] :
    season === 'momiji' ? ['#cabe81', '#c9c77c', '#d3bd82'] :
    season === 'matsuri' ? ['#89b67c','#83b685','#88b677','#90bc7d'] : leafPalette;
  const top = [ring(.24), ring(.47), ring(.69), ring(.86), ring(1)];
  const vertices: number[] = [];
  const colors: number[] = [];
  const color = new THREE.Color();
  const tri = (a: THREE.Vector3,b: THREE.Vector3,c: THREE.Vector3,col: string,shade = 1) => {
    color.set(col).multiplyScalar(shade);
    for (const p of [a,b,c]) {
      vertices.push(p.x,p.y,p.z);
      colors.push(color.r,color.g,color.b);
    }
  };
  const pick = (p: string[]) => p[Math.floor(r()*p.length)]!;
  for (let i=0;i<points;i++) {
    const j=(i+1)%points;
    tri(new THREE.Vector3(0,0,0),top[0]![j]!,top[0]![i]!,pick(greens));
    for (let k=0;k<top.length-1;k++) {
      const a=top[k]!, b=top[k+1]!;
      tri(a[i]!,b[j]!,b[i]!,pick(greens));
      tri(a[i]!,a[j]!,b[j]!,pick(greens));
    }
  }
  // Distant isles are small: fewer blocks.
  cliffs(coast, depth, seed + ':cliffs', greens[0]!, radius > 12 ? 4 : lod, vertices, colors);
  return colorGeometry(vertices,colors);
}

export function combinedPaint(parts: {geometry: THREE.BufferGeometry; color: string}[]) {
  const colors = new THREE.Color();
  const geometries = parts.map(({geometry,color}) => {
    const nonIndexed = geometry.index ? geometry.toNonIndexed() : geometry;
    nonIndexed.deleteAttribute('uv');
    colors.set(color);
    const count = nonIndexed.getAttribute('position').count;
    const data = new Float32Array(count*3);
    for (let i=0;i<count;i++) data.set([colors.r,colors.g,colors.b],i*3);
    nonIndexed.setAttribute('color',new THREE.BufferAttribute(data,3));
    if (nonIndexed !== geometry) geometry.dispose();
    return nonIndexed;
  });
  const merged = mergeGeometries(geometries)!;
  geometries.forEach(geo => geo.dispose());
  return merged;
}

const pose = new THREE.Object3D();
const place = (x: number, y: number, z: number, yaw: number, wide: number, tall: number, deep: number) => {
  pose.position.set(x, y, z);
  pose.rotation.set(0, yaw, 0);
  pose.scale.set(wide, tall, deep);
  pose.updateMatrix();
  return pose.matrix;
};

export function makeDioramaPaths(plots: PlotView[], paved: boolean, seed: string, winter = false, lite = false) {
  const rng = seeded(seed+'-stones');
  const heap = new Heap();
  const stones = paved ? ['#cfc5b0','#d9cfba','#bcb49f','#c9bda6','#d3cbbb'] : ['#cfb69b','#dac0a0','#c8b098','#c6af90'];
  let laid = 0;
  const addStone = (x: number,z: number,w: number,d: number,a: number,c: string,height = .055) =>
    heap.add(slabShape(laid++, !lite), place(x, -.012, z, a, w*.6, height*.9+.02+(laid%3)*.004, d*.6), c);
  for (let step=0; step<37; step++) {
    const a=step/37*Math.PI*2;
    const d=4.05+(rng()-.5)*.22;
    addStone(Math.cos(a)*d,Math.sin(a)*d,.63,.54,-a+.2,stones[step%stones.length]!);
  }
  for (let slot=0;slot<12;slot++) {
    const placement=plotPlacement(slot);
    for (let distance=4.72, i=0;distance<8.95;distance+=.61,i++) {
      addStone(placement.x/PLOT_RING_R*distance,placement.z/PLOT_RING_R*distance,.53,.57,placement.ry + (rng()-.5)*.3,stones[(slot+i*2)%stones.length]!);
    }
  }
  for (const plot of plots) {
    const placement = plotPlacement(plot.slot);
    const tint = new THREE.Color(plot.color).lerp(new THREE.Color('#c2b296'),.64).getHexString();
    for (const [x,z] of [[-1.93,-1.94],[1.93,-1.94],[-1.96,1.75],[1.96,1.75]]) {
      const angle=placement.ry;
      addStone(placement.x+x!*Math.cos(angle)+z!*Math.sin(angle),placement.z-x!*Math.sin(angle)+z!*Math.cos(angle),.39,.37,rng()*3,'#'+tint,.08);
    }
  }
  for (let n=0;n<285;n++) {
    const x=(rng()-.5)*36; const z=(rng()-.5)*36;
    const d = Math.hypot(x,z);
    const occupied=plots.some(({slot})=>{
      const [u,v]=worldToPlotLocal(slot,x,z);
      return Math.abs(u)<PLOT_HALF+.18 && Math.abs(v)<PLOT_HALF+.18;
    });
    if (d>ISLAND_R-1.0 || d<PLAZA_R-.3 || onPath(x,z) || occupied) continue;
    const s=.07+rng()**2*.23, yaw=rng()*5, tint=['#bfbdb2','#cbc3b0','#b1b2ac','#d2c8b4','#a8aca2'][Math.floor(rng()*5)]!;
    heap.add(stoneShape(n, !lite && s>.2, winter), place(x,.12*s,z,yaw,s,.62*s,s*.86), tint);
    // Stones like company: a small one beside the big ones.
    if (s>.17) heap.add(stoneShape(n+2, false, winter), place(x+Math.cos(yaw)*s*1.15,.04*s,z+Math.sin(yaw)*s*1.15,yaw*2,s*.42,.3*s,s*.38), tint);
  }
  return heap.build();
}
/** The wild flowers near the shore. */
function Meadow({ seed, season }: { seed: string; season: SeasonTheme }) {
  const geometry = useMemo(() => {
    const heap = new Heap();
    const blooms = seeded(seed + '-blooms');
    const petals = {
      sakura: ['#ff9dbb', '#fff0ee', '#f07ba2'],
      matsuri: ['#ffd25e', '#fff6dc', '#b98be6'],
      momiji: ['#f0944a', '#dc5f45', '#ffd67c'],
      yuki: [],
    }[season];
    const leaf = season === 'momiji' ? '#8c9a4c' : '#5f9a52';
    for (let i = 0; i < 28; i++) {
      const angle = (i / 28) * Math.PI * 2 + (blooms() - .5) * .12;
      if (Math.abs(angle - .99) < .25 || Math.abs(angle - 3.06) < .24) continue;
      const distance = 13.6 + blooms() * 3.2;
      const centerX = Math.cos(angle) * distance;
      const centerZ = Math.sin(angle) * distance;
      for (let j = 0; j < 3; j++) {
        const x = centerX + (blooms() - .5) * .64;
        const z = centerZ + (blooms() - .5) * .64;
        const h = .13 + blooms() * .15, yaw = blooms() * 6;
        heap.add(tuftShape(5, .09), place(x, 0, z, yaw, h * .95, h * .95, h * .95), leaf);
        // Two or three heads on their stalks, the tallest in the middle.
        for (let k = 0; k < 3; k++) {
          const a = yaw + k * 2.2, out = k * .055, top = h + .05 - k * .035, size = (.17 + blooms() * .07) * (1 - k * .16), px = x + Math.cos(a) * out, pz = z + Math.sin(a) * out;
          heap.add(tuftShape(1, .05), place(px, 0, pz, a, .06, top * 1.05, .06), leaf);
          pose.position.set(px, top, pz);
          pose.rotation.set((blooms() - .5) * .7, a, (blooms() - .5) * .7);
          pose.scale.setScalar(size);
          pose.updateMatrix();
          heap.add(flowerShape(j === 1 ? 8 : 5), pose.matrix, petals[j] ?? '#fff3ea');
        }
      }
    }
    return heap.build();
  }, [seed, season]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return <mesh name="Diorama meadow" geometry={geometry} material={meadowMaterial} receiveShadow />;
}

/** The light of the lamps on the ground and in the air: their stone is in VillageFair.tsx. */
function PlazaLights({ night }: { night: number }) {
  const strength = THREE.MathUtils.smoothstep(night, .2, .82);
  return (
    <group name="Plaza path lights">
      {strength > 0 && PLAZA_LIGHTS.map(({ x, z }, i) => (
        <group key={i}>
          <LanternPool at={[x, .095, z]} night={night} width={2.65} strength={1.7} />
          <sprite position={[x, .49, z]} scale={[1.46, 1.46, 1]} raycast={() => {}}>
            <spriteMaterial color="#ffad5c" map={glowTexture()} transparent opacity={strength * .52}
              depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
          </sprite>
        </group>
      ))}
    </group>
  );
}

export function DioramaLand({ works, themes, hour, weather, plots, paved, season, seed, night, rings = 0, winter = false, lite = false }: {
  plots: PlotView[]; paved: boolean; season: SeasonTheme; seed: string; night: number; rings?: number; winter?: boolean; lite?: boolean; hour: number; weather?: WeatherKind;
  works: readonly string[]; themes?: (RingTheme | null)[];
}) {
  // The little sky islets float beyond the rings of land.
  const out = islandReach(rings) / ISLAND_R;
  const bank = useMemo(() => shoreline(ISLAND_R, seeded(seed)), [seed]);
  const outerRing = RINGS[Math.min(RINGS.length, rings) - 1];
  const surface = winter ? 'yuki' : season;
  const still = useReducedMotion();
  const light = useMemo(() => skyLight(hour, weather && { kind: weather }), [hour, weather]);
  const land = useMemo(() => {
    const geometry = makeLand(seed, ISLAND_R, 9.7, surface);
    mapLawn(geometry);
    return geometry;
  }, [seed, surface]);
  const paint = useMemo(() => fieldPaint(seed, surface, plots, paved, lite), [seed, surface, plots, paved, lite]);
  useEffect(() => () => paint.dispose(), [paint]);
  const ground = useMemo(() => landMaterial(paint, surface === 'yuki'), [paint, surface]);
  useEffect(() => () => ground.dispose(), [ground]);
  const paths = useMemo(() => makeDioramaPaths(plots, paved, seed, surface === 'yuki', lite),[seed,paved,plots,surface,lite]);
  useEffect(() => () => land.dispose(), [land]);
  useEffect(() => () => paths.dispose(), [paths]);
  return (
    <group name="Diorama Hanabira">
      <mesh name="Scogliera e prato" geometry={land} material={ground} receiveShadow>
      </mesh>
      <mesh name="Sentieri e pietre dei lotti" geometry={paths} material={botanicalMaterial} receiveShadow />
      <PlazaLights night={night} />
      <Grass seed={seed} season={surface} plots={plots} works={works} rings={rings} themes={themes} paint={paint} lite={lite} still={still} />
      {surface !== 'yuki' && <Meadow seed={seed} season={surface} />}
      <IslandFalls angle={.57} radius={outerRing ? outerRing.outer - .4 : fallsRadius(.57, bank)}
        base={outerRing?.y ?? 0} light={light} seed={seed} night={night} winter={surface === 'yuki'} />
      <IslandFalls angle={3.98} radius={outerRing ? outerRing.outer - .4 : fallsRadius(3.98, bank)}
        base={outerRing?.y ?? 0} light={light} seed={seed + '-seconda'} night={night} winter={surface === 'yuki'} small />
      <SkyIslet seed={seed+'-a'} position={[-27*out,-4,5*out]} season={surface} />
      <SkyIslet seed={seed+'-b'} position={[7*out,2,-24*out]} season={surface} small />
      <CloudBanks seed={seed} light={light} night={night} spread={out} lite={lite} still={still} />
    </group>
  );
}

function SkyIslet({ seed, position, season, small=false }:{seed:string;position:Triple;season:SeasonTheme;small?:boolean}) {
  const rock = useMemo(()=>makeLand(seed,small?3.4:4.65,small?3.8:5,season),[seed,season,small]);
  useEffect(() => () => rock.dispose(), [rock]);
  return (
    <group position={position} name="Isolotto di sfondo">
      <mesh geometry={rock} material={terrainMaterial} receiveShadow />
      <DioramaModel name="sakura" size={small?[1.8,2,1.7]:[3.0,3.1,2.8]} position={[.19,0,.15]} seasonalTint={season==='yuki'?'#e6eaf0':season==='momiji'?'#d78b67':undefined}/>
    </group>
  );
}
