import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, Sparkles } from '@react-three/drei';
import { Html } from './Html';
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
import { SkyDome } from './SkyDome';
import { skyLight } from './skyLight';
import { noiseTexture } from './townLight';
import { useReducedMotion } from './useReducedMotion';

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
  const still = useReducedMotion(), camZ = 7.4 + Math.min(rows, 6) * 1.2;
  return (
    <Canvas shadows={{ type: THREE.PCFShadowMap }} dpr={[1, 1.75]} camera={{ fov: 36, position: [0, 4.4 + Math.min(rows, 6) * 0.5, camZ] }} onCreated={({ camera }) => camera.lookAt(0, 0.5, -depth / 2 + 0.6)}>
      <Release />
      <DeepPicture />
      <Suspense fallback={null}>
        <FarDetail />
        <SkyDome light={moonlight} night={1} still={still} moonTurn={Math.PI + .24} moonSize={2.1} />
        <fog attach="fog" args={['#3f4880', camZ + depth + 3, camZ + depth + 34]} />
        {/* A clear full moon: the stones must be readable, only the sky says it is night. */}
        <hemisphereLight args={['#c3ccff', '#4c5b78', .86]} />
        <directionalLight position={[-5, 9, 7]} intensity={1.6} color="#d3ddff" castShadow shadow-mapSize={[1024, 1024]}
          shadow-camera-left={-12} shadow-camera-right={12} shadow-camera-top={12} shadow-camera-bottom={-14} shadow-bias={-0.0008} />
        <directionalLight position={[6, 5, -9]} intensity={1.3} color="#a9b6ff" />
        <mesh geometry={ground} material={paint.land} position={[0, 0, -depth / 2]} receiveShadow />
        <mesh geometry={plants} material={paint.plants} receiveShadow />
        <Vox model="decor:torii:sakura" parts={() => decorParts('torii')} position={[0, 0, -depth - 1.1]} scale={1.5} />
        {TREES.map(([kind, side, back, size], i) => (
          <Vox key={i} model={`tree:${kind}:sakura`} parts={() => treeParts(kind, 'sakura', 'medium')} rotation={[0, i * 1.9, 0]} scale={size}
            position={[side * (width / 2 + .5), 0, back === 0 ? -.9 : -depth - back]} />
        ))}
        {[-1, 1].map((side) => <Vox key={side} model="decor:stone_lantern:grave" parts={() => decorParts('stone_lantern')} position={[side * (width / 2 - 0.6), 0, 0.2]} />)}
        <Candles tombs={n} cols={cols} lanterns={width / 2 - 0.6} still={still} />
        <Mist width={width} depth={depth} still={still} />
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
  const top = turf(edge, .15, 'graveyard:turf', '#769f8c', 60), rock = cliffs(edge, 2.6 + Math.min(w, long) * .3, 'graveyard:cliffs', 1.15);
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
    put(tuftShape(5), x, -.005, z, random() * 6, [tall * 1.3, tall, tall * 1.3], ['#76a583', '#8bb38c', '#68977f', '#9ab797'][i % 4]!);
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

/** The night of the island a little clearer and more lilac: the stones must be readable. */
const moonlight = (() => {
  const light = skyLight(23);
  light.horizon.set('#6a68a8'); light.low.set('#5d5f9c'); light.high.set('#232f68');
  return light;
})();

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

/** The light of the two lanterns and of a candle on each grave: the flames in one mesh, and what they lay on the grass in the same. */
function Candles({ tombs, cols, lanterns, still }: { tombs: number; cols: number; lanterns: number; still: boolean }) {
  const { shape, paint } = useMemo(() => {
    const at: number[] = [], size: number[] = [], corner: number[] = [], index: number[] = [];
    // `flat`: 1 lies on the grass, 0 looks at the eye.
    const light = (x: number, y: number, z: number, r: number, flat: number, much: number) => {
      const from = at.length / 3;
      for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) { at.push(x, y, z); size.push(r, flat, much, (x * 7.3 + z * 3.1) % 6.28); corner.push(u, v); }
      index.push(from, from + 1, from + 2, from, from + 2, from + 3);
    };
    for (const side of [-1, 1]) { light(side * lanterns, .03, .2, 2.8, 1, .55); light(side * lanterns, .84, .2, 1.1, 0, .5); light(side * lanterns, .84, .2, .17, 0, .8); }
    for (let i = 0; i < tombs; i++) {
      const [x, z] = tombSpot(i, tombs, cols);
      light(x, .035, z + .75, 1.0, 1, .42);
      for (const side of [-.2, .2]) { light(x + side, .30, z + .70, .30, 0, .38); light(x + side, .27, z + .70, .06, 0, 1.); }
    }
    const shape = new THREE.BufferGeometry();
    shape.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); shape.setAttribute('size', new THREE.Float32BufferAttribute(size, 4)); shape.setAttribute('corner', new THREE.Float32BufferAttribute(corner, 2));
    shape.setIndex(index);
    const paint = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { clock: { value: 0 } },
      vertexShader: `attribute vec4 size; attribute vec2 corner; uniform float clock; varying vec3 it;
        void main() {
          float shake = .88 + .08 * sin(clock * 7. + size.w * 3.) + .06 * sin(clock * 12.7 + size.w * 5.);
          it = vec3(corner, size.z * shake); vec3 p = position + vec3(corner.x, 0., corner.y) * size.x * size.y;
          vec4 c = modelViewMatrix * vec4(p, 1.); c.xy += corner * vec2(1., mix(1., 1.7, step(size.x, .23))) * size.x * (1. - size.y); c.z += .12 * (1. - size.y); gl_Position = projectionMatrix * c;
        }`,
      fragmentShader: `varying vec3 it; void main() { float r = length(it.xy), k = max(0., 1. - r); gl_FragColor = vec4(mix(vec3(1., .50, .18), vec3(1., .84, .52), k * k * k) * k * k * it.z, 1.); }`,
    });
    return { shape, paint };
  }, [tombs, cols, lanterns]);
  useEffect(() => () => { shape.dispose(); paint.dispose(); }, [shape, paint]);
  useFrame(({ clock }) => { if (!still) paint.uniforms.clock!.value = clock.elapsedTime; });
  return <mesh geometry={shape} material={paint} frustumCulled={false} renderOrder={3} />;
}

