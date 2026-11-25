import { Suspense, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Html, OrbitControls, Sparkles } from '@react-three/drei';
import * as THREE from 'three';
import { familiarFor, familiarStage, type TombView } from '@towncoded/shared';
import { decorParts, familiarParts, tombParts } from './models';
import { glowTexture, voxGeometry } from './voxel';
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
  const camZ = 6 + Math.min(rows, 6) * 1.2;
  return (
    <Canvas shadows dpr={[1, 1.75]} camera={{ fov: 36, position: [0, 4.2 + Math.min(rows, 6) * 0.5, camZ] }} onCreated={({ camera }) => camera.lookAt(0, 0.5, -depth / 2 + 0.6)}>
      <Suspense fallback={null}>
        <color attach="background" args={['#141024']} />
        <fog attach="fog" args={['#1d1733', 8, 26 + rows * 2]} />
        <hemisphereLight args={['#8fa2ff', '#2a2140', 0.75]} />
        <directionalLight position={[-4, 8, 5]} intensity={0.8} color="#c8d4ff" castShadow shadow-mapSize={[1024, 1024]} />
        <Moon />
        <Vox
          model={`grave-ground:${Math.round(width)}:${rows}`}
          parts={() => [[-(width * 8) / 2, -2, -(depth * 8) - 12, width * 8, 2, depth * 8 + 24, '#3f5a3a']]}
        />
        {[-1, 1].map((side) => (
          <group key={side}>
            <Vox model="decor:stone_lantern:grave" parts={() => decorParts('stone_lantern')} position={[side * (width / 2 - 0.6), 0, 0.2]} />
            <sprite position={[side * (width / 2 - 0.6), 0.8, 0.2]} scale={[2.4, 2.4, 1]}>
              <spriteMaterial map={glowTexture()} color="#ffcf7a" transparent opacity={0.7} depthWrite={false} blending={THREE.AdditiveBlending} />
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

function Moon() {
  return (
    <sprite position={[-7, 9, -18]} scale={[7, 7, 1]}>
      <spriteMaterial map={glowTexture()} color="#fff6d6" transparent opacity={0.9} depthWrite={false} blending={THREE.AdditiveBlending} />
    </sprite>
  );
}

const ghostMaterials = new Map<string, THREE.MeshBasicMaterial>();
/** A see-through, softly glowing version of the familiar's colors. */
function ghostMaterial(color: string): THREE.MeshBasicMaterial {
  let m = ghostMaterials.get(color);
  if (!m) {
    m = new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(color).lerp(new THREE.Color('#d6f0ff'), 0.55), transparent: true, opacity: 0.6, depthWrite: false });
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
          <spriteMaterial map={glowTexture()} color={f.color} transparent opacity={0.45} depthWrite={false} blending={THREE.AdditiveBlending} />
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
    <sprite ref={ref} scale={[0.9, 0.9, 1]}>
      <spriteMaterial map={glowTexture()} color={index % 2 ? '#7ad7ff' : '#b9a7ff'} transparent opacity={0.85} depthWrite={false} blending={THREE.AdditiveBlending} />
    </sprite>
  );
}
