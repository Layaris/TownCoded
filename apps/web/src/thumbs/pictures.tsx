// The painted views of the pages, made with the things of the game (scripts/pictures.mjs): `?item=picture:riva-giorno`, `riva-notte`, `orto-1`, `orto-2`, `orto-3`.
import { Suspense, useMemo, type ReactNode } from 'react';
import { Canvas, useLoader, useThree } from '@react-three/fiber';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import * as THREE from 'three';
import { Heap, flowerShape, slabShape, stoneShape, tuftShape } from '../three/gardenShapes';
import { enableMeshopt } from '../three/gltf';
import { graphicsAssets } from '../three/graphics';
import { landMaterial } from '../three/lawn';
import { decorParts, gardenParts, treeParts } from '../three/models';
import { painted, takeAfar } from '../three/painted';
import { glowTexture, seeded } from '../three/voxel';
import { Vox } from '../three/Vox';
import { AquariumFishModel } from '../three/AquariumFishModel';

type Triple = [number, number, number];
const spot = new THREE.Object3D();
const place = (x: number, y: number, z: number, turn: number | Triple = 0, size: number | Triple = 1) => {
  spot.position.set(x, y, z);
  if (typeof turn === 'number') spot.rotation.set(0, turn, 0); else spot.rotation.set(...turn);
  if (typeof size === 'number') spot.scale.setScalar(size); else spot.scale.set(...size);
  spot.updateMatrix();
  return spot.matrix;
};
const small = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .86, side: THREE.DoubleSide });

function Model({ path, ...where }: { path: string; position: Triple; rotation?: Triple; scale?: number }) {
  const { scene } = useLoader(GLTFLoader, `${graphicsAssets}/${path}.glb`, enableMeshopt);
  const model = useMemo(() => {
    takeAfar(scene);
    const root = painted(scene, { key: 'picture' }).clone(true);
    root.traverse((o) => { if (o instanceof THREE.Mesh) o.castShadow = o.receiveShadow = true; });
    return root;
  }, [scene]);
  return <primitive object={model} {...where} />;
}

function Lawn({ wide, long, at = [0, 0, 0], edge }: { wide: number; long: number; at?: Triple; edge?: (x: number) => number }) {
  const geometry = useMemo(() => {
    const g = new THREE.PlaneGeometry(wide, long, 120, 30).rotateX(-Math.PI / 2).translate(...at);
    const p = g.attributes.position!, uv = g.attributes.uv!, green = new THREE.Color('#7fb068');
    for (let i = 0; i < p.count; i++) {
      uv.setXY(i, 1, 1);
      // Towards the water the lawn goes down behind the stones.
      if (edge) p.setY(i, -1.4 * THREE.MathUtils.smoothstep(p.getZ(i), edge(p.getX(i)) - .3, edge(p.getX(i)) + .25));
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: p.count }, () => green.toArray()).flat(), 3));
    g.computeVertexNormals();
    return g;
  }, []);
  const material = useMemo(() => landMaterial(null, false), []);
  return <mesh geometry={geometry} material={material} receiveShadow />;
}

function Look({ from, to, fov = 28 }: { from: Triple; to: Triple; fov?: number }) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  camera.position.set(...from);
  camera.fov = fov;
  camera.lookAt(...to);
  camera.updateProjectionMatrix();
  return null;
}

const STONES = ['#a9a79c', '#bdb8a8', '#94988f', '#b3a998', '#878d8c'], PETALS = ['#ffd3e2', '#fff3f6', '#ffb7d0', '#ffe9a8'];

