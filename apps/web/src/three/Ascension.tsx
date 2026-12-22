import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { paintMaterial, paintParts } from './painted';
import { Vox } from './Vox';

const HUES = [
  { heart: '#4fb9e8', body: '#86dcf7', tip: '#e2fbff', light: '#39b7f0' },
  { heart: '#ee7f9f', body: '#ffb0c6', tip: '#fff0f4', light: '#ff7fa6' },
] as const;

/** Leaning quartz points around a tall one, on a bit of rock: position, height, width, lean. */
const POINTS: readonly [x: number, z: number, tall: number, wide: number, leanX: number, leanZ: number][] = [
  [0, 0, 1.75, .36, .04, -.05], [.4, .1, 1.1, .25, .12, -.42], [-.37, .16, 1.25, .27, .2, .38],
  [.05, -.4, .95, .23, -.46, -.05], [.16, .42, .8, .2, .5, -.16], [-.3, -.3, .62, .17, -.4, .42],
];

const shapes: (THREE.BufferGeometry | undefined)[] = [];
/** A cluster of crystals: faceted, darker at the heart, bright at the points. */
function crystal(hue: number): THREE.BufferGeometry {
  if (shapes[hue]) return shapes[hue];
  const { heart, body, tip, light } = HUES[hue]!;
  const parts: Parameters<typeof paintParts>[0][number][] = [];
  const add = (geometry: THREE.BufferGeometry, look: Omit<typeof parts[number], 'geometry'>) => {
    // Without shared normals every face is flat, as in a cut stone.
    const flat = geometry.index ? geometry.toNonIndexed() : geometry;
    flat.computeVertexNormals();
    parts.push({ geometry: flat, ...look });
  };
  POINTS.forEach(([x, z, tall, wide, leanX, leanZ], i) => {
    const place = new THREE.Matrix4().compose(
      new THREE.Vector3(x, -.2, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(leanX, i * .7, leanZ)), new THREE.Vector3(1, 1, 1));
    const piece = (geometry: THREE.BufferGeometry, y: number) => geometry.translate(0, y, 0).applyMatrix4(place);
    const shaft = tall * .74;
    add(piece(new THREE.CylinderGeometry(wide * .92, wide * .72, shaft * .45, 6, 1, true), shaft * .225), { color: heart, roughness: .24, glow: light, shine: .3 });
    add(piece(new THREE.CylinderGeometry(wide, wide * .92, shaft * .55, 6, 1, true), shaft * .725), { color: body, roughness: .16, glow: light, shine: .2 });
    add(piece(new THREE.ConeGeometry(wide, tall - shaft, 6, 1, true), shaft + (tall - shaft) / 2), { color: tip, roughness: .12, glow: light, shine: .26 });
  });
  const rock = new THREE.IcosahedronGeometry(.74, 0).scale(1, .52, .92).translate(0, -.34, 0);
  add(rock, { color: '#8b87a0', roughness: .92 });
  add(new THREE.IcosahedronGeometry(.42, 0).scale(1, .9, 1).translate(.12, -.72, .05), { color: '#6f6b86', roughness: .95 });
  return shapes[hue] = paintParts(parts);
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
export function Ascension({ level, reach, night }: { level: number; reach: number; night: number }) {
  const ring = useRef<THREE.Group>(null);
  const clusters = useRef<(THREE.InstancedMesh | null)[]>([]);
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
  useLayoutEffect(() => {
    const part = new THREE.Object3D();
    byHue.forEach((list, hue) => {
      const mesh = clusters.current[hue];
      if (!mesh) return;
      list.forEach(({ i, at }, n) => {
        part.position.copy(at);
        part.rotation.set(.1 * Math.sin(i), i * 1.7, .12 * Math.cos(i * 2));
        part.scale.setScalar(1.05 + (i % 3) * .14);
        part.updateMatrix();
        mesh.setMatrixAt(n, part.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    });
  }, [byHue]);
  useFrame(() => {
    if (ring.current) ring.current.rotation.y = performance.now() / 40000;
  });
  const glow = 17 + Math.min(level, 20) * .9;
  return (
    <group>
      <group ref={ring}>
        {spots.filter((s) => s.hue < 0).map(({ i, at }) => (
          <group key={i} position={at}>
            <Vox model="islet" parts={() => [[-12, -4, -12, 24, 4, 24, '#7ccf6a'], [-9, -9, -9, 18, 5, 18, '#8a6a4a'], [-5, -14, -5, 10, 5, 10, '#6e6a7a'], [-1, 0, -1, 2, 10, 2, '#6b4f3a'], [-6, 9, -6, 12, 6, 12, '#ffb7c5']]} />
          </group>
        ))}
        {byHue.map((list, hue) => list.length > 0 && (
          <instancedMesh key={hue + ':' + list.length} ref={(mesh) => { clusters.current[hue] = mesh; }} name="Ascension crystals"
            args={[crystal(hue), paintMaterial(), list.length]} dispose={null} raycast={() => {}} />
        ))}
        {halos.attributes.position!.count > 0 && <points name="Ascension crystals light" geometry={halos} raycast={() => {}}>
          <pointsMaterial map={haloTexture()} vertexColors size={5.2} sizeAttenuation transparent opacity={.2 + night * .4} depthWrite={false}
            blending={THREE.AdditiveBlending} fog={false} />
        </points>}
      </group>
      <mesh name="Ascension glow" position={[0, -14, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => {}}>
        <planeGeometry args={[glow * 2, glow * 2]} />
        <meshBasicMaterial map={haloTexture()} color="#ffd98a" transparent opacity={Math.min(.3 + level * .035, .7)} depthWrite={false}
          blending={THREE.AdditiveBlending} side={THREE.DoubleSide} fog={false} />
      </mesh>
    </group>
  );
}
