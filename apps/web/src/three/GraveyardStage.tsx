import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Html, OrbitControls, Sparkles } from '@react-three/drei';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { familiarFor, familiarStage, type TombView } from '@towncoded/shared';
import { FarDetail } from './FarDetail';
import { decorParts, familiarParts, tombParts, treeParts } from './models';
import { cliffs, roundCoast, turf } from './cliffs';
import { Heap, flowerShape, slabShape, stoneShape, tuftShape } from './gardenShapes';
import { landMaterial } from './lawn';
import { glowTexture, seeded } from './voxel';
import { Vox } from './Vox';
import { DeepPicture } from './DeepPicture';
import { Release } from './Release';

const GAP = 1.7;

/** Where each tomb stands: rows of up to `max` graves (6 on wide screens, 3 on phones), newest in the front row. */
function tombSpot(i: number, n: number, max: number): [number, number] {
  const cols = Math.min(max, Math.max(1, n));
  const row = Math.floor(i / cols);
  const inRow = Math.min(cols, n - row * cols);
  const col = i % cols;
  return [(col - (inRow - 1) / 2) * GAP, -row * GAP * 1.15];
}

/**
 * The familiar graveyard at night: one grave per unlinked AI with a small stone statue of its familiar, and its ghost
 * floating above it. Wandering hitodama wisps, fireflies and glowing stone lanterns keep it alive. Tap a grave to pick it.
 */
export function GraveyardStage({
  tombs,
  selected,
  onSelect,
  labels,
  cols = 6,
}: {
  tombs: TombView[];
  selected: number | null;
  onSelect: (id: number) => void;
  labels: (t: TombView) => string;
  cols?: number;
}) {
  const n = tombs.length;
  const rows = Math.max(1, Math.ceil(n / cols));
  const depth = rows * GAP * 1.15;
  const width = Math.min(cols, Math.max(n, 3)) * GAP + 3;
  const ground = useMemo(() => meadow(width, depth), [width, depth]);
  const plants = useMemo(() => garden(width, depth), [width, depth]);
  const paint = useMemo(() => ({ land: landMaterial(null, false), plants: plantPaint() }), []);
  useEffect(() => () => ground.dispose(), [ground]);
  useEffect(() => () => plants.dispose(), [plants]);
  useEffect(() => () => { paint.land.dispose(); paint.plants.dispose(); }, [paint]);
  const camZ = 7.4 + Math.min(rows, 6) * 1.2;
  return (
    <Canvas shadows={{ type: THREE.PCFShadowMap }} dpr={[1, 1.75]} camera={{ fov: 36, position: [0, 4.4 + Math.min(rows, 6) * 0.5, camZ] }} onCreated={({ camera }) => camera.lookAt(0, 0.5, -depth / 2 + 0.6)}>
      <Release />
      <DeepPicture />
      <Suspense fallback={null}>
        <FarDetail />
        <primitive object={nightSky()} attach="background" />
        <fog attach="fog" args={['#8f8cc0', camZ + depth + 3, camZ + depth + 34]} />
        {/* A clear full moon: the stones must be readable, only the sky says it is night. */}
        <hemisphereLight args={['#dfe5ff', '#5d6f74', 1.3]} />
        <directionalLight position={[-5, 9, 7]} intensity={1.75} color="#dfe6ff" castShadow shadow-mapSize={[1024, 1024]}
          shadow-camera-left={-12} shadow-camera-right={12} shadow-camera-top={12} shadow-camera-bottom={-14} shadow-bias={-0.0008} />
        <directionalLight position={[6, 5, -9]} intensity={1.3} color="#a9b6ff" />
        <Moon back={depth} />
        <mesh geometry={ground} material={paint.land} position={[0, 0, -depth / 2]} receiveShadow />
        <mesh geometry={plants} material={paint.plants} receiveShadow />
        <Vox model="decor:torii:sakura" parts={() => decorParts('torii')} position={[0, 0, -depth - 1.1]} scale={1.5} />
        {TREES.map(([kind, side, back, size], i) => (
          <Vox key={i} model={`tree:${kind}:sakura`} parts={() => treeParts(kind, 'sakura', 'medium')} rotation={[0, i * 1.9, 0]} scale={size}
            position={[side * (width / 2 + .5), 0, back === 0 ? -.9 : -depth - back]} />
        ))}
        {[-1, 1].map((side) => (
          <group key={side}>
            <Vox model="decor:stone_lantern:grave" parts={() => decorParts('stone_lantern')} position={[side * (width / 2 - 0.6), 0, 0.2]} />
            <sprite position={[side * (width / 2 - 0.6), 0.8, 0.2]} scale={[1.9, 1.9, 1]}>
              <spriteMaterial map={glowTexture()} color="#ffc27a" transparent opacity={0.5} depthWrite={false} />
            </sprite>
          </group>
        ))}
        {tombs.map((t, i) => {
          const [x, z] = tombSpot(i, n, cols);
          return <Grave key={t.id} tomb={t} x={x} z={z} index={i} selected={selected === t.id} onSelect={onSelect} label={n <= cols * 2 || selected === t.id ? labels(t) : null} />;
        })}
        {Array.from({ length: Math.min(6, 2 + Math.ceil(n / 4)) }, (_, i) => (
          <Wisp key={i} index={i} width={width} depth={depth} />
        ))}
        <Sparkles count={30 + Math.min(n, 30)} scale={[width, 2.5, depth + 4]} position={[0, 1.2, -depth / 2 + 1]} size={3} speed={0.25} color="#d9ff8a" />
        <OrbitControls
          target={[0, 0.5, -depth / 2 + 0.6]}
          enablePan={false}
          minDistance={3}
          maxDistance={camZ + 10}
          minPolarAngle={0.35}
          maxPolarAngle={1.4}
          enableDamping
        />
      </Suspense>
    </Canvas>
  );
}