/** Mist that lies low among the graves and spills over the edge: two sheets that drift. */
function Mist({ width, depth, still }: { width: number; depth: number; still: boolean }) {
  const paint = useMemo(() => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { clock: { value: 0 }, grain: { value: noiseTexture() } },
    vertexShader: 'varying vec3 at; varying vec2 k; void main() { at = (modelMatrix * vec4(position, 1.)).xyz; k = uv * 2. - 1.; gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.); }',
    fragmentShader: `varying vec3 at; varying vec2 k; uniform float clock; uniform sampler2D grain;
      void main() {
        vec2 p = at.xz * .045 + at.y; float a = texture2D(grain, p + vec2(clock * .006, clock * .002)).r, b = texture2D(grain, p * 2.3 - vec2(clock * .009, 0.)).g;
        float thick = smoothstep(.42, .86, a * .72 + b * .36) * smoothstep(1., .55, length(k));
        gl_FragColor = vec4(mix(vec3(.46, .50, .80), vec3(.80, .85, 1.), a), thick * .24);
        #include <colorspace_fragment>
      }`,
  }), []);
  useEffect(() => () => paint.dispose(), [paint]);
  useFrame(({ clock }) => { if (!still) paint.uniforms.clock!.value = clock.elapsedTime; });
  return <>{[.10, .34].map((y) => <mesh key={y} material={paint} position={[0, y, -depth / 2]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={2}><planeGeometry args={[width + 7, depth + 9]} /></mesh>)}</>;
}

/** The flame of a hitodama: a round heart that burns white, a tail that rises and tears, a wide faint light around. */
const wispPaint = (color: string) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  uniforms: { tone: { value: new THREE.Color(color) }, clock: { value: 0 }, lean: { value: 0 }, grain: { value: noiseTexture() } },
  vertexShader: 'varying vec2 at; void main() { at = position.xy * 2.; vec4 c = modelViewMatrix * vec4(0., 0., 0., 1.); c.xy += position.xy * vec2(1.7, 2.1) * length(modelMatrix[0].xyz); gl_Position = projectionMatrix * c; }',
  fragmentShader: `
    uniform vec3 tone; uniform float clock, lean; uniform sampler2D grain; varying vec2 at;
    void main() {
      vec2 p = vec2(at.x * 1.7, at.y * 2.1) - vec2(0., -.55);
      float up = max(0., p.y), wind = texture2D(grain, vec2(p.x * .06 + .3, p.y * .16 - clock * .22)).r - .5, fine = texture2D(grain, vec2(p.x * .3, p.y * .34 - clock * .5)).g - .5;
      p.x -= (lean * .55 + wind * .9) * up * up * .8 + fine * .16 * up;
      float wide = p.y < 0. ? sqrt(max(0., .16 - p.y * p.y)) - step(p.y, -.4) : .40 * pow(max(0., 1. - p.y / 1.45), 1.35);
      float skin = smoothstep(-.10, .16, wide - abs(p.x) + fine * .22 * smoothstep(.1, .9, p.y)) * smoothstep(1.45, .5, p.y);
      float heart = exp(-dot(p, p) * 15.), halo = exp(-dot(p, p) * 1.9) * .22 * smoothstep(1., .55, length(at));
      vec3 color = tone * (skin * (1.05 - .25 * up) + halo) + vec3(.86, .95, 1.) * heart * .95;
      gl_FragColor = vec4(color, skin * .62 + heart * .3);
      #include <colorspace_fragment>
    }`,
});
const wisp = new THREE.PlaneGeometry(1, 1);
/** A hitodama: a soft blue flame drifting between the graves; its tail stays behind. */
function Wisp({ index, width, depth }: { index: number; width: number; depth: number }) {
  const ref = useRef<THREE.Mesh>(null);
  const paint = useMemo(() => wispPaint(index % 2 ? '#4fb4ff' : '#8f7dff'), [index]);
  useEffect(() => () => paint.dispose(), [paint]);
  useFrame(({ clock }, dt) => {
    const s = ref.current;
    if (!s) return;
    const t = clock.elapsedTime * 0.25 + index * 2.1, x = Math.sin(t * 1.1) * (width / 2 - 0.8);
    paint.uniforms.lean!.value = THREE.MathUtils.clamp((s.position.x - x) / Math.max(dt, .001), -1, 1);
    paint.uniforms.clock!.value = clock.elapsedTime + index * 7;
    s.position.set(x, 1.1 + Math.sin(t * 3) * 0.35, -depth / 2 + 0.6 + Math.cos(t * 0.8) * (depth / 2 + 0.4));
  });
  return <mesh ref={ref} geometry={wisp} material={paint} scale={.62} frustumCulled={false} raycast={() => {}} />;
}
