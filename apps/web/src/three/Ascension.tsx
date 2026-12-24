import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useLoader } from '@react-three/fiber';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { GraphicAsset } from './GraphicAssetBoundary';
import { graphicAsset } from './graphics';
import { paintMaterial, painted } from './painted';
import { enableMeshopt } from './gltf';
import { Vox } from './Vox';

/** The two clusters of crystals, and the light each one gives off. */
const HUES = [
  { model: 'ambiente/ascension_crystal', light: '#39b7f0' },
  { model: 'ambiente/ascension_crystal_rose', light: '#ff7fa6' },
] as const;

interface Spot { i: number; at: THREE.Vector3; hue: number }

/** All the clusters of one colour: one draw call. */
function Crystals({ hue, list }: { hue: number; list: readonly Spot[] }) {
  const { scene } = useLoader(GLTFLoader, graphicAsset(HUES[hue]!.model)!, enableMeshopt);
  const mesh = useRef<THREE.InstancedMesh>(null);
  const shape = useMemo(() => {
    let found: THREE.Mesh | undefined;
    painted(scene, { key: 'crystal', layer: () => 'paint' }).traverse((o) => { if (o instanceof THREE.Mesh) found ??= o; });
    return found!.geometry as THREE.BufferGeometry;
  }, [scene]);
  useLayoutEffect(() => {
    const part = new THREE.Object3D();
    list.forEach(({ i, at }, n) => {
      part.position.copy(at);
      part.rotation.set(.1 * Math.sin(i), i * 1.7, .12 * Math.cos(i * 2));
      part.scale.setScalar(1.05 + (i % 3) * .14);
      part.updateMatrix();
      mesh.current!.setMatrixAt(n, part.matrix);
    });
    mesh.current!.instanceMatrix.needsUpdate = true;
    mesh.current!.computeBoundingSphere();
  }, [list, shape]);
  return <instancedMesh key={list.length} ref={mesh} name="Ascension crystals" args={[shape, paintMaterial(), list.length]} dispose={null} raycast={() => {}} />;
}

let halo: THREE.Texture | undefined;
/** Light that fades to nothing: no visible edge. */
function haloTexture(): THREE.Texture {
  if (halo) return halo;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const g = canvas.getContext('2d')!;
  const light = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (let i = 0; i <= 10; i++) light.addColorStop(i / 10, `rgba(255,255,255,${(Math.cos(i / 10 * Math.PI) / 2 + .5) ** 1.6})`);
  g.fillStyle = light;
  g.fillRect(0, 0, 128, 128);
  return halo = new THREE.CanvasTexture(canvas);
}

/**
 * Island ascension: every level adds a floating islet or a crystal cluster around the island and a stronger glow
 * underneath. There is no cap.
 */
export function Ascension({ level, reach, night, autumn = false }: { level: number; reach: number; night: number; autumn?: boolean }) {
  const ring = useRef<THREE.Group>(null);
  const shown = Math.min(level, 16);
  const spots = useMemo(() => Array.from({ length: shown }, (_, i) => {
    const a = (i / shown) * Math.PI * 2;
    // Beyond the outermost ring of land, so the islets never float into homes.
    const r = reach + 5 + (i % 3) * 3;
    return { i, at: new THREE.Vector3(Math.cos(a) * r, 2 + (i % 4) * 2.5, Math.sin(a) * r), hue: i % 2 === 0 ? -1 : i % 4 === 1 ? 0 : 1 };
  }), [shown, reach]);
  const byHue = useMemo(() => HUES.map((_, hue) => spots.filter((s) => s.hue === hue)), [spots]);
  const halos = useMemo(() => {
    const all = spots.filter((s) => s.hue >= 0);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(all.flatMap(({ at }) => [at.x, at.y + .5, at.z]), 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(all.flatMap(({ hue }) => new THREE.Color(HUES[hue]!.light).toArray()), 3));
    return geometry;
  }, [spots]);
  useLayoutEffect(() => () => halos.dispose(), [halos]);
  useFrame(() => {
    if (ring.current) ring.current.rotation.y = performance.now() / 40000;
  });
  const glow = 17 + Math.min(level, 20) * .9;
  return (
    <group>
      <group ref={ring}>
        {spots.filter((s) => s.hue < 0).map(({ i, at }) => (
          <group key={i} position={at}>
            <Vox model={autumn ? 'islet:autumn' : 'islet'} parts={() => [[-12, -4, -12, 24, 4, 24, '#7ccf6a'], [-9, -9, -9, 18, 5, 18, '#8a6a4a'], [-5, -14, -5, 10, 5, 10, '#6e6a7a'], [-1, 0, -1, 2, 10, 2, '#6b4f3a'], [-6, 9, -6, 12, 6, 12, '#ffb7c5']]} />
          </group>
        ))}
        {byHue.map((list, hue) => list.length > 0 && (
          <GraphicAsset key={hue} fallback={null}><Crystals hue={hue} list={list} /></GraphicAsset>
        ))}
        {halos.attributes.position!.count > 0 && <points name="Ascension crystals light" geometry={halos} raycast={() => {}}>
          <pointsMaterial map={haloTexture()} vertexColors size={5.2} sizeAttenuation transparent opacity={.2 + night * .4} depthWrite={false}
            blending={THREE.AdditiveBlending} fog={false} />
        </points>}
      </group>
      <mesh name="Ascension glow" position={[0, -14, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => {}}>
        <planeGeometry args={[glow * 2, glow * 2]} />
        <meshBasicMaterial map={haloTexture()} color="#ffd98a" transparent opacity={Math.min(.3 + level * .035, .7)} depthWrite={false}
          blending={THREE.AdditiveBlending} side={THREE.DoubleSide} forceSinglePass fog={false} />
      </mesh>
    </group>
  );
}