/** Pines and cherry trees around the graves: kind, side, how far behind the last row (0 = beside the front), size. */
const TREES: readonly [kind: 'pine' | 'sakura', side: number, back: number, size: number][] = [
  ['pine', -1.02, .3, 1.35], ['sakura', -.62, 1.3, 1.3], ['pine', .56, 1.5, 1.5], ['sakura', 1.02, .5, 1.45], ['pine', 1.12, 0, 1.05],
];

/** A piece of the sky isles for the graves: lawn of blades over real boulders. Turned around its own middle. */
function meadow(width: number, depth: number) {
  const w = width / 2 + 1.7, long = (depth + 4.6) / 2, random = seeded('graveyard-coast');
  const coast = Array.from({ length: 40 }, (_, i) => {
    const a = (i / 40) * Math.PI * 2, c = Math.abs(Math.cos(a)) / w, s = Math.abs(Math.sin(a)) / long;
    return { a, d: (c ** 3.4 + s ** 3.4) ** (-1 / 3.4) * (.97 + random() * .07) };
  });
  const edge = roundCoast(coast, 3);
  const top = turf(edge, .15, 'graveyard:turf', '#8fb58c', 60), rock = cliffs(edge, 2.6 + Math.min(w, long) * .3, 'graveyard:cliffs', 1.15);
  // Moonlight is kind to the grass and hard on the stone: a shade darker, a little lilac.
  const night = rock.getAttribute('color');
  for (let i = 0; i < night.count; i++) night.setXYZ(i, night.getX(i) * .56, night.getY(i) * .55, night.getZ(i) * .66);
  const lawn = top.toNonIndexed();
  rock.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(rock.getAttribute('position').count * 2), 2));
  const land = mergeGeometries([lawn, rock])!;
  for (const g of [top, lawn, rock]) g.dispose();
  return land;
}

