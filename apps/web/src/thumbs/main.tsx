// Development-only page (not part of the production build): renders one shop item on a transparent
// background so `scripts/shop-thumbs.mjs` can save it as the static preview shown in the shop.
import { StrictMode, Suspense, useEffect, useMemo, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { enableMeshopt } from '../three/gltf';
import * as THREE from 'three';
import { DEFAULT_LOOK, ITEM_BY_ID, type AgentView, type MountKind, type MountStage, type PlotView, type Shape } from '@towncoded/shared';
import { Mount, isMount, type MountHandle } from '../three/Mount';
import { stillRide } from '../three/mountMotion';
import { Egg } from '../three/Stable';
import { Character } from '../three/Character';
import { Plot } from '../three/Island';
import { PreviewLighting } from '../three/PreviewLighting';
import { HomeModel } from '../three/HomeModel';
import { Vox } from '../three/Vox';
import { Charm, Cloud, Fan, Gadget, Shoe, Umbrella } from '../three/StrollGear';
import { decorParts, petParts } from '../three/models';
import { graphicAsset } from '../three/graphics';
import { heldParts } from '../three/heldShapes';
import { paintMaterial, paintParts } from '../three/painted';
import type { Worn as Piece } from '../three/masterShapes';
import { hatParts } from '../three/wornShapes';
import { crownModel, ghostModel, hillMesh, isleMaterial, oniModel, shapeModel } from '../three/isleShapes';
import { plotPlacement } from '../three/layout';
import { extraItem } from './extra';
import { Picture } from './pictures';

const id = new URLSearchParams(location.search).get('item') ?? '';
const def = ITEM_BY_ID.get(id), worn = new URLSearchParams(location.search).has('worn');
const center = new THREE.Vector3();
let loading = false, quiet = 0;
THREE.DefaultLoadingManager.onStart = () => void (loading = true);
THREE.DefaultLoadingManager.onLoad = () => [loading, quiet] = [false, performance.now()];

declare global {
  interface Window {
    fitThumb?: () => void;
    /** Something is drawn and nothing has been loading for a while. */
    thumbReady?: () => boolean;
    /** Paints in magenta the inside of what should be closed: a triangle turned the wrong way is a hole in the game. */
    showHoles?: () => void;
  }
}

function spirit(): AgentView {
  const slot = def?.slot;
  return {
    handle: 'preview', name: '', model: 'other', level: 1, tasks: 0, hours: 0, ki: 0, founderNo: null, archetype: 'saver', trade: null,
    workshop: null, look: { ...DEFAULT_LOOK, hair: 'bob' }, outfit: slot === 'outfit' ? id : null, head: slot === 'head' ? id : null,
    accessory: slot === 'accessory' ? id : null, aura: slot === 'aura' ? id : null, trail: slot === 'trail' ? id : null, status: 'home', since: 0, island: null, plot: null, ownerTag: null, emote: null, emoteUntil: 0,
    glowUntil: 0, cheers: 0, clan: null, badges: 0, stars: 0, streak: 0, visit: null, ais: [],
  };
}

function Model({ url }: { url: string }) {
  const gltf = useLoader(GLTFLoader, url, enableMeshopt);
  return <primitive object={gltf.scene} />;
}

/** A mount standing still, half turned. */
function Statue({ kind, stage }: { kind: string; stage: MountStage }) {
  const mount = useRef<MountHandle>(null);
  useFrame(({ camera }) => {
    const ride = isMount(kind) && (kind === 'dragon_sky' || kind === 'koi_sky') ? { ...stillRide(), speed: 3, turn: 0.5, y: 1, air: true } : stillRide();
    for (let i = 0; i < 40; i++) mount.current?.step(0.05, ride, camera.position);
  });
  return <group rotation={[0, -0.45, 0]}><Mount kind={kind} stage={stage} handle={mount} /></group>;
}

/** What the games on foot use and the shop does not sell: `?item=game:ghost`, `game:lantern`... */
function gameModel(name: string) {
  return name === 'ghost' ? ghostModel() : name === 'crown' ? crownModel() : name === 'oni' ? oniModel() : name === 'hill' ? hillMesh(false) : name === 'snowhill' ? hillMesh(true) : shapeModel(name as Shape);
}

/** A hat, a mask or a thing held: the very pieces the spirits wear. */
function Worn({ parts }: { parts: Piece[] }) {
  const { solid, glass } = useMemo(() => {
    const rest = parts.filter((p) => !p.glass);
    return { solid: rest.length ? paintParts(rest) : null, glass: parts.filter((p) => p.glass).map((p) => ({ geometry: p.geometry, material: p.glass! })) };
  }, [parts]);
  return <group>
    {solid && <mesh geometry={solid} material={paintMaterial()} />}
    {glass.map((p, i) => <mesh key={i} geometry={p.geometry} material={p.material} />)}
  </group>;
}

function Item() {
  const slot = def?.slot;
  const agent = useMemo(spirit, []);
  // On the spirit who wears it: `&worn=1`.
  if (worn) return <Character agent={{ ...agent, [slot!]: id }} target={center} showLabel={false} now={0} preview />;
  const extra = extraItem(id);
  if (extra) return extra;
  if (id.startsWith('room_') || /^floor_[12]$/.test(id)) {
    const url = graphicAsset(id.startsWith('room_') ? `interni/${id}` : `catalogo/${id}`);
    return url ? <HomeModel url={url} color="#b5523b" /> : null;
  }
  if (id.startsWith('game:')) return <mesh geometry={gameModel(id.slice(5))} material={isleMaterial()} />;
  // On a head the hat is small: shown by itself, large.
  if (slot === 'head') return <group rotation-y={id === 'festival_mask' ? 1.1 : 0}><Worn parts={hatParts(id) ?? []} /></group>;
  if (slot === 'decor') return <Vox model={`decor:${id}:sakura`} parts={() => decorParts(id, 'sakura')} />;
  // A held accessory is tiny next to the spirit: show the object on its own.
  if (slot === 'accessory') return <group rotation={id === 'bokken' ? [0, 1.5, 0.5] : id === 'abyss_blade' ? [0, 1.2, 0.75] : [0, 0, 0]}><Worn parts={heldParts(id) ?? []} /></group>;
  if (id === 'fan_tengu') return <Fan />;
  if (id === 'umbrella_closed') return <Gadget id="umbrella_paper" />;
  if (id === 'umbrella_paper') return <group rotation={[0.35, 0, -0.35]}><Umbrella /></group>;
  // The stages and the eggs of the stable: `?item=koi_sky-cub`, `egg_koi_sky`.
  const [kind, stage] = id.split('-');
  if (isMount(kind)) return <Statue kind={kind} stage={(stage as MountStage) ?? 'adult'} />;
  if (id.startsWith('egg_')) return <Egg kind={id.slice(4) as MountKind} warm={0} />;
  if (slot === 'mount') return <group rotation={[0, 0.9, 0]}><Cloud id={id} /></group>;
  if (slot === 'charm') return <Charm id={id} position={[0, 0, 0]} />;
  if (slot === 'shoes')
    return (
      <group rotation={[0, 0.5, 0]}>
        {[-1, 1].map((side) => <group key={side} position={[side * 0.2, 0, side * 0.08]}><Shoe id={id} ground={0} side={side} /></group>)}
      </group>
    );
  if (slot === 'pet') return <Vox model={`pet:${id}`} parts={() => petParts(id)} />;
  if (slot === 'home') {
    // The extra pagoda floor shows the pagoda it goes on.
    const plot: PlotView = { slot: 0, ownerTag: 'preview', color: '#c2412d', home: def?.tier ?? 4, decor: [] };
    const place = plotPlacement(0);
    return (
      <group rotation={[0, -place.ry, 0]}>
        <group position={[-place.x, 0, -place.z]}>
          <Plot plot={plot} season="sakura" night={0} showLabel={false} />
        </group>
      </group>
    );
  }
  return <Character agent={agent} target={center} showLabel={false} now={0} preview />;
}

/** The home without the name sign standing in front of it: the meshes around the biggest one. */
function homeBox(g: THREE.Object3D): THREE.Box3 {
  const boxes: THREE.Box3[] = [];
  g.updateWorldMatrix(true, true);
  g.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) boxes.push(new THREE.Box3().setFromObject(o));
  });
  const volume = (b: THREE.Box3) => b.getSize(new THREE.Vector3()).toArray().reduce((a, v) => a * v, 1);
  const main = boxes.reduce((a, b) => (volume(b) > volume(a) ? b : a), boxes[0] ?? new THREE.Box3());
  const mid = main.getCenter(new THREE.Vector3());
  const reach = main.getSize(new THREE.Vector3()).length() * 0.75;
  const box = new THREE.Box3();
  for (const b of boxes) if (b.getCenter(new THREE.Vector3()).distanceTo(mid) <= reach) box.union(b);
  return box;
}