function Orto({ stage }: { stage: 1 | 2 | 3 }) {
  const heap = useMemo(() => {
    const h = new Heap(), r = seeded('orto-dipinto');
    for (let i = 0; i < 9; i++) h.add(slabShape(i), place(-4.6 + i * .62 + r() * .06, -.02, 1.3 + .12 * Math.sin(i * .8), r() * 6, [.31, .07, .25]), ['#bdb6a6', '#cbc3b1', '#aea998'][i % 3]!);
    for (let i = 0; i < 9; i++) h.add(slabShape(i + 3), place(4.4 - i * .42 + r() * .06, -.02, -1.15 - .12 * Math.cos(i * .8), r() * 6, [.27, .06, .22]), ['#bdb6a6', '#cbc3b1', '#aea998'][i % 3]!);
    for (let i = 0; i < 26; i++) h.add(stoneShape(i, true), place((r() - .5) * 9, .01, (r() - .5) * 4.6, r() * 6, .05 + r() * .07), STONES[i % 5]!);
    for (let i = 0; i < 1500; i++) {
      const x = (r() - .5) * 11, z = (r() - .5) * 5;
      if (Math.abs(x) < 1.35 && Math.abs(z) < 1) continue;
      h.add(tuftShape(5 + (i % 3)), place(x, 0, z, r() * 6, [.09, .07 + r() * .08, .09]), ['#c9e59a', '#d8efa6', '#b9da8c'][i % 3]!);
    }
    for (let c = 0; c < 15; c++) {
      const cx = (c % 2 ? 1 : -1) * (1.7 + r() * 3), cz = (r() - .5) * 3.4;
      for (let i = 0; i < 6; i++) {
        const x = cx + (r() - .5) * .6, z = cz + (r() - .5) * .5, top = .1 + r() * .1;
        h.add(tuftShape(1, .05), place(x, 0, z, r() * 6, [.05, top * 1.05, .05]), '#6f9f4f');
        h.add(flowerShape(c % 3 ? 5 : 8), place(x, top, z, [(r() - .5) * .6, r() * 6, (r() - .5) * .6], .1 + r() * .05), PETALS[c % 4]!);
      }
    }
    return h.build();
  }, []);
  return (
    <>
      <Look from={[.15, 3.1, 5.4]} to={[.12, .42, .02]} fov={18.5} />
      <Lawn wide={24} long={16} />
      <mesh geometry={heap} material={small} castShadow receiveShadow />
      <Vox key={stage} model={`garden:${stage}`} parts={() => gardenParts(stage)} position={[0, 0, 0]} rotation={[0, -.32, 0]} scale={stage === 3 ? 1.85 : 2.1} />
      <Vox model="decor:album_scarecrow" parts={() => decorParts('album_scarecrow')} position={[-1.75, 0, -.9]} rotation={[0, .35, 0]} scale={1.05} />
      <Model path="attivita/fishing_bucket-v2" position={[1.55, .0, .3]} rotation={[0, .5, 0]} scale={.42} />
      <Vox model="decor:stone_lantern" parts={() => decorParts('stone_lantern')} position={[2.35, 0, -.75]} rotation={[0, .4, 0]} scale={.95} />
      <Vox model="tree:round:sakura" parts={() => treeParts('round', 'sakura', 'medium')} position={[-4.25, 0, -1.5]} scale={1.2} />
      <Vox model="tree:sakura:sakura" parts={() => treeParts('sakura', 'sakura', 'medium')} position={[4.7, 0, -1.7]} scale={1.2} />
    </>
  );
}

/** Where the bank meets the water. */
const bank = (x: number) => -1.72 + .16 * Math.sin(x * .9 + 1) + .1 * Math.sin(x * 2.3);