/** The path of worn stones up to the gate, tufts and small pale flowers around the graves. One mesh. */
function garden(width: number, depth: number) {
  const heap = new Heap(), random = seeded('graveyard'), at = new THREE.Object3D();
  const w = width / 2 + 1.7, front = 1.9, back = -depth - 2.2;
  const put = (shape: THREE.BufferGeometry, x: number, y: number, z: number, turn: number, size: readonly [number, number, number], color: string) => {
    at.position.set(x, y, z);
    at.rotation.set(0, turn, 0);
    at.scale.set(...size);
    at.updateMatrix();
    heap.add(shape, at.matrix, color);
  };
  for (let z = front - .5, i = 0; z > back + .7; z -= .58, i++) {
    const r = .3 + random() * .05;
    put(slabShape(i), (i % 2 ? .12 : -.12) + (random() - .5) * .1, -.012, z, random() * 6, [r * 1.12, .07, r * .86], ['#b9b8c4', '#c6c4ce', '#adb0bd'][i % 3]!);
  }
  const inside = (x: number, z: number) => (Math.abs(x) / (w - .35)) ** 3.4 + (Math.abs(z + depth / 2) / ((depth + 4.6) / 2 - .35)) ** 3.4 < 1;
  for (let i = 0; i < width * (depth + 4) * 12; i++) {
    const x = (random() * 2 - 1) * w, z = back + random() * (front - back + .4), tall = .1 + random() * .13;
    if (Math.abs(x) < .5 || !inside(x, z)) continue;
    put(tuftShape(5), x, -.005, z, random() * 6, [tall * 1.3, tall, tall * 1.3], ['#8dbb80', '#a4c98d', '#7cab7c', '#b7cf97'][i % 4]!);
    if (i % 17 === 0) put(flowerShape(), x + .05, .13 + random() * .05, z + .05, random() * 6, [.1, .1, .1], ['#f3eaff', '#ffd7ea', '#cfdcff'][i % 3]!);
  }
  for (let i = 0; i < 9; i++) {
    const side = i % 2 ? 1 : -1, x = side * (w - .75 - random() * .5), z = back + .6 + (i / 9) * (front - back - .9), r = .12 + random() * .14;
    if (inside(x, z)) put(stoneShape(i, true), x, 0, z, random() * 6, [r, r, r], ['#9c9fb0', '#b0aebd'][i % 2]!);
  }
  const g = heap.build(), normal = g.attributes.normal!;
  // Thin blades take the light of the ground they stand on.
  for (let i = 0; i < normal.count; i++) {
    const [x, y, z] = [normal.getX(i) * .4, .85 + .15 * normal.getY(i), normal.getZ(i) * .4], long = Math.hypot(x, y, z);
    normal.setXYZ(i, x / long, y / long, z / long);
  }
  return g;
}

/** Both sides of a blade have the same light. */
function plantPaint() {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .88, side: THREE.DoubleSide });
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
  };
  return material;
}

let sky: THREE.CanvasTexture | undefined;
/** Blue night above, lilac haze near the ground. */
function nightSky() {
  if (sky) return sky;
  const canvas = document.createElement('canvas');
  canvas.width = 4;
  canvas.height = 256;
  const g = canvas.getContext('2d')!;
  const fade = g.createLinearGradient(0, 0, 0, 256);
  fade.addColorStop(0, '#2b3470');
  fade.addColorStop(.45, '#5c62a6');
  fade.addColorStop(.75, '#a79fce');
  fade.addColorStop(1, '#8580b4');
  g.fillStyle = fade;
  g.fillRect(0, 0, 4, 256);
  sky = new THREE.CanvasTexture(canvas);
  sky.colorSpace = THREE.SRGBColorSpace;
  return sky;
}

let face: THREE.CanvasTexture | undefined;
/** The seas of the full moon, and its shaded rim. */
function moonFace() {
  if (face) return face;
  const canvas = document.createElement('canvas'), size = canvas.width = canvas.height = 256, random = seeded('moon');
  const g = canvas.getContext('2d')!, spot = (x: number, y: number, r: number, color: string) => {
    const fade = g.createRadialGradient(x, y, 0, x, y, r);
    fade.addColorStop(0, `rgba(${color},.34)`);
    fade.addColorStop(.6, `rgba(${color},.2)`);
    fade.addColorStop(1, `rgba(${color},0)`);
    g.fillStyle = fade;
    g.fillRect(0, 0, size, size);
  };
  g.fillStyle = '#fff6da';
  g.fillRect(0, 0, size, size);
  for (const [x, y, r] of [[92, 84, 46], [140, 72, 34], [78, 134, 40], [160, 118, 30], [120, 170, 26], [186, 96, 22]] as const) for (let i = 0; i < 4; i++) spot(x + (random() - .5) * 26, y + (random() - .5) * 26, r * (.6 + random() * .5), '176,172,196');
  for (let i = 0; i < 26; i++) spot(random() * size, random() * size, 3 + random() * 7, i % 2 ? '255,255,255' : '196,190,204');
  const rim = g.createRadialGradient(110, 108, 60, 128, 128, 128);
  rim.addColorStop(0, 'rgba(150,150,205,0)');
  rim.addColorStop(1, 'rgba(150,150,205,.5)');
  g.fillStyle = rim;
  g.fillRect(0, 0, size, size);
  face = new THREE.CanvasTexture(canvas);
  face.colorSpace = THREE.SRGBColorSpace;
  return face;
}

