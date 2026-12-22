import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Html, OrbitControls, Sparkles } from '@react-three/drei';
import * as THREE from 'three';
import { familiarFor, familiarStage, type TombView } from '@towncoded/shared';
import { decorParts, familiarParts, tombParts, treeParts } from './models';
import { paintMaterial, paintParts } from './painted';
import { glowTexture, seeded, voxGeometry } from './voxel';
import { Vox } from './Vox';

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
  useEffect(() => () => ground.dispose(), [ground]);
  const camZ = 7.4 + Math.min(rows, 6) * 1.2;
  return (
    <Canvas shadows dpr={[1, 1.75]} camera={{ fov: 36, position: [0, 4.4 + Math.min(rows, 6) * 0.5, camZ] }} onCreated={({ camera }) => camera.lookAt(0, 0.5, -depth / 2 + 0.6)}>
      <Suspense fallback={null}>
        <primitive object={nightSky()} attach="background" />
        <fog attach="fog" args={['#8f8cc0', camZ + depth + 3, camZ + depth + 34]} />
        {/* A clear full moon: the stones must be readable, only the sky says it is night. */}
        <hemisphereLight args={['#dfe5ff', '#5d6f74', 1.3]} />
        <directionalLight position={[-5, 9, 7]} intensity={1.75} color="#dfe6ff" castShadow shadow-mapSize={[1024, 1024]}
          shadow-camera-left={-12} shadow-camera-right={12} shadow-camera-top={12} shadow-camera-bottom={-14} shadow-bias={-0.0008} />
        <directionalLight position={[6, 5, -9]} intensity={1.3} color="#a9b6ff" />
        <Moon back={depth} />
        <mesh geometry={ground} material={paintMaterial()} receiveShadow />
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

/** A round-cornered lawn on its rock, with a path of stones up to the gate. One mesh. */
function meadow(width: number, depth: number) {
  const w = width / 2 + 1.5;
  const front = 1.9;
  const back = -depth - 2.4;
  const slab = (grow: number, top: number, thick: number) => {
    const r = 1.4;
    const x = w + grow, z0 = -front - grow, z1 = -back + grow;
    const outline = new THREE.Shape();
    outline.moveTo(-x + r, z0).lineTo(x - r, z0).quadraticCurveTo(x, z0, x, z0 + r).lineTo(x, z1 - r).quadraticCurveTo(x, z1, x - r, z1)
      .lineTo(-x + r, z1).quadraticCurveTo(-x, z1, -x, z1 - r).lineTo(-x, z0 + r).quadraticCurveTo(-x, z0, -x + r, z0);
    const g = new THREE.ExtrudeGeometry(outline, { depth: thick, bevelEnabled: true, bevelSize: .1, bevelThickness: .06, bevelSegments: 2, curveSegments: 6 });
    return g.rotateX(-Math.PI / 2).translate(0, top - thick - .06, 0);
  };
  const parts: Parameters<typeof paintParts>[0][number][] = [
    { geometry: slab(0, 0, .22), color: '#6fa06b', roughness: .95 },
    { geometry: slab(-.12, -.3, .5), color: '#7d6f78', roughness: .95 },
    { geometry: slab(-.6, -.85, .5), color: '#5f5768', roughness: .95 },
  ];
  const random = seeded('graveyard');
  for (let z = front - .6, i = 0; z > back + .9; z -= .56, i++) {
    const stone = new THREE.CylinderGeometry(.27 + random() * .07, .31 + random() * .06, .07, 7);
    parts.push({ geometry: stone.rotateY(random() * 3).scale(1.15, 1, .82).translate((i % 2 ? .13 : -.13) + (random() - .5) * .1, .03, z), color: i % 3 ? '#b3b2bf' : '#c3c1cc', roughness: .9 });
  }
  for (let i = 0; i < 46; i++) {
    const x = (random() * 2 - 1) * (w - .5);
    const z = back + .4 + random() * (front - back - .8);
    if (Math.abs(x) < .6) continue;
    const blade = new THREE.ConeGeometry(.05, .16 + random() * .12, 4);
    parts.push({ geometry: blade.rotateZ((random() - .5) * .5).translate(x, .07, z), color: i % 5 ? '#9cc988' : '#e9c4dc', roughness: .9 });
  }
  return paintParts(parts);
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

function Moon({ back }: { back: number }) {
  return (
    <group position={[-3.4, 1.5, -back - 13]}>
      <sprite scale={[8, 8, 1]}>
        <spriteMaterial map={glowTexture()} color="#fff3cf" transparent opacity={0.55} depthWrite={false} fog={false} blending={THREE.AdditiveBlending} />
      </sprite>
      <mesh position={[0, 0, 1.5]}>
        <circleGeometry args={[1.25, 48]} />
        <meshBasicMaterial color="#fff8e2" fog={false} toneMapped={false} />
      </mesh>
    </group>
  );
}

const ghostMaterials = new Map<string, THREE.MeshBasicMaterial>();
/** A see-through, softly glowing version of the familiar's colors. */
function ghostMaterial(color: string): THREE.MeshBasicMaterial {
  let m = ghostMaterials.get(color);
  if (!m) {
    m = new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(color).lerp(new THREE.Color('#e6f4ff'), 0.4), transparent: true, opacity: 0.82, depthWrite: false });
    ghostMaterials.set(color, m);
  }
  return m;
}

function Grave({ tomb, x, z, index, selected, onSelect, label }: { tomb: TombView; x: number; z: number; index: number; selected: boolean; onSelect: (id: number) => void; label: string | null }) {
  const f = familiarFor(tomb.model);
  const stage = familiarStage(tomb.minutes);
  const ghost = useRef<THREE.Group>(null);
  const [hover, setHover] = useState(false);
  const legend = stage === 3;
  const geo = useMemo(() => voxGeometry(`familiar:${f.species}:${f.color}${legend ? ':legend' : ''}`, () => familiarParts(f.species, f.color, legend)), [f.species, f.color, legend]);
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
      <Vox model={`familiar:${f.species}:#a7abb4`} parts={() => familiarParts(f.species, '#a7abb4')} position={[0, 0.18, 0.5]} scale={0.5} />
      <group ref={ghost} position={[0, 1.75, -0.1]} scale={[0.8, 0.95, 1.1, 1.2][stage]!}>
        <mesh geometry={geo} material={ghostMaterial(f.color)} />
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