function Water({ night }: { night: boolean }) {
  const material = useMemo(() => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { deep: { value: new THREE.Color(night ? '#0d2c55' : '#12717f') }, shallow: { value: new THREE.Color(night ? '#2b6a94' : '#5fcabb') }, light: { value: new THREE.Color(night ? '#a9c8ff' : '#f2fff2') }, night: { value: +night } },
    vertexShader: 'varying vec2 at; void main() { at = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `
      uniform vec3 deep, shallow, light; uniform float night; varying vec2 at;
      vec2 hash(vec2 p) { return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
      float soft(vec2 p) { vec2 i = floor(p), f = p - i; f *= f * (3. - 2. * f); return mix(mix(hash(i).x, hash(i + vec2(1, 0)).x, f.x), mix(hash(i + vec2(0, 1)).x, hash(i + 1.).x, f.x), f.y); }
      // Light bent by the ripples: the borders between cells, thin and thick.
      float net(vec2 p) {
        p += .8 * vec2(soft(p * 1.1 + 4.), soft(p * 1.1 + 11.)) + .25 * vec2(soft(p * 3. + 1.), soft(p * 3. + 8.)); vec2 i = floor(p), f = p - i; float a = 9., b = 9.;
        for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) { vec2 g = vec2(x, y), d = g + hash(i + g) - f; float l = dot(d, d); if (l < a) { b = a; a = l; } else if (l < b) b = l; }
        return 1. - smoothstep(0., .26, sqrt(b) - sqrt(a));
      }
      void main() {
        float shore = -1.72 + .16 * sin(at.x * .9 + 1.) + .1 * sin(at.x * 2.3), far = at.y - shore, low = smoothstep(.1, 2.6, far + .5 * soft(at * .9));
        vec3 c = mix(shallow, deep, low * .86 + .14 * soft(at * .6 + 3.));
        float web = net(at * vec2(1.25, 1.7)) * (.45 + .55 * soft(at * .8 + 20.)) + .45 * net(at * vec2(2.3, 3.1) + 7.);
        c += light * web * mix(.20, .075, low) * mix(1., .55, night);
        // Long reflections of the sky, broken by the wind.
        float sky = smoothstep(.56, .8, soft(vec2(at.x * .55, at.y * 2.6) + 2.) * .7 + .3 * soft(vec2(at.x * 1.7, at.y * 9.)));
        c = mix(c, mix(vec3(.75, .93, 1.), vec3(.42, .56, .9), night), sky * mix(.2, .2, night));
        // The moon in the water.
        vec2 m = (at - vec2(3.1, .15)) * vec2(1., 1.25); m.x += .11 * (soft(at * vec2(2., 16.)) - .5);
        c += night * vec3(1., .95, .8) * (.85 * smoothstep(.40, .33, length(m)) + .32 * exp(-length(m) * 1.9));
        float foam = smoothstep(.30, .16, far + .10 * soft(at * 6.)) ;
        c = mix(c, light, foam * .5 * mix(1., .4, night));
        gl_FragColor = vec4(c, mix(.42, .80, low) * smoothstep(-.02, .14, far));
        #include <colorspace_fragment>
      }`,
  }), [night]);
  const geometry = useMemo(() => new THREE.PlaneGeometry(16, 10, 1, 1).rotateX(-Math.PI / 2).translate(0, 0, 1.4), []);
  return <mesh geometry={geometry} material={material} renderOrder={1} />;
}

/** A leaf of water lily: a disc with a cut, its veins and its rim. */
const pad = (() => {
  const at: number[] = [], color: number[] = [], index: number[] = [], rows = 6, sides = 40, open = .26;
  for (let i = 0; i <= rows; i++) for (let j = 0; j <= sides; j++) {
    const r = i / rows, a = open + (j / sides) * (Math.PI * 2 - open * 2), vein = Math.max(0, Math.cos(a * 11)) ** 8, wave = 1 + .03 * Math.sin(a * 7);
    at.push(Math.cos(a) * r * wave, .015 + .05 * r ** 6 * (1 + .6 * Math.sin(a * 5)), Math.sin(a) * r * wave);
    const k = .78 + .2 * r + .2 * vein * (1 - r * .5), rim = i === rows ? .25 : 0;
    color.push(k * (.9 + rim * .5), k, k * .8);
    if (i && j) { const n = sides + 1, c = i * n + j; index.push(c - n - 1, c - n, c - 1, c - 1, c - n, c); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  if (g.attributes.normal!.getY(60) < 0) { index.reverse(); g.setIndex(index); g.computeVertexNormals(); }
  return g;
})();
/** A petal of lotus, hollow, its root in (0, 0, 0), leaning towards +x. */
const petal = (() => {
  const g = new THREE.SphereGeometry(.5, 12, 10).scale(1, .16, .5).translate(.48, 0, 0), p = g.attributes.position!, color: number[] = [];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), k = THREE.MathUtils.clamp(x, 0, 1);
    p.setZ(i, p.getZ(i) * (1 - .55 * k ** 3));
    p.setY(i, p.getY(i) + .55 * k * k);
    color.push(1.02, .97 - .3 * k * k, .95 - .16 * k * k);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  g.computeVertexNormals();
  return g;
})();

const PADS: readonly [x: number, z: number, size: number, lotus?: string][] = [
  [-2.35, -.95, .3], [-1.85, -1.12, .27, '#ffc4dc'], [2.35, -.95, .27], [3.02, -1.02, .24], [2.72, -.42, .36, '#ffffff'], [3.55, .62, .33], [2.98, 1.38, .4, '#ffb0cf'], [3.62, 1.55, .25], [-3.75, 1.5, .3], [-3.35, 1.78, .24, '#fff0f5'],
];

function Riva({ night }: { night: boolean }) {
  const { rocks, green, bed } = useMemo(() => {
    const rocks = new Heap(), green = new Heap(), r = seeded('riva-dipinta');
    for (let i = 0; i < 74; i++) {
      const x = -5.6 + i * .155 + r() * .1, row = i % 3, k = [.24, .17, .11][row]! * (.8 + r() * .6);
      if (x < -2.75 && x > -4.45 && row < 2) continue;
      rocks.add(stoneShape(i, true), place(x, -.12 - row * .02, bank(x) + [-.05, .16, .32][row]! + r() * .08, r() * 6, [k * 1.2, k, k]), STONES[(i * 7) % 5]!);
    }
    for (let i = 0; i < 26; i++) rocks.add(stoneShape(i, true), place((r() - .5) * 9, -.52, -1.1 + r() * 3.6, r() * 6, .05 + r() * .1), STONES[i % 5]!);
    for (let i = 0; i < 420; i++) {
      const x = (r() - .5) * 11, z = bank(x) - .15 - r() * 2.4;
      green.add(tuftShape(5 + (i % 3)), place(x, 0, z, r() * 6, [.08, .09 + r() * .12, .08]), ['#7fae5e', '#93bf68', '#6d9f5a'][i % 3]!);
    }
    // Reeds with their feet in the water.
    for (const [cx, cz] of [[-4.75, -1.25], [.9, -1.42], [4.35, -1.2]] as const) for (let i = 0; i < 12; i++) {
      const x = cx + (r() - .5) * .5, z = cz + (r() - .5) * .26, tall = .5 + r() * .5;
      green.add(tuftShape(2, .035), place(x, -.05, z, r() * 6, [.16, tall, .16]), ['#6f9f4f', '#86b058'][i % 2]!);
    }
    for (let i = 0; i < 46; i++) {
      const x = (r() - .5) * 9, z = bank(x) - .3 - r() * 1.1, top = .1 + r() * .12;
      green.add(tuftShape(1, .05), place(x, 0, z, r() * 6, [.05, top * 1.05, .05]), '#6f9f4f');
      green.add(flowerShape(i % 3 ? 5 : 8), place(x, top, z, [(r() - .5) * .6, r() * 6, (r() - .5) * .6], .11 + r() * .05), PETALS[i % 4]!);
    }
    PADS.forEach(([x, z, k, lotus], i) => {
      green.add(pad, place(x, .01, z, i * 2.1, k), i % 3 ? '#79b259' : '#69a556');
      if (!lotus) return;
      for (const [many, up, size] of [[8, .12, .2], [7, .55, .18], [5, 1, .14]] as const) for (let j = 0; j < many; j++)
        green.add(petal, new THREE.Matrix4().multiplyMatrices(place(x + .04, .06, z, (j / many) * Math.PI * 2 + up).clone(), place(0, 0, 0, [0, 0, up], size).clone()), lotus);
      green.add(flowerShape(8), place(x + .04, .12, z, 0, .1), '#ffd76a');
    });
    // Petals fallen from the cherry trees.
    for (let i = 0; i < 46; i++) green.add(petal, place(-4.6 + r() * 9.2, .012, bank(0) + .5 + r() ** 1.6 * 4, r() * 6, [.075, .03, .08]), i % 3 ? '#ffc9dc' : '#fff0f4');
    const bed = new THREE.PlaneGeometry(16, 10).rotateX(-Math.PI / 2).translate(0, -.62, 1.4);
    return { rocks: rocks.build(), green: green.build(), bed };
  }, []);
  const dock = useMemo(() => {
    const parts: { g: THREE.BufferGeometry; c: string }[] = [], r = seeded('pontile');
    for (let i = 0; i < 12; i++) parts.push({ g: new RoundedBoxGeometry(1.28 + r() * .06, .075, .175, 2, .018).rotateY((r() - .5) * .03).translate(-3.6, .24 + (r() - .5) * .012, -2.0 + i * .19), c: ['#b98755', '#a8764a', '#c49560', '#9f6f47'][Math.floor(r() * 4)]! });
    for (const x of [-4.12, -3.08]) {
      parts.push({ g: new RoundedBoxGeometry(.1, .1, 2.3, 2, .02).translate(x, .15, -.95), c: '#7d5637' });
      for (const z of [-1.55, .12]) parts.push({ g: new THREE.CylinderGeometry(.085, .095, 1.15, 14).translate(x, -.02, z), c: '#8a603d' }, { g: new THREE.SphereGeometry(.088, 14, 8, 0, 7, 0, 1.57).scale(1, .5, 1).translate(x, .555, z), c: '#c89a66' }, { g: new THREE.TorusGeometry(.094, .018, 8, 18).rotateX(1.57).translate(x, .4, z), c: '#e2cfa0' }, { g: new THREE.TorusGeometry(.094, .018, 8, 18).rotateX(1.57).translate(x, .365, z), c: '#d6c08e' });
    }
    return parts;
  }, []);
  const wood = useMemo(() => dock.map(({ c }) => new THREE.MeshStandardMaterial({ color: c, roughness: .8, map: grain() })), [dock]);
  return (
    <>
      <Look from={[0, 7.1, 5.9]} to={[0, 0, -.02]} fov={25} />
      <Lawn wide={24} long={9} at={[0, 0, -5]} edge={bank} />
      <mesh geometry={bed} receiveShadow><meshStandardMaterial color={night ? '#6f7f86' : '#c9b98a'} roughness={1} /></mesh>
      <mesh geometry={rocks} material={small} castShadow receiveShadow />
      {FISH.map(([id, x, z, turn, k], i) => <group key={i} position={[x, -.14, z]} rotation={[0, turn, 0]} scale={k}><AquariumFishModel id={id} /></group>)}
      <Water night={night} />
      <mesh geometry={green} material={small} castShadow receiveShadow renderOrder={2} />
      {dock.map(({ g }, i) => <mesh key={i} geometry={g} material={wood[i]!} castShadow receiveShadow />)}
      <Model path="attivita/tackle_box-v2" position={[-3.82, .28, -1.12]} rotation={[0, .5, 0]} scale={.42} />
      <Model path="attivita/fishing_bucket-v2" position={[-3.3, .28, -1.42]} rotation={[0, .5, 0]} scale={.36} />
      <Vox model="decor:stone_lantern" parts={() => decorParts('stone_lantern')} position={[-2.2, 0, -2.25]} scale={.8} />
      <Vox model="tree:sakura:sakura" parts={() => treeParts('sakura', 'sakura', 'medium')} position={[2.0, 0, -2.6]} scale={1.15} />
      <Vox model="tree:round:sakura" parts={() => treeParts('round', 'sakura', 'medium')} position={[-5.0, 0, -2.3]} scale={1} />
      {night && [[-2.2, .72, -2.25, 1.9], [-2.2, .1, -1.7, 1.6]].map(([x, y, z, k], i) => (
        <sprite key={i} position={[x!, y!, z!]} scale={k}><spriteMaterial map={glowTexture()} color="#ffb765" transparent opacity={i ? .22 : .6} depthWrite={false} blending={THREE.AdditiveBlending} /></sprite>
      ))}
      {night && Array.from({ length: 26 }, (_, i) => (
        <sprite key={i} position={[Math.sin(i * 7.3) * 4.4, .3 + (i % 4) * .13, -1.9 + 2.6 * Math.abs(Math.sin(i * 3.1))]} scale={.1 + (i % 3) * .04}><spriteMaterial map={glowTexture()} color="#e6ff8f" transparent opacity={.95} depthWrite={false} blending={THREE.AdditiveBlending} /></sprite>
      ))}
    </>
  );
}
const FISH: readonly [string, number, number, number, number][] = [['koi', -1.35, .95, .5, 1.7], ['koi', 1.45, 1.3, 2.6, 1.5], ['kingyo', 1.05, -.4, -.7, 1.5], ['ayu', -1.2, -.3, 2.2, 1.5]];

let lines: THREE.CanvasTexture | undefined;
/** Fibres and knots of a sawn board, light on white. */
function grain() {
  if (lines) return lines;
  const c = document.createElement('canvas'), g = c.getContext('2d')!, r = seeded('fibre');
  c.width = c.height = 256;
  g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 90; i++) {
    g.strokeStyle = `rgba(70,35,15,${.05 + r() * .16})`; g.lineWidth = .5 + r() * 2.4; g.beginPath();
    const y = r() * 256; g.moveTo(0, y); g.bezierCurveTo(80, y + (r() - .5) * 18, 170, y + (r() - .5) * 18, 256, y + (r() - .5) * 8); g.stroke();
  }
  lines = new THREE.CanvasTexture(c);
  lines.colorSpace = THREE.SRGBColorSpace;
  return lines;
}

const SCENES: Record<string, () => ReactNode> = {
  'riva-giorno': () => <Riva night={false} />, 'riva-notte': () => <Riva night />,
  'orto-1': () => <Orto stage={1} />, 'orto-2': () => <Orto stage={2} />, 'orto-3': () => <Orto stage={3} />,
};

export function Picture({ name }: { name: string }) {
  const night = name.endsWith('notte');
  return (
    <Canvas shadows gl={{ preserveDrawingBuffer: true, antialias: true }} dpr={1}>
      <color attach="background" args={[night ? '#1b2f45' : '#a8cf86']} />
      <hemisphereLight args={night ? ['#a9c4ff', '#33506b', .95] : ['#e8f3ff', '#9fae7c', 1.05]} />
      <directionalLight position={[-5, 8, 3.2]} intensity={night ? 1.0 : 2.7} color={night ? '#b9ccff' : '#ffeccb'} castShadow shadow-mapSize={[4096, 4096]} shadow-radius={3}
        shadow-camera-left={-7} shadow-camera-right={7} shadow-camera-top={6} shadow-camera-bottom={-6} shadow-normalBias={.02} shadow-bias={-.0003} />
      <Suspense fallback={null}>{SCENES[name]!()}</Suspense>
    </Canvas>
  );
}
