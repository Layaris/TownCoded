import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useLoader } from '@react-three/fiber';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { PlotView, SeasonTheme } from '@towncoded/shared';
import { ISLAND_R, PLAZA_R, PLOT_HALF, PLOT_RING_R, RINGS, islandReach, onPath, plotPlacement, polar, shoreline, worldToPlotLocal } from './layout';
import { glowTexture, seeded } from './voxel';
import { graphicAsset } from './graphics';
import { DuskWindows, LanternPool } from './MachiyaLight';
import { makePaint, painted } from './painted';
import { fieldPaint, mapLawn } from './FieldPaint';
import { IslandFalls } from './IslandFalls';
import { roofMaterials } from './RoofSnow';

type AssetName = 'minka' | 'tent' | 'sakura';
type Triple = [number, number, number];
type MeshEvent = import('@react-three/fiber').ThreeEvent<MouseEvent>;

const modelKeys = { minka: 'home_2', tent: 'home_0', sakura: 'sakura_tree' };
const assetPath = (name: AssetName) => graphicAsset('catalogo/' + modelKeys[name])!;
const sourceAccent = new THREE.Color('#b96654');
const sourceEdge = new THREE.Color('#965649');
const curtain = ['#bd6e61','#c87b69','#b7665c'].map(hex => new THREE.Color(hex));
const ivory = new THREE.Color('#f2dfac');
const nearColor = (a: THREE.Color,b: THREE.Color) => Math.abs(a.r-b.r)+Math.abs(a.g-b.g)+Math.abs(a.b-b.b)<.018;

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
  const { scene } = useLoader(GLTFLoader,assetPath(name));
  const model = useMemo(() => {
    const roof = snowy ? roofMaterials(scene) : undefined;
    const newAccent = accent ? new THREE.Color(accent).lerp(ivory, .26) : null;
    const newEdge = newAccent?.clone().multiplyScalar(.64);
    const isPane = (mat: THREE.MeshStandardMaterial) => name==='minka' && mat.name.startsWith('#f5ba78');
    const panes: THREE.Material[] = [];
    const root = painted(scene, {
      key: ['diorama', name, accent, lit, seasonalTint, snowy].join('|'),
      layer: mat => isPane(mat) ? 'window' : roof?.has(mat) ? 'roof' : 'paint',
      order: mat => {
        if (!panes.includes(mat)) panes.push(mat);
        return panes.indexOf(mat) * 3;
      },
      tint: mat => {
        const base = nearColor(mat.color,sourceAccent) || (name === 'minka' && curtain.some(c => nearColor(mat.color,c)));
        const edge = nearColor(mat.color,sourceEdge);
        const colored = mat.clone();
        if (newAccent && base) colored.color.copy(newAccent);
        if (newEdge && edge) colored.color.copy(newEdge);
        if (seasonalTint && mat.color.r > .5) colored.color.lerp(new THREE.Color(seasonalTint), .73);
        if (isPane(mat)) colored.emissiveIntensity = 1;
        else if (lit) colored.emissiveIntensity *= 1.8;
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
      if (child.userData.layer === 'window') child.material = makePaint({ side, dusk });
      else if (child.userData.layer === 'roof') child.material = makePaint({ side, snow: true });
      else return;
      own.push(child.material as THREE.Material);
    });
    return { object: scaled, own, dusk: panes.length || name === 'minka' ? dusk : null };
    // `night` only sets the first frame of the windows.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene, size[0], size[1], size[2], accent, lit, seasonalTint, name, snowy]);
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
const leafPalette = ['#96bd83','#99bf87','#99bd86','#a3c58e','#99bf85','#9cc58b'];
const soilPalette = ['#88755f', '#927d65', '#9c876a', '#7d6b58'];
const cliffPalette = ['#556479','#617184','#6a7b8c','#47596f','#788494','#516376','#6a7280'];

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

export function makeLand(seed: string, radius: number, depth: number, season: SeasonTheme) {
  const r = seeded(seed);
  const coast = shoreline(radius, r);
  const points = coast.length;
  const ring = (fraction: number, y: number, shift: number, jitter = 0): THREE.Vector3[] =>
    coast.map(({a,d}) => new THREE.Vector3(Math.cos(a)*d*fraction+shift, y + (r()-.5)*jitter, Math.sin(a)*d*fraction+shift*.12));
  const greens = season === 'yuki' ? ['#d4dee4', '#d9e2e6', '#d6e7ea'] :
    season === 'momiji' ? ['#cabe81', '#c9c77c', '#d3bd82'] :
    season === 'matsuri' ? ['#89b67c','#83b685','#88b677','#90bc7d'] : leafPalette;
  const ledges = [
    { points: ring(1, 0, 0), colors: greens },
    { points: ring(1.002, -depth * .053, 0, depth * .046), colors: ['#7e8e82', '#7f8673', '#85947c'] },
    { points: ring(.992, -depth * .119, depth * .012, depth * .073), colors: soilPalette },
    { points: ring(.977, -depth * .228, depth * .018, depth * .116), colors: ['#7d756b', '#8a806f', '#9b8971', '#6d7169'] },
    { points: ring(.974, -depth * .276, depth * .035, depth * .112), colors: cliffPalette },
    { points: ring(.902, -depth * .456, depth * .062, depth * .181), colors: ['#647482', '#707b81', '#697579', '#5b6b7b'] },
    { points: ring(.758, -depth * .628, depth * .077, depth * .187), colors: cliffPalette },
    { points: ring(.661, -depth * .704, depth * .099, depth * .155), colors: ['#77848a', '#817e7e', '#6e737e', '#849092'] },
    { points: ring(.447, -depth * .875, depth * .128, depth * .134), colors: cliffPalette },
    { points: ring(.084, -depth, depth * .17, depth * .086), colors: cliffPalette },
  ];
  const top = [ring(.24, 0, 0), ring(.47, 0, 0), ring(.69, 0, 0), ring(.86, 0, 0), ledges[0]!.points];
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
    for (let k = 0; k < ledges.length - 1; k++) {
      const { points: a, colors: palette } = ledges[k]!;
      const b = ledges[k + 1]!.points;
      const tone = .98 - k * .025;
      tri(a[i]!, a[j]!, b[j]!, pick(palette), tone);
      tri(a[i]!, b[j]!, b[i]!, pick(palette), tone);
    }
    const underside = ledges.at(-1)!.points;
    tri(underside[i]!, underside[j]!, new THREE.Vector3(depth * .2, -depth * 1.02, 0), pick(cliffPalette), .73);
  }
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

export function makeDioramaPaths(plots: PlotView[], paved: boolean, seed: string) {
  const rng = seeded(seed+'-stones');
  const parts: {geometry:THREE.BufferGeometry;color:string}[] = [];
  const stones = paved ? ['#cfc5b0','#d9cfba','#bcb49f'] : ['#cfb69b','#dac0a0','#c8b098','#c6af90'];
  const addStone = (x: number,z: number,w: number,d: number,a: number,c: string,height = .055) => {
    const g = new THREE.CylinderGeometry(.64,.66,height,5 + Math.floor(rng()*3),1);
    g.scale(w,1,d).rotateY(a).translate(x,.011+height*.27,z);
    parts.push({geometry:g,color:c});
  };
  for (let step=0; step<37; step++) {
    const a=step/37*Math.PI*2;
    const d=4.05+(rng()-.5)*.22;
    addStone(Math.cos(a)*d,Math.sin(a)*d,.63,.54,-a+.2,stones[step%stones.length]!);
  }
  for (let slot=0;slot<12;slot++) {
    const placement=plotPlacement(slot);
    for (let distance=4.72;distance<8.95;distance+=.61) {
      addStone(placement.x/PLOT_RING_R*distance,placement.z/PLOT_RING_R*distance,.53,.57,placement.ry + (rng()-.5)*.3,stones[slot%stones.length]!);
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
    const s=.08+rng()*.24;
    const g=new THREE.IcosahedronGeometry(1,0).scale(s,.34*s,s*.84).rotateY(rng()*5).translate(x,.24*s,z);
    parts.push({geometry:g,color:['#7d9c83','#9caf90','#c7b09a','#dbadad','#788a83'][Math.floor(rng()*5)]!});
  }
  return combinedPaint(parts);
}
function Meadow({ seed, season }: { seed: string; season: SeasonTheme }) {
  const geometry = useMemo(() => {
    const rng = seeded(seed + '-meadow');
    const palette = season === 'momiji' ? ['#9c9d62', '#aaa476'] : ['#779b70', '#8ea675', '#a2b784'];
    const positions: number[] = [];
    const colors: number[] = [];
    const color = new THREE.Color();
    for (let i = 0; i < 190; i++) {
      const a = rng() * Math.PI * 2;
      const d = 14 + rng() * 3.65;
      const x = Math.cos(a) * d;
      const z = Math.sin(a) * d;
      // Keep the occupied lots, benches and the base of the falls clear.
      if (Math.abs(a - .99) < .24 || Math.abs(a - 3.06) < .22) continue;
      for (let blade = 0; blade < 3; blade++) {
        const dx = (rng() - .5) * .12;
        const dz = (rng() - .5) * .12;
        const h = .075 + rng() * .09;
        const tilt = rng() * Math.PI * 2;
        const span = .027 + rng() * .012;
        positions.push(x + dx - Math.cos(tilt) * span, .005, z + dz - Math.sin(tilt) * span,
          x + dx + Math.cos(tilt) * span, .005, z + dz + Math.sin(tilt) * span,
          x + dx + Math.sin(tilt) * .035, h, z + dz + Math.cos(tilt) * .03);
        color.set(palette[Math.floor(rng() * palette.length)]!);
        for (let vertex = 0; vertex < 3; vertex++) colors.push(color.r, color.g, color.b);
      }
    }

    const blooms = seeded(seed + '-blooms');
    const petals = {
      sakura: ['#f4adc2', '#f7d7d9', '#e685a6'],
      matsuri: ['#f8d383', '#fff2c2', '#c6a4e1'],
      momiji: ['#e4a466', '#d57d61', '#f3cc81'],
      yuki: [],
    }[season];
    const addTriangle = (a: Triple, b: Triple, c: Triple, tint: string) => {
      positions.push(...a, ...b, ...c);
      color.set(tint);
      for (let vertex = 0; vertex < 3; vertex++) colors.push(color.r, color.g, color.b);
    };
    for (let i = 0; i < 28; i++) {
      const angle = (i / 28) * Math.PI * 2 + (blooms() - .5) * .12;
      if (Math.abs(angle - .99) < .25 || Math.abs(angle - 3.06) < .24) continue;
      const distance = 13.6 + blooms() * 3.2;
      const centerX = Math.cos(angle) * distance;
      const centerZ = Math.sin(angle) * distance;
      for (let j = 0; j < 3; j++) {
        const x = centerX + (blooms() - .5) * .64;
        const z = centerZ + (blooms() - .5) * .64;
        const h = .12 + blooms() * .15;
        const size = .085 + blooms() * .045;
        const tint = petals[j] ?? '#f7e9df';
        addTriangle([x - .025, .01, z], [x + .025, .01, z], [x, h, z], '#597958');
        for (let petal = 0; petal < 5; petal++) {
          const a = petal * Math.PI * 2 / 5;
          const b = (petal + 1) * Math.PI * 2 / 5;
          addTriangle([x, h + .045, z], [x + Math.cos(a) * size, h, z + Math.sin(a) * size],
            [x + Math.cos(b) * size, h, z + Math.sin(b) * size], petal === 1 ? '#fff2c5' : tint);
        }
      }
    }
    return colorGeometry(positions, colors);
  }, [seed, season]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh name="Diorama meadow" geometry={geometry} receiveShadow>
      <meshStandardMaterial vertexColors side={THREE.DoubleSide} roughness={1} />
    </mesh>
  );
}

const PLAZA_LIGHTS = Array.from({ length: 6 }, (_, i) => polar(i * 60, 5.5));

function PlazaLights({ night }: { night: number }) {
  const strength = THREE.MathUtils.smoothstep(night, .2, .82);
  const { stone, glass } = useMemo(() => {
    const stoneParts = PLAZA_LIGHTS.flatMap(({ x, z, ry }) => [
      { geometry: new THREE.CylinderGeometry(.22, .29, .13, 6).rotateY(ry).translate(x, .065, z), color: '#8b968f' },
      { geometry: new THREE.CylinderGeometry(.11, .15, .25, 6).rotateY(ry).translate(x, .25, z), color: '#657a74' },
      { geometry: new THREE.CylinderGeometry(.14, .23, .13, 6).rotateY(ry).translate(x, .67, z), color: '#73827f' },
    ]);
    const glassParts = PLAZA_LIGHTS.map(({ x, z, ry }) => ({
      geometry: new THREE.CylinderGeometry(.175, .15, .24, 6).rotateY(ry).translate(x, .49, z),
      color: '#d4aa69',
    }));
    return { stone: combinedPaint(stoneParts), glass: combinedPaint(glassParts) };
  }, []);
  useEffect(() => () => { stone.dispose(); glass.dispose(); }, [stone, glass]);
  return (
    <group name="Plaza path lights">
      <mesh geometry={stone} material={botanicalMaterial} receiveShadow raycast={() => {}} />
      <mesh geometry={glass} raycast={() => {}}>
        <meshStandardMaterial vertexColors roughness={.65} emissive="#ffc47c" emissiveIntensity={strength * 1.8} />
      </mesh>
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

export function DioramaLand({ plots, paved, season, seed, night, rings = 0, winter = false, lite = false }: {
  plots: PlotView[]; paved: boolean; season: SeasonTheme; seed: string; night: number; rings?: number; winter?: boolean; lite?: boolean;
}) {
  // The little sky islets float beyond the rings of land.
  const out = islandReach(rings) / ISLAND_R;
  const bank = useMemo(() => shoreline(ISLAND_R, seeded(seed)), [seed]);
  const outerRing = RINGS[Math.min(RINGS.length, rings) - 1];
  const surface = winter ? 'yuki' : season;
  const land = useMemo(() => {
    const geometry = makeLand(seed, ISLAND_R, 9.7, surface);
    mapLawn(geometry);
    return geometry;
  }, [seed, surface]);
  const paint = useMemo(() => fieldPaint(seed, surface, plots, paved, lite), [seed, surface, plots, paved, lite]);
  useEffect(() => () => paint.dispose(), [paint]);
  const paths = useMemo(() => makeDioramaPaths(plots, paved, seed),[seed,paved,plots]);
  useEffect(() => () => land.dispose(), [land]);
  useEffect(() => () => paths.dispose(), [paths]);
  return (
    <group name="Diorama Hanabira">
      <mesh name="Scogliera e prato" geometry={land} receiveShadow>
        <meshStandardMaterial map={paint} vertexColors roughness={.94}/>
      </mesh>
      <mesh name="Sentieri e pietre dei lotti" geometry={paths} material={botanicalMaterial} receiveShadow />
      <PlazaLights night={night} />
      {surface !== 'yuki' && <Meadow seed={seed} season={surface} />}
      <IslandFalls angle={.57} radius={outerRing ? outerRing.outer - .4 : fallsRadius(.57, bank)}
        base={outerRing?.y ?? 0} seed={seed} night={night} winter={surface === 'yuki'} />
      <IslandFalls angle={3.98} radius={outerRing ? outerRing.outer - .4 : fallsRadius(3.98, bank)}
        base={outerRing?.y ?? 0} seed={seed + '-seconda'} night={night} winter={surface === 'yuki'} small />
      <SkyIslet seed={seed+'-a'} position={[-27*out,-4,5*out]} season={surface} />
      <SkyIslet seed={seed+'-b'} position={[7*out,2,-24*out]} season={surface} small />
      <DioramaClouds seed={seed+'-clouds'} />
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

// Layer soft white lobes into one reusable texture. Each bank renders as a single sprite.
function makeCloudTexture(seed: string) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const random = seeded(seed);
  for (let i = 0; i < 9; i++) {
    const x = 42 + i * 21.5;
    const y = 80 - Math.sin(i * Math.PI / 8) * (20 + random() * 15);
    const radius = 22 + random() * 17;
    const lobe = ctx.createRadialGradient(x, y, radius * .16, x, y, radius);
    lobe.addColorStop(0, 'rgba(255,255,255,.93)');
    lobe.addColorStop(.55, 'rgba(255,255,255,.62)');
    lobe.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = lobe;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }
  return new THREE.CanvasTexture(canvas);
}

const CLOUD_BANKS = [
  [-24, -6, 16, 16], [20, -7, 19, 17], [-16, -10, 25, 18], [24, -3, 3, 14],
  [-29, -4, -9, 15], [16, -3, -29, 16], [2, -11, 28, 17], [31, -8, 13, 15],
  [-28, -16, 22, 23], [8, -18, 32, 25], [32, -15, -7, 22],
] as const;

function DioramaClouds({ seed }: { seed: string }) {
  const layer = useRef<THREE.Group>(null);
  const elapsed = useRef(0);
  const texture = useMemo(() => makeCloudTexture(seed), [seed]);
  const reducedMotion = useMemo(() => window.matchMedia('(prefers-reduced-motion: reduce)'), []);
  useEffect(() => () => texture.dispose(), [texture]);

  useFrame((_, delta) => {
    if (reducedMotion.matches || !layer.current) return;
    elapsed.current += Math.min(delta, .1);
    layer.current.children.forEach((cloud, i) => {
      const [x, y, z] = CLOUD_BANKS[i]!;
      const phase = elapsed.current * (.12 + (i % 3) * .024) + i * 1.7;
      cloud.position.set(x + Math.sin(phase) * 4.6, y + Math.sin(phase * .5) * .35, z + Math.cos(phase) * 1.3);
    });
  });

  return (
    <group ref={layer} name="Nuvole in movimento">
      {CLOUD_BANKS.map(([x, y, z, width], i) => (
        <sprite key={i} position={[x, y, z]} scale={[width, width * .44, 1]} raycast={() => {}}>
          <spriteMaterial map={texture} color="#ffffff" transparent opacity={i < 8 ? .76 : .57} depthWrite={false} fog={false} toneMapped={false} />
        </sprite>
      ))}
    </group>
  );
}