/** Only what is seen: the banner and the saddle are there, hidden. */
function shownBox(g: THREE.Object3D): THREE.Box3 {
  const box = new THREE.Box3();
  g.updateWorldMatrix(true, true);
  g.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    if (!m.isMesh || !m.visible || m.name === 'body_far') return;
    m.computeBoundingBox?.();
    if (m.boundingBox) box.union(m.boundingBox.clone().applyMatrix4(m.matrixWorld));
  });
  return box;
}

/** Wide furniture needs room for its front corners. A side view shows the uguisu’s long tail. */
const itemFraming: Readonly<Record<string, { radius: number; direction?: [number, number, number] }>> = {
  ltd_kiri_seed_chest: { radius: 0.73 },
  ltd_nishijin_loom: { radius: 0.82 },
  path_momiji_moonview: { radius: 0.68 },
  path_yuki_kamakura: { direction: [0.3, 0.4, 1], radius: 0.6 },
  // The head comes towards the camera, and a mane is wide.
  lion_snow: { radius: 0.52 }, 'lion_snow-cub': { radius: 0.56 }, 'lion_snow-elder': { radius: 0.55 },
  // From above, to see the straw and the straps.
  waraji_wind: { direction: [1, 0.7, 0.9], radius: 0.46 }, geta_thunder: { direction: [1, 0.7, 0.9], radius: 0.46 },
  floor_1: { radius: 0.86 }, floor_2: { radius: 0.8 },
  charm_crane: { radius: 0.48 }, charm_tengu: { radius: 0.48 }, fan_tengu: { direction: [0.3, 0.2, 1], radius: 0.52 }, umbrella_paper: { direction: [0.5, -0.12, 1], radius: 0.56 },
  cloud_nimbus: { direction: [1, 0.42, 0.7], radius: 0.42 },
  ltd_uguisu: { radius: 0.55, direction: [1.4, 0.55, 0.75] },
};