function Moon({ back }: { back: number }) {
  return (
    <group position={[-3.4, 1.5, -back - 13]}>
      <sprite scale={[8, 8, 1]}>
        <spriteMaterial map={glowTexture()} color="#fff3cf" transparent opacity={0.55} depthWrite={false} fog={false} blending={THREE.AdditiveBlending} />
      </sprite>
      <mesh position={[0, 0, 1.5]}>
        <circleGeometry args={[1.25, 48]} />
        <meshBasicMaterial map={moonFace()} fog={false} toneMapped={false} />
      </mesh>
    </group>
  );
}

function Grave({ tomb, x, z, index, selected, onSelect, label }: { tomb: TombView; x: number; z: number; index: number; selected: boolean; onSelect: (id: number) => void; label: string | null }) {
  const f = familiarFor(tomb.model);
  const stage = familiarStage(tomb.minutes);
  const ghost = useRef<THREE.Group>(null);
  const [hover, setHover] = useState(false);
  const legend = stage === 3;
  useFrame(({ clock }) => {
    const g = ghost.current;
    if (!g) return;
    const t = clock.elapsedTime + index * 0.9;
    // The ghost rises and sinks slowly and turns around, a little livelier when its grave is picked.
    g.position.y = 1.75 + Math.sin(t * 1.3) * 0.12 + (selected ? 0.15 : 0);
    g.rotation.y = Math.sin(t * 0.5) * 0.9;
  });
  return (
    <group
      position={[x, 0, z]}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(tomb.id);
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHover(true);
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        setHover(false);
        document.body.style.cursor = '';
      }}
    >
      <Vox model={`tomb:${f.color}`} parts={() => tombParts(f.color)} />
      <Vox model={`familiar:${f.species}:#a7abb4::stone`} parts={() => familiarParts(f.species, '#a7abb4')} position={[0, 0.18, 0.5]} scale={0.5} />
      <group ref={ghost} position={[0, 1.75, -0.1]} scale={[0.8, 0.95, 1.1, 1.2][stage]!}>
        <Vox model={`familiar:${f.species}:${f.color}:${legend ? 'legend' : ''}:ghost`} parts={() => familiarParts(f.species, f.color, legend)} castShadow={false} receiveShadow={false} />
        <sprite position={[0, 0.3, 0]} scale={[1.4, 1.4, 1]}>
          <spriteMaterial map={glowTexture()} color={f.color} transparent opacity={0.3} depthWrite={false} blending={THREE.AdditiveBlending} />
        </sprite>
      </group>
      {(selected || hover) && (
        <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.62, 0.74, 32]} />
          <meshBasicMaterial color={selected ? '#ff8fb1' : '#bfe6ff'} transparent opacity={0.9} />
        </mesh>
      )}
      {label && (
        <Html position={[0, 2.85, 0]} center zIndexRange={[selected ? 30 : 20, 0]} style={{ pointerEvents: 'none' }}>
          <div className="label3d">
            <span className="tag">{label}</span>
          </div>
        </Html>
      )}
    </group>
  );
}

/** A hitodama: a soft blue flame drifting between the graves. */
function Wisp({ index, width, depth }: { index: number; width: number; depth: number }) {
  const ref = useRef<THREE.Sprite>(null);
  useFrame(({ clock }) => {
    const s = ref.current;
    if (!s) return;
    const t = clock.elapsedTime * 0.25 + index * 2.1;
    s.position.set(Math.sin(t * 1.1) * (width / 2 - 0.8), 1.1 + Math.sin(t * 3) * 0.35, -depth / 2 + 0.6 + Math.cos(t * 0.8) * (depth / 2 + 0.4));
  });
  return (
    <sprite ref={ref} scale={[0.75, 0.75, 1]}>
      <spriteMaterial map={glowTexture()} color={index % 2 ? '#7ad7ff' : '#b9a7ff'} transparent opacity={0.6} depthWrite={false} blending={THREE.AdditiveBlending} />
    </sprite>
  );
}