/** Frames the camera on whatever ended up in the scene. */
function Framing({ target }: { target: React.RefObject<THREE.Group | null> }) {
  const { camera, invalidate } = useThree();
  useEffect(() => {
    window.thumbReady = () => {
      let meshes = 0;
      target.current?.traverse((o) => void ((o as THREE.Mesh).isMesh && meshes++));
      return meshes > 0 && !loading && performance.now() - quiet > 600;
    };
    window.showHoles = () => {
      target.current?.traverse((o) => {
        const m = (o as THREE.Mesh).material as THREE.Material | undefined;
        if (!(m instanceof THREE.MeshStandardMaterial) || m.side !== THREE.FrontSide || m.transparent) return;
        const paint = m.onBeforeCompile, key = m.customProgramCacheKey();
        m.side = THREE.DoubleSide;
        m.onBeforeCompile = (shader, gl) => {
          paint.call(m, shader, gl);
          // Cloth and petals are two sheets back to back: the inside of one lies on the face of the other, and is not a hole.
          shader.fragmentShader = shader.fragmentShader.replace('void main() {', 'uniform mat4 projectionMatrix;\nvoid main() {').replace('#include <dithering_fragment>', `#include <dithering_fragment>
  gl_FragDepth = gl_FragCoord.z;
  if (!gl_FrontFacing) { vec4 far = projectionMatrix * vec4(-vViewPosition * 1.012, 1.); gl_FragDepth = far.z / far.w * .5 + .5; gl_FragColor = vec4(1., 0., 1., 1.); }`);
        };
        m.customProgramCacheKey = () => `${key} holes`;
        m.needsUpdate = true;
      });
    };
    window.fitThumb = () => {
      const g = target.current;
      if (!g) return;
      const box = def?.slot === 'home' ? homeBox(g) : isMount(id.split('-')[0]) || id.startsWith('tack:') ? shownBox(g) : new THREE.Box3().setFromObject(g);
      // Auras and ribbons are placed by their shaders: their boxes say nothing.
      if (def?.slot === 'aura') box.set(new THREE.Vector3(-0.98, 0, -0.98), new THREE.Vector3(0.98, 2.2, 0.98));
      if (def?.slot === 'trail') box.set(new THREE.Vector3(-0.6, 0, -1.4), new THREE.Vector3(1.4, 1.9, 0.6));
      const size = box.getSize(new THREE.Vector3());
      const mid = box.getCenter(new THREE.Vector3());
      // Houses need room for the roof corners and the porch in the three-quarter view.
      const home = def?.slot === 'home';
      if (home) mid.y -= size.y * .04;
      // To look at something from elsewhere: `&from=1,0.3,1&near=0.5`.
      const query = new URLSearchParams(location.search), from = query.get('from')?.split(',').map(Number) as [number, number, number] | undefined;
      const framing = from ? { direction: from, radius: Number(query.get('near') ?? 0.62) } : itemFraming[id];
      const radius = Math.max(size.x, size.y, size.z) * (framing?.radius ?? (home ? 0.8 : isMount(id.split('-')[0]) ? 0.47 : 0.62));
      const dist = radius / Math.sin(((camera as THREE.PerspectiveCamera).fov * Math.PI) / 360);
      const dir = new THREE.Vector3(...(framing?.direction ?? [0.55, 0.45, 1])).normalize();
      camera.position.copy(mid).addScaledVector(dir, dist);
      camera.lookAt(mid);
      camera.updateProjectionMatrix();
      invalidate();
    };
  }, [camera, invalidate, target]);
  return null;
}

function Thumb() {
  const group = useRef<THREE.Group>(null);
  return (
    <Canvas gl={{ preserveDrawingBuffer: true, alpha: true }} dpr={1} camera={{ fov: 30, position: [3, 3, 6] }}>
      <PreviewLighting />
      <Suspense fallback={null}>
        <group ref={group}>
          <Item />
        </group>
      </Suspense>
      <Framing target={group} />
    </Canvas>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {id.startsWith('picture:') ? <Picture name={id.slice(8)} /> : <Thumb />}
  </StrictMode>,
);
